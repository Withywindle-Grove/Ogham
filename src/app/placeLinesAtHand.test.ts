// Spec scene-pack, piece B (#205; sf-6b, ⚑ 9 "Home Two's fix"; page 44, DT1, DT2): what feeds the rule of piece A
// (`linesAtHand`) for one place's card, from the pieces' GM facts and the place's pack entry. Seam 1, pure functions.
// Invented names only (the Wreck, the Ferryman, Mud crab, Old Harl, Lamp oil, Eel). In plain words:
//   1. A piece names a creature, a character or a thing by its pack id; a creature keeps the piece's count.
//   2. A place the GM made by hand keeps its typed words ("asleep", "wolves ×3"): a word no pack knows is no row.
//   3. The place's own pack names more: its creatures, its treasure's things and the people whose place it is; those no
//      piece names stand in the fold, so no row is lost (DT1: Old Harl, whom no piece names).
//   4. A character who uses the Ferryman's block gets the short row; one with a block of their own keeps their own line.
//   5. Each row has a name, never a machine id; a thing the packs lack on a pack-made place says so.
//   6. A link in a fact (pw-5) opens the book entry it names, from the pack it names; one not there, or of a kind the
//      pop-up can't show, opens nothing; for one read each entry is built once.
//   7. An item's row (fxl-7): its weapon's Damage and Range, through the reader its sheet uses, the first mode's where
//      the block has none (SB-6), then `description`, else `notes`; a range set out in bands is one figure, its bands'
//      far ends and its unit (FX1 ⚑ 1, ruled 2026-12-06).
//   8. An item's row says its bonus first (fx3-9; 77-G1): a bonus, a hidden bonus (cursed, or starting unidentified), none, "+999".
//   9. The book fold (fx3-10; 77-H1; #1299): on a place with pieces it keeps the book's words no piece says and the rows
//      no piece names, folded to their names ("Eel, Old Harl"), else to the first words left; with neither, no fold; a
//      place with no pieces keeps the book's words. The rule's own cases are in bookFold.test.ts.
import { describe, expect, it } from 'vitest';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { bookFoldOf, foldNamesLine } from './bookFold.ts';
import { cardLinesAtHand, itemRowParts, linkDetail, linkDetailsOf, type AtHandRead } from './placeLinesAtHand.ts';

const PACK = 'pack-reed';
const entry = (kind: string, id: string, name: string, data: Record<string, unknown> = {}) => ({ packId: PACK, kind, packEntryId: id, name, data: { id, name, ...data } });
const ferryman = entry('statBlock', 'reed-ferryman', 'Ferryman', { fields: { Level: '1', Armour: '9' } });
const crab = entry('statBlock', 'reed-mud-crab', 'Mud crab', { fields: { Level: '1', Armour: '8' } });
const eel = entry('statBlock', 'reed-eel', 'Eel', { fields: { Level: '2' } });
const oil = entry('item', 'reed-lamp-oil', 'Lamp oil', { description: 'One flask fills a lantern once.' });
const ring = entry('item', 'reed-bronze-ring', 'Bronze ring', { description: 'A plain band.' });
const harl = entry('npc', 'reed-old-harl', 'Old Harl', { role: 'a ferryman', locationId: 'the-wreck', statBlockId: 'reed-ferryman' });
const elsewhere = entry('npc', 'reed-mother-sedge', 'Mother Sedge', { locationId: 'customs-shed', statBlockId: 'reed-ferryman' });
const read: AtHandRead = { packs: [{ packId: PACK, shortName: 'Reed', statBlockLayout: null }], entries: [ferryman, crab, eel, oil, ring, harl, elsewhere] };

let n = 0;
const piece = (kind: Piece['kind'], text: string, gm: Partial<Piece['gm']> = {}, shown = false): Piece => ({
  id: `piece-${++n}`,
  kind,
  text,
  shown,
  shownAt: null,
  gm: { value: '', trigger: '', statLine: '', ...gm },
  version: 1,
});
// Frame DT1's place, "2. The Wreck": the description, Sailcloth (the Ferryman ×3), Hold (Mud crab ×4), the crate (Lamp
// oil); the pack also lists an Eel no piece shows, the Bronze ring in a hoard, and Old Harl, who lives here.
const wreckPieces = [
  piece('description', 'A cog on her side on the bar.', {}, true),
  piece('person', 'Three men sleep under a sailcloth.', { statLine: 'reed-ferryman ×3 (asleep)' }),
  piece('person', 'Black water to the knee.', { statLine: 'reed-mud-crab ×4' }),
  piece('treasure', 'Eight flasks of lamp oil, dry.', { value: 'Item: reed-lamp-oil' }, true),
];
const wreck = { packId: PACK, entryId: 'the-wreck', data: { contents: [{ statBlockId: 'reed-ferryman', count: 3, appearance: 'Three men' }, { statBlockId: 'reed-eel', count: 1 }], treasure: [{ text: 'Bronze ring', hoard: 'Ring', itemId: 'reed-bronze-ring' }] } };

