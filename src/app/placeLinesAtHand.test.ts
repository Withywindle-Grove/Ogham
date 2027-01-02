// Spec scene-pack, piece B (#205; sf-6b, ⚑ 9 "Home Two's fix"; page 44, DT1, DT2): the detail row of a book entry, read
// from the campaign's entries (`bookReader`). Seam 1, pure functions. (Which row stood under which piece, and in which
// fold, went with the old place card, #1693: numbers 1 to 5.)
// Invented names only (the Wreck, the Ferryman, Mud crab, Old Harl, Lamp oil, Eel). In plain words:
//   5. Each row has a name, never a machine id: an entry the packs lack, of a kind with no row, or with no name but its
//      id, gives none.
//   6. A link in a fact (pw-5) opens the book entry it names, from the pack it names; one not there, or of a kind the
//      pop-up can't show, opens nothing, nor does an item sent as its face; for one read each entry is built once.
//   7. An item's row (fxl-7): its weapon's Damage and Range, through the reader its sheet uses, the first mode's where
//      the block has none (SB-6), then `description`, else `notes`; a range set out in bands is one figure, its bands'
//      far ends and its unit (FX1 ⚑ 1, ruled 2026-12-06).
//   8. An item's row says its bonus first (fx3-9; 77-G1): a bonus, a hidden bonus (cursed, or starting unidentified), none, "+999".
//   9. The card keeps the book's words whole, even those a piece says (bk-1, 2026-12-20; the card's rows since #1671).
//  10. An item's category reads by a rules set in force, never by one an option switches off (#2048).
import { describe, expect, it } from 'vitest';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { bookReader, itemRowParts, linkDetail, linkDetailsOf, type AtHandRead } from './placeLinesAtHand.ts';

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

// Frame DT1's place, "2. The Wreck": the Ferryman ×3, an Eel, and the Bronze ring in a hoard.
const wreck = { packId: PACK, entryId: 'the-wreck', data: { contents: [{ statBlockId: 'reed-ferryman', count: 3, appearance: 'Three men' }, { statBlockId: 'reed-eel', count: 1 }], treasure: [{ text: 'Bronze ring', hoard: 'Ring', itemId: 'reed-bronze-ring' }] } };

describe('10. an item’s category', () => {
  // Purpose: an item's pop-up words its category by a rules set in force; one an option switches off (marked by the setting
  // in play) gives it no word (#2048).
  it('takes no word for it from a rules set an option switches off', () => {
    const knife = entry('item', 'reed-knife', 'Reed knife', { category: 'edge' });
    const rules = entry('rulesSet', 'reed-rules', 'Reed rules', { itemCategories: [{ id: 'edge', name: 'Cutting things' }] });
    const words = (more: { optionOff?: string }) =>
      JSON.stringify(linkDetail({ kind: 'item', id: 'reed-knife', packId: '', label: 'knife' } as never, PACK, { ...read, entries: [knife, { ...rules, ...more }] })?.shown);
    expect(words({})).toContain('Cutting things');
    expect(words({ optionOff: 'reed-cuts=on' })).not.toContain('Cutting things');
  });
});

