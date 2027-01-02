// pack:check on one pack knows the zine's new shapes (spec zine-rebuild, ticket #586): each new field of the spec's
// format table passes with no note; a hidden item's id may start with the pack's code (ZS-S5); an entry behind two
// gates is noted (ZS-T14); a patch into a list passes the path check and a malformed one is noted (ZS-T1); F5's
// `atLevels` is read. Invented packs and names only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hiddenScanFindings } from './pack-hidden-scan.mjs';
import { twoGateNotes } from './pack-part-gates.mjs';
import { listFormLines, listFormNotes, memberChangeErrors, plainPath } from './pack-patch-lists.mjs';
import { patchLibraryErrors, patchLibraryNotes, patchPathErrors } from './pack-option-gates.mjs';

const check = (pack) => {
  const file = join(mkdtempSync(join(tmpdir(), 'pack-zine-')), 'zine.pack.json');
  writeFileSync(file, JSON.stringify(pack));
  return execFileSync('node', ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
};
const notesOf = (out) => (out.match(/\nFormat notes \(\d+\):\n((?: {2}- .*\n?)*)/)?.[1] ?? '').split('\n').filter(Boolean);

/** An invented supplement with every new field of the spec's format table but T10's, each written as the table says. */
const zine = (extra = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fixture-mire-zine', code: 'mz', name: 'Mire zine', version: '0.1.0', kind: 'homebrew' },
  options: [
    { id: 'casting', name: 'Casting', default: 'plain', choices: [{ id: 'plain', name: 'Plain' }, { id: 'runes', name: 'Runes' }] },
    // T4: a choice that needs another option's choice.
    { id: 'rune-depth', name: 'Rune depth', default: 'shallow', choices: [{ id: 'shallow', name: 'Shallow' }, { id: 'deep', name: 'Deep', requires: { casting: 'runes' } }] },
  ],
  rulesSets: [
    {
      id: 'mire-rules',
      name: 'Mire rules',
      scores: { dice: '3d6', min: 3, max: 18 },
      itemCategories: [{ id: 'ring', name: 'Rings', unidentified: true }, { id: 'armour', name: 'Armour' }, { id: 'gear', name: 'Gear' }],
    },
  ],
  classes: [
    {
      id: 'rune-cutter',
      name: 'Rune cutter',
      hitDie: 'd6',
      handsAllowed: [{ items: ['reed-quiver'], hands: 1 }], // T7
      // T5: a casting type of the pack's own, no spell slots.
      spellcasting: { listId: 'runes', type: 'book', castingType: 'rune', maxSpellLevel: 3, fromLevel: 2, firstSpells: { given: [], note: 'None at first.' } },
      // T11: bonus hit points by level.
      abilities: [{ name: 'Steady hand', note: 'Cuts true.', grantsTempHp: { byLevel: [{ level: 1, dice: '1d4' }, { level: 5, formula: 'level' }], duration: '1 turn' } }],
    },
  ],
  races: [{ id: 'marshfolk', name: 'Marshfolk', handsAllowed: [{ items: ['reed-quiver'], hands: 2 }] }],
  // F5's picks go into a sheet field, or they are never asked at creation nor kept (#2610).
  fieldTemplates: [{ id: 'mire-sheet', name: 'Mire sheet', fields: [{ key: 'knacks', label: 'Knacks', type: 'list', from: 'fen-knacks' }] }],
  traitLists: [
    {
      id: 'fen-knacks',
      name: 'Fen knacks',
      atLevels: [1, 5, 10], // F5, with forClasses
      forClasses: ['rune-cutter'],
      entries: [
        { id: 'knack-01', name: 'Thick hide', acBonus: 1 }, // T8
        { id: 'knack-02', name: 'Stubborn', saveBonus: 1 },
        { id: 'knack-03', name: 'Bane', choose: { count: 1, from: ['Bog lurkers', 'Reed hags'] } }, // F5's second choice (G-207)
      ],
    },
  ],
  items: [
    { id: 'mz-ring-01', name: 'Ring of the Fen Mother', category: 'ring' }, // S5: the code first
    { id: 'ring-02', name: 'Ring of Bog Sight', category: 'ring' }, // the plain pattern
    // T7: ac with a condition; usableBy.
    { id: 'reed-coat', name: 'Reed coat', category: 'armour', slot: 'armour', armour: { ac: { value: 7, when: [{ value: 6, when: 'worn wet' }] }, type: 'light' }, usableBy: ['rune-cutter'] },
    { id: 'eel-cloak', name: 'Eel cloak', category: 'gear', slot: 'worn', wornKind: 'cloak' }, // T12
    { id: 'reed-quiver', name: 'Reed quiver', category: 'gear', container: { capacityCount: 20, holds: ['arrow'] } }, // T13
  ],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker' }],
  // T9: statBlockRef / itemRef on a contents line, a person and a treasure line; hp on a contents line.
  locations: [
    {
      id: 'sunk-hall',
      name: 'Sunk hall',
      contents: [{ statBlockRef: 'fixture-mire-zine:bog-lurker', count: '1', hp: 9, appearance: 'Something under the water' }],
      people: [{ id: 'warden', name: 'Lantern Warden', statBlockRef: 'fixture-mire-zine:bog-lurker', itemRef: 'fixture-mire-zine:reed-quiver' }],
      treasure: [{ itemRef: 'fixture-mire-zine:reed-quiver', qty: 1, text: 'a reed quiver' }],
    },
  ],
  ...extra,
});