describe('1, 2. what a piece names', () => {
  // One piece's rows on a card, read through `cardLinesAtHand` as the screen reads them.
  const rowsOf = (gm: Partial<Piece['gm']>, place: typeof wreck | null) =>
    cardLinesAtHand([piece('person', 'Someone stands here.', gm)], place, read).pieces[0]!.map((r) => [r.form, r.form === 'missing' ? r.words : r.name, r.count]);

  // Purpose: a creature's piece names its stat block with the piece's count; a character and a thing are named alone.
  it('reads a creature with its count, a character and a thing', () => {
    expect(rowsOf({ statLine: 'reed-ferryman ×3 (asleep)' }, wreck)).toEqual([['full', 'Ferryman', '3']]);
    expect(rowsOf({ statLine: 'reed-ferryman ×1d4' }, wreck)).toEqual([['full', 'Ferryman', '1d4']]);
    expect(rowsOf({ statLine: 'NPC: reed-old-harl' }, wreck)).toEqual([['full', 'Old Harl', null]]);
    expect(rowsOf({ value: '40 gp, Item: reed-lamp-oil' }, wreck)).toEqual([['full', 'Lamp oil', null]]);
  });

  // Purpose: on a place made by hand, a typed word no pack knows ("asleep", "wolves ×3") is no row, so the card never
  // says "Not in your packs" over the GM's own words.
  it("leaves a hand-made place's typed words alone", () => {
    expect(rowsOf({ statLine: 'asleep' }, null)).toEqual([]);
    expect(rowsOf({ statLine: 'wolves ×3' }, null)).toEqual([]);
    expect(rowsOf({ statLine: 'NPC: someone' }, null)).toEqual([]);
  });
});

describe('3, 4. where each line stands on the Wreck', () => {
  const atHand = cardLinesAtHand(wreckPieces, wreck, read);

  // Purpose: each piece carries the line it names, in full, with its count; the description carries none.
  it('puts each named line on its piece', () => {
    expect(atHand.pieces.map((rows) => rows.map((r) => [r.form, r.form === 'missing' ? r.words : r.name, r.count]))).toEqual([
      [],
      [['full', 'Ferryman', '3']],
      [['full', 'Mud crab', '4']],
      [['full', 'Lamp oil', null]],
    ]);
  });

  // Purpose: the fold keeps what no piece names: the Eel, Old Harl (short: he uses the Ferryman's block, which already
  // stands on Sailcloth) and the hoard's Bronze ring; a person who lives elsewhere is not on this card.
  it('keeps the rest in the fold, Old Harl as the short row', () => {
    expect(atHand.fold.statLines.map((r) => [r.form, r.form === 'missing' ? r.words : r.name])).toEqual([
      ['full', 'Eel'],
      ['short', 'Old Harl'],
    ]);
    const harlRow = atHand.fold.statLines[1]!;
    expect(harlRow.form === 'short' && harlRow.words).toBe('Same stat line as the Ferryman.');
    expect(atHand.fold.items.map((r) => r.form !== 'missing' && r.name)).toEqual(['Bronze ring']);
  });

  // Purpose: Old Harl's row says who he is and carries the block he uses; a thing's row carries its rule.
  it('builds each detail from the pack entry', () => {
    const harlRow = atHand.fold.statLines[1]!;
    expect(harlRow.form !== 'missing' && harlRow.detail.kind).toBe('a ferryman');
    expect(harlRow.form !== 'missing' && harlRow.detail.uses?.name).toBe('Ferryman');
    const oilRow = atHand.pieces[3]![0]!;
    expect(oilRow.form !== 'missing' && oilRow.detail.rule).toBe('One flask fills a lantern once.');
  });

  // Purpose: a character with a block of their own keeps their own full line (DT1 C).
  it('keeps a character with a block of their own in full', () => {
    const own = entry('statBlock', 'reed-old-harl-stats', 'Old Harl', { fields: { Level: '2' } });
    const ownHarl = { ...harl, data: { ...harl.data, statBlockId: 'reed-old-harl-stats' } };
    const mine = cardLinesAtHand(wreckPieces, wreck, { ...read, entries: [ferryman, crab, eel, oil, ring, ownHarl, own] });
    expect(mine.fold.statLines.map((r) => [r.form, r.form === 'missing' ? r.words : r.name])).toEqual([
      ['full', 'Eel'],
      ['full', 'Old Harl'],
    ]);
  });

  // Purpose: the rows in equal the rows out, and no row carries a machine id.
  it('drops no row and shows no id', () => {
    const rows = [...atHand.pieces.flat(), ...atHand.fold.statLines, ...atHand.fold.items];
    expect(rows).toHaveLength(6);
    const words = rows.map((r) => (r.form === 'missing' ? r.words : `${r.name} ${r.form === 'short' ? r.words : ''} ${r.detail.kind ?? ''}`));
    expect(words.join(' ')).not.toMatch(/reed-/);
  });
});

