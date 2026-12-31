// Add item's readers (spec pack-tab-lists-and-rules, The readers; seam A; ticket LR-2 #1023): the table of every
// attached pack's items for a search, the packs ticked and a type, and the places an added thing can go with the one
// chosen first (B5). Pure, no words of the screen's own: the screen (85-C1, 85-P2) holds the words. The creation shop
// (`ShopMode`, src/app/shopMode.ts) does not read these.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { plainTrimmed } from '../library/linkMarks.ts';
import { entriesInPlay } from '../library/optionGate.ts';
import { idsOfEntry, type ResolvedEntry } from '../library/stack.ts';
import { denominationsOf, priceWords } from './coinWords.ts';
import type { InventoryLine } from './inventory.ts';
import type { EncumbranceRules } from './encumbrance.ts';
import { byName, cannotTake, carrierLimit, type TakenThing } from './packTabView.ts';
import { isSeparate, isWeapon, isWornSlot, wornText } from './packView.ts';
import { handsOf, HANDS } from './wieldHands.ts';
import { arrivingMarks } from './thingConditions.ts';

/** An attached pack as the table reads it: its id, its short name for the Pack column, and its place in the stack. */
export interface AddItemPack {
  packId: string;
  shortName: string;
  priority: number;
  kind?: string;
}

export interface AddItemFilter {
  /** The search's words; empty lists everything. Matched against the item's name, any case. */
  search: string;
  /** The packs ticked (by `packId`); null: every pack. */
  packs: ReadonlySet<string> | null;
  /** The type (an item category id); null: All. */
  type: string | null;
}

export interface AddItemRow {
  entry: ResolvedEntry;
  name: string;
  /** The pack's short name, for the Pack column ('' for an entry whose pack is not attached). */
  pack: string;
  /** The item category id ('' for none). */
  type: string;
  /** The pack's short words under the name (`blurb`), or ''. */
  words: string;
  /** The cost in the setting's coins ("10 crowns"), as reference only: Add item never pays (pt-21); '' without one. */
  cost: string;
  /** The weight as the pack gives it, whole numbers or null (the screen says "small" or the slots, by the mode). */
  weightCoin: number | null;
  slots: number | null;
  /** How many of it the character has: every approved line of it, a stack by its number. */
  youHave: number;
}

const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);
const categoryOf = (entry: { data: Record<string, unknown> }) => (typeof entry.data.category === 'string' ? entry.data.category : '');

/** "magic-misc" → "Magic misc" when the setting rules give no name (as Add item has done). */
const tidied = (id: string) => (id ? `${id.charAt(0).toUpperCase()}${id.slice(1).replace(/[-_]+/g, ' ')}` : 'Other');

type Categories = ReadonlyMap<string, { name: string; order: number }>;

const typeOrder = (categories: Categories, id: string) => categories.get(id)?.order ?? 1000;
const typeName = (categories: Categories, id: string) => categories.get(id)?.name ?? tidied(id);

/**
 * The packs from the bottom of the stack up (the setting first, the homebrew layer last), as 85-C1 lists them: the
 * reverse of `stackOrder`.
 */
function packRank(packs: readonly AddItemPack[]): Map<string, number> {
  const layer = (p: AddItemPack) => (p.kind === 'homebrew' ? 1 : 0);
  const ordered = [...packs].sort((a, b) => layer(a) - layer(b) || a.priority - b.priority || b.packId.localeCompare(a.packId));
  return new Map(ordered.map((p, i) => [p.packId, i]));
}

/** How many of this item the character's approved lines hold, matched by the library entry or by any id it went by. */
export function countOf(entry: ResolvedEntry, lines: readonly InventoryLine[]): number {
  const ids = idsOfEntry(entry);
  return lines
    .filter((l) => l.approval === 'approved')
    .filter((l) => (entry.entryId !== undefined && l.libraryEntryId === entry.entryId) || (l.sourceEntryId !== null && ids.includes(l.sourceEntryId)))
    .reduce((sum, l) => sum + Math.max(0, l.qty), 0);
}

/**
 * Add item's table: every attached pack's items in play that match the filter, one row an item, the lowest pack first
 * and the homebrew last, inside a pack by the setting's type order, then name. `items` is what the caller offers (the
 * setting's items; a player's list may be narrowed to what is for sale first); `lines` are the character's own.
 */
