// K16a, a hoard's rows from a Treasure piece (docs/plans/dec-6-the-whole-pack-tab.md, K16; pk-1, pf-6, pf-24, pf-24a,
// pk-11, pg-1; the Pack page's frame PK5). Invented coins (crowns, herons, bits), items and places only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import type { Denomination } from '../inventory/coinWords.ts';
import { sendOf } from './findSend.ts';
import { hoardRows, rowTreasure, thingWorth, treasureValueOf, type HoardRow, type ThingRow } from './hoard.ts';
import { thingPieceHoard, thingPieces, thingWords, type Hoard } from './hoard.ts';
import { composePackPlace } from './placeFromPack.ts';
import { setPlace, showPiece } from './placePlay.ts';
import { startExpedition } from './play.ts';

const COINS: Denomination[] = [
  { key: 'crown', label: 'crowns', unitName: 'crown', pluralName: 'crowns' },
  { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons' },
  { key: 'bit', label: 'bits' },
];
const ITEMS = new Set(['moon-opal', 'waxed-pouch']);

/** The stair's treasure: one hoard of four (two coin rows, a known thing, a one-off), and a cup on its own. */
const STAIR = {
  id: 'reed-stair',
  name: 'The Reed Stair',
  treasure: [
    { text: '40 herons in a sock', coins: { heron: 40 }, hoard: 'Under the stair' },
    { text: '200 hn.', coins: { heron: 200 }, coinsReadAs: { printed: 'hn.', note: 'The book prints hn. once and defines no such coin; read as herons.' }, hoard: 'Under the stair' },
    { text: 'Two moon opals', itemId: 'moon-opal', value: { heron: 30 }, hoard: 'Under the stair' },
    { text: 'A silver hook (5 hn.)', value: { heron: 5 }, hoard: 'Under the stair' },
    { text: 'A tin cup', value: { bit: 2 } },
  ],
};
const piece = (text: string) => ({ kind: 'treasure', text });
const kinds = (rows: readonly HoardRow[]) => rows.map((r) => [r.kind, r.text]);

describe("a hoard's rows from a Treasure piece (K16a)", () => {
  // Purpose: a hoard mixing things and coin gives, in the pack's order, a coin row for each entry with coins and a thing
  // row for each thing: a known item by its id, a one-off by its words; a thing's worth stays with it, for the GM.
  it('things and coin, mixed', () => {
    const hoard = hoardRows(piece('Two moon opals'), STAIR, COINS, ITEMS);
    expect(hoard.name).toBe('Under the stair');
    expect(kinds(hoard.rows)).toEqual([
      ['coin', '40 herons in a sock'],
      ['coin', '200 hn.'],
      ['thing', 'Two moon opals'],
      ['thing', 'A silver hook (5 hn.)'],
    ]);
    expect(hoard.rows[2]).toEqual({ kind: 'thing', entry: 2, text: 'Two moon opals', itemId: 'moon-opal', worth: { heron: 30 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null });
    expect(hoard.rows[3]).toEqual({ kind: 'thing', entry: 3, text: 'A silver hook (5 hn.)', itemId: null, worth: { heron: 5 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null });
  });

  // Purpose: two coin entries in one hoard give two coin rows (pf-6: coin is a row like any other), each with its
  // amounts by denomination in the setting's coin names, and what is sent on is its own coins.
  it('two coin entries in one hoard give two coin rows', () => {
    const coin = hoardRows(piece('40 herons in a sock'), STAIR, COINS, ITEMS).rows.filter((r) => r.kind === 'coin');
    expect(coin).toHaveLength(2);
    expect(coin[0]).toEqual({ kind: 'coin', entry: 0, text: '40 herons in a sock', amounts: [{ key: 'heron', amount: 40, words: '40 herons' }], coins: { heron: 40 }, readAs: null, notCoins: [] });
  });

  // Purpose: an odd coin word is read as the pack says (pf-24a): the row keeps the book's words as printed, carries the
  // pack's note saying how they were read, and sends on the coins the pack stored them under.
  it('a coin word the setting does not define: read as the pack says, the words kept, the note carried', () => {
    const row = hoardRows(piece('200 hn.'), STAIR, COINS, ITEMS).rows[1]!;
    expect(row).toEqual({
      kind: 'coin',
      entry: 1,
      text: '200 hn.',
      amounts: [{ key: 'heron', amount: 200, words: '200 herons' }],
      coins: { heron: 200 },
      readAs: { printed: 'hn.', note: 'The book prints hn. once and defines no such coin; read as herons.' },
      notCoins: [],
    });
  });

  // Purpose: a coins key that is not one of the setting's coins is never guessed nor dropped silently: the row is built
  // from the coins it knows, in the setting's order, and the unknown key comes back as not a coin of this setting.
  it("a coins key the setting doesn't have is reported back, the rest still read", () => {
    const place = { treasure: [{ text: 'A purse of mixed coin', coins: { bit: 7, crown: 2, zz: 9 } }] };
    const row = hoardRows(piece('A purse of mixed coin'), place, COINS, ITEMS).rows[0]!;
    expect(row).toMatchObject({ kind: 'coin', amounts: [{ key: 'crown', amount: 2, words: '2 crowns' }, { key: 'bit', amount: 7, words: '7 bits' }], coins: { crown: 2, bit: 7 }, notCoins: ['zz'] });
  });

  // Purpose: one entry carrying coin and a thing's worth gives a thing row (the worth, the GM's) and a coin row (the cash).
  it('a mixed entry gives a thing row and a coin row', () => {
    const place = { treasure: [{ text: 'A reed chest and the herons in it', itemId: 'waxed-pouch', coins: { heron: 12 }, value: { crown: 1 } }] };
    expect(hoardRows(piece('A reed chest and the herons in it'), place, COINS, ITEMS).rows).toEqual([
      { kind: 'thing', entry: 0, text: 'A reed chest and the herons in it', itemId: 'waxed-pouch', worth: { crown: 1 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null },
      { kind: 'coin', entry: 0, text: 'A reed chest and the herons in it', amounts: [{ key: 'heron', amount: 12, words: '12 herons' }], coins: { heron: 12 }, readAs: null, notCoins: [] },
    ]);
  });

  // Purpose: a hoard with no coin gives thing rows only; `value` alone is never coin to hand out (pf-24), and an item
  // id this setting doesn't have is a one-off by its words, the id kept so it isn't lost silently.
  it('a hoard with no coin', () => {
    const place = { treasure: [{ text: 'A tin cup', value: { bit: 2 }, hoard: 'Shelf' }, { text: 'A lantern of eel-glass', itemId: 'eel-lantern', hoard: 'Shelf' }] };
    expect(hoardRows(piece('A tin cup'), place, COINS, ITEMS).rows).toEqual([
      { kind: 'thing', entry: 0, text: 'A tin cup', itemId: null, worth: { bit: 2 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null },
      { kind: 'thing', entry: 1, text: 'A lantern of eel-glass', itemId: null, worth: null, valuedAs: 'lot', qty: 1, magic: null, noticed: null, unknownItemId: 'eel-lantern' },
    ]);
  });

  // Purpose: a treasure entry with no hoard is a hoard of one: the tapped entry alone.
  it('a treasure with no hoard is a hoard of its own', () => {
    const hoard = hoardRows(piece('A tin cup'), STAIR, COINS, ITEMS);
    expect(hoard).toEqual({ name: null, words: null, rows: [{ kind: 'thing', entry: 4, text: 'A tin cup', itemId: null, worth: { bit: 2 }, valuedAs: 'lot', qty: 1, magic: null, noticed: null }] });
  });

  // Purpose: a piece with no treasure behind it (another kind, words the place's treasure doesn't have, or a place with
  // none) gives no rows, never an error.
  it('a piece with no treasure', () => {
    expect(hoardRows({ kind: 'exit', text: 'Two moon opals' }, STAIR, COINS, ITEMS)).toEqual({ name: null, words: null, rows: [] });
    expect(hoardRows(piece('A heron feather'), STAIR, COINS, ITEMS)).toEqual({ name: null, words: null, rows: [] });
    expect(hoardRows(piece('A tin cup'), { name: 'Empty loft' }, COINS, ITEMS)).toEqual({ name: null, words: null, rows: [] });
  });

  // Purpose: the Treasure piece is found again by the words it was made from: a long entry split into parts is found
  // from any of its parts, and an entry's link marks read as their words.
  it('finds the entry from a piece made of part of its words, or of its link words', () => {
    const long = `A drowned ledger, ${'its pages swollen with marsh water and reed ink, '.repeat(100)}still legible.`;
    const parts = composePackPlace({ id: 'x', name: 'Ledger room', data: { treasure: [{ text: long, coins: { bit: 3 } }] } } as never);
    if (!parts.ok) throw new Error(parts.message);
    const second = parts.parts.pieces.filter((p) => p.kind === 'treasure')[1]!.body;
    expect(hoardRows(piece(second), { treasure: [{ text: long, coins: { bit: 3 } }] }, COINS, ITEMS).rows).toHaveLength(1);
    const linked = { treasure: [{ text: 'A key to [[location:reed-stair|the stair]]', itemId: 'waxed-pouch' }] };
    expect(hoardRows(piece('A key to the stair'), linked, COINS, ITEMS).rows).toHaveLength(1);
  });

  // Purpose: messy data never throws: odd amounts (a fraction, a negative, words) are left out and reported, a long name
  // is kept whole, and nothing in the pack's entry is changed.
  it('messy data never throws and changes nothing', () => {
    const name = 'A very long-named and much-patched satchel of the eel-wardens of the lower reed marches, waterlogged';
    const place = { treasure: [{ text: name, coins: { heron: 2.5, crown: -1, bit: 'many', zz: 1 }, coinsReadAs: 'odd' }, { text: 7 }, null, 'loose'] };
    const before = JSON.stringify(place);
    const row = hoardRows(piece(name), place as never, COINS, ITEMS).rows[0]!;
    expect(row).toEqual({ kind: 'coin', entry: 0, text: name, amounts: [], coins: {}, readAs: null, notCoins: ['heron', 'crown', 'bit', 'zz'] });
    expect(JSON.stringify(place)).toBe(before);
  });
});

describe("a Treasure piece's value stays the GM's (pg-1, \"Value stays yours\")", () => {
  // Purpose: a place made from the pack keeps each treasure's value as the GM's; a player reads no place piece, and the
  // shown treasure reaches them as its words alone, through the stand-in database's player read of What we know
  // (known_places_campaign), once the party has gone on: a treasure's piece has no eye where they are (#2019).
  it('nothing the players read carries the value', async () => {
    const world = createFakeDb();
    const registry = createAppRegistry();
    const gmId = world.addPerson('priya@lantern.example', 'Priya');
    const samId = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Sunken Tithe', gmId);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: samId });
    world.addMember(campaign, samId, 'player', wren);
    const gm: CurrentUser = { id: gmId, roles: { [campaign]: 'gm' } };
    world.signInAs(gmId);
    const started = await runCommand(registry, world.db, gm, startExpedition, { campaignId: campaign, mode: 'dungeon', place: 'The Reed Stair' });
    if (!started.ok) throw new Error(started.message);
    const visit = world.tables.group_places.find((g) => g.campaign_id === campaign && !g.undone)!;
    // The pieces as a pack's place makes them: the opals' value and item the GM's.
    const made = composePackPlace({ id: 'reed-stair', name: 'The Reed Stair', data: STAIR } as never);
    if (!made.ok) throw new Error(made.message);
    const opals = made.parts.pieces.find((p) => p.kind === 'treasure' && p.body === 'Two moon opals')!;
    expect(opals.gm_value).toContain('30 heron');
    world.tables.place_pieces.push({ id: 'piece-opals', campaign_id: campaign, place_id: visit.place_id, kind: 'treasure', body: opals.body, position: 1, gm_value: opals.gm_value, gm_trigger: '', gm_stat_line: '', undone: false, version: 1 });
    const shown = await runCommand(registry, world.db, gm, showPiece, { campaignId: campaign, row: { id: String(visit.id) }, piece: { id: 'piece-opals' } });
    if (!shown.ok) throw new Error(shown.message);
    const gone = await runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 1, name: 'The Reed Landing' });
    if (!gone.ok) throw new Error(gone.message);

    world.signInAs(samId);
    const secret = /30 heron|moon-opal/;
    expect((await world.db.from('place_pieces').select('*')).data ?? []).toEqual([]);
    const seen = (await world.db.rpc('known_places_campaign', { campaign })).data as { body: string }[];
    expect(seen.map((s) => s.body)).toContain('Two moon opals');
    expect(JSON.stringify(seen)).not.toMatch(secret);
  });
});

// #308 (F7, F8; G-231, G-232; docs/specs/supplement-format.md, the pack reader's treasure and valueOf bullets): a table
// row's treasure is read in the hoard's shape, its hidden part (the magic item's truth, the worth) kept for the GM; a
// treasure entry's worth is the lot's unless it says "each".
describe("a table row's treasure, in the hoard's shape (F7, F8)", () => {
  /** An invented encounter row: a Bog lurker with a curved green dagger whose maker only the GM knows. */
  const LURKER_ROW = {
    min: 1,
    max: 2,
    result: 'A Bog lurker, gnawing a curved green dagger',
    // Typed loosely, as a pack's JSON is: `valueOf` is also every object's own method, which the reader must not read.
    treasure: [
      {
        text: 'A curved green dagger',
        value: { heron: 12 },
        magicItem: { name: 'Fang of the Reedwife', text: 'Forged by the Reedwife of the lower fen; it never rusts in water.', noticed: 'The blade is green and wet to the touch.' },
      },
      { text: 'Eel-bone pins', qty: 4, value: { bit: 3 }, valueOf: 'each' },
      { text: '9 herons', coins: { heron: 9 } },
    ] as Record<string, unknown>[],
  };

  // Purpose: a row's treasure gives the same rows as a place's hoard: a thing with its worth and its magic item's real
  // name and what the senses tell, a counted thing, and coin.
  it("reads a row's treasure as a hoard's rows, the magic item's truth kept", () => {
    const rows = rowTreasure(LURKER_ROW, COINS, ITEMS);
    expect(kinds(rows)).toEqual([
      ['thing', 'A curved green dagger'],
      ['thing', 'Eel-bone pins'],
      ['coin', '9 herons'],
    ]);
    expect(rows[0]).toMatchObject({ kind: 'thing', entry: 0, worth: { heron: 12 }, qty: 1, magic: 'Fang of the Reedwife', noticed: 'The blade is green and wet to the touch.' });
    expect(rows[1]).toMatchObject({ kind: 'thing', entry: 1, worth: { bit: 3 }, qty: 4, magic: null });
    expect(rows[2]).toMatchObject({ kind: 'coin', coins: { heron: 9 } });
  });

  // Purpose: a row with no treasure, or treasure that isn't a list, gives no rows and never throws.
  it('gives nothing for a row without treasure, or with treasure that is not a list', () => {
    expect(rowTreasure({ min: 1, max: 1, result: 'Nothing stirs' }, COINS, ITEMS)).toEqual([]);
    expect(rowTreasure({ treasure: 'a dagger' }, COINS, ITEMS)).toEqual([]);
    expect(rowTreasure(null, COINS, ITEMS)).toEqual([]);
  });

  // Purpose: a treasure entry's worth is the lot's by default; "each" says it is each one's; anything else reads as the
  // lot (the checker notes it).
  it('reads valueOf as each or lot, the lot by default', () => {
    expect(treasureValueOf(LURKER_ROW.treasure[0])).toBe('lot');
    expect(treasureValueOf(LURKER_ROW.treasure[1])).toBe('each');
    expect(treasureValueOf({ text: 'Pins', valueOf: 'lot' })).toBe('lot');
    expect(treasureValueOf({ text: 'Pins', valueOf: 'per piece' })).toBe('lot');
    expect(treasureValueOf({ text: 'Pins', valueOf: ' each ' })).toBe('lot');
    expect(treasureValueOf(null)).toBe('lot');
  });
});

// #342 (spec A's review, R8; sitting C, 2026-12-01; docs/specs/supplement-import.md): a thing made from a treasure entry
// keeps the entry's valueOf beside its worth, the GM's, so a lot of twelve is worth the lot's value, not twelve times it.
describe('a thing made from a lot keeps the lot\'s worth (#342)', () => {
  const FEN = {
    id: 'heron-roost',
    name: 'The Heron Roost',
    treasure: [
      { text: 'Twelve heron feathers', qty: 12, value: { heron: 12 }, valueOf: 'lot' },
      { text: 'Eel-bone pins', qty: 4, value: { bit: 3 }, valueOf: 'each' },
      { text: 'A reed flute', qty: 2, value: { heron: 5 } },
      { text: 'A bare stone' },
    ] as Record<string, unknown>[],
  };
  const things = (rows: readonly HoardRow[]) => rows.filter((r): r is ThingRow => r.kind === 'thing');

  // Purpose: a thing made from a treasure entry carries the entry's valueOf (each or lot, the lot by default), at a
  // place's hoard and in a table row's treasure alike.
  it('carries valueOf onto the thing, the lot by default', () => {
    const rows = things(rowTreasure(FEN, COINS, ITEMS));
    expect(rows.map((r) => r.valuedAs)).toEqual(['lot', 'each', 'lot', 'lot']);
    expect(things(hoardRows(piece('Twelve heron feathers'), FEN, COINS, ITEMS).rows)[0]!.valuedAs).toBe('lot');
    expect(things(hoardRows(piece('Eel-bone pins'), FEN, COINS, ITEMS).rows)[0]!.valuedAs).toBe('each');
  });

  // Purpose: an invented lot "Twelve heron feathers", value 12, valueOf "lot", is worth 12 in all, not 144; a thing worth
  // so much each is worth that times how many; a thing with no worth is worth nothing known (null).
  it("reads a thing's whole worth by its valueOf", () => {
    const [feathers, pins, flutes, stone] = things(rowTreasure(FEN, COINS, ITEMS));
    expect(thingWorth(feathers!)).toEqual({ heron: 12 });
    expect(thingWorth(pins!)).toEqual({ bit: 12 });
    expect(thingWorth(flutes!)).toEqual({ heron: 5 });
    expect(thingWorth(stone!)).toBeNull();
  });

  // Purpose: what a send hands to a player carries neither the worth nor its valueOf (hard rule 5: worth is the GM's).
  it('sends no valueOf and no worth to a player', () => {
    const send = sendOf(rowTreasure(FEN, COINS, ITEMS), new Map());
    expect(JSON.stringify(send)).not.toMatch(/valueOf|worth|lot|each/);
  });
});

describe("a hoard keeps the pack's printed order (A-F5, #376)", () => {
  /** An adventure whose hoard and table row list three things in the book's order: no sort by words, id or qty gives it. */
  const MILL = {
    format: 'tabletop-pack',
    formatVersion: 3,
    meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' },
    locations: [
      {
        id: 'sm-wheel-room',
        name: 'The wheel room',
        key: '3',
        treasure: [
          { text: 'Two moon opals', itemId: 'moon-opal', qty: 2, hoard: 'Under the wheel' },
          { text: 'An amber bead', hoard: 'Under the wheel' },
          { text: 'Wax candles', qty: 3, hoard: 'Under the wheel' },
        ],
      },
    ],
    tables: [{ id: 'sm-wheel-finds', name: 'Wheel finds', die: 'd6', rows: [{ min: 1, max: 6, result: 'Something glints', treasure: [{ text: 'Wax candles', qty: 3 }, { text: 'Two moon opals', itemId: 'moon-opal', qty: 2 }, { text: 'An amber bead' }] }] }],
  };

  // Purpose: a hoard of three things, read from a pack file by the app's own reader, keeps the pack's order through to
  // the hoard's rows, at a place and on a table's row (no `order` field: the list is in the printed order, 07 §2).
  it('keeps the order from the pack file to the rows', () => {
    const read = readPackFile('sunken-mill.pack.json', JSON.stringify(MILL));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const place = read.pack.entries.find((e) => e.kind === 'location')!.data as Record<string, unknown>;
    expect(kinds(hoardRows(piece('An amber bead'), place, COINS, ITEMS).rows)).toEqual([
      ['thing', 'Two moon opals'],
      ['thing', 'An amber bead'],
      ['thing', 'Wax candles'],
    ]);
    const table = read.pack.entries.find((e) => e.kind === 'table')!.data as { rows: unknown[] };
    expect(kinds(rowTreasure(table.rows[0], COINS, ITEMS))).toEqual([
      ['thing', 'Wax candles'],
      ['thing', 'Two moon opals'],
      ['thing', 'An amber bead'],
    ]);
  });
});

// KG-6 (spec keep-pack-gaps, P-7; 07 items, `bundle`: "A `qty` counts bundles"): a hoard hands out what the pack counts.
// A thing row's `qty` of a bundled item sends `qty × bundle` single pieces; its `units` sends that many (and wins over
// `qty`); the row's words stay the pack's. Invented items only (reed arrows ten to a bundle, a coil of rope).
describe('a hoard hands out whole bundles (KG-6, P-7)', () => {
  /** The setting's items and their bundles: reed arrows come ten to a bundle, rope one to a bundle. */
  const ITEMS_HERE = new Set(['reed-arrow', 'rope']);
  const BUNDLES = new Map([['reed-arrow', 10], ['rope', 1]]);
  /** `hoardRows` with the setting's bundles (KG-6's fifth argument). */
  const rowsWith = hoardRows as (p: { kind: string; text: string; lead?: string | null }, place: Record<string, unknown>, coins: readonly Denomination[], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>) => Hoard;
  /** What a hoard of these entries sends, its first entry's piece tapped. */
  const sendFrom = (entries: Record<string, unknown>[]) => sendOf(rowsWith(piece(String(entries[0]!.text)), { treasure: entries }, COINS, ITEMS_HERE, BUNDLES).rows, new Map());

  // Purpose: one bundle of ten arrows (a `qty` of 1, the item's `bundle` 10) sends ten arrows; two bundles send twenty.
  it('one bundle of ten sends ten', () => {
    expect(sendFrom([{ text: 'A quiver of reed arrows', itemId: 'reed-arrow', qty: 1 }]).things).toEqual([{ name: 'A quiver of reed arrows', qty: 10 }]);
    expect(sendFrom([{ text: 'Two quivers of reed arrows', itemId: 'reed-arrow', qty: 2 }]).things).toEqual([{ name: 'Two quivers of reed arrows', qty: 20 }]);
    expect(sendFrom([{ text: 'A quiver of reed arrows', itemId: 'reed-arrow' }]).things).toEqual([{ name: 'A quiver of reed arrows', qty: 10 }]);
  });

  // Purpose: a row's `units` counts single pieces, so `units: 3` sends three arrows, not three bundles.
  it('units: 3 sends three', () => {
    expect(sendFrom([{ text: 'Three reed arrows', itemId: 'reed-arrow', units: 3 }]).things).toEqual([{ name: 'Three reed arrows', qty: 3 }]);
  });

  // Purpose: an item with a bundle of 1, or a one-off the setting doesn't have, sends its `qty`, as before. (Passes
  // before the fix too; marked to fail only so this commit's new tests are all `.fails`: the fix's commit holds it.)
  it('a bundle of 1 sends qty', () => {
    expect(sendFrom([{ text: 'Coils of rope', itemId: 'rope', qty: 4 }]).things).toEqual([{ name: 'Coils of rope', qty: 4 }]);
    expect(sendFrom([{ text: 'Wax candles', qty: 3 }]).things).toEqual([{ name: 'Wax candles', qty: 3 }]);
    expect(sendFrom([{ text: 'A quiver of reed arrows', itemId: 'reed-arrow' }]).things).toEqual([{ name: 'A quiver of reed arrows', qty: 10 }]);
  });

  // Purpose (messy data): a `qty` of 0 is read as 1 (the checker's note says so), so it sends one bundle; a row with
  // both `units` and `qty` sends its `units` (units wins); a coin key the setting doesn't list ("7 zz") sends no coin and
  // leaves the bundle's count alone.
  it('reads messy rows: a qty of 0, units beside qty, a coin the setting lacks', () => {
    expect(sendFrom([{ text: 'A quiver of reed arrows', itemId: 'reed-arrow', qty: 0 }]).things).toEqual([{ name: 'A quiver of reed arrows', qty: 10 }]);
    expect(sendFrom([{ text: 'Some reed arrows', itemId: 'reed-arrow', qty: 2, units: 3 }]).things).toEqual([{ name: 'Some reed arrows', qty: 3 }]);
    const mixed = sendFrom([
      { text: 'A quiver of reed arrows', itemId: 'reed-arrow', hoard: 'Quiver' },
      { text: '7 zz', coins: { zz: 7 }, hoard: 'Quiver' },
    ]);
    expect(mixed.things).toEqual([{ name: 'A quiver of reed arrows', qty: 10 }]);
    expect(mixed.coins).toEqual({});
  });

  // Purpose: the row's words stay the pack's ("A quiver of reed arrows", no "×10"), and a bundled row reads as a count,
  // never as one thing; a single arrow by `units: 1`, and one coil of rope, are one thing.
  it("keeps the pack's words and reads a bundled row as a count", () => {
    const quiver = rowsWith(piece('A quiver of reed arrows'), { treasure: [{ text: 'A quiver of reed arrows', itemId: 'reed-arrow' }] }, COINS, ITEMS_HERE, BUNDLES);
    expect(thingWords(quiver.rows[0] as ThingRow)).toBe('A quiver of reed arrows');
    expect(thingPieces(quiver.rows[0] as ThingRow)).toBe(10);
    const one = rowsWith(piece('A reed arrow'), { treasure: [{ text: 'A reed arrow', itemId: 'reed-arrow', units: 1 }] }, COINS, ITEMS_HERE, BUNDLES);
    expect(thingPieces(one.rows[0] as ThingRow)).toBe(1);
    const rope = rowsWith(piece('A coil of rope'), { treasure: [{ text: 'A coil of rope', itemId: 'rope' }] }, COINS, ITEMS_HERE, BUNDLES);
    expect(thingPieces(rope.rows[0] as ThingRow)).toBe(1);
  });

  // Purpose: a piece that names the thing (FX3-11) and a table row's treasure (F7) count bundles the same way.
  it("counts bundles on a thing's piece and a table row's treasure", () => {
    const pieceHoard = thingPieceHoard as (p: Parameters<typeof thingPieceHoard>[0], place: Record<string, unknown>, coins: readonly Denomination[], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>) => Hoard;
    const rowWith = rowTreasure as (row: unknown, coins: readonly Denomination[], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>) => HoardRow[];
    const place = { treasure: [{ text: 'A quiver of reed arrows', itemId: 'reed-arrow', magicItem: { name: 'Quiver of the Heron', text: 'Its arrows fly true.' } }] };
    const named = pieceHoard({ kind: 'other', lead: 'Quiver of the Heron' }, place, COINS, ITEMS_HERE, BUNDLES);
    expect(sendOf(named.rows, new Map()).things).toEqual([{ name: 'A quiver of reed arrows', qty: 10 }]);
    const table = rowWith({ treasure: [{ text: 'Two quivers', itemId: 'reed-arrow', qty: 2 }] }, COINS, ITEMS_HERE, BUNDLES);
    expect(sendOf(table, new Map()).things).toEqual([{ name: 'Two quivers', qty: 20 }]);
  });
});