describe("3b. a hoard's things (44-5 B: the Crate carries Lamp oil ×8)", () => {
  // Purpose: a hoard's piece, led by the hoard's name, carries its things' rows with their counts, so they don't fall
  // to the fold.
  it("puts a hoard's things on the hoard's piece, with their counts", () => {
    const crate = { ...piece('treasure', 'Eight flasks of lamp oil, dry.', {}), lead: 'Crate' };
    const place = { packId: PACK, entryId: 'the-wreck', data: { hoards: [{ name: 'Crate', text: 'Eight flasks of lamp oil, dry.' }], treasure: [{ text: 'Lamp oil', qty: 8, hoard: 'Crate', itemId: 'reed-lamp-oil' }] } };
    const atHand = cardLinesAtHand([crate], place, read);
    expect(atHand.pieces[0]!.map((r) => [r.form, r.form === 'missing' ? r.words : r.name, r.count])).toEqual([['full', 'Lamp oil', '8']]);
    expect(atHand.fold.items).toEqual([]);
  });
});

describe('5. the edges', () => {
  // Purpose: on a pack-made place, a creature the packs lack says so on its piece, never its id.
  it("says a missing creature isn't in your packs", () => {
    const lost = [piece('person', 'Something in the reeds.', { statLine: 'reed-no-such-beast ×2' })];
    const atHand = cardLinesAtHand(lost, { ...wreck, data: {} }, read);
    expect(atHand.pieces[0]).toEqual([{ form: 'missing', kind: 'statBlock', count: '2', words: 'Not in your packs: a creature' }]);
  });

  // Purpose: a place the GM made by hand (no pack) gives the fold nothing, and its typed words give no row.
  it('reads nothing more on a hand-made place', () => {
    const typed = [piece('person', 'Wolves at the treeline.', { statLine: 'wolves ×3' })];
    const atHand = cardLinesAtHand(typed, null, read);
    expect(atHand).toEqual({ pieces: [[]], fold: { statLines: [], items: [] } });
  });

  // Purpose: a place whose pieces name no line and whose pack names none has an empty fold and no quiet line.
  it('gives an empty fold when nothing is named', () => {
    const atHand = cardLinesAtHand([piece('description', 'Mud.')], { ...wreck, entryId: 'nowhere', data: {} }, read);
    expect(atHand).toEqual({ pieces: [[]], fold: { statLines: [], items: [] } });
  });
});

