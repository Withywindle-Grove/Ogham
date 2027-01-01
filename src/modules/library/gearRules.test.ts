// Equipment rules and Equipment lists, read (spec pack-tab-lists-and-rules, The readers; B1; ticket LR-3, #1024). A pack
// file in, what the two sheets set out. Invented packs only (hard rule 2): no real book's words, names or numbers.
import { describe, expect, it } from 'vitest';
import { adventuringChapter, equipmentChapter, equipmentLists, readRulesFor, RULES_FOR } from './gearRules.ts';
import { isRuleFor } from './rulesFor.ts';
import { readOptions } from './options.ts';
import { readPackJson } from './packFile.ts';
import type { RuleSource } from './ruleGroups.ts';
import type { PackEntry } from './packFile.ts';
import type { ReferencePackInput } from './gmReference.ts';

/** A pack file as the screens' source: its options, parts, groups and own entries. */
function source(packId: string, file: Record<string, unknown>, kind: RuleSource['kind'] = 'setting'): RuleSource {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, ...file }));
  if (!read.ok) throw new Error(read.message);
  const { parts, groups, entries, meta } = read.pack;
  return {
    packId, name: meta.name, shortName: meta.name, kind, rules: readOptions(entries), choices: {},
    // An add-on names the setting it needs (meta.requires), which the library keeps beside the pack.
    supplement: { parts: parts ?? [], ...(groups ? { groups } : {}), entries, writtenFor: '', ...((file.meta as { requires?: string[] }).requires ? { requires: ['fen'] } : {}) },
  };
}
const text = (words: string) => ({ blocks: [{ p: words }] });

/** "Fen Rules": an Equipment chapter, an Adventuring chapter whose loads and treasure entries are gear's rules. */
const FEN = {
  meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' },
  groups: [{ id: 'equipment', name: 'Equipment', rulesFor: 'gear' }, { id: 'adventuring', name: 'Adventuring' }, { id: 'fights', name: 'Fights' }],
  parts: [
    { id: 'gear-part', name: 'Gear and coin', kind: 'rules', group: 'equipment' },
    { id: 'roads', name: 'On the road', kind: 'rules', group: 'adventuring' },
    { id: 'blows', name: 'Blows', kind: 'rules', group: 'fights' },
  ],
  options: [{ id: 'heavy-packs', name: 'Heavy packs', part: 'gear-part', notes: 'Packs weigh double in the wet.', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
  gmReference: [
    { id: 'buying', title: 'Equipment', part: 'gear-part', entries: [{ heading: 'Buying gear', text: text('Start with the coin you rolled.'), source: 'p. 40' }, { heading: 'Weight', text: 'Weight is in coins.' }] },
    {
      id: 'roads-text', title: 'Adventuring', part: 'roads',
      entries: [
        { heading: 'Marching', text: 'Walk in file on causeways.' },
        { heading: 'Loads', text: text('A heavy pack slows the walker.'), rulesFor: 'gear' },
        { heading: "Treasure's weight", text: 'A coin weighs one.', rulesFor: 'gear' },
      ],
    },
    { id: 'blows-text', title: 'Fighting', part: 'blows', entries: [{ heading: 'Striking', text: 'Roll to hit.' }] },
  ],
};

/** "Mire Zine": an add-on whose one panel is gear's rules, and one panel that is the GM's. */
const ZINE = {
  meta: { id: 'zine', name: 'Mire Zine', kind: 'setting', requires: ['fen'] },
  parts: [{ id: 'zine-gear', name: 'More gear', kind: 'rules' }],
  gmReference: [
    { id: 'slots', title: 'Item-based loads', part: 'zine-gear', rulesFor: 'gear', entries: [{ heading: 'Counting', text: 'Each thing is one.' }] },
    { id: 'secret-stock', title: 'Hidden stock', part: 'zine-gear', gmOnly: true, rulesFor: 'gear', entries: [{ heading: 'Smugglers', text: 'They sell at night.' }] },
  ],
};

describe('the gear mark', () => {
  // Purpose: "gear" (B1), "adventuring" (PF7, #1563) and "character" (PLT6, #1829) are the values the mark knows, and
  // only "gear" is gear's rules; anything else is named in a note and read as no mark.
  it('reads "gear", "adventuring" and "character" and notes any other value', () => {
    expect(RULES_FOR).toEqual(['gear', 'adventuring', 'character']);
    expect(readRulesFor('gear')).toEqual({ value: 'gear', note: null });
    expect(readRulesFor('adventuring')).toEqual({ value: 'adventuring', note: null });
    expect(readRulesFor('character')).toEqual({ value: 'character', note: null });
    expect(isRuleFor({ rulesFor: 'adventuring' }, 'gear')).toBe(false);
    expect(isRuleFor({ rulesFor: 'character' }, 'gear')).toBe(false);
    expect(isRuleFor({ rulesFor: 'adventuring' }, 'adventuring')).toBe(true);
    expect(readRulesFor(undefined)).toEqual({ value: null, note: null });
    expect(readRulesFor('magic').value).toBeNull();
    expect(readRulesFor('magic').note).toBe('rulesFor "magic" isn\'t a mark the app knows; the marks are "gear", "adventuring" and "character". It is read as no mark.');
    expect(readRulesFor(true).note).toBe('rulesFor true isn\'t a mark the app knows; the marks are "gear", "adventuring" and "character". It is read as no mark.');
  });

  // Purpose: a chapter's and a part's mark survive the pack reader, so a stored pack still knows its gear's rules.
  it('is kept on groups and parts, and an unknown value is a reader note', () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, ...FEN, parts: [...FEN.parts, { id: 'odd', name: 'Odd', kind: 'rules', rulesFor: 'magic' }] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.groups!.find((g) => g.id === 'equipment')!.rulesFor).toBe('gear');
    expect(read.pack.groups!.find((g) => g.id === 'adventuring')!.rulesFor).toBeUndefined();
    expect(read.pack.parts!.find((p) => p.id === 'odd')!.rulesFor).toBeUndefined();
    expect(read.pack.warnings.join('\n')).toContain('parts: "Odd": rulesFor "magic" isn\'t a mark the app knows');
  });
});

