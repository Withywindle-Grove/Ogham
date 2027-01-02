// A setting's rules in the book's chapters (ticket #377; docs/specs/setting-switches.md, C1; the words are page 57's,
// approved 2026-11-30). A pack file in, the tree both GM screens draw out. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { partKey } from './campaignAllowed.ts';
import { readOptions } from './options.ts';
import { readPackJson } from './packFile.ts';
import type { RuleSource } from './ruleGroups.ts';
import { choiceCounts, kindsAllowed, settingChapters, type SettingRow, type SettingTree } from './settingChapters.ts';

const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const rule = (id: string, name: string, more: Record<string, unknown> = {}) => ({ id, name, default: 'off', choices: onOff, ...more });
const many = (n: number, kind: string, part: string) => Array.from({ length: n }, (_, i) => ({ id: `${kind}-${i + 1}`, name: `${kind} ${i + 1}`, part }));

/** "Fen Rules": three chapters and, under Fights, a second-level group of its own. */
const FEN = {
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'fen-rules', name: 'Fen Rules', kind: 'setting' },
  groups: [
    { id: 'adventuring', name: 'Adventuring' },
    { id: 'fights', name: 'Fights' },
    { id: 'kin', name: 'Kindreds' },
    { id: 'other-fights', name: 'Other fight matters', parentId: 'fights' },
  ],
  parts: [
    { id: 'kindred-traits', name: 'Kindreds and their traits', kind: 'rules', group: 'kin' },
    { id: 'carrying', name: 'Carrying', kind: 'rules', group: 'adventuring' },
    { id: 'advice', name: 'Advice for the party', kind: 'toolkit', group: 'adventuring', startsOn: true },
    { id: 'wounds', name: 'Wounds and healing', kind: 'rules', group: 'fights' },
    { id: 'striking', name: 'Striking', kind: 'rules', group: 'fights' },
  ],
  races: many(10, 'kin', 'kindred-traits'),
  tables: many(6, 'table', 'advice'),
  gmReference: [{ id: 'marching', title: 'Marching', part: 'advice' }, { id: 'resting', title: 'Resting', part: 'advice' }],
  options: [
    rule('loads', 'Loads', { group: 'adventuring', part: 'carrying', default: 'light', choices: [{ id: 'light', name: 'Light' }, { id: 'detailed', name: 'Detailed' }] }),
    rule('second-lantern', 'Lantern Wardens may keep a second lantern lit', { part: 'carrying' }),
    rule('fen-fog', 'Fen fog', { group: 'adventuring' }),
    rule('long-road', 'The long road back', { group: 'fights', part: 'wounds' }),
    rule('two-hands', 'Two weapons at once', { group: 'fights', part: 'striking', default: 'on' }),
    rule('charging', 'Charging in', { group: 'fights', part: 'striking' }),
    rule('mud', 'Fighting in mud', { group: 'other-fights' }),
    rule('reeds', 'Fighting in reeds', { group: 'other-fights' }),
    rule('open-classes', 'Open every class to every kindred', { group: 'kin' }),
    rule('human-knack', 'Humans gain a knack', { group: 'kin', requires: { 'open-classes': 'on' } }),
  ],
};

/** The pack as the screens' source, with the choices the campaign stores. */
function source(choices: Record<string, string> = {}, pack: Record<string, unknown> = FEN): RuleSource {
  const read = readPackJson(JSON.stringify(pack));
  if (!read.ok) throw new Error(read.message);
  const { parts, groups, entries, meta } = read.pack;
  return {
    packId: 'fen', name: meta.name, shortName: meta.name, kind: 'setting', rules: readOptions(entries), choices,
    ...(parts ? { supplement: { parts, ...(groups ? { groups } : {}), entries, writtenFor: '', formatVersion: meta.formatVersion } } : {}),
  };
}
const chapters = (choices: Record<string, string> = {}, setUp = false, pack: Record<string, unknown> = FEN): SettingTree => settingChapters([source(choices, pack)], 'fen', { setUp })!;