describe('6. the entry a link names (pw-5, the Link in text)', () => {
  const mark = (kind: string, id: string, packId = '') => ({ kind, packId, id, label: id });

  // Purpose: a link with no pack names an entry of the text's own pack: a creature, a character (with the block they
  // use) and a thing each give the detail the pop-up shows.
  it("reads a creature, a character and a thing from the text's own pack", () => {
    expect(linkDetail(mark('statBlock', 'reed-eel'), PACK, read)?.name).toBe('Eel');
    const old = linkDetail(mark('npc', 'reed-old-harl'), PACK, read);
    expect([old?.name, old?.kind, old?.uses?.name]).toEqual(['Old Harl', 'a ferryman', 'Ferryman']);
    expect(linkDetail(mark('item', 'reed-lamp-oil'), PACK, read)?.rule).toBe('One flask fills a lantern once.');
  });

  // Purpose (#905, arch2-7): a link, and a character's block, naming an entry by an id it had before (its `replaces`)
  // read the renamed entry.
  it('reads a renamed entry by its old id', () => {
    const eel2 = entry('statBlock', 'reed-eel-2', 'Eel', { fields: { Level: '2' }, replaces: ['reed-eel'] });
    const ferry2 = entry('statBlock', 'reed-ferry-hand', 'Ferryman', { fields: { Level: '1' }, replaces: ['reed-ferryman'] });
    const renamed: AtHandRead = { packs: read.packs, entries: [eel2, ferry2, harl] };
    expect(linkDetail(mark('statBlock', 'reed-eel'), PACK, renamed)?.name).toBe('Eel');
    expect(linkDetail(mark('npc', 'reed-old-harl'), PACK, renamed)?.uses?.name).toBe('Ferryman');
  });

  // Purpose: a link that names its pack is read there, and only there.
  it('reads a link that names its pack from that pack', () => {
    const other = { packId: 'pack-fen', kind: 'statBlock', packEntryId: 'fen-bog-lurker', name: 'Bog lurker', data: { id: 'fen-bog-lurker', name: 'Bog lurker' } };
    const both: AtHandRead = { packs: [...read.packs, { packId: 'pack-fen' }], entries: [...read.entries, other] };
    expect(linkDetail(mark('statBlock', 'fen-bog-lurker', 'pack-fen'), PACK, both)?.name).toBe('Bog lurker');
    expect(linkDetail(mark('statBlock', 'fen-bog-lurker'), PACK, both)).toBeNull();
  });

  // Purpose (07, Links): an unresolved link, a kind the pop-up can't show, or a text with no pack opens nothing.
  it('gives nothing for a link it cannot open', () => {
    expect(linkDetail(mark('statBlock', 'reed-no-such-beast'), PACK, read)).toBeNull();
    expect(linkDetail(mark('place', 'the-wreck'), PACK, read)).toBeNull();
    expect(linkDetail(mark('table', 'reed-rumours'), PACK, read)).toBeNull();
    expect(linkDetail(mark('statBlock', 'reed-eel'), null, read)).toBeNull();
  });

  // Purpose (review R2): for one read, each link's entry is built once and kept, so a re-render, a link's check and
  // its tap find the same entry without reading the campaign's entries again; the same name in another pack is its own.
  it('builds each entry once per read', () => {
    const details = linkDetailsOf(read);
    const first = details(mark('statBlock', 'reed-eel'), PACK);
    expect(first?.name).toBe('Eel');
    expect(details(mark('statBlock', 'reed-eel'), PACK)).toBe(first);
    expect(details(mark('statBlock', 'reed-eel'), null)).toBeNull();
    expect(details(mark('statBlock', 'reed-no-such-beast'), PACK)).toBeNull();
  });
});