export function addItemRows(
  items: readonly ResolvedEntry[],
  packs: readonly AddItemPack[],
  filter: AddItemFilter,
  lines: readonly InventoryLine[],
  setting: { itemCategories: Categories; rulesSets: readonly Record<string, unknown>[] },
): AddItemRow[] {
  const words = filter.search.trim().toLocaleLowerCase();
  const rank = packRank(packs);
  const names = new Map(packs.map((p) => [p.packId, p.shortName]));
  const coins = denominationsOf(setting.rulesSets);
  return entriesInPlay(items)
    .filter((e) => !words || e.name.toLocaleLowerCase().includes(words))
    .filter((e) => filter.packs === null || filter.packs.has(e.packId))
    .filter((e) => filter.type === null || categoryOf(e) === filter.type)
    .sort(
      (a, b) =>
        (rank.get(a.packId) ?? packs.length) - (rank.get(b.packId) ?? packs.length) ||
        typeOrder(setting.itemCategories, categoryOf(a)) - typeOrder(setting.itemCategories, categoryOf(b)) ||
        a.name.localeCompare(b.name),
    )
    .map((entry) => ({
      entry,
      name: entry.name,
      pack: names.get(entry.packId) ?? '',
      type: categoryOf(entry),
      words: plainTrimmed(entry.data.blurb),
      cost: priceWords(coins, entry.data.value),
      weightCoin: whole(entry.data.weightCoin),
      slots: whole(entry.data.slots),
      youHave: countOf(entry, lines),
    }));
}

/** The type group's types (after All): those the items in play have, in the setting's `itemCategories` order. */
export function addItemTypes(items: readonly ResolvedEntry[], itemCategories: Categories): { id: string; name: string }[] {
  return [...new Set(entriesInPlay(items).map(categoryOf))]
    .map((id) => ({ id, name: typeName(itemCategories, id) }))
    .sort((a, b) => typeOrder(itemCategories, a.id) - typeOrder(itemCategories, b.id) || a.name.localeCompare(b.name));
}

/**
 * A place an added thing can go, as `addItem`'s arguments: At hand is carried loose and pinned (pt-21: pinned things
 * are At hand); Worn and In hand are put on; a container holds it.
 */
export interface AddPlace {
  kind: 'atHand' | 'carried' | 'worn' | 'inHand' | 'container';
  containerLineId: string | null;
  equipped: boolean;
  pinned: boolean;
  /** A container with no room left by weight or slots, or holding its `capacityCount`: listed, never chosen first. */
  full: boolean;
  /** The container's line, for a container. */
  line?: InventoryLine;
}

const containerBlock = (line: InventoryLine): Record<string, unknown> | null => {
  const block = line.details.container;
  return block && typeof block === 'object' && !Array.isArray(block) ? (block as Record<string, unknown>) : null;
};

/**
 * The places an added thing can go: At hand, Carried loose, Worn where the item has a worn slot (armour or worn), In
 * hand for a weapon or a shield while the hands it needs are free (a shield only while none is in hand, #2686), then each container of the character's whose kind
 * takes it, by name. `first` is where it goes by itself (docs/specs/pack-tab.md, PKT10, "Where it goes"; pkb-17), the
 * first that fits:
 *   1. a container made for it (its `holds` names the type) that has room;
 *   2. armour, and no armour is worn: Worn;
 *   3. a weapon or a shield, and the hands it needs are free (for a shield, no shield is in hand): In hand;
 *   4. the first container with room; never for a container, nor for a thing that is not carried (an animal, a cart);
 *   5. Carried loose.
 * It never takes the place of what is worn or in hand: two suits, or more weapons than hands, go on to line 4. For the
 * Party stash (`character: false`) only line 1 and Carried loose.
 */