/** A row as the GM reads it: its name, its line, its state. */
function said(row: SettingRow): string | (string | string[])[] {
  if (row.kind === 'fold') return [`${row.name}, ${row.count}`, row.rows.map((r) => said(r) as string)];
  if (row.kind === 'pick') return [row.group.name, row.line, `${row.allowed} of ${row.members} allowed`].filter(Boolean).join(' | ');
  const name = row.kind === 'core' || row.kind === 'toolkit' ? row.part.name : row.rule.name;
  const state = row.kind === 'core' ? row.state : row.kind === 'pickOne' ? row.way : row.on ? 'on' : 'off';
  return [name, row.line, state].filter(Boolean).join(' | ');
}
const chapter = (tree: SettingTree, name: string) => {
  const found = tree.chapters.find((c) => c.name === name)!;
  return [found.count, ...found.rows.map(said)];
};

describe("a setting's chapters", () => {
  // Purpose: the chapters come in the pack's order, each line counting its choices and how many are on, and the head all of them.
  it('lists the chapters with their counts', () => {
    const tree = chapters();
    expect(tree.head).toBe('The setting. 10 choices, 1 on.');
    expect(tree.chapters.map((c) => `${c.name}, ${c.count}`)).toEqual(['Adventuring, 3 choices, none on', 'Fights, 5 choices, 1 on', 'Kindreds, 2 choices, none on']);
  });

  // Purpose: in a chapter a core rule says "Always on", its pick-one and the optional rule that changes it come under it,
  // the toolkit says it is on from the start and what it holds, and a rule that changes nothing has no line, last.
  it('puts each rule under the core rule it changes', () => {
    expect(chapter(chapters(), 'Adventuring')).toEqual([
      '3 choices, none on',
      'Carrying | Core rule | Always on',
      'Loads | Pick one | Light',
      'Lantern Wardens may keep a second lantern lit | Changes Carrying | off',
      'Advice for the party | GM toolkit, on from the start. 2 articles, 6 tables | on',
      'Fen fog | off',
    ]);
    expect(chapter(chapters(), 'Kindreds')[1]).toBe('Kindreds and their traits | Core rule. 10 kindreds | Always on');
  });

  // Purpose: under a core rule its choices keep the pack's order (C-2 A), a fold standing where its first rule does.
  it("keeps the pack's order under a core rule", () => {
    const ways = { group: 'fights', part: 'wounds', default: 'slow', choices: [{ id: 'slow', name: 'Slow' }, { id: 'quick', name: 'Quick' }] };
    const last = { ...FEN, options: [...FEN.options, rule('resting', 'Resting', ways)] };
    expect(chapter(chapters({}, false, last), 'Fights').slice(2, 4)).toEqual(['The long road back | Changes Wounds and healing | off', 'Resting | Pick one | Slow']);
    const folded = { ...FEN, options: [...last.options, rule('scars', 'Scars', { group: 'fights', part: 'wounds' })] };
    expect(chapter(chapters({}, false, folded), 'Fights').slice(2, 4)).toEqual([['Wounds and healing, 2 choices, none on', ['The long road back | off', 'Scars | off']], 'Resting | Pick one | Slow']);
  });

  // Purpose: several optional rules under one core rule, or in a second-level group, are a fold with its own count; one alone is a row.
  it('folds several rules under one heading', () => {
    expect(chapter(chapters(), 'Fights')).toEqual([
      '5 choices, 1 on',
      'Wounds and healing | Core rule | Always on',
      'The long road back | Changes Wounds and healing | off',
      'Striking | Core rule | Always on',
      ['Striking, 2 choices, 1 on', ['Two weapons at once | on', 'Charging in | off']],
      ['Other fight matters, 2 choices, none on', ['Fighting in mud | off', 'Fighting in reeds | off']],
    ]);
  });

  // Purpose: page 57's words for what a toolkit holds, in its order, up to 999 things.
  it("says what a toolkit holds in page 57's words", () => {
    const pack = { ...FEN, gmReference: [], tables: [], statBlocks: many(214, 'beast', 'advice'), items: many(999, 'thing', 'advice'), spells: many(312, 'spell', 'advice') };
    expect(chapter(chapters({}, false, pack), 'Adventuring')[4]).toBe('Advice for the party | GM toolkit, on from the start. 312 spells, 214 creatures, 999 items | on');
  });

  // Purpose: switched off, the toolkit says so on its row and on its chapter's line, and nowhere else.
  it('says a toolkit is off only while it is', () => {
    const tree = chapters({ [partKey('advice')]: 'off' });
    expect(chapter(tree, 'Adventuring')[0]).toBe('3 choices, none on; GM toolkit off');
    expect(chapter(tree, 'Adventuring')[4]).toBe('Advice for the party | GM toolkit, switched off. 2 articles, 6 tables | off');
    expect(tree.head).toBe('The setting. 10 choices, 1 on.');
  });

  // Purpose: set-up lists only what the GM chooses, and its head says the choices are the book's until one is changed.
  it('leaves the core rules out of set-up', () => {
    const tree = chapters({}, true);
    expect(tree.chapters.flatMap((c) => c.rows).filter((r) => r.kind === 'core')).toEqual([]);
    expect(tree.chapters.map((c) => c.count)).toEqual(chapters().chapters.map((c) => c.count));
    expect(tree.head).toBe('10 choices, 1 on as the book suggests');
    expect(chapters({ 'fen-fog': 'on' }, true).head).toBe('10 choices, 2 on');
  });

  // Purpose: a rule its book leaves open (`noDefault`) neither keeps nor removes "as the book suggests", whatever is picked.
  it('leaves an open rule out of "as the book suggests"', () => {
    const open = { ...FEN, options: FEN.options.map((o) => (o.id === 'fen-fog' ? { ...o, noDefault: true } : o)) };
    expect(chapters({}, true, open).head).toBe('10 choices, 1 on as the book suggests');
    expect(chapters({ 'fen-fog': 'on' }, true, open).head).toBe('10 choices, 2 on as the book suggests');
    expect(chapters({ 'fen-fog': 'on', mud: 'on' }, true, open).head).toBe('10 choices, 3 on');
  });

  // Purpose: a setting with nothing to choose says so in one line and still shows its toolkit.
  it('says when there are no choices', () => {
    const tree = chapters({}, false, { ...FEN, options: [] });
    expect(tree).toMatchObject({ head: 'The setting. No choices.', noChoices: 'This setting has no optional rules. Its 4 core rules are always on, and its GM toolkit is on.', chapters: [] });
    expect(tree.loose.map(said)).toEqual(['Advice for the party | GM toolkit, on from the start. 2 articles, 6 tables | on']);
    expect(chapters({ [partKey('advice')]: 'off' }, false, { ...FEN, options: [] }).noChoices).toMatch(/its GM toolkit is off\.$/);
  });

  // Purpose: a rule and a core rule that sit in no chapter still have their place, so nothing the GM may switch is lost.
  it('keeps what is in no chapter', () => {
    const pack = { ...FEN, parts: [...FEN.parts, { id: 'oaths', name: 'Oaths', kind: 'rules' }], options: [...FEN.options, rule('bog-oaths', 'Bog oaths', { part: 'oaths' })] };
    expect(chapters({}, false, pack).loose.map(said)).toEqual(['Oaths | Core rule | Always on', 'Bog oaths | Changes Oaths | off']);
  });

  // Purpose: a pack without parts has no chapters: it draws as today.
  it('gives no tree for a pack without parts', () => {
    expect(settingChapters([source({}, { ...FEN, parts: undefined })], 'fen')).toBeNull();
  });
});