describe("7. an item's row reads its figures, then its words (fxl-7, SB-6)", () => {
  const flask = { weapon: { damage: '1d8', range: '10 / 30 / 50 ft', qualities: ['Thrown'] }, description: 'Thrown and lit, it bursts where it lands.' };

  // Purpose: a weapon's Damage and Range come first, labelled as its sheet writes them; its qualities are not on the row.
  it("reads a weapon's Damage and Range, then its description", () => {
    expect(itemRowParts(flask)).toEqual({
      figures: [
        { label: 'Damage', value: '1d8' },
        { label: 'Range', value: '10 / 30 / 50 ft' },
      ],
      rule: 'Thrown and lit, it bursts where it lands.',
    });
  });

  // Purpose: the words come from `notes` where there is no `description`; `description` wins where both are written.
  it('reads notes where there is no description, and the description where both are', () => {
    expect(itemRowParts({ notes: 'Burns for two rounds.' }).rule).toBe('Burns for two rounds.');
    expect(itemRowParts({ description: 'A clay flask.', notes: 'Burns for two rounds.' }).rule).toBe('A clay flask.');
  });

  // Purpose: no weapon, the words alone; a weapon with no range, Damage alone; neither, nothing.
  it('reads the words alone, Damage alone, or nothing', () => {
    expect(itemRowParts({ description: 'A clay flask.' })).toEqual({ figures: [], rule: 'A clay flask.' });
    expect(itemRowParts({ weapon: { damage: '1d6' } }).figures).toEqual([{ label: 'Damage', value: '1d6' }]);
    expect(itemRowParts({ name: 'Rope' })).toEqual({ figures: [], rule: null });
  });

  // Purpose: a weapon whose figures sit in its modes shows its first mode's (SB-6), never a later mode's.
  it("reads a weapon's first mode where its block has no figures", () => {
    const spear = { weapon: { modes: { button: 'grip', list: [{ id: 'held', name: 'Held', damage: '1d6' }, { id: 'thrown', name: 'Thrown', damage: '1d4', range: '20 / 40 / 60 ft' }] } } };
    expect(itemRowParts(spear).figures).toEqual([{ label: 'Damage', value: '1d6' }]);
  });

  // Purpose: a range set out in bands (G-219) is one figure on the row, after Damage: each band's far end, then the
  // pack's unit word (FX1 ⚑ 1, "Bands as one figure"); where the first band starts and the outdoor unit are left out.
  it('reads a range set out in bands as one figure', () => {
    const bands = [
      { name: 'Short', upTo: 10, toHit: 1 },
      { name: 'Medium', upTo: 30, toHit: 0 },
      { name: 'Long', upTo: 50, toHit: -1 },
    ];
    const banded = { weapon: { damage: '1d8', range: { unit: 'feet', wildernessUnit: 'yards', from: 5, bands } } };
    expect(itemRowParts(banded).figures).toEqual([
      { label: 'Damage', value: '1d8' },
      { label: 'Range', value: '10 / 30 / 50 feet' },
    ]);
    // On the first mode where the block has none (SB-6).
    const spear = { weapon: { modes: { button: 'grip', list: [{ id: 'thrown', name: 'Thrown', damage: '1d4', range: { unit: 'feet', bands } }] } } };
    expect(itemRowParts(spear).figures).toEqual([
      { label: 'Damage', value: '1d4' },
      { label: 'Range', value: '10 / 30 / 50 feet' },
    ]);
  });

  // Purpose: bands the app can't trust (no unit, or bands that don't reach further each time) are no figure on the row.
  it('leaves out bands it cannot read', () => {
    const noUnit = { weapon: { damage: '1d8', range: { bands: [{ name: 'Short', upTo: 10, toHit: 1 }] } } };
    const backwards = { weapon: { damage: '1d8', range: { unit: 'feet', bands: [{ name: 'Short', upTo: 30, toHit: 1 }, { name: 'Long', upTo: 10, toHit: 0 }] } } };
    for (const weapon of [noUnit, backwards]) expect(itemRowParts(weapon).figures).toEqual([{ label: 'Damage', value: '1d8' }]);
  });

  // Purpose: on the place card, an item that starts unidentified (its own `startsUnidentified`, or a minus bonus, a
  // curse) reads no bonus on its row; a plain magic one reads it.
  it("hides the card row's bonus of an item that starts unidentified", () => {
    const figuresOf = (data: Record<string, unknown>) => {
      const ring = entry('item', 'reed-ring', 'Reed ring', data);
      const row = cardLinesAtHand([piece('treasure', 'A ring.', { value: 'Item: reed-ring' })], null, { ...read, entries: [...read.entries, ring] }).pieces[0]![0]!;
      return row.form === 'missing' ? null : row.detail.figures;
    };
    expect(figuresOf({ armour: { base: 1, magicBonus: 1 } })).toEqual([{ label: 'Bonus', value: '+1' }]);
    expect(figuresOf({ armour: { base: 1, magicBonus: 1 }, startsUnidentified: true })).toEqual([]);
    expect(figuresOf({ armour: { base: 1, magicBonus: -1 } })).toEqual([]);
  });

  // Purpose: the place card's row is built the same way from the pack's item.
  it("builds the card's item row with its figures", () => {
    const fire = entry('item', 'reed-marsh-fire', 'Flask of marsh-fire', { weapon: { damage: '1d8' }, notes: 'Burns for two rounds.' });
    const lines = cardLinesAtHand([piece('treasure', 'Six flasks.', { value: 'Item: reed-marsh-fire' })], null, { ...read, entries: [...read.entries, fire] });
    const row = lines.pieces[0]![0]!;
    expect(row.form !== 'missing' && [row.detail.figures, row.detail.rule]).toEqual([[{ label: 'Damage', value: '1d8' }], 'Burns for two rounds.']);
  });
});