describe('the new fields of the format table', () => {
  // Purpose: a pack carrying every new field of the spec's format table (T4, T5, T7 to T9, T11 to T13, F5; T10's materials
  // are replaced, #1868) gets no format note at all, and none of its fields is named as unknown or unread.
  it('accepts each with no note', () => {
    const out = check(zine());
    expect(notesOf(out)).toEqual([]);
    expect(out).not.toMatch(/isn't read|isn't a field|isn't a format key|unknown/);
  });

  // Purpose: the shapes are read, not passed over: a wrong `atLevels`, a byLevel row with no dice, and an ac with no
  // `when` are each noted.
  it('notes a malformed one', () => {
    const bad = zine();
    bad.traitLists[0].atLevels = [5, 1];
    bad.traitLists[0].forClasses = 'rune-cutter';
    bad.classes[0].abilities[0].grantsTempHp.byLevel.push({ level: 0 });
    bad.items[2].armour.ac = { value: 7 };
    const notes = notesOf(check(bad));
    expect(notes).toContain('  - traitLists: "fen-knacks": atLevels should be a list of levels, whole numbers of 1 or more, rising ([1, 5, 10]).');
    expect(notes).toContain('  - traitLists: "fen-knacks": forClasses should be a list of class ids.');
    expect(notes).toContain('  - classes: "rune-cutter", ability "Steady hand": grantsTempHp.byLevel row 3: level should be a whole number of 1 or more.');
    expect(notes).toContain('  - classes: "rune-cutter", ability "Steady hand": grantsTempHp.byLevel row 3 needs dice or a formula (one of them).');
    expect(notes).toContain('  - items: "reed-coat": armour.ac should be a whole number or { value, when: [{ value, when }] }: whole numbers, and the words for when each holds.');
  });

  // Purpose: 07's own example of a situational AC (ZS-T7) passes with no note, on ac and on aac alike, and a `when`
  // written as words (not a list), an empty list, or a row with no number is noted on either key.
  it("reads armour.ac and aac in 07's situational shape", () => {
    const example = { value: 7, when: [{ value: 6, when: 'worn by its maker' }] };
    const pack = zine();
    pack.items[2].armour = { ac: example, aac: { value: 12, when: [{ value: 13, when: 'worn by its maker' }] }, type: 'light' };
    expect(notesOf(check(pack))).toEqual([]);
    const bad = zine();
    bad.items[2].armour = { ac: { value: 7, when: 'dry' }, aac: { value: 12, when: [] }, type: 'light' };
    bad.items[3] = { ...bad.items[3], slot: 'armour', category: 'armour', armour: { aac: { value: 12, when: [{ when: 'wet' }] } } };
    const notes = notesOf(check(bad));
    expect(notes).toContain('  - items: "reed-coat": armour.ac should be a whole number or { value, when: [{ value, when }] }: whole numbers, and the words for when each holds.');
    expect(notes).toContain('  - items: "reed-coat": armour.aac should be a whole number or { value, when: [{ value, when }] }: whole numbers, and the words for when each holds.');
    expect(notes).toContain('  - items: "eel-cloak": armour.aac should be a whole number or { value, when: [{ value, when }] }: whole numbers, and the words for when each holds.');
  });
});

describe("a hidden item's id with the pack's code first (ZS-S5)", () => {
  const file = (id, code = 'mz') => ({ meta: { id: 'fixture-mire-zine', code }, rulesSets: [{ id: 'r', itemCategories: [{ id: 'ring', name: 'Rings', unidentified: true }] }], items: [{ id, name: 'Ring of the Mire Mother', category: 'ring' }] });
  const texts = (f) => hiddenScanFindings(f).map((x) => x.text);

  // Purpose: "<code>-<category>-<nn>" and the plain "<category>-<nn>" both pass the neutral-id check.
  it('passes the code-first and the plain pattern', () => {
    expect(texts(file('mz-ring-07'))).toEqual([]);
    expect(texts(file('ring-07'))).toEqual([]);
  });

  // Purpose: another pack's code, or a code with no meta.code, is still a warning naming both patterns.
  it('warns on a code that is not the pack’s', () => {
    expect(texts(file('qq-ring-07'))[0]).toContain('"ring-<nn>" ("ring-07"), or with the pack\'s code first, "mz-ring-<nn>"');
    expect(texts(file('mz-ring-07', null))[0]).toContain('neutral id, "ring-<nn>"');
  });

  // Purpose: a code that is a word of the item's truth is the pack's, not a hint: the id's scan passes over it.
  it('does not read the code as a hint', () => {
    expect(texts(file('mire-ring-07', 'mire'))).toEqual([]);
  });
});

describe('an entry behind two gates (ZS-T14)', () => {
  const parts = [
    { id: 'lamp-gear', name: 'Lamp gear', kind: 'rules' },
    { id: 'lamp-beasts', name: 'Lamp beasts', kind: 'toolkit' },
    { id: 'reed-keep', name: 'Reed keep', kind: 'adventure' },
  ];
  const entry = (kind, id, data) => ({ kind, packEntryId: id, data });

  // Purpose: an entry in a toolkit or an adventure part that carries an option too is noted, naming both gates.
  it('notes a toolkit or adventure part with an option', () => {
    expect(twoGateNotes({ parts }, [entry('item', 'lamp', { part: 'lamp-beasts', option: 'lamps=on' }), entry('statBlock', 'keep-ghost', { part: 'reed-keep', option: 'ghosts=on' })])).toEqual([
      'items: "lamp" is in "Lamp beasts", a toolkit part, and behind the option "lamps=on" too, so it needs two switches. Keep one gate: the part alone, or the option with the entry in a rules part (ZS-T14).',
      'statBlocks: "keep-ghost" is in "Reed keep", an adventure part, and behind the option "ghosts=on" too, so it needs two switches. Keep one gate: the part alone, or the option with the entry in a rules part (ZS-T14).',
    ]);
  });

  // Purpose: one gate is quiet: an option in a rules part, a toolkit entry with no option, and an adventure's own rule.
  it('is quiet for one gate', () => {
    expect(twoGateNotes({ parts }, [entry('item', 'lamp', { part: 'lamp-gear', option: 'lamps=on' }), entry('statBlock', 'moth', { part: 'lamp-beasts' }), entry('option', 'keep-fog', { part: 'reed-keep' })])).toEqual([]);
  });

  // Purpose: the note reaches the checker's output on a pack file.
  it('shows among the format notes', () => {
    const out = check(zine({ parts, items: [{ id: 'lamp', name: 'Lamp', category: 'gear', part: 'lamp-beasts', option: 'casting=runes' }] }));
    expect(out).toMatch(/items: "lamp" is in "Lamp beasts", a toolkit part, and behind the option "casting=runes" too/);
  });
});

describe('a patch into a list (ZS-T1)', () => {
  const patch = (change) => ({ patches: [{ byOption: 'casting=runes', match: { kind: 'class', ids: ['fen-warden'] }, change }] });
  const forms = { 'abilities[name=Read old script].fromLevel': 1, 'abilities[id=glow-02].uses.count': 2, spells: { append: 'spark' }, 'armourAllowed.types': { remove: ['heavy', 'medium'] } };
  const casting = { kind: 'option', packEntryId: 'casting', data: { choices: [{ id: 'plain' }, { id: 'runes' }] } };
  const base = { name: 'Fen setting', entries: [casting, { kind: 'class', packEntryId: 'fen-warden', data: { name: 'Fen warden', abilities: [{ name: 'Read old script', fromLevel: 4 }], spells: ['glow'], armourAllowed: { types: ['light', 'heavy'] } } }], file: {} };
  const both = (change) => [base, { name: 'Mire zine', entries: [], file: patch(change) }];

  // Purpose: a member named by id or name (set only), an append and a remove pass the path check: no error, no shape
  // note, and nothing said of them when the packs are checked together (whether the member is found is the stack's, #587).
  it('passes each well-formed form', () => {
    expect(patchPathErrors(patch(forms))).toEqual([]);
    expect(listFormNotes(patch(forms))).toEqual([]);
    expect(patchLibraryErrors(both(forms))).toEqual([]);
    expect(patchLibraryNotes(both(forms))).toEqual([]);
  });

  // Purpose: each well-formed form is listed, naming what it does and the member it reaches.
  it('lists each form', () => {
    expect(listFormLines(patch(forms))).toEqual([
      'patches #1 on fen-warden: sets abilities.fromLevel (the "abilities" member with name "Read old script").',
      'patches #1 on fen-warden: sets abilities.uses.count (the "abilities" member with id "glow-02").',
      'patches #1 on fen-warden: appends "spark" to spells.',
      'patches #1 on fen-warden: removes "heavy", "medium" from armourAllowed.types.',
    ]);
  });

  // Purpose: a remove written as 07 writes it, a list, may name its members by id, name or value, words or numbers;
  // a single word or number still reads as a list of one.
  it('reads a remove as a list, or one word or number', () => {
    const removes = { spells: { remove: ['glow-02', 'Read old script'] }, 'armourAllowed.types': { remove: 'heavy' }, levels: { remove: [3, 7] }, titles: { remove: 4 } };
    expect(listFormNotes(patch(removes))).toEqual([]);
    expect(listFormLines(patch(removes))).toEqual([
      'patches #1 on fen-warden: removes "glow-02", "Read old script" from spells.',
      'patches #1 on fen-warden: removes "heavy" from armourAllowed.types.',
      'patches #1 on fen-warden: removes 3, 7 from levels.',
      'patches #1 on fen-warden: removes 4 from titles.',
    ]);
  });

  // Purpose: a name with a dot stays one step, and a forbidden list name is still refused (pf-19).
  it('keeps a dotted name in its step and refuses a forbidden list name', () => {
    expect(plainPath('abilities[name=St. Reed’s rite].fromLevel')).toBe('abilities.fromLevel');
    expect(patchPathErrors(patch({ '__proto__[id=x].level': 1 }))).toEqual(['patches #1: change "__proto__[id=x].level" is refused: "__proto__" is a name a patch may never use.']);
  });

  // Purpose: a malformed form is noted: a bracket that isn't [id=…] or [name=…], an append and a remove together, an
  // append with nothing to add, a remove naming nothing (an empty list, a list holding something other than words or
  // numbers, a block). A member reached by a delta, a multiplier or null is an error, not a note: the app changes
  // nothing there (cl-3, #607).
  it('notes a malformed one', () => {
    expect(listFormNotes(patch({ 'abilities[level=4].note': 'x', 'abilities[name=Read old script].fromLevel': { delta: -1 }, spells: { append: 'a', remove: 'b' }, titles: { append: null }, 'armourAllowed.types': { remove: [] }, levels: { remove: [['heavy']] }, perks: { remove: { id: 'x' } } }))).toEqual([
      'patches #1: change "abilities[level=4].note": "abilities[level=4]" should name a list member as <list>[id=<id>] or <list>[name=<name>] (ZS-T1).',
      'patches #1: change "spells": has both append and remove; keep one (or write two patches).',
      'patches #1: change "titles": append needs the value to add to the list.',
      'patches #1: change "armourAllowed.types": remove should list what it takes out: ["<id>", …], each an id, a name, a word or a number.',
      'patches #1: change "levels": remove should list what it takes out: ["<id>", …], each an id, a name, a word or a number.',
      'patches #1: change "perks": remove should list what it takes out: ["<id>", …], each an id, a name, a word or a number.',
    ]);
    expect(listFormLines(patch({ 'abilities[level=4].note': 'x' }))).toEqual([]);
  });

  // Purpose: a delta, a multiplier or null through a member step is an error (ZS-T1: set only), and the checker fails.
  it('errs on a member reached by a delta, a multiplier or null', () => {
    expect(memberChangeErrors(patch({ 'abilities[name=Read old script].fromLevel': { delta: -1 }, 'abilities[id=glow-02].uses': { times: 2 }, 'abilities[id=glow-02].note': null, 'abilities[id=glow-02].level': 2 }))).toEqual([
      'patches #1: change "abilities[name=Read old script].fromLevel": a list member is reached by a set, an append or a remove only, not by a delta, so the app changes nothing there (ZS-T1).',
      'patches #1: change "abilities[id=glow-02].uses": a list member is reached by a set, an append or a remove only, not by a multiplier, so the app changes nothing there (ZS-T1).',
      'patches #1: change "abilities[id=glow-02].note": a list member is reached by a set, an append or a remove only, not by null, so the app changes nothing there (ZS-T1).',
    ]);
    let failed = false;
    try {
      check(zine({ patches: [{ byOption: 'casting=runes', match: { kind: 'class', ids: ['fen-warden'] }, change: { 'abilities[id=glow-02].uses': { delta: 1 } } }] }));
    } catch (error) {
      failed = true;
      expect(String(error.stdout)).toMatch(/not by a delta, so the app changes nothing there/);
    }
    expect(failed).toBe(true);
  });

  // Purpose: the checker prints the forms as a list on a pack file, and a malformed one among the format notes.
  it('shows in the checker’s output', () => {
    const out = check(zine({ patches: [{ byOption: 'casting=runes', match: { kind: 'class', ids: ['fen-warden'] }, change: { spells: { append: 'spark' }, 'abilities[rank=1].note': 'x' } }] }));
    expect(out).toMatch(/Patches into a list \(1\):\n {2}- patches #1 on fen-warden: appends "spark" to spells\./);
    expect(out).not.toMatch(/doesn't apply yet/);
    expect(out).toMatch(/patches #1: change "abilities\[rank=1\]\.note": "abilities\[rank=1\]" should name a list member/);
  });
});
