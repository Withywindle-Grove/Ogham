// What an encounter has to give (scene-build SB7; #1679): the treasure of its table's row, or what the people met carry,
// each with its key in the log. Invented things, coins, tables and people only.
import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import type { Denomination } from '../inventory/coinWords.ts';
import type { EncounterCard, MetCard } from './encounterPlay.ts';
import { encounterRowKey, encounterTreasure, type TreasureRead } from './encounterTreasure.ts';
import { goneUnits, heldOfKey, sendOf } from './findSend.ts';
import { leftOf } from './hoardUnits.ts';
import { readTable } from './tables.ts';
import { stacksLeft, stackWords } from './treasureHere.ts';

const COINS: Denomination[] = [{ key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons' }];
const ENCOUNTER = '0c8f6b1e-3a55-4c1e-9d0c-7f4a3c2b1a00';

const shallows = readTable('shallows', 'Shallow things', {
  die: 'd6',
  rows: [
    { oops: true },
    { min: 1, max: 3, result: 'Two tide crabs', statBlockId: 'tide-crab', treasure: [{ text: 'A pearl button', qty: 3 }, { text: '22 herons', coins: { heron: 22 } }, { text: 'A shell comb', magicItem: { name: 'Comb of the Tides', text: 'Calms one wave.' } }] },
    { min: 4, max: 6, result: 'Nothing stirs' },
  ],
})!;
const tables = new Map([[shallows.id, shallows]]);

const entries = [
  { packId: 'fen', kind: 'npc', packEntryId: 'reed-ferryman', name: 'Odo Reed', data: { holds: [{ itemId: 'iron-key' }, { text: 'A purse', coins: { heron: 12, zz: 7 } }, { itemId: 'lost-lamp' }] } },
  { packId: 'fen', kind: 'item', packEntryId: 'iron-key', name: 'Iron key', data: {}, entryId: 'lib-key' },
];
const read: TreasureRead = { coins: COINS, items: new Set(), bundles: new Map(), entries, order: ['fen'] };

const waiting = { id: ENCOUNTER, campaignId: 'c', expeditionId: 'e', checkResultId: 'a', watch: null, state: 'waiting' as const, createdAt: '2026-12-23T10:00:00Z', version: 1 };
const hit = (roll: string | null): EncounterCard => ({
  encounter: waiting,
  hit: { id: 'a', campaignId: 'c', expeditionId: 'e', checkKey: 'mode:a', name: 'Prowlers', source: 'mode', outcome: 'hit', atSeconds: 0, modifiers: [], note: null, tableId: 'shallows', roll, rowText: 'Two tide crabs', revealed: false, secret: true, version: 1 },
});
const met = (...npcs: string[]): MetCard => ({ encounter: { ...waiting, checkResultId: null, pieces: npcs.map((npcId) => ({ npcId })) }, hit: null, placeName: '2. The Sunken Mill' });

const sent = (rows: string[], units: { key: string; qty: number; of: number; coin?: string }[]): LogEvent => ({
  id: 'e1', seq: 1, type: 'find.give', level: 'simple', actorUserId: 'gm', targetTable: 'places', targetId: 'elsewhere', before: null, after: { rows, units }, fiat: false,
  reason: JSON.stringify({ find: { to: 'wren', placeId: 'elsewhere' } }), revertsEventId: null, requestId: 'r1', createdAt: '2026-12-23T10:00:00Z',
}) as unknown as LogEvent;

describe('what an encounter has to give (#1679)', () => {
  // Purpose: a row's treasure is read as a hoard's rows in the pack's order, and its key counts the table's row as the
  // pack writes it, rows the app cannot read included.
  it("reads the row's treasure, each with this encounter's own key", () => {
    const found = encounterTreasure(hit('1–3'), tables, read)!;
    const stacks = stacksLeft(found.rows, goneUnits([], [], ''), COINS, found.keyOf);
    expect(stacks.map((s) => stackWords(s))).toEqual(['3 a pearl button', '22 herons', 'a shell comb']);
    expect(found.rows.map(found.keyOf)).toEqual([`held:${ENCOUNTER}:1.0.thing.shallows`, `held:${ENCOUNTER}:1.1.coin.shallows`, `held:${ENCOUNTER}:1.2.thing.shallows`]);
    expect([...found.magic.keys()]).toEqual([`held:${ENCOUNTER}:1.2.thing.shallows`]);
    expect(found.magic.get(`held:${ENCOUNTER}:1.2.thing.shallows`)).toEqual({ does: 'Calms one wave.', rows: null, words: 'Calms one wave.' });
  });

  // Purpose (#2090): a magic thing that a person met carries has its rows for its sheet, with no words beside them where
  // the pack has none; a plain one has nothing.
  it('has the rows of a magic thing a person carries', () => {
    const magicItem = { name: 'Key of Nine Tides', properties: [{ id: 'turn', text: 'It turns in any lock at high water.' }] };
    const found = encounterTreasure(met('sluice-keeper'), tables, { ...read, entries: [...entries, { packId: 'fen', kind: 'npc', packEntryId: 'sluice-keeper', name: 'Tamsin', data: { holds: [{ itemId: 'iron-key', magicItem }] } }] })!;
    const sheet = found.magic.get('held:sluice-keeper:iron-key')!;
    expect(sheet.words).toBe('');
    expect(sheet.rows?.rows.map((r) => r.text)).toEqual(['Key of Nine Tides', 'It turns in any lock at high water.']);
    expect(encounterTreasure(met('reed-ferryman'), tables, read)!.magic.size).toBe(0);
  });

  // Purpose (#2073, #2090): things in words that a person met carries keep how many, what each is worth and their magic
  // here, as on the person's own sheet: with one alone the rest could not be given from the panel.
  it('keeps the count, the worth and the magic of things a person carries in words', () => {
    const holds = [{ text: 'A reed charm', qty: 3, value: { heron: 5 }, valueOf: 'each', magicItem: { name: 'Charm of the Ebb', text: 'Stills one ripple.' } }];
    const found = encounterTreasure(met('sluice-keeper'), tables, { ...read, entries: [{ packId: 'fen', kind: 'npc', packEntryId: 'sluice-keeper', name: 'Tamsin', data: { holds } }] })!;
    expect(found.rows).toMatchObject([{ kind: 'thing', text: 'A reed charm', qty: 3, worth: { heron: 5 }, valuedAs: 'each', magic: 'Charm of the Ebb' }]);
    expect(found.magic.get('held:sluice-keeper:holds-1')?.does).toBe('Stills one ripple.');
    expect(sendOf(found.rows, found.libraryIds, undefined, found.keyOf)).toEqual({ things: [{ name: 'A reed charm', qty: 3 }], coins: {}, rows: [{ key: 'held:sluice-keeper:holds-1', qty: 3, of: 3 }] });
  });

  // Purpose (#2113): each row says its own pack and that pack's version as it was read, a table's row and a person's thing
  // alike, and a send carries it with the row's key; a pack whose version isn't known says nothing, and the send neither.
  // A creature of another pack under the table's id is not the table.
  it('says where each row was read, and a send carries it', () => {
    const revs = new Map([['fen', 4], ['beasts', 9]]);
    const table = [{ packId: 'beasts', kind: 'statBlock', packEntryId: 'shallows', name: 'Shallows crab', data: {} }, ...entries, { packId: 'fen', kind: 'table', packEntryId: 'shallows', name: 'Shallows', data: {} }];
    const row = encounterTreasure(hit('1–3'), tables, { ...read, entries: table, revs })!;
    expect(sendOf(row.rows, new Map(), undefined, row.keyOf, row.fromOf).things[0]).toEqual({ name: 'A pearl button', qty: 3, from: { row: `held:${ENCOUNTER}:1.0.thing.shallows`, pack: 'fen', rev: 4 } });
    const held = encounterTreasure(met('reed-ferryman'), tables, { ...read, revs })!;
    expect(sendOf(held.rows, held.libraryIds, undefined, held.keyOf, held.fromOf).things[0]).toEqual({ libraryEntryId: 'lib-key', qty: 1, from: { row: 'held:reed-ferryman:iron-key', pack: 'fen', rev: 4 } });
    const unknown = encounterTreasure(met('reed-ferryman'), tables, { ...read, revs: new Map() })!;
    expect(sendOf(unknown.rows, unknown.libraryIds, undefined, unknown.keyOf, unknown.fromOf).things[0]).toEqual({ libraryEntryId: 'lib-key', qty: 1 });
  });

  // Purpose: a row with no treasure, no row picked and people who carry nothing give null, so nothing more is read.
  it('is null with nothing to give', () => {
    expect(encounterTreasure(hit('4–6'), tables, read)).toBeNull();
    expect(encounterTreasure(hit(null), tables, read)).toBeNull();
    expect(encounterTreasure(met('nobody'), tables, read)).toBeNull();
  });

  // Purpose: the people met give what they carry under their own held keys, once each; a thing no pack has is left out.
  it('reads what the people met carry, under their held keys', () => {
    const found = encounterTreasure(met('reed-ferryman', 'reed-ferryman'), tables, read)!;
    expect(found.rows.map(found.keyOf)).toEqual(['held:reed-ferryman:iron-key', 'held:reed-ferryman:holds-2']);
    expect(sendOf(found.rows, found.libraryIds, undefined, found.keyOf)).toEqual({
      things: [{ libraryEntryId: 'lib-key', qty: 1 }],
      coins: { heron: 12 },
      rows: [{ key: 'held:reed-ferryman:iron-key', qty: 1, of: 1 }, { key: 'held:reed-ferryman:holds-2', coin: 'heron', qty: 12, of: 12 }],
    });
  });

  // Purpose (#2285): the row of a thing they carry says the item's name, and its send the line's own words as the look; a
  // line with none sends none, never the item's name, which may be the GM's.
  it('sends the look of a thing the people met carry, and never its name as one', () => {
    const things = (line: object) => {
      const found = encounterTreasure(met('sluice-keeper'), tables, { ...read, entries: [...entries, { packId: 'fen', kind: 'npc', packEntryId: 'sluice-keeper', name: 'Tamsin', data: { holds: [{ itemId: 'iron-key', ...line }] } }] })!;
      return [found.rows.map((r) => r.text), sendOf(found.rows, found.libraryIds, undefined, found.keyOf).things];
    };
    expect(things({ text: 'A bent hook' })).toEqual([['Iron key'], [{ libraryEntryId: 'lib-key', look: 'A bent hook', qty: 1 }]]);
    expect(things({})).toEqual([['Iron key'], [{ libraryEntryId: 'lib-key', qty: 1 }]]);
  });

  // Purpose: what was given stays given, at whatever place it was given; the rest is still here.
  it('counts what went, at any place', () => {
    const found = encounterTreasure(hit('1–3'), tables, read)!;
    const buttons = `held:${ENCOUNTER}:1.0.thing.shallows`;
    const gone = goneUnits([sent([buttons], [{ key: buttons, qty: 2, of: 3 }])], [], 'here');
    expect(stacksLeft(found.rows, gone, COINS, found.keyOf).map((s) => s.left)).toEqual([1, 22, 1]);
    expect(sendOf(found.rows, new Map(), leftOf(gone), found.keyOf).things[0]).toEqual({ name: 'A pearl button', qty: 1 });
  });

  // Purpose: a key stays one the database takes (a held key of two pack ids), however long the table's id is.
  it('keeps a long table id within what the database takes', () => {
    const key = encounterRowKey(ENCOUNTER, 'a'.repeat(120), 12, 3, 'coin');
    expect(heldOfKey(key)?.personId).toBe(ENCOUNTER);
    expect(heldOfKey(key)?.itemId).toHaveLength(80);
  });
});