describe("8. an item's row says its bonus first, by the sheet's own rule (fx3-9; 77-G1)", () => {
  const blade = (extra: Record<string, unknown> = {}, bonus: unknown = 1) => ({ weapon: { damage: '1d8', range: '10 / 30 / 50 ft', magicBonus: bonus }, ...extra });

  // Purpose: a magic weapon's row reads "Bonus +1" before Damage and Range, the word and figure its sheet uses.
  it('reads the bonus before Damage and Range', () => {
    expect(itemRowParts(blade()).figures).toEqual([
      { label: 'Bonus', value: '+1' },
      { label: 'Damage', value: '1d8' },
      { label: 'Range', value: '10 / 30 / 50 ft' },
    ]);
    // The sheet reads the same word and figure for the same item.
    expect(itemFields({ name: 'Reed cutter', data: blade() }).lines).toContainEqual({ label: 'Bonus', value: '+1' });
  });

  // Purpose: a cursed or unidentified item's bonus stays hidden on the row, as on its sheet until told.
  it('hides the bonus of a cursed or unidentified item', () => {
    expect(itemRowParts(blade({ cursed: true })).figures.map((f) => f.label)).toEqual(['Damage', 'Range']);
    expect(itemRowParts(blade(), undefined, true).figures.map((f) => f.label)).toEqual(['Damage', 'Range']);
    expect(itemFields({ name: 'Reed cutter', data: blade({ cursed: true }) }).lines.map((l) => l.label)).not.toContain('Bonus');
  });

  // Purpose: no bonus, a bonus of 0 or one that is not a whole number reads no Bonus figure.
  it('reads no bonus where there is none', () => {
    for (const bonus of [null, 0, 1.5, '+1']) expect(itemRowParts(blade({}, bonus)).figures.map((f) => f.label)).toEqual(['Damage', 'Range']);
  });

  // Purpose: "+999" reads whole, signed as the sheet signs it; an armour block's bonus reads alone.
  it("reads +999, and an armour block's bonus", () => {
    expect(itemRowParts(blade({}, 999)).figures[0]).toEqual({ label: 'Bonus', value: '+999' });
    expect(itemRowParts({ armour: { base: 14, magicBonus: 2 }, description: 'Reed mail.' })).toEqual({ figures: [{ label: 'Bonus', value: '+2' }], rule: 'Reed mail.' });
  });
});