describe('a follow-up (lb-15)', () => {
  // Purpose: a follow-up is hidden while its parent is off, the parent saying there is more; on, it shows under its parent
  // saying what it follows. The choice the GM had made is back with the parent, and the count never jumps.
  it('hides with its parent and comes back as it was', () => {
    const off = chapter(chapters({ 'open-classes': 'off', 'human-knack': 'on' }), 'Kindreds');
    expect([off[0], ...off.slice(2)]).toEqual(['2 choices, none on', 'Open every class to every kindred | 1 more choice when on | off']);
    const on = chapter(chapters({ 'open-classes': 'on', 'human-knack': 'on' }), 'Kindreds');
    expect([on[0], ...on.slice(2)]).toEqual(['2 choices, 2 on', 'Open every class to every kindred | on', 'Humans gain a knack | Follows Open every class to every kindred | on']);
  });

  // Purpose: a parent with two follow-ups says "2 more choices when on".
  it('counts several', () => {
    const pack = { ...FEN, options: [...FEN.options, rule('fen-knack', 'Fen folk gain a knack', { group: 'kin', requires: { 'open-classes': ['on'] } })] };
    expect(chapter(chapters({}, false, pack), 'Kindreds')).toContain('Open every class to every kindred | 2 more choices when on | off');
  });
});

