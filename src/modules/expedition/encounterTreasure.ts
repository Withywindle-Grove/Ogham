// What an encounter has to give (scene-build SB7, "The panel" and "Resolve"; page 97, 97-G81; #1679): the treasure its
// table's row lists (07 `treasure`), or what the people met carry (07 `holds`). Each thing and each coin is read as a
// hoard's row, so the panel shows and gives it as Treasure here does, with a key of its own in the log:
//   * a person's thing keeps the person's held key (`heldKey`), so it stays given wherever they are met again;
//   * a row's thing is this encounter's: "held:<encounter>:<row>.<entry>.<thing or coin>.<table>", counted from 0 as
//     `tableKey` counts them. Another encounter from the same row has its own. The database reads the key as its table's
//     for a magic item's eyes (`private.magic_key`, #2090), so what is shown of the item is shown for both.
// The GM's alone (hard rule 5). Pure: no database, no screen.
import { amountWords, priceWords, type Denomination } from '../inventory/coinWords.ts';
import { rowOfHit, type WaitingCard } from './encounterPlay.ts';
import { rowKey, type ReadFrom } from './findSend.ts';
import { rowTreasure, type HoardRow, type ThingRow } from './hoard.ts';
import type { HeldTreasure } from './heldTreasure.ts';
import { personHolds, personOf, type HeldThing, type HoldsEntry } from './personHolds.ts';
import { magicOnSheet, type MagicOnSheet } from './magicOnSheet.ts';
import { ofKindByRef } from '../library/stack.ts';
import type { ReadTable } from './tables.ts';

/** What reading an encounter's treasure takes from the setting (`hoardSettingOf` gives the first three). */
export interface TreasureRead {
  coins: readonly Denomination[];
  items: ReadonlySet<string>;
  bundles: ReadonlyMap<string, number>;
  entries: readonly HoldsEntry[];
  /** The attached packs' ids, in the campaign's order. */
  order: readonly string[];
  /** Each attached pack's version as these entries were read (`contentRev`). */
  revs?: ReadonlyMap<string, number>;
}

export interface EncounterTreasure {
  /** In the pack's order, their `entry` counted through the whole list. */
  rows: HoardRow[];
  /** A row's key in the log. */
  keyOf: (row: HoardRow) => string;
  /** The people's things in the setting: a row's `itemId` to the library entry's id. */
  libraryIds: ReadonlyMap<string, string>;
  /** Its magic items, by `keyOf`; the GM's alone. */
  magic: ReadonlyMap<string, MagicOnSheet>;
  /** Where a row was read: its table's pack or its person's, with the version then; null when that isn't known. */
  fromOf: (row: HoardRow) => ReadFrom | null;
}

/** The longest item id a held key carries (the database's check). */
const ITEM_ID_MAX = 80;

/** The key of a row's treasure in the log, for one encounter; the table's id is cut where the whole is too long. */
export const encounterRowKey = (encounterId: string, tableId: string, row: number, entry: number, kind: HoardRow['kind']): string =>
  `held:${encounterId}:${`${row}.${entry}.${kind}.${tableId}`.slice(0, ITEM_ID_MAX)}`;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const heldThingRow = (thing: HeldThing, entry: number): ThingRow => ({
  kind: 'thing',
  entry,
  text: thing.name,
  look: thing.look ?? '',
  itemId: thing.libraryEntryId ? thing.key : null,
  worth: null,
  valuedAs: 'lot',
  qty: thing.qty,
  ...(thing.pieces === undefined ? {} : { pieces: thing.pieces }),
  magic: thing.magic?.name ?? null,
  noticed: thing.magic?.noticed || null,
});

/** Coin or a priced lump a person carries; null for a lump with no words at all. */
function heldTreasureRow(held: HeldTreasure, entry: number, setting: readonly Denomination[]): HoardRow | null {
  if (held.kind === 'lump') {
    const text = held.text || held.note || (held.worth ? priceWords(setting, held.worth) : '');
    const { qty = 1, pieces, magic } = held;
    return text ? { kind: 'thing', entry, text, itemId: null, worth: held.worth, valuedAs: held.valuedAs ?? 'lot', qty, ...(pieces === undefined ? {} : { pieces }), magic: magic?.name ?? null, noticed: magic?.noticed || null } : null;
  }
  const given = held.coins ?? {};
  const amounts = setting.flatMap((coin) => (Object.hasOwn(given, coin.key) ? [{ key: coin.key, amount: given[coin.key]!, words: amountWords(coin, given[coin.key]!)! }] : []));
  const notCoins = Object.keys(given).filter((key) => !setting.some((coin) => coin.key === key));
  const text = held.text || notCoins.map((key) => `${given[key]!.toLocaleString('en')} ${key}`).join(', ');
  return { kind: 'coin', entry, text, amounts, coins: Object.fromEntries(amounts.map((a) => [a.key, a.amount])), readAs: null, notCoins };
}

/** What the encounter on this card has to give; null when it has nothing, so that nothing more is read for it. */
export function encounterTreasure(card: WaitingCard, tables: ReadonlyMap<string, ReadTable>, read: TreasureRead): EncounterTreasure | null {
  const rows: HoardRow[] = [];
  const keys = new Map<string, string>();
  const libraryIds = new Map<string, string>();
  const magic = new Map<string, MagicOnSheet>();
  const from = new Map<string, ReadFrom>();
  const add = (row: HoardRow, key: string, pack: string | undefined, sheet?: MagicOnSheet | null) => {
    rows.push(row);
    keys.set(rowKey(row), key);
    const rev = pack === undefined ? undefined : read.revs?.get(pack);
    if (pack !== undefined && rev !== undefined) from.set(rowKey(row), { pack, rev });
    if (sheet && row.kind === 'thing') magic.set(key, sheet);
  };
  if (card.hit !== null) {
    const found = rowOfHit(card.hit, tables);
    const list = found?.row.treasure ?? [];
    const pack = found ? ofKindByRef(read.entries.filter((e) => e.kind === 'table'), 'table', found.table.id)?.packId : undefined;
    for (const row of rowTreasure({ treasure: list }, read.coins, read.items, read.bundles)) {
      const written = list[row.entry];
      add(row, encounterRowKey(card.encounter.id, found!.table.id, found!.row.at ?? 0, row.entry, row.kind), pack, isObject(written) ? magicOnSheet(written) : null);
    }
  } else {
    for (const id of new Set((card.encounter.pieces ?? []).flatMap((p) => (p.npcId ? [p.npcId] : [])))) {
      const person = personOf(read.entries, id, read.order, null);
      const holds = person && personHolds(person, read.entries, read.order);
      if (!holds) continue;
      for (const thing of holds.things) {
        if (thing.libraryEntryId) libraryIds.set(thing.key, thing.libraryEntryId);
        add(heldThingRow(thing, rows.length), thing.key, person.packId, thing.magic?.sheet);
      }
      for (const held of holds.treasure) {
        const row = heldTreasureRow(held, rows.length, read.coins);
        if (row) add(row, held.key, person.packId, held.magic?.sheet);
      }
    }
  }
  return rows.length > 0 ? { rows, keyOf: (row) => keys.get(rowKey(row)) ?? rowKey(row), libraryIds, magic, fromOf: (row) => from.get(rowKey(row)) ?? null } : null;
}