describe('the equipment chapter', () => {
  const fen = source('fen', FEN);
  const zine = source('zine', ZINE);

  // Purpose: the setting's marked rules come first in the chapter tree's order, then each other pack's under its own
  // name; the headings are the contents, and a marked entry of an unmarked panel stands as its own heading.
  it("gives the setting's marked rules, then other packs' under their names", () => {
    const packs = equipmentChapter([zine, fen]);
    expect(packs.map((p) => [p.name, p.setting, p.sections.map((s) => s.title)])).toEqual([
      ['Fen Rules', true, ['Equipment', 'Heavy packs', 'Loads', "Treasure's weight"]],
      ['Mire Zine', false, ['Item-based loads', 'Hidden stock']],
    ]);
  });

  // Purpose: the words are the pack's, read by readRuleText: blocks stay blocks, plain words stay words, the page with them.
  it('keeps each rule word for word', () => {
    const [setting] = equipmentChapter([fen]);
    const [equipment, heavy, loads] = setting!.sections;
    expect(equipment!.entries).toEqual([
      { key: 'buying:0', heading: 'Buying gear', text: { blocks: [{ kind: 'p', text: 'Start with the coin you rolled.' }] }, source: 'p. 40' },
      { key: 'buying:1', heading: 'Weight', text: 'Weight is in coins.', source: '' },
    ]);
    expect(heavy!.entries).toEqual([{ key: 'option:heavy-packs', heading: null, text: 'Packs weigh double in the wet.', source: '' }]);
    expect(loads!.entries).toEqual([{ key: 'roads-text:1', heading: null, text: { blocks: [{ kind: 'p', text: 'A heavy pack slows the walker.' }] }, source: '' }]);
  });

  // Purpose: a part marked on its own, in a chapter that is not, brings its panels and the optional rules that change it.
  it('reads a marked part in an unmarked chapter', () => {
    const file = {
      ...FEN,
      groups: [{ id: 'equipment', name: 'Equipment' }, { id: 'adventuring', name: 'Adventuring' }, { id: 'fights', name: 'Fights' }],
      parts: [{ ...FEN.parts[0], rulesFor: 'gear' }, FEN.parts[1], FEN.parts[2]],
      gmReference: [FEN.gmReference[0], FEN.gmReference[2]],
    };
    const [setting] = equipmentChapter([source('fen', file)]);
    expect(setting!.sections.map((s) => s.title)).toEqual(['Equipment', 'Heavy packs']);
  });

  // Purpose: a rules set an option switches off gives none of its panels (#1971); the pack's other rules stay.
  it('leaves out the panels of a rules set an option switches off', () => {
    const entriesOf = (off: boolean) => () => [
      { kind: 'rulesSet', packEntryId: 'fen-core', name: 'Fen core', data: { gmReference: FEN.gmReference }, ...(off ? { optionOff: 'heavy-packs=on' } : {}) },
    ];
    const titles = (off: boolean) => equipmentChapter([fen], entriesOf(off)).flatMap((p) => p.sections.map((s) => s.title));
    expect(titles(false)).toEqual(['Equipment', 'Heavy packs', 'Loads', "Treasure's weight"]);
    expect(titles(true)).toEqual(['Heavy packs']);
  });

  // Purpose: a GM-only panel says so, so a screen can keep it from a player (hard rule 5 holds in the database too).
  it("marks a GM's panel", () => {
    const [, other] = equipmentChapter([fen, zine]);
    expect(other!.sections.map((s) => [s.title, s.gmOnly])).toEqual([['Item-based loads', false], ['Hidden stock', true]]);
  });

  // Purpose: a panel with an odd mark ("yes", 1), which the database keeps from players (read fail-closed), says
  // "Only you" to the GM too, as a whole panel and as one heading of it (review finding 10 of PR 1053).
  it("marks a panel with an odd mark as the GM's", () => {
    const odd = (gmOnly: unknown) => ({
      ...ZINE,
      gmReference: [{ id: 'odd', title: 'Odd stock', part: 'zine-gear', gmOnly, rulesFor: 'gear', entries: [{ heading: 'Tolls', text: 'Paid in eels.' }] }],
    });
    for (const mark of ['yes', 1]) {
      const [, other] = equipmentChapter([fen, source('zine', odd(mark))]);
      expect(other!.sections.map((s) => [s.title, s.gmOnly])).toEqual([['Odd stock', true]]);
    }
    const heading = {
      ...ZINE,
      parts: [{ id: 'zine-gear', name: 'More gear', kind: 'toolkit' }],
      gmReference: [{ id: 'odd', title: 'Odd stock', part: 'other', gmOnly: 'yes', entries: [{ heading: 'Tolls', text: 'Paid in eels.', rulesFor: 'gear' }] }],
    };
    const [, alone] = equipmentChapter([fen, source('zine', heading)]);
    expect(alone!.sections.map((s) => [s.title, s.gmOnly])).toEqual([['Tolls', true]]);
  });

  // Purpose (delta review of PR 1053, findings 1 and 3): a top-level panel whose mark is a list is open to players, its
  // listed fields hidden. With a provenance the import adds `provenance` to the list (so it never reaches a player), and
  // the GM sees no "Only you" on it; nor on an open panel whose provenance the import listed. A list that names
  // `entries` keeps all the panel's words from players, so the GM sees "Only you" there (second delta review, nit 4).
  it('reads a top-level panel with a provenance as open, and one whose list names its entries as closed', () => {
    const listed = {
      ...ZINE,
      gmReference: [
        { id: 'credited', title: 'Credited stock', part: 'zine-gear', rulesFor: 'gear', provenance: 'Drawn by a friend', entries: [{ heading: 'Nets', text: 'Woven at dusk.' }] },
        { id: 'listed', title: 'Listed stock', part: 'zine-gear', gmOnly: ['entries'], rulesFor: 'gear', provenance: 'Drawn by a friend', entries: [{ heading: 'Traps', text: 'Set at dawn.' }] },
      ],
    };
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, ...listed }));
    if (!read.ok) throw new Error(read.message);
    const marks = read.pack.entries.filter((e: PackEntry) => e.kind === 'gmReferencePanel').map((e: PackEntry) => e.data.gmOnly);
    expect(marks).toEqual([['provenance'], ['entries', 'provenance']]);
    const [, other] = equipmentChapter([fen, source('zine', listed)]);
    expect(other!.sections.map((s) => [s.title, s.gmOnly])).toEqual([['Credited stock', false], ['Listed stock', true]]);
  });

  // Purpose (B1): until a pack is marked, the sheet shows its chapter named "Equipment" and its encumbrance rule.
  it('falls back to the Equipment chapter and the encumbrance rule in an unmarked pack', () => {
    const unmarked = {
      meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' },
      groups: [{ id: 'equipment', name: 'Equipment' }, { id: 'adventuring', name: 'Adventuring' }],
      parts: [{ id: 'gear-part', name: 'Gear and coin', kind: 'rules', group: 'equipment' }, { id: 'roads', name: 'On the road', kind: 'rules', group: 'adventuring' }],
      options: [{ id: 'loads', name: 'Carrying', ruleKey: 'encumbrance', part: 'roads', notes: 'Count your load in coins.', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
      gmReference: [
        { id: 'buying', title: 'Gear', part: 'gear-part', entries: [{ heading: 'Buying gear', text: 'Buy from the lists.' }] },
        { id: 'roads-text', title: 'Adventuring', part: 'roads', entries: [{ heading: 'Marching', text: 'Walk in file.' }, { heading: 'Encumbrance', text: 'Heavy packs slow you.' }] },
      ],
    };
    const [setting] = equipmentChapter([source('fen', unmarked)]);
    expect(setting!.sections.map((s) => s.title)).toEqual(['Gear', 'Carrying', 'Encumbrance']);
  });

  // Purpose: a toolkit part the GM switched off adds nothing, and a pack with no gear's rules is left out.
  it('leaves out what is switched off and packs with nothing', () => {
    const kit = {
      meta: { id: 'kit', name: 'Kit Pack', kind: 'setting', requires: ['fen'] },
      parts: [{ id: 'kit-part', name: 'Kit', kind: 'toolkit', rulesFor: 'gear' }],
      gmReference: [{ id: 'kit-text', title: 'Kit rules', part: 'kit-part', entries: [{ heading: 'Kits', text: 'A kit is ten things.' }] }],
    };
    const off = source('kit', kit);
    // An add-on's toolkit part starts off (sp-3), and nothing here switches it on.
    expect(equipmentChapter([fen, off]).map((p) => p.name)).toEqual(['Fen Rules']);
    const blank = source('blank', { meta: { id: 'blank', name: 'Blank', kind: 'setting', requires: ['fen'] }, parts: [{ id: 'p', name: 'Songs', kind: 'rules' }], gmReference: [{ id: 'songs', title: 'Songs', part: 'p', entries: [{ heading: 'Humming', text: 'Hum to keep warm.' }] }] });
    expect(equipmentChapter([fen, blank]).map((p) => p.name)).toEqual(['Fen Rules']);
  });

  // Purpose: a pack without parts has no chapter tree; its marked panels still count, from its own entries.
  it('reads a pack without parts from its panels', () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'home', name: 'Homebrew', kind: 'homebrew' }, gmReference: [{ id: 'h', title: 'Our gear', rulesFor: 'gear', entries: [{ heading: 'Lanterns', text: 'Lanterns smoke.' }] }] }));
    if (!read.ok) throw new Error(read.message);
    const home: RuleSource = { packId: 'home', name: 'Homebrew', shortName: 'Homebrew', kind: 'homebrew', rules: [], choices: {} };
    const packs = equipmentChapter([fen, home], (id) => (id === 'home' ? read.pack.entries : (fen.supplement?.entries ?? [])));
    expect(packs.map((p) => [p.name, p.sections.map((s) => s.title)])).toEqual([['Fen Rules', ['Equipment', 'Heavy packs', 'Loads', "Treasure's weight"]], ['Homebrew', ['Our gear']]]);
  });
});