export function addPlaces(
  item: { category: string; slot: string; qty?: number; weightCoin?: number | null; perUnits?: number; slots?: number | null; stack?: number; details?: Record<string, unknown> },
  lines: readonly InventoryLine[],
  mode: EncumbranceMode,
  /** `rules`: the campaign's encumbrance rules, handed to `cannotTake` as Move to hands them (they weigh a treasure only in armour mode, where no container has room). */
  /** `mayUse`: false for armour or a weapon that the class may not use: it is never put on by itself. */
  options: { character?: boolean; rules?: EncumbranceRules; mayUse?: boolean } = {},
): { places: AddPlace[]; first: AddPlace } {
  const character = options.character ?? true;
  // What is being added, as Move to's reader weighs and counts a thing (F1): the count chosen, its own weight.
  const thing: TakenThing = {
    id: '',
    name: '',
    category: item.category,
    qty: item.qty ?? 1,
    weightCoin: item.weightCoin ?? null,
    // A bundle's weight is for all of it (07): 6 torches that weigh 30 together weigh 30, not 180.
    perUnits: item.perUnits ?? 1,
    slots: item.slots ?? null,
    stack: item.stack ?? 1,
    containerLineId: null,
    equipped: false,
    details: item.details ?? {},
    // The modifiers it comes with weigh too (#2229).
    conditions: arrivingMarks(item.details ?? {}),
  };
  const plain = { containerLineId: null, equipped: false, pinned: false, full: false };
  const carried: AddPlace = { kind: 'carried', ...plain };
  const worn: AddPlace | null = character && isWornSlot(item.slot) ? { kind: 'worn', ...plain, equipped: true } : null;
  // How many of it: a bundle is one.
  const units = Math.ceil(thing.qty / Math.max(1, thing.perUnits ?? 1));
  const own = lines.filter((l) => l.approval === 'approved' && l.equipped);
  const held = own.filter((l) => wornText(l) === 'In hand').reduce((sum, l) => sum + handsOf(l), 0);
  const holdable = item.slot === 'shield' || (isWeapon(thing) && !isWornSlot(item.slot));
  const secondShield = item.slot === 'shield' && (units > 1 || own.some((l) => l.details.slot === 'shield'));
  const inHand: AddPlace | null = character && holdable && !secondShield && held + handsOf(thing) * units <= HANDS ? { kind: 'inHand', ...plain, equipped: true } : null;
  // One reader with Move to (F1, `cannotTake`): a container of the wrong kind is no place here; one the thing would
  // overfill, by count or by weight, is listed and full.
  const containers: AddPlace[] = lines
    .filter((l) => l.approval === 'approved' && containerBlock(l) !== null)
    .flatMap((l) => {
      const why = cannotTake(l, thing, lines, mode, options.rules);
      return why === 'kind' ? [] : [{ kind: 'container' as const, ...plain, containerLineId: l.id, full: why === 'full', line: l }];
    })
    .sort((a, b) => byName({ line: a.line, weight: 0 }, { line: b.line, weight: 0 }));
  const places = [...(character ? [{ kind: 'atHand' as const, ...plain, pinned: true }] : []), carried, ...(worn ? [worn] : []), ...(inHand ? [inHand] : []), ...containers];
  const madeFor = containers.find((p) => !p.full && p.line !== undefined && carrierLimit(p.line)?.holds != null);
  const mayUse = options.mayUse ?? true;
  const putOn = item.slot === 'armour' && units === 1 && !own.some((l) => l.details.slot === 'armour') ? worn : inHand;
  const bagged = character && thing.details.container === undefined && !(options.rules && isSeparate(thing, options.rules));
  const withRoom = bagged ? containers.find((p) => !p.full) : undefined;
  return { places, first: madeFor ?? (mayUse ? putOn : null) ?? withRoom ?? carried };
}

/** A pack on the packs sheet (85-G3): its id, its name and how many items in play it gives. */
export interface PackChoice {
  packId: string;
  name: string;
  count: number;
}

/**
 * The packs sheet's rows (85-G3; Add item and Equipment lists read it): each attached pack that has items in play, in
 * the table's pack order (the setting first, the homebrew last), with how many items it has.
 */
export function packChoices(items: readonly ResolvedEntry[], packs: readonly (AddItemPack & { name: string })[]): PackChoice[] {
  const rank = packRank(packs);
  const counts = new Map<string, number>();
  for (const e of entriesInPlay(items)) counts.set(e.packId, (counts.get(e.packId) ?? 0) + 1);
  return packs
    .filter((p) => (counts.get(p.packId) ?? 0) > 0)
    .sort((a, b) => (rank.get(a.packId) ?? 0) - (rank.get(b.packId) ?? 0))
    .map((p) => ({ packId: p.packId, name: p.name, count: counts.get(p.packId) ?? 0 }));
}

/**
 * What the packs button names (pt-31): "All packs" with every pack ticked (or no choice yet), one pack its own name,
 * else how many. The screen adds the ▾.
 */
export function packsWords(ticked: ReadonlySet<string> | null, choices: readonly PackChoice[]): string {
  if (ticked === null || choices.every((c) => ticked.has(c.packId))) return 'All packs';
  const shown = choices.filter((c) => ticked.has(c.packId));
  if (shown.length === 0) return 'No packs';
  return shown.length === 1 ? shown[0]!.name : `${shown.length} packs`;
}