describe('the counting rule', () => {
  const off = { kind: 'rule' as const, on: false, way: '' };
  const way = (name: string) => ({ kind: 'pickOne' as const, on: false, way: name });

  // Purpose: a chapter's line at its edges: no choices, one, 999; a pick-one is a choice but never on (C-3 A), and a
  // chapter of pick-ones alone names the chosen way.
  it('counts choices and how many are on', () => {
    expect(choiceCounts([]).line).toBe('no choices');
    expect(choiceCounts([off]).line).toBe('1 choice, none on');
    expect(choiceCounts(Array.from({ length: 999 }, () => ({ ...off, on: true }))).line).toBe('999 choices, 999 on');
    expect(choiceCounts([way('Light')]).line).toBe('1 choice, Light');
    expect(choiceCounts([way('Light'), { ...off, on: true }]).line).toBe('2 choices, 1 on');
  });

  // Purpose: a toolkit is never a choice, and a line says it only while it is off (C5).
  it('says the toolkit only when it is off', () => {
    expect(choiceCounts([off], [{ on: true }]).line).toBe('1 choice, none on');
    expect(choiceCounts([off], [{ on: false }]).line).toBe('1 choice, none on; GM toolkit off');
  });
});

describe('a pick list and the adventures in the chapters (page 62, approved 2026-12-04)', () => {
  const CLASSES = ['Lantern Warden', 'Reed-witch', 'Eel-catcher'];
  /** Fen Rules with its classes in a pick list under their core rule, its kindreds in another, and two adventures. */
  const WITH_LISTS = {
    ...FEN,
    groups: [...FEN.groups, { id: 'allowed-classes', name: 'Allowed classes', parentId: 'adventuring', mode: 'pickMany', of: 'classes' }, { id: 'allowed-kin', name: 'Allowed kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' }],
    parts: [...FEN.parts, { id: 'classes', name: 'Classes and levels', kind: 'rules', group: 'adventuring' }, { id: 'river', name: 'Up the Slow River', kind: 'adventure' }, { id: 'abbey', name: 'The Drowned Abbey', kind: 'adventure' }],
    classes: CLASSES.map((name) => ({ id: name.toLowerCase().replace(/ /g, '-'), name, part: 'classes', group: 'allowed-classes' })),
    races: many(10, 'kin', 'kindred-traits').map((r) => ({ ...r, group: 'allowed-kin' })),
    options: [...FEN.options, rule('rising-water', 'Rising water', { part: 'river' })],
  };

  // Purpose: a pick list is a row right under the core rule it limits, in that rule's chapter, saying what it changes
  // (Q1); on set-up, where core rules are not listed, it has no line at all (critique finding 3).
  it('sits right under the core rule it limits', () => {
    const rows = chapter(chapters({}, false, WITH_LISTS), 'Adventuring');
    const at = rows.indexOf('Classes and levels | Core rule. 3 classes | Always on');
    expect(rows[at + 1]).toBe('Allowed classes | Changes Classes and levels | 3 of 3 allowed');
    expect(chapter(chapters({}, true, WITH_LISTS), 'Adventuring')).toContain('Allowed classes | 3 of 3 allowed');
  });

  // Purpose: the setting's own lists start with every member allowed, and only a member switched off is out (62-3).
  it('starts with every member allowed', () => {
    const kin = chapter(chapters({ '$pick:kin-3': 'off', '$pick:kin-4': 'off' }, false, WITH_LISTS), 'Kindreds');
    expect(kin).toContain('Allowed kindreds | Changes Kindreds and their traits | 8 of 10 allowed');
  });

  // Purpose: a pick list is never a choice; its chapter's line names it only while some of it is off, in full on a
  // tablet and as "N off" on a phone so the line stays one line (Q-crit-2).
  it('names what is off on its chapter line only while some is', () => {
    const all = chapters({}, false, WITH_LISTS).chapters.find((c) => c.name === 'Kindreds')!;
    expect([all.count, all.shortCount]).toEqual(['2 choices, none on', '2 choices, none on']);
    const some = chapters({ '$pick:kin-3': 'off', '$pick:kin-4': 'off' }, false, WITH_LISTS).chapters.find((c) => c.name === 'Kindreds')!;
    expect([some.count, some.shortCount]).toEqual(['2 choices, none on; 2 kindreds off', '2 choices, none on; 2 off']);
    // An adventure's own rule is not one of the setting's choices.
    expect(chapters({}, false, WITH_LISTS).head).toBe('The setting. 10 choices, 1 on.');
  });

  // Purpose: the setting's adventures are one fold after its chapters, each off until allowed, its own rule under it
  // once allowed, "From <adventure>", exactly as a supplement's (Q2); its own rule is never one of the chapters' choices.
  it('gathers its adventures after the chapters', () => {
    expect(chapters({}, false, WITH_LISTS).adventures).toMatchObject({ count: '2, none allowed', rows: [{ part: { name: 'Up the Slow River' }, allowed: false }, { allowed: false }] });
    const allowed = chapters({ [partKey('river')]: 'on', 'rising-water': 'on' }, false, WITH_LISTS).adventures!;
    expect(allowed.count).toBe('2, 1 allowed');
    expect(allowed.rows[0]!.rules.map((r) => [r.rule.name, r.from, r.on])).toEqual([['Rising water', 'Up the Slow River', true]]);
    expect(chapters({}, false, FEN).adventures).toBeNull();
  });

  // Purpose: when the GM allows nothing in a list it stays allowed, and the row says what that means, with the list's
  // own noun (ds4-words, critique finding 5 of page 62, frame 62-4); 1 of N allowed says nothing.
  it('says nobody can make a character when nothing in a list is allowed', () => {
    const allOff = Object.fromEntries([...CLASSES.map((name) => name.toLowerCase().replace(/ /g, '-')), ...many(10, 'kin', '').map((r) => r.id)].map((id) => [`$pick:${id}`, 'off']));
    const pickRows = (tree: SettingTree) => tree.chapters.flatMap((c) => c.rows).filter((r) => r.kind === 'pick');
    expect(pickRows(chapters(allOff, false, WITH_LISTS)).map((r) => [r.group.name, r.nobody])).toEqual([
      ['Allowed classes', 'No class is allowed: nobody can make a character.'],
      ['Allowed kindreds', 'No kindred is allowed: nobody can make a character.'],
    ]);
    // On set-up the same.
    expect(pickRows(chapters(allOff, true, WITH_LISTS)).map((r) => r.nobody)).toEqual(['No class is allowed: nobody can make a character.', 'No kindred is allowed: nobody can make a character.']);
    const oneOn = { ...allOff, '$pick:reed-witch': 'on', '$pick:kin-4': 'on' };
    expect(pickRows(chapters(oneOn, false, WITH_LISTS)).map((r) => [`${r.allowed} of ${r.members}`, r.nobody])).toEqual([['1 of 3', ''], ['1 of 10', '']]);
  });

  // Purpose: the line counts every attached pack ("Count every pack", ruled 4 December): an add-on allowing one class
  // silences it on the setting's list at 0 of 3; with nothing allowed anywhere it shows; and what the screen passes in
  // (every attached pack, those without parts among them) is what it counts.
  it('says nobody only when no attached pack allows one', () => {
    const allOff = Object.fromEntries(CLASSES.map((name) => [`$pick:${name.toLowerCase().replace(/ /g, '-')}`, 'off']));
    const setting = source(allOff, WITH_LISTS);
    const read = source({}, {
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { id: 'reed-add-on', name: 'Reed add-on', kind: 'setting' },
      groups: [{ id: 'reed', name: 'Reed' }, { id: 'reed-list', name: 'Reed classes', parentId: 'reed', mode: 'pickMany', of: 'classes' }],
      parts: [{ id: 'reed-rules', name: 'Reed rules', kind: 'rules', group: 'reed' }],
      classes: [{ id: 'reed-singer', name: 'Reed-singer', part: 'reed-rules', group: 'reed-list' }],
    });
    const addOn = (choices: Record<string, string>): RuleSource => ({ ...read, packId: 'reed', choices, supplement: { ...read.supplement!, requires: ['fen'], writtenFor: 'Written for Fen Rules' } });
    const classList = (sources: RuleSource[], kindsAllowed?: ReadonlySet<'classes' | 'races'>) =>
      settingChapters(sources, 'fen', kindsAllowed ? { kindsAllowed } : {})!.chapters.flatMap((c) => c.rows).find((r) => r.kind === 'pick' && r.of === 'classes');
    expect(classList([setting, addOn({ '$pick:reed-singer': 'on' })])).toMatchObject({ allowed: 0, nobody: '' });
    expect(classList([setting, addOn({})])).toMatchObject({ allowed: 0, nobody: 'No class is allowed: nobody can make a character.' });
    expect(classList([setting, addOn({})], new Set(['classes']))).toMatchObject({ allowed: 0, nobody: '' });
  });

  // Purpose: what every attached pack allows is read through the one gate: a pack with no parts or groups offers its
  // classes, a list's member off is not allowed, and a class whose `option` is off is not either.
  it('reads what every attached pack allows', () => {
    const entry = (kind: string, id: string, data: Record<string, unknown> = {}) => ({ kind, packEntryId: id, data: { id, name: id, ...data } });
    expect([...kindsAllowed([{ kind: 'homebrew', optionChoices: {}, entries: [entry('class', 'eel-catcher')] }])]).toEqual(['classes']);
    const groups = [{ id: 'kin-list', name: 'Kindreds', mode: 'pickMany' as const, of: 'races' as const }];
    expect([...kindsAllowed([{ kind: 'setting', optionChoices: { '$pick:moss-kin': 'off' }, groups, entries: [entry('race', 'moss-kin', { group: 'kin-list' })] }])]).toEqual([]);
    expect([...kindsAllowed([{ kind: 'setting', optionChoices: {}, groups, entries: [entry('race', 'moss-kin', { group: 'kin-list' })] }])]).toEqual(['races']);
    expect([...kindsAllowed([{ kind: 'homebrew', optionChoices: { 'old-ways': 'off' }, entries: [entry('class', 'eel-catcher', { option: 'old-ways' })] }])]).toEqual([]);
  });

  // Purpose: a setting with no choices but a pick list shows the list between its one line and its toolkit (62-4).
  it('shows a pick list in a setting with no choices', () => {
    const tree = chapters({}, false, { ...WITH_LISTS, options: [] });
    expect(tree.loose.map(said)).toEqual(['Allowed classes | Changes Classes and levels | 3 of 3 allowed', 'Allowed kindreds | Changes Kindreds and their traits | 10 of 10 allowed', 'Advice for the party | GM toolkit, on from the start. 2 articles, 6 tables | on']);
  });
});