describe('5. a row has a name, never a machine id', () => {
  const { lineOf } = bookReader(read, PACK);

  // Purpose: a creature, a character (with the block they use, their own where they have one) and a thing each give a row
  // by name, with who they are or its rule, and no words of a row carry an id.
  it('builds each row from its entry, with no id in it', () => {
    const rows = ['statBlock/reed-ferryman', 'statBlock/reed-mud-crab', 'npc/reed-old-harl', 'item/reed-lamp-oil'].map((ref) => lineOf(ref)!);
    expect(rows.map((r) => [r.kind, r.name])).toEqual([['statBlock', 'Ferryman'], ['statBlock', 'Mud crab'], ['npc', 'Old Harl'], ['item', 'Lamp oil']]);
    expect([rows[2]!.detail!.kind, rows[2]!.detail!.uses?.name, rows[3]!.detail!.rule]).toEqual(['a ferryman', 'Ferryman', 'One flask fills a lantern once.']);
    expect(JSON.stringify(rows.map((r) => r.detail))).not.toMatch(/reed-/);
    const own = entry('statBlock', 'reed-old-harl-stats', 'Old Harl', { fields: { Level: '2' } });
    const ownHarl = { ...harl, data: { ...harl.data, statBlockId: 'reed-old-harl-stats' } };
    expect(bookReader({ ...read, entries: [ferryman, ownHarl, own] }, PACK).lineOf('npc/reed-old-harl')!.detail!.uses?.name).toBe('Old Harl');
  });

  // Purpose: an entry the packs lack, a kind with no row (a table), and an entry named only by its id give no row.
  it('gives no row for a missing entry, a kind with none, or a name that is only the id', () => {
    const table = entry('table', 'reed-rumours', 'Rumours');
    const nameless = entry('item', 'reed-thing', 'reed-thing');
    const reader = bookReader({ ...read, entries: [...read.entries, table, nameless] }, PACK);
    for (const ref of ['statBlock/reed-no-such-beast', 'table/reed-rumours', 'item/reed-thing']) expect(reader.lineOf(ref)).toBeNull();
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

  // The rules a link names (#2373): panels on a rules set, and of their own.
  const text = (words: string) => ({ entries: [{ text: { blocks: [{ p: words }] }, source: 'p. 40' }] });
  const own = (packId: string, id: string, title: string, words: string, more: Record<string, unknown> = {}) => ({ packId, kind: 'gmReferencePanel', packEntryId: id, name: title, data: { id, title, ...text(words) }, ...more });
  const onRules = { ...entry('rulesSet', 'reed-rules', 'Reed rules', { gmReference: [{ id: 'deep-dark', title: 'Deep dark', ...text('The rules set says so.') }] }) };
  const wordsOf = (detail: ReturnType<typeof linkDetail>) => JSON.stringify(detail?.page?.blocks);

  // Purpose (#2373): a link to a rule reads the panel of that id, a rules set's before one of its own, with its page.
  it('reads a rule from a rules set, or from a panel of its own', () => {
    const rules: AtHandRead = { packs: read.packs, entries: [own(PACK, 'deep-dark', 'Deep dark', 'The panel says so.'), onRules, own(PACK, 'thin-ice', 'Thin ice', 'It cracks.')] };
    const dark = linkDetail(mark('rule', 'deep-dark'), PACK, rules);
    expect([dark?.name, dark?.source, dark?.page?.off]).toEqual(['Deep dark', 'Reed, p. 40', false]);
    expect(wordsOf(dark)).toContain('The rules set says so.');
    expect(wordsOf(linkDetail(mark('rule', 'thin-ice'), PACK, rules))).toContain('It cracks.');
    expect(linkDetail(mark('rule', 'no-such-rule'), PACK, rules)).toBeNull();
  });

  // Purpose (#2373): two packs hold the id: the text's own pack gives it, and a link that names a pack, by the id its
  // file gives it or by its row, has that pack's.
  it('reads a rule two packs hold from the pack the link names', () => {
    const both: AtHandRead = { packs: [...read.packs, { packId: 'pack-fen', refId: 'fen-rules' }], entries: [own(PACK, 'deep-dark', 'Deep dark', 'Reed words.'), own('pack-fen', 'deep-dark', 'Deep dark', 'Fen words.')] };
    expect(wordsOf(linkDetail(mark('rule', 'deep-dark'), PACK, both))).toContain('Reed words.');
    expect(wordsOf(linkDetail(mark('rule', 'deep-dark', 'fen-rules'), PACK, both))).toContain('Fen words.');
    expect(wordsOf(linkDetail(mark('rule', 'deep-dark', 'pack-fen'), PACK, both))).toContain('Fen words.');
    expect(linkDetail(mark('rule', 'deep-dark', 'farshore'), PACK, both)).toBeNull();
  });

  // Purpose (#2373): a spell and a rule of one id and one name: the rule's link opens the rule, and the spell's is not
  // this pop-up's to open.
  it('tells a rule from a spell of the same name', () => {
    const twins: AtHandRead = { packs: read.packs, entries: [entry('spell', 'deep-dark', 'Deep dark', { description: 'The caster puts out a lamp.' }), own(PACK, 'deep-dark', 'Deep dark', 'No lamp has burned.')] };
    expect(wordsOf(linkDetail(mark('rule', 'deep-dark'), PACK, twins))).toContain('No lamp has burned.');
    expect(linkDetail(mark('spell', 'deep-dark'), PACK, twins)).toBeNull();
  });

  // Purpose (#2373): a rule an option switches off is marked so; one whose part the campaign does not use is not there.
  it('marks a rule that is off, and leaves out one the campaign does not have', () => {
    const marked = (more: Record<string, unknown>): AtHandRead => ({ packs: read.packs, entries: [own(PACK, 'deep-dark', 'Deep dark', 'No lamp has burned.', more)] });
    expect(linkDetail(mark('rule', 'deep-dark'), PACK, marked({ optionOff: 'dark=on', offLabel: 'Off: Dark' }))?.page?.off).toBe(true);
    expect(linkDetail(mark('rule', 'deep-dark'), PACK, marked({ optionOff: '$part:nights' }))).toBeNull();
  });

  // Purpose (hard rule 5, #2373): a rule the pack keeps for the GM, on a rules set or of its own, opens for the GM alone,
  // from a link inside another rule's words too; an open rule opens for both.
  it('opens a rule the pack keeps for the GM for the GM alone', () => {
    const kept = { ...entry('rulesSet', 'reed-rules', 'Reed rules', { gmReference: [{ id: 'deep-dark', title: 'Deep dark', gmOnly: true, ...text('It counts their steps.') }] }) };
    const secret = { ...own(PACK, 'thin-ice', 'Thin ice', 'It never cracks here.') };
    const entries = [kept, { ...secret, data: { ...secret.data, gmOnly: true } }, own(PACK, 'high-tide', 'High tide', 'The causeway floods.')];
    const named = (gm?: boolean) => {
      const details = linkDetailsOf({ packs: read.packs, entries, ...(gm === undefined ? {} : { gm }) });
      const inner = details(mark('rule', 'high-tide'), PACK)?.page?.links(mark('rule', 'deep-dark'), PACK);
      return [...['deep-dark', 'thin-ice', 'high-tide'].map((id) => details(mark('rule', id), PACK)), inner].map((d) => d?.name ?? null);
    };
    expect(named(true)).toEqual(['Deep dark', 'Thin ice', 'High tide', 'Deep dark']);
    expect(named(false)).toEqual([null, null, 'High tide', null]);
    expect(named()).toEqual([null, null, 'High tide', null]);
  });

  // Purpose (hard rule 5; review of #750): a player's read sends an unidentified item under its own id as its face, with
  // no name in its data (`private.item_face_data`); a link's words name what the face hides, so it opens nothing.
  it('opens nothing for an item the reader is sent as its face', () => {
    const face = { ...ring, name: 'Carved stick', data: { id: ring.packEntryId, category: 'wand', appearsAs: 'Carved stick' } };
    const masked: AtHandRead = { packs: read.packs, entries: [oil, face] };
    expect(linkDetail(mark('item', 'reed-bronze-ring'), PACK, masked)).toBeNull();
    expect(linkDetail(mark('item', 'reed-lamp-oil'), PACK, masked)?.name).toBe('Lamp oil');
    // Told whole, or read by the GM, it is itself again.
    expect(linkDetail(mark('item', 'reed-bronze-ring'), PACK, read)?.name).toBe('Bronze ring');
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

  // Purpose: at a place, an item that starts unidentified (its own `startsUnidentified`, or a minus bonus, a
  // curse) reads no bonus on its row; a plain magic one reads it.
  it("hides the row's bonus of an item that starts unidentified", () => {
    const figuresOf = (data: Record<string, unknown>) => {
      const ring = entry('item', 'reed-ring', 'Reed ring', data);
      return bookReader({ ...read, entries: [...read.entries, ring] }, PACK).lineOf('item/reed-ring')!.detail!.figures;
    };
    expect(figuresOf({ armour: { base: 1, magicBonus: 1 } })).toEqual([{ label: 'Bonus', value: '+1' }]);
    expect(figuresOf({ armour: { base: 1, magicBonus: 1 }, startsUnidentified: true })).toEqual([]);
    expect(figuresOf({ armour: { base: 1, magicBonus: -1 } })).toEqual([]);
  });

  // Purpose: an entry's row is built the same way from the pack's item.
  it("builds an item's row with its figures", () => {
    const fire = entry('item', 'reed-marsh-fire', 'Flask of marsh-fire', { weapon: { damage: '1d8' }, notes: 'Burns for two rounds.' });
    const { detail } = bookReader({ ...read, entries: [...read.entries, fire] }, PACK).lineOf('item/reed-marsh-fire')!;
    expect([detail!.figures, detail!.rule]).toEqual([[{ label: 'Damage', value: '1d8' }], 'Burns for two rounds.']);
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
  const { lineOf } = bookReader(millRead, MILL);
  const hpOf = (ref: string, own?: (number | null)[]) => {
    const detail = lineOf(ref, own)?.detail as { shown: { line: { label: string; value: string }[] } } | null | undefined;
    return detail?.shown.line.find((f) => f.label === 'Hit points')?.value ?? null;
  };

  // Purpose (#2165): on the Scene's card `entries` holds only the copy the stack puts first, so beside the GM's homebrew
  // copy of a creature the person who uses it still shows the named pack's own block; one of a pack not attached, none.
  it("gives a person's block from the named pack beside a homebrew copy of it", () => {
    const HOME = 'pack-home';
    const copy = at(HOME, 'statBlock', 'bog-lurker', 'Bog lurker of our own', { fields: { Level: '5' } });
    const read: AtHandRead = {
      packs: [{ packId: HOME, shortName: 'Homebrew', refId: null, statBlockLayout: null }, ...millRead.packs],
      entries: [copy, flask, sedge, stranger, ferry],
      ownEntries: [copy, lurker, flask, sedge, stranger, ferry],
    };
    const usesOf = (id: string) => (bookReader(read, null).lineOf(`npc/${id}`)?.detail as { uses?: { name: string } | null } | undefined)?.uses;
    expect(usesOf('mother-sedge')?.name).toBe('Bog lurker');
    expect(usesOf('the-stranger')).toBeNull();
  });

  // Purpose: the setting's creature gives its Detail row by its ref, with the line's own hit points in the block's place.
  it("gives a setting creature's row, with the line's own hit points", () => {
    expect(lineOf('statBlock/saltwick:bog-lurker')?.name).toBe('Bog lurker');
    expect(hpOf('statBlock/saltwick:bog-lurker', [9])).toBe('9');
  });

  // Purpose: hit points of 0 and of 999 read whole; several creatures with their own numbers read each, one with none by
  // the block's.
  it('reads hit points of 0 and 999, and each creature’s own', () => {
    expect(hpOf('statBlock/saltwick:bog-lurker', [0])).toBe('0');
    expect(hpOf('statBlock/saltwick:bog-lurker', [999])).toBe('999');
    expect(hpOf('statBlock/saltwick:bog-lurker', [0, null, 999])).toBe('0, 2d8 (9), 999');
  });

  // Purpose: with no `hp` of its own, the setting's block keeps its own hit points.
  it("keeps the block's own hit points where the line gives none", () => {
    expect(hpOf('statBlock/saltwick:bog-lurker')).toBe('2d8 (9)');
  });

  // Purpose: a same-pack creature's line with its own `hp` shows that number too.
  it("gives a same-pack creature's line its own hit points", () => {
    expect(hpOf('statBlock/mill-ferryman', [5])).toBe('5');
  });

  // Purpose: a person named from the setting shows her stat line, the setting's block, as an adventure's own person does.
  it("gives a person the setting's stat line", () => {
    expect(lineOf('npc/mother-sedge')?.detail?.uses?.name).toBe('Bog lurker');
  });

  // Purpose: a find named from the setting shows the setting's item line.
  it("gives a find the setting's item line", () => {
    expect(lineOf('item/saltwick:oil-flask')?.name).toBe('Flask of lamp oil');
  });

  // Purpose: an entry of a pack not attached shows no row, by itself and as a person's block (69-14 D).
  it('shows no row for an entry of a pack not attached', () => {
    expect(lineOf('statBlock/farshore:rag-nester')).toBeNull();
    expect(lineOf('item/farshore:rag-doll')).toBeNull();
    expect(lineOf('npc/the-stranger')?.detail?.uses).toBeNull();
  });
});

describe('9. the book keeps every word (bk-1; #1671)', () => {
  // The book as the keep sets out a person: her paragraph, a sub-heading, then a list of her lines.
  const harlBook = {
    blocks: [
      { lead: 'Figure', text: 'Old Harl, mending a net.' },
      { h: 'What she says' },
      { list: ['Wants: The eel dead.', 'Fears: The bar at low tide.'] },
      { h: 'Below' },
      { lead: 'Hull', text: 'Split open below the waterline.' },
      { source: 'p. 4' },
    ],
  };

  // Purpose: every block of the book's text is on the card, in its order, heading, list and source included: nothing is
  // dropped because a piece says it (bk-1, Francis 2026-12-20).
  it('keeps every block of the book in its order', () => {
    expect(bookRowsOf({ ...wreck.data, gm: { text: harlBook } }, read.entries).map((row) => row.block)).toEqual([
      { kind: 'lead', lead: 'Figure', text: 'Old Harl, mending a net.' },
      { kind: 'h', text: 'What she says' },
      { kind: 'list', items: ['Wants: The eel dead.', 'Fears: The bar at low tide.'], numbered: false },
      { kind: 'h', text: 'Below' },
      { kind: 'lead', lead: 'Hull', text: 'Split open below the waterline.' },
      { kind: 'source', text: 'p. 4' },
    ]);
  });
});