// EB5 (#802; spec encounter-loop-b; 69-14 B and D): an entry of the setting named from a place (`statBlockRef`,
// `itemRef`, read through EB1's settingEntries.ts) reads as its same-pack twin; a contents line's own `hp` stands in the
// stat line's hit points; a ref to a pack not attached shows no row. Invented: the Sunken Mill, Saltwick, Bog lurker.
describe('9. an entry of the setting named from a place (EB5)', () => {
  const MILL = 'pack-mill';
  const ISLE = 'pack-isle';
  const at = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown> = {}) => ({ packId, kind, packEntryId: id, name, data: { id, name, ...data } });
  const lurker = at(ISLE, 'statBlock', 'bog-lurker', 'Bog lurker', { fields: { Level: '2' }, hp: '2d8', hpAverage: 9 });
  const flask = at(ISLE, 'item', 'oil-flask', 'Flask of lamp oil', { description: 'Burns for a watch.', weight: 1 });
  const sedge = at(MILL, 'npc', 'mother-sedge', 'Mother Sedge', { role: 'a ferrywoman', locationId: 'the-shed', statBlockRef: 'saltwick:bog-lurker' });
  const stranger = at(MILL, 'npc', 'the-stranger', 'The stranger', { locationId: 'the-shed', statBlockRef: 'farshore:rag-nester' });
  const ferry = at(MILL, 'statBlock', 'mill-ferryman', 'Ferryman', { fields: { Level: '1' }, hp: '1d8' });
  const millRead: AtHandRead = {
    packs: [
      { packId: MILL, shortName: 'Mill', refId: 'sunken-mill', statBlockLayout: null },
      { packId: ISLE, shortName: 'Saltwick', refId: 'saltwick', statBlockLayout: null },
    ],
    entries: [lurker, flask, sedge, stranger, ferry],
  };
  const shed = (contents: unknown[], treasure: unknown[] = []) => ({ packId: MILL, entryId: 'the-shed', data: { contents, treasure } });
  const hold = (statLine: string) => piece('person', 'Black water to the knee.', { statLine });
  const hpOf = (row: { form: string; detail?: unknown } | undefined) => {
    const detail = row && row.form !== 'missing' ? (row.detail as { shown: { line: { label: string; value: string }[] } }) : null;
    return detail?.shown.line.find((f) => f.label === 'Hit points')?.value ?? null;
  };

  // Purpose: a contents line that names the setting's creature carries its Detail row on its piece, with its count, and
  // the line's own hit points in the block's place.
  it("gives a setting creature's row on its piece, with the line's own hit points", () => {
    const place = shed([{ statBlockRef: 'saltwick:bog-lurker', count: 3, hp: 9, appearance: 'Black water to the knee.' }]);
    const rows = cardLinesAtHand([hold('a creature ×3')], place, millRead).pieces[0]!;
    expect(rows.map((r) => [r.form, r.form === 'missing' ? r.words : r.name, r.count])).toEqual([['full', 'Bog lurker', '3']]);
    expect(hpOf(rows[0])).toBe('9');
  });

  // Purpose: a contents line's hit points of 0 and of 999 read whole; two lines with their own numbers are two full rows.
  it('reads hit points of 0 and 999, each its own line', () => {
    const place = shed([
      { statBlockRef: 'saltwick:bog-lurker', count: 999, hp: 0 },
      { statBlockRef: 'saltwick:bog-lurker', hp: 999 },
    ]);
    const fold = cardLinesAtHand([], place, millRead).fold.statLines;
    expect(fold.filter((r) => r.kind === 'statBlock').map((r) => [r.form, hpOf(r)])).toEqual([
      ['full', '0'],
      ['full', '999'],
    ]);
  });

  // Purpose: with no `hp` of its own, the setting's block keeps its own hit points.
  it("keeps the block's own hit points where the line gives none", () => {
    const fold = cardLinesAtHand([], shed([{ statBlockRef: 'saltwick:bog-lurker' }]), millRead).fold.statLines;
    expect(hpOf(fold[0])).toBe('2d8 (9)');
  });

  // Purpose: a same-pack creature's line with its own `hp` shows that number too.
  it("gives a same-pack creature's line its own hit points", () => {
    const place = shed([{ statBlockId: 'mill-ferryman', count: 2, hp: 5, appearance: 'Black water to the knee.' }]);
    const rows = cardLinesAtHand([hold('mill-ferryman ×2')], place, millRead).pieces[0]!;
    expect(rows.map((r) => [r.form === 'missing' ? r.words : r.name, r.count, hpOf(r)])).toEqual([['Ferryman', '2', '5']]);
  });

  // Purpose: a person named from the setting shows her stat line, the setting's block, as an adventure's own person does.
  it("gives a person the setting's stat line", () => {
    const fold = cardLinesAtHand([], shed([]), millRead).fold.statLines;
    const her = fold.find((r) => r.form !== 'missing' && r.name === 'Mother Sedge');
    expect(her && her.form !== 'missing' ? her.detail.uses?.name : null).toBe('Bog lurker');
  });

  // Purpose: a find named from the setting shows the setting's item line on its piece, with its count.
  it("gives a find the setting's item line", () => {
    const place = shed([], [{ text: 'Eight flasks of lamp oil, dry.', itemRef: 'saltwick:oil-flask', qty: 8 }]);
    const rows = cardLinesAtHand([piece('treasure', 'Eight flasks of lamp oil, dry.')], place, millRead).pieces[0]!;
    expect(rows.map((r) => [r.form, r.form === 'missing' ? r.words : r.name, r.count])).toEqual([['full', 'Flask of lamp oil', '8']]);
  });

  // Purpose: an entry of a pack not attached shows no row, on its piece, in the fold and as a person's block (69-14 D).
  it('shows no row for an entry of a pack not attached', () => {
    const place = shed([{ statBlockRef: 'farshore:rag-nester', appearance: 'A nest of rags.' }], [{ text: 'A rag doll.', itemRef: 'farshore:rag-doll' }]);
    const atHand = cardLinesAtHand([piece('person', 'A nest of rags.', { statLine: 'a creature' }), piece('treasure', 'A rag doll.')], place, millRead);
    expect(atHand.pieces).toEqual([[], []]);
    expect(atHand.fold.items).toEqual([]);
    const them = atHand.fold.statLines.find((r) => r.form !== 'missing' && r.name === 'The stranger');
    expect(them && them.form !== 'missing' ? them.detail.uses : 'no row').toBeNull();
  });

  // Purpose: the setting's creature named by a contents line and by a person is one line: printed once, then the short row.
  it('prints the same setting block once', () => {
    const place = shed([{ statBlockRef: 'saltwick:bog-lurker', appearance: 'Black water to the knee.' }]);
    const atHand = cardLinesAtHand([hold('a creature')], place, millRead);
    expect(atHand.pieces[0]!.map((r) => r.form)).toEqual(['full']);
    expect(atHand.fold.statLines.find((r) => r.form !== 'missing' && r.name === 'Mother Sedge')?.form).toBe('short');
  });
});