describe('an add-on in chapters (Q3 of the sitting of 4 December)', () => {
  /** Fen Rules as an add-on: written for "Fen Rules, Advanced", read from the pack it needs. */
  function addOn(choices: Record<string, string> = {}, pack: Record<string, unknown> = FEN): SettingTree {
    const read = source(choices, pack);
    return settingChapters([{ ...read, supplement: { ...read.supplement!, writtenFor: 'Written for Fen Rules, Advanced', requires: ['fen-advanced'] } }], 'fen', {})!;
  }

  // Purpose: only the setting itself is headed "The setting."; an add-on says whose it is, with no choices too.
  it('is headed with the setting it was written for', () => {
    expect(addOn().head).toBe('Written for Fen Rules, Advanced. 10 choices, 1 on.');
    expect(addOn({}, { ...FEN, options: [] }).head).toBe('Written for Fen Rules, Advanced. No choices.');
  });

  // Purpose: the app tells an add-on by the pack it needs, never by `prefers` alone: a pack that needs no other pack is
  // the setting itself, whatever it prefers.
  it('tells an add-on by the pack it needs', () => {
    const read = source();
    const prefersOnly = settingChapters([{ ...read, supplement: { ...read.supplement!, writtenFor: 'Written for Fen Rules, Advanced' } }], 'fen')!;
    expect(prefersOnly.head).toBe('The setting. 10 choices, 1 on.');
  });

  /** The setting the add-on is written for, as a second source: one kindred of its own, allowed unless stored off. */
  function withSetting(addOnSource: RuleSource, settingChoices: Record<string, string> = {}): RuleSource[] {
    const read = source(settingChoices, {
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { id: 'fen-advanced', name: 'Fen Rules, Advanced', kind: 'setting' },
      groups: [{ id: 'old-kin', name: 'Old kindreds', mode: 'pickMany', of: 'races' }],
      parts: [{ id: 'old-rules', name: 'Old rules', kind: 'rules' }],
      races: [{ id: 'moss-kin', name: 'Moss-kin', part: 'old-rules', group: 'old-kin' }],
    });
    return [{ ...read, packId: 'fen-advanced' }, addOnSource];
  }
  const KIN_LIST = { ...FEN, groups: [...FEN.groups, { id: 'allowed-kin', name: 'Allowed kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' }], races: many(10, 'kin', 'kindred-traits').map((r) => ({ ...r, group: 'allowed-kin' })) };
  const listIn = (tree: SettingTree) => [...tree.chapters.flatMap((c) => c.rows), ...tree.loose].find((r) => r.kind === 'pick');
  const asAddOn = (read: RuleSource, requires: boolean): RuleSource => ({ ...read, supplement: { ...read.supplement!, writtenFor: 'Written for Fen Rules, Advanced', ...(requires ? { requires: ['fen-advanced'] } : {}) } });

  // Purpose: an add-on's pick lists start off, as a supplement's (sp-3): only the setting's own start allowed.
  it('starts its pick lists off', () => {
    expect(chapter(addOn({}, KIN_LIST), 'Kindreds')).toContain('Allowed kindreds | Changes Kindreds and their traits | 0 of 10 allowed');
    // Off until allowed is not "nobody can make a character" while the setting's own kindred still is ("Count every pack").
    expect(listIn(settingChapters(withSetting(asAddOn(source({}, KIN_LIST), true)), 'fen')!)).toMatchObject({ allowed: 0, nobody: '' });
  });

  // Purpose: a pack named for its setting by `prefers` alone keeps an add-on's lists (ruled "Keep as add-on", 4
  // December): they start off (sp-3), and with its setting attached its none allowed is not "nobody can make a
  // character" (review finding 1 of #459).
  it('says nothing of nobody for a pack written for its setting by prefers alone', () => {
    expect(listIn(settingChapters(withSetting(asAddOn(source({}, KIN_LIST), false)), 'fen')!)).toMatchObject({ allowed: 0, nobody: '' });
  });

  // Purpose: when no attached pack allows a kindred, the add-on's own list says so too, as the setting's does
  // ("Count every pack", ruled 4 December).
  it('says nobody can make a character when no pack allows any', () => {
    const sources = withSetting(asAddOn(source({}, KIN_LIST), true), { '$pick:moss-kin': 'off' });
    const nobody = { allowed: 0, nobody: 'No kindred is allowed: nobody can make a character.' };
    expect(listIn(settingChapters(sources, 'fen')!)).toMatchObject(nobody);
    expect(listIn(settingChapters(sources, 'fen-advanced')!)).toMatchObject(nobody);
  });
});