describe('the adventuring chapter (PF7; #1742)', () => {
  const marked = { ...FEN, groups: [FEN.groups[0], { id: 'adventuring', name: 'Adventuring', rulesFor: 'adventuring' }, FEN.groups[2]] };

  // Purpose (97-G69): a marked chapter brings its parts' words whole and in the pack's order, a line that is also gear's
  // rules in its place; a section knows its chapter's name; the gear and the fights stay out.
  it('gives the marked chapter whole, under its chapter', () => {
    const [setting] = adventuringChapter([source('fen', marked)]);
    expect(setting!.sections.map((s) => [s.title, s.chapter, s.entries.map((e) => e.heading)])).toEqual([['Adventuring', 'Adventuring', ['Marching', 'Loads', "Treasure's weight"]]]);
  });

  // Purpose: several packs mark parts: the setting's come first, then each other pack's; a section takes its part's name
  // where the pack has no chapters, and the GM's says so.
  it("puts the setting's first, and marks a GM's panel", () => {
    const add = {
      ...ZINE,
      parts: [{ id: 'zine-road', name: 'Mire roads', kind: 'rules', rulesFor: 'adventuring' }],
      gmReference: [
        { id: 'boats', title: 'Punting', part: 'zine-road', entries: [{ heading: 'Poles', text: 'One pole a boat.' }] },
        { id: 'sinks', title: 'Sinkholes', part: 'zine-road', gmOnly: true, entries: [{ heading: 'Signs', text: 'Still water.' }] },
      ],
    };
    const packs = adventuringChapter([source('zine', add), source('fen', marked)]);
    expect(packs.map((p) => p.name)).toEqual(['Fen Rules', 'Mire Zine']);
    expect(packs[1]!.sections.map((s) => [s.title, s.chapter, s.gmOnly])).toEqual([['Punting', 'Mire roads', false], ['Sinkholes', 'Mire roads', true]]);
  });

  // Purpose (#1943, #1679): the parts of a pack's pursuit stand last, left out of a player's reader and not marked as the
  // GM's secret, with no mark needed: each part's words with its table's id trimmed; an id that is no word is left out,
  // and so is a part with no words.
  it("reads a pursuit's parts last, each with its table, left out for players", () => {
    const parts = [
      { heading: 'On open water', text: 'Row for it.', tableId: 'fen-boat-chance' },
      { heading: 'Over the ice', text: 'Mind the cracks.', tableId: ' fen-boat-chance ' },
      { heading: 'Underground', text: 'Put out the lamp.', tableId: 4 },
      { text: 'Run.', tableId: '' },
      { heading: 'In fog', tableId: 'fen-fog-chance' },
    ];
    const pack = source('fen', { ...marked, rulesSets: [{ id: 'fen-rules', name: 'Fen rules', pursuit: { note: 'Whoever is faster gets away.', parts, source: 'p. 12' } }] });
    const [setting] = adventuringChapter([pack]);
    const pursuit = setting!.sections.at(-1)!;
    expect([pursuit.title, pursuit.gmOnly, pursuit.leftOut]).toEqual(['Pursuit', false, true]);
    expect(pursuit.entries.map((e) => [e.heading, e.text, e.tableId, e.source])).toEqual([
      ['On open water', 'Row for it.', 'fen-boat-chance', 'p. 12'],
      ['Over the ice', 'Mind the cracks.', 'fen-boat-chance', 'p. 12'],
      ['Underground', 'Put out the lamp.', undefined, 'p. 12'],
      [null, 'Run.', undefined, 'p. 12'],
    ]);
    expect(equipmentChapter([pack])[0]!.sections.map((s) => s.title)).not.toContain('Pursuit');
  });

  // Purpose: with no mark there is no chapter, even where a chapter is named "Adventuring" and gear's stand-in would read
  // "Encumbrance": the reader then says so.
  it('is empty with no mark, whatever the names', () => {
    expect(adventuringChapter([source('fen', FEN), source('zine', ZINE)])).toEqual([]);
  });
});