describe('9. the book fold (fx3-10; page 77, 77-H1; #1299)', () => {
  const text = { blocks: [{ kind: 'p' as const, lead: '', text: 'A cog on her side on the bar.' }], firstLine: 'A cog on her side on the bar.' };
  const { fold } = cardLinesAtHand(wreckPieces, wreck, read);
  // The Wreck's pieces say the book's one paragraph (spaces and case aside).
  const said = [{ text: 'A cog on  her side on the BAR.' }, { lead: 'Hull', text: 'Split open below the waterline.' }];
  // The book as the keep sets out a person: her paragraph, a sub-heading, then a list of her lines.
  const harlBook = {
    blocks: [
      { kind: 'p' as const, lead: 'Figure', text: 'Old Harl, mending a net.' },
      { kind: 'h' as const, text: 'What she says' },
      { kind: 'list' as const, items: ['Wants: The eel dead.', 'Fears: The bar at low tide.'] },
      { kind: 'h' as const, text: 'Below' },
      { kind: 'p' as const, lead: 'Hull', text: 'Split open below the waterline.' },
      { kind: 'source' as const, text: 'p. 4' },
    ],
    firstLine: 'Old Harl, mending a net.',
  };

  // Purpose: on the Wreck, whose pieces say all the book's words, the fold keeps the Eel, Old Harl and the Bronze ring,
  // not the words, and folded it names them in the order drawn.
  it('keeps only the rows no piece names when the pieces say every word, folded to their names', () => {
    const book = bookFoldOf(said, text, fold);
    expect(book?.words).toBeNull();
    expect(book?.statLines.map((r) => r.form !== 'missing' && r.name)).toEqual(['Eel', 'Old Harl']);
    expect(book?.items.map((r) => r.form !== 'missing' && r.name)).toEqual(['Bronze ring']);
    expect(book?.folded).toBe('Eel, Old Harl, Bronze ring');
  });

  // Purpose: on a place with pieces, the book's lines no piece says stay in the fold (a person's "Wants" and "Fears",
  // #1299), with the sub-heading over them; a said paragraph, a heading over nothing kept, go; the source stays at the end.
  it('keeps the book lines no piece says, with their heading and the source', () => {
    const book = bookFoldOf([{ text: 'Old Harl, mending a net.' }, { lead: 'Hull', text: 'Split open below the waterline.' }], harlBook, fold);
    expect(book?.words?.blocks).toEqual([
      { kind: 'h', text: 'What she says' },
      { kind: 'list', items: ['Wants: The eel dead.', 'Fears: The bar at low tide.'] },
      { kind: 'source', text: 'p. 4' },
    ]);
    expect(book?.folded).toBe('Eel, Old Harl, Bronze ring');
  });

  // Purpose: a list keeps only its lines no piece says; a piece with the lead-in "Wants" says "Wants: …" as the book
  // writes it (the piece's lead-in and words joined by a colon).
  it('drops a list line a piece says', () => {
    const book = bookFoldOf([{ lead: 'Wants', text: 'The eel dead.' }], harlBook, null);
    const list = book?.words?.blocks.find((b) => b.kind === 'list');
    expect(list).toEqual({ kind: 'list', items: ['Fears: The bar at low tide.'] });
  });

  // Purpose: with book words left and no rows, the folded line is the first of the words left, not the book's first line.
  it('folds to the first words left when no row is left', () => {
    const book = bookFoldOf([{ text: 'Old Harl, mending a net.' }], harlBook, null);
    expect(book?.statLines).toEqual([]);
    expect(book?.folded).toBe('Wants: The eel dead.');
  });

  // Purpose: on a place with pieces that say every word and no row left for the fold, no fold is drawn.
  it('draws no fold when every word is said and no row is left', () => {
    expect(bookFoldOf(said, text, { statLines: [], items: [] })).toBeNull();
    expect(bookFoldOf(said, text, null)).toBeNull();
    expect(bookFoldOf(said, null, null)).toBeNull();
  });

  // Purpose: a place with no pieces keeps the book's words, folded to their first line, and any rows after them.
  it('keeps the book words on a place with no pieces', () => {
    expect(bookFoldOf([], text, null)).toEqual({ words: text, statLines: [], items: [], folded: 'A cog on her side on the bar.' });
    const book = bookFoldOf([], text, fold);
    expect(book?.words).toBe(text);
    expect(book?.folded).toBe('A cog on her side on the bar.');
    expect(book?.statLines).toHaveLength(2);
    expect(bookFoldOf([], null, { statLines: [], items: [] })).toBeNull();
  });

  // Purpose: a row the packs lack has no name to give, so the names line leaves it out and never shows an id.
  it('leaves a row with no name out of the names line', () => {
    const named = fold.statLines;
    expect(foldNamesLine([{ form: 'missing', kind: 'statBlock', count: '2', words: 'Not in your packs: a creature' }, ...named])).toBe('Eel, Old Harl');
    expect(foldNamesLine([])).toBe('');
  });
});