describe('a pick list limiting no core rule', () => {
  // Purpose: a list whose group sits under a chapter's second-level group is drawn at the end of that chapter, not
  // above every chapter with the loose rows (review finding 4 of #459). The pack reader reads a third level as a
  // heading, so the groups are set here past it, as the tree must take whatever groups it is given.
  it("sits in its chapter when its group is under the chapter's sub-group", () => {
    const pack = {
      ...FEN,
      groups: [...FEN.groups, { id: 'fight-kin', name: 'Fighting kindreds', parentId: 'fights', mode: 'pickMany', of: 'races' }],
      races: [{ id: 'mud-kin', name: 'Mud-kin', group: 'fight-kin' }],
    };
    const read = source({}, pack);
    const groups = read.supplement!.groups!.map((g) => (g.id === 'fight-kin' ? { ...g, parentId: 'other-fights' } : g));
    const tree = settingChapters([{ ...read, supplement: { ...read.supplement!, groups } }], 'fen')!;
    expect(chapter(tree, 'Fights').at(-1)).toBe('Fighting kindreds | 1 of 1 allowed');
    expect(tree.loose.filter((r) => r.kind === 'pick')).toEqual([]);
  });
});

describe('the counting rule, with pick lists', () => {
  // Purpose: members off are named by kind on a tablet and counted together on a phone, before the toolkit (62-1, Q-crit-2).
  it('says what is off', () => {
    const off = { kind: 'rule' as const, on: false, way: '' };
    const lists = [{ of: 'classes' as const, members: 999, allowed: 0 }, { of: 'races' as const, members: 10, allowed: 9 }];
    expect(choiceCounts([off], [{ on: false }], lists)).toMatchObject({ line: '1 choice, none on; 999 classes off; 1 kindred off; GM toolkit off', short: '1 choice, none on; 1000 off; GM toolkit off' });
    expect(choiceCounts([off], [], [{ of: 'classes', members: 12, allowed: 12 }]).line).toBe('1 choice, none on');
  });
});