type Entry = PackEntry & { packId: string };
const item =(packId: string, id: string, name: string, data: Record<string, unknown>): Entry => ({ packId, kind: 'item', packEntryId: id, name, data: { id, name, ...data } });
const pack = (packId: string, shortName: string): ReferencePackInput => ({ packId, name: `${shortName} pack`, shortName, kind: 'setting' });

describe('the equipment lists', () => {
  const rules: Entry = {
    packId: 'fen', kind: 'rulesSet', packEntryId: 'fen-rules', name: 'Fen rules',
    data: { itemCategories: [{ id: 'weapon', name: 'Weapons', order: 1 }, { id: 'gear', name: 'Adventuring gear', order: 2 }], currency: [{ key: 'gp', label: 'gold', valueInBase: 1 }] },
  };
  const entries: Entry[] = [
    rules,
    item('fen', 'storm-lantern', 'Storm lantern', { category: 'gear', value: { gp: 10 }, weightCoin: 30, fields: { Burns: '4 turns' } }),
    item('fen', 'eel-knife', 'Eel knife', { category: 'weapon', value: { gp: 3 }, weightCoin: 10, weapon: { damage: '1d4', qualities: ['Melee', 'Thrown'] } }),
    item('zine', 'reed-bow', 'Reed bow', { category: 'weapon', weightCoin: 30, weapon: { damage: '1d6', qualities: ['Missile (5/10/15)'] }, hands: 2, fields: { Draw: 'slow' } }),
    item('zine', 'bone-whistle', 'Bone whistle', { category: 'trinket', weightCoin: 1 }),
  ];

  // Purpose: the types come in the setting's itemCategories order and names, as the GM reference's Equipment panel reads
  // them; a type no rules set names comes after, tidied; inside a type the items are A to Z across every pack.
  it("orders the types as the setting's itemCategories, items A to Z", () => {
    const lists = equipmentLists([pack('zine', 'Zine'), pack('fen', 'Setting')], entries);
    expect(lists.map((t) => [t.name, t.rows.map((r) => `${r.name} (${r.pack})`)])).toEqual([
      ['Weapons', ['Eel knife (Setting)', 'Reed bow (Zine)']],
      ['Adventuring gear', ['Storm lantern (Setting)']],
      ['Trinket', ['Bone whistle (Zine)']],
    ]);
  });

  // Purpose: a made weapon's own quality that is a name alone reads in the Qualities column as the setting's do (PR 2193).
  it("shows a person's own quality that is a name alone", () => {
    const hook = item('zine', 'eel-hook', 'Eel hook', { category: 'weapon', weapon: { damage: '1d6', qualities: ['Melee'] }, ownQualities: [{ name: 'Tide bane', words: '' }] });
    const [weapons] = equipmentLists([pack('zine', 'Zine')], [rules, hook]);
    expect(weapons!.rows[0]!.cells.Qualities).toBe('Melee, Tide bane');
  });

  // Purpose (#2036): the lists' armour class is the one of the style the campaign chose.
  it('gives the armour class in the style the campaign chose', () => {
    const coat = item('fen', 'reed-coat', 'Reed coat', { category: 'armour', armour: { ac: 6, aac: 13 } });
    const cell = (acStyle?: string) => equipmentLists([pack('fen', 'Setting')], [coat], acStyle)[0]!.rows[0]!.cells['Armour class'];
    expect([cell('descending'), cell('ascending'), cell()]).toEqual(['6', '13', '13']);
  });

  // Purpose: each type's columns come from the fields its items carry: Cost and Weight, the kind's own figures,
  // Qualities as written, then the pack's own columns; a cell an item has no value for is empty.
  it("gives each type the columns its items carry", () => {
    const [weapons, gear] = equipmentLists([pack('zine', 'Zine'), pack('fen', 'Setting')], entries);
    expect(weapons!.columns).toEqual(['Cost', 'Weight', 'Damage', 'Qualities', 'Draw']);
    expect(weapons!.rows.map((r) => r.cells)).toEqual([
      { Cost: '3 gold', Weight: '10 coins', Damage: '1d4', Qualities: 'Melee, Thrown', Draw: '' },
      { Cost: '', Weight: '30 coins', Damage: '1d6', Qualities: 'Missile (5/10/15), Two-handed', Draw: 'slow' },
    ]);
    expect(gear!.columns).toEqual(['Cost', 'Weight', 'Burns']);
  });
});
