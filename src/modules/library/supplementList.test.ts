import { describe, expect, it } from 'vitest';
import { readPackJson } from './packFile.ts';
import { readOptions } from './options.ts';
import type { RuleSource } from './ruleGroups.ts';
import { notInCampaignWords, partFold, partHolds, partToastWords, type PartRow } from './partRows.ts';
import {
  pickCountWords,
  pickMembers,
  pickOneChoices,
  pickVisit,
  pickVisitWords,
  settingNameFor,
  storedPrefers,
  supplementLayout,
  supplementSourceLine,
  writtenForWords,
  type SupplementItem,
} from './supplementList.ts';

// Invented content only (hard rule 2). "The Reed Zine" is the supplement (`reed-zine`), written for "Fen Rules,
// Advanced" (`fen-rules`), the setting.

const zine = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 3,
    meta: { id: 'reed-zine', name: 'The Reed Zine, issues 1 to 7', kind: 'homebrew', prefers: 'fen-rules' },
    groups: [
      { id: 'characters', name: 'Characters' },
      { id: 'new-classes', name: 'New classes', parentId: 'characters', mode: 'pickMany', of: 'classes' },
      { id: 'new-kindreds', name: 'New kindreds', parentId: 'characters', mode: 'pickMany', of: 'races' },
      { id: 'magic', name: 'Magic' },
      { id: 'casting', name: 'Spell casting', parentId: 'magic', mode: 'pickOne' },
      { id: 'fights', name: 'Fights, equipment and treasure' },
    ],
    parts: [
      { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
      { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit' },
      { id: 'herbs', name: 'Fen herbs and remedies', kind: 'toolkit' },
      { id: 'abbey', name: 'The Drowned Abbey', kind: 'adventure' },
    ],
    options: [
      { id: 'start-zero', name: 'Start at level 0', part: 'reed-1', group: 'characters', changeLater: 'lock', source: 'Reed Zine 5, p. 30', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
      {
        id: 'zine-casting', name: 'Spell casting', part: 'reed-1', group: 'casting', source: 'Reed Zine 6, p. 14',
        choices: [{ id: 'setting', name: "The setting's way", short: 'Setting' }, { id: 'tiring', name: 'Tiring' }, { id: 'wild', name: 'Wild' }],
      },
      { id: 'cantrips', name: 'Cantrips', part: 'reed-1', group: 'magic', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
      { id: 'scrolls', name: 'Scrolls read by anyone', part: 'reed-1', group: 'magic', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
      { id: 'sharp-reeds', name: 'Sharp reeds', part: 'reed-1', group: 'fights', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
      { id: 'rising-water', name: 'Rising water', part: 'abbey', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
    ],
    classes: [
      { id: 'reed-witch', name: 'Reed witch', part: 'reed-1', group: 'new-classes', description: 'A healer of the fens.', notes: 'Sleeps in the reeds.' },
      { id: 'heron-knight', name: 'Heron knight', part: 'reed-1', group: 'new-classes', source: 'Reed Zine 4, p. 2' },
    ],
    races: [{ id: 'moss-kin', name: 'Moss-kin', part: 'reed-1', group: 'new-kindreds' }],
    statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', part: 'marsh' }],
    items: [{ id: 'mire-moss', name: 'Mire moss', part: 'herbs' }],
    ...extra,
  });

const readOk = (text: string) => {
  const read = readPackJson(text);
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

/** The zine as a rule source, its choices as given (allowed parts and picks under their reserved keys among them). */
function zineSource(choices: Record<string, string> = {}, text = zine()): RuleSource {
  const pack = readOk(text);
  return {
    packId: 'zine-pack',
    name: pack.meta.name,
    shortName: 'Reed Zine',
    kind: 'homebrew',
    rules: readOptions(pack.entries),
    choices,
    ...(pack.parts ? { supplement: { parts: pack.parts, ...(pack.groups ? { groups: pack.groups } : {}), entries: pack.entries, writtenFor: 'Written for Fen Rules, Advanced', formatVersion: pack.meta.formatVersion } } : {}),
  };
}

const names = (items: readonly SupplementItem[]) => items.map((i) => (i.kind === 'rule' ? i.rule.name : `${i.group.name} (pick list)`));

describe('a supplement on the Optional rules list', () => {
  // Purpose: the head says what the supplement holds, by kind, and how much is on, with nothing on when it is attached
  // (sp-3), and "Written for" as given; the adventure's own rule is the adventure's, not one of the 6 rules (56-1).
  it('says what it holds and how much is on', () => {
    const layout = supplementLayout(zineSource())!;
    expect(layout.holds).toBe('7 rules, 2 toolkit, 1 adventure, none on');
    expect(layout.writtenFor).toBe('Written for Fen Rules, Advanced');
    expect(layout.rules?.count).toBe('7, none on');
    expect(layout.toolkit?.count).toBe('2, none allowed');
    expect(layout.adventures?.count).toBe('1, none allowed');
  });

  // Purpose: a rule switched on, a pick list with a member allowed and a toolkit article allowed each count once as on,
  // read from the rules and the parts, never from the choices' reserved keys (C-1 A; 56-3's "6 on").
  it('counts what is on from the rules and the parts', () => {
    const layout = supplementLayout(zineSource({ cantrips: 'on', '$pick:reed-witch': 'on', '$part:marsh': 'on', '$part:gone': 'on' }))!;
    expect(layout.holds).toBe('7 rules, 2 toolkit, 1 adventure, 3 on');
    expect(layout.rules?.count).toBe('7, 2 on');
    expect(layout.toolkit?.count).toBe('2, 1 allowed');
    expect(layout.rules?.topics.map((t) => t.count)).toEqual(['3 rules, 1 on', '3 rules, 1 on', '1 rule, none on']);
  });

  // Purpose: the rules sit under their topics in the pack's order, one indent at most: a pick list and a pick-one sit
  // in their heading's rows, first; three topics are folds, and a topic holding a choice opens first (56-1).
  it('puts each rule under its topic, one indent', () => {
    const rules = supplementLayout(zineSource())!.rules!;
    expect(rules.topics.map((t) => [t.name, names(t.items), t.startOpen])).toEqual([
      ['Characters', ['New classes (pick list)', 'New kindreds (pick list)', 'Start at level 0'], true],
      ['Magic', ['Spell casting', 'Cantrips', 'Scrolls read by anyone'], true],
      ['Fights, equipment and treasure', ['Sharp reeds'], false],
    ]);
    expect(rules.loose).toEqual([]);
    expect(rules.foldTopics).toBe(true);
    const pick = rules.topics[0]!.items[0]!;
    expect(pick).toMatchObject({ kind: 'pick', members: 2, allowed: 0, on: false });
    expect(rules.topics[1]!.items.find((i) => i.kind === 'rule' && i.rule.id === 'zine-casting')).toMatchObject({ pickOne: true });
  });

  // Purpose: a topic's timing is said once, the one most of its rows share (a pick list changes any time); a row that
  // differs says its own at the end of its source line, and a pick-one says "Pick one." first (C3; 56's words).
  it('says the timing once, and a differing row its own', () => {
    const rules = supplementLayout(zineSource())!.rules!;
    expect(rules.topics.map((t) => t.when)).toEqual(['Can change any time', 'Can change any time', 'Can change any time']);
    const startZero = rules.topics[0]!.items[2]!;
    const casting = rules.topics[1]!.items[0]!;
    if (startZero?.kind !== 'rule' || casting.kind !== 'rule') throw new Error('rules expected');
    expect(supplementSourceLine(startZero, 'Reed Zine')).toBe('Reed Zine 5, p. 30. Until the campaign starts');
    expect(supplementSourceLine(casting, 'Reed Zine')).toBe('Pick one. Reed Zine 6, p. 14');
  });

  // Purpose: with two topics or fewer the topics are plain headings, not folds (sp-10, C2).
  it('shows two topics as plain headings', () => {
    const text = zine();
    const pack = JSON.parse(text) as { groups: { id: string }[]; options: { group?: string }[] };
    pack.groups = pack.groups.filter((g) => g.id !== 'fights');
    pack.options = pack.options.map((o) => (o.group === 'fights' ? { ...o, group: 'magic' } : o));
    expect(supplementLayout(zineSource({}, JSON.stringify(pack)))!.rules!.foldTopics).toBe(false);
  });

  // Purpose: a supplement with no toolkit and no adventure draws no such kind, and its head doesn't name them (38).
  it('draws no empty kind', () => {
    const text = JSON.stringify({ ...JSON.parse(zine()), parts: [{ id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' }], statBlocks: [], items: [], options: JSON.parse(zine()).options.slice(0, 5) });
    const layout = supplementLayout(zineSource({}, text))!;
    expect(layout.toolkit).toBeNull();
    expect(layout.adventures).toBeNull();
    expect(layout.holds).toBe('7 rules, none on');
  });

  // Purpose: a pack without parts has no layout, so it draws as today (38).
  it('leaves a pack without parts as it is', () => {
    const plain = JSON.stringify({ format: 'tabletop-pack', formatVersion: 1, meta: { name: 'Moss Rules', kind: 'setting' }, options: [{ id: 'cantrips', name: 'Cantrips', category: 'Magic', choices: [{ id: 'off' }, { id: 'on' }] }] });
    expect(supplementLayout(zineSource({}, plain))).toBeNull();
  });

  // Purpose: a rule naming neither a group nor a category sits under the kind itself, saying its own timing.
  it('keeps a rule in no topic under the kind', () => {
    const pack = JSON.parse(zine()) as { options: Record<string, unknown>[] };
    pack.options.push({ id: 'lantern-oil', name: 'Lanterns need oil', part: 'reed-1', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] });
    const rules = supplementLayout(zineSource({}, JSON.stringify(pack)))!.rules!;
    expect(names(rules.loose)).toEqual(['Lanterns need oil']);
    expect(rules.loose[0]).toMatchObject({ when: 'Can change any time' });
  });
});

describe('the words around a supplement', () => {
  // Purpose: "Written for" names the preferred setting by its name; on another setting it adds the warning, and nothing
  // else changes (sp-9); a setting nobody has is named by its id, as a missing `requires` is.
  it('says what it was written for', () => {
    const fen = { refId: 'fen-rules', name: 'Fen Rules, Advanced' };
    const moss = { refId: 'moss-rules', name: 'Moss Rules' };
    // The attached packs as one value (ap4-3) finds the pack `prefers` names.
    const attached = (...links: (typeof fen)[]) => ({ find: (id: string) => links.find((l) => l.refId === id) });
    expect(writtenForWords('fen-rules', attached(fen))).toBe('Written for Fen Rules, Advanced');
    expect(writtenForWords('fen-rules', attached(moss), [fen, moss])).toBe('Written for Fen Rules, Advanced; some rules may not fit.');
    expect(writtenForWords('fen-rules', attached(moss))).toBe('Written for fen-rules; some rules may not fit.');
    expect(writtenForWords(undefined, attached(fen))).toBe('');
    expect(storedPrefers({ prefers: ' fen-rules ' })).toBe('fen-rules');
    expect(storedPrefers({})).toBeUndefined();
  });

  // Purpose: an add-on that names its setting only as the pack it needs is written for that setting, with nothing for
  // its author to add; `prefers` still wins where both are given (Q3 of the sitting of 4 December).
  it('reads an add-on as written for the pack it needs', () => {
    expect(storedPrefers({ requires: [{ packId: 'fen-rules', minVersion: '1.0' }] })).toBe('fen-rules');
    expect(storedPrefers({ requires: ['fen-rules'], prefers: 'moss-rules' })).toBe('moss-rules');
    expect(storedPrefers({ requires: [] })).toBeUndefined();
  });

  // Purpose: a pick-one's first choice is shown by the attached setting's name, its short label dropped so a segment
  // says the name (C10); with no setting attached it keeps its own name.
  it("names a pick-one's first choice by the setting", () => {
    const zineRules = zineSource();
    const casting = zineRules.rules.find((r) => r.id === 'zine-casting')!;
    const setting: RuleSource = { packId: 'fen-pack', name: 'Fen Rules, Advanced', shortName: 'Fen Rules', kind: 'setting', rules: [], choices: {} };
    const name = settingNameFor(casting, zineRules.packId, [setting, zineRules]);
    expect(name).toBe('Fen Rules, Advanced');
    expect(pickOneChoices(casting.choices, name).map((c) => [c.name, c.short])).toEqual([
      ['Fen Rules, Advanced', undefined],
      ['Tiring', undefined],
      ['Wild', undefined],
    ]);
    expect(settingNameFor(casting, zineRules.packId, [zineRules])).toBe('');
    expect(pickOneChoices(casting.choices, '')[0]!.name).toBe("The setting's way");
  });

  // Purpose: another supplement on top of the stack, read as a setting by its kind, is never named as the setting;
  // the setting below it is.
  it('never names another supplement as the setting', () => {
    const zineRules = zineSource();
    const casting = zineRules.rules.find((r) => r.id === 'zine-casting')!;
    const other: RuleSource = { ...zineSource(), packId: 'other-zine', name: 'The Heron Zine', kind: 'setting' };
    const setting: RuleSource = { packId: 'fen-pack', name: 'Fen Rules, Advanced', shortName: 'Fen Rules', kind: 'setting', rules: [], choices: {} };
    expect(settingNameFor(casting, zineRules.packId, [other, zineRules, setting])).toBe('Fen Rules, Advanced');
  });

  // Purpose: a setting that has parts of its own (its chapters) is still named as the setting.
  it('names a setting with parts as the setting', () => {
    const zineRules = zineSource();
    const casting = zineRules.rules.find((r) => r.id === 'zine-casting')!;
    const setting: RuleSource = {
      packId: 'fen-pack', name: 'Fen Rules, Advanced', shortName: 'Fen Rules', kind: 'setting', rules: [], choices: {},
      supplement: { parts: [{ id: 'magic', name: 'Casting', kind: 'rules' }], entries: [], writtenFor: '' },
    };
    expect(settingNameFor(casting, zineRules.packId, [zineRules, setting])).toBe('Fen Rules, Advanced');
  });
});

describe('a pick list (C3; 56-2)', () => {
  // Purpose: a pick list's members come in the pack's order, each with its name, its own page or else the part it comes
  // in, what it is (for its ⓘ), and allowed only when the campaign stores it on (nothing stored: none, sp-3).
  it('lists its members, allowed only when stored on', () => {
    const source = zineSource({ '$pick:heron-knight': 'on', '$pick:reed-witch': 'off' });
    const group = source.supplement!.groups!.find((g) => g.id === 'new-classes')!;
    const read = { ...source, supplement: source.supplement! };
    expect(pickMembers(group, read)).toEqual([
      { id: 'reed-witch', name: 'Reed witch', source: 'Reed Zine 1', about: 'A healer of the fens. Sleeps in the reeds.', allowed: false },
      { id: 'heron-knight', name: 'Heron knight', source: 'Reed Zine 4, p. 2', about: '', allowed: true },
    ]);
    expect(pickMembers(group, { ...read, choices: {} }).filter((m) => m.allowed)).toEqual([]);
  });

  // Purpose: on the Rules tab each member says who uses it, asked by its kind and id (#328); set-up asks no one.
  it('says who uses each member when asked', () => {
    const source = zineSource();
    const group = source.supplement!.groups!.find((g) => g.id === 'new-classes')!;
    const asked: string[] = [];
    const read = { ...source, supplement: source.supplement! };
    const members = pickMembers(group, read, (key) => (asked.push(key), key === 'class/reed-witch' ? ['Wren'] : []));
    expect(members.map((m) => m.usedBy)).toEqual([['Wren'], []]);
    expect(asked).toEqual(['class/reed-witch', 'class/heron-knight']);
    expect(pickMembers(group, read).every((m) => m.usedBy === undefined)).toBe(true);
  });

  // Purpose: the row's button and the pop-up's head say how many are allowed of how many (56's words table), 0 and 999
  // included.
  it('says how many are allowed', () => {
    expect(pickCountWords(0, 16)).toBe('0 of 16 allowed');
    expect(pickCountWords(3, 16)).toBe('3 of 16 allowed');
    expect(pickCountWords(999, 999)).toBe('999 of 999 allowed');
  });

  // Purpose: a visit's one toast says what it allowed and removed in 56's words ("Allowed 3 kin-classes.", "Allowed 3
  // kin-classes, removed 1."); one member is named; a visit that only removed says so; one that changed nothing says
  // nothing, so no toast shows.
  it("words a visit's one toast", () => {
    expect(pickVisitWords('Kin-classes', ['Lantern Warden', 'Mire-dancer', 'Stone-sleeper'], [])).toBe('Allowed 3 kin-classes.');
    expect(pickVisitWords('Kin-classes', ['Lantern Warden', 'Mire-dancer', 'Stone-sleeper'], ['Toad-speaker'])).toBe('Allowed 3 kin-classes, removed 1.');
    expect(pickVisitWords('Kin-classes', ['Lantern Warden'], [])).toBe('Allowed Lantern Warden.');
    expect(pickVisitWords('New kindreds', [], ['Moss-kin', 'Ash-kin'])).toBe('Removed 2 new kindreds.');
    expect(pickVisitWords('New kindreds', [], ['Moss-kin'])).toBe('Switched off Moss-kin.');
    expect(pickVisitWords('Kin-classes', [], [])).toBe('');
  });

  // Purpose: a visit that switched off a member characters use names them (56-3, #328): one member alone is 56's
  // toast, "Switched off Ash-kin. Wren and Pell use it."; in a larger visit the member is named after the visit's
  // words, and two or more in use say "them".
  it('names who uses a member switched off', () => {
    const ash = { name: 'Ash-kin', users: ['Wren', 'Pell'] };
    expect(pickVisitWords('New kindreds', [], ['Ash-kin'], [ash])).toBe('Switched off Ash-kin. Wren and Pell use it.');
    expect(pickVisitWords('New kindreds', [], ['Ash-kin'], [{ name: 'Ash-kin', users: ['Wren', 'Pell', 'Tam', 'Moss', 'Brannoch'] }])).toBe('Switched off Ash-kin. Wren, Pell and 3 more use it.');
    expect(pickVisitWords('New kindreds', ['Heron-folk'], ['Ash-kin'], [ash])).toBe('Allowed Heron-folk, removed 1. Wren and Pell use Ash-kin.');
    expect(pickVisitWords('New kindreds', [], ['Ash-kin', 'Moss-kin'], [ash, { name: 'Moss-kin', users: ['Pell', 'Tam'] }])).toBe('Removed 2 new kindreds. Wren, Pell and 1 more use them.');
  });

  // Purpose: a visit's change is the net one between opening and closing: a member switched on and off again is no
  // change, so Undo never touches it.
  it('nets a visit out', () => {
    expect(pickVisit(['a', 'b'], ['b', 'c', 'd'])).toEqual({ added: ['c', 'd'], removed: ['a'] });
    expect(pickVisit(['a'], ['a'])).toEqual({ added: [], removed: [] });
  });
});

describe('the GM toolkit and Adventures rows (C05; 56-3)', () => {
  // The zine with its articles' sources, a long adventure holding places, creatures and tables, and two own rules.
  const LONG = 'The Drowned Abbey of the Seventeen Lanterns, its undercroft and the river gate';
  const articles = () =>
    zine({
      parts: [
        { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
        { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit', source: 'Reed Zine 2' },
        { id: 'herbs', name: 'Fen herbs and remedies', kind: 'toolkit', source: 'Reed Zine 3' },
        { id: 'abbey', name: LONG, kind: 'adventure', source: 'Reed Zine 3' },
      ],
      options: [
        { id: 'cantrips', name: 'Cantrips', part: 'reed-1', group: 'magic', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
        { id: 'rising-water', name: 'Rising water', part: 'abbey', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
        { id: 'lamp-oil', name: 'Lamp oil runs short', part: 'abbey', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] },
      ],
      statBlocks: [
        ...['bog-lurker', 'mire-hound', 'reed-cat'].map((id) => ({ id, name: id, part: 'marsh' })),
        { id: 'drowned-monk', name: 'Drowned monk', part: 'abbey' },
      ],
      items: [{ id: 'mire-moss', name: 'Mire moss', part: 'herbs' }, { id: 'eel-oil', name: 'Eel oil', part: 'herbs' }],
      tables: [
        { id: 'marsh-encounters', name: 'Marsh encounters', part: 'marsh', rows: [] },
        { id: 'abbey-1', name: 'Abbey wandering', part: 'abbey', rows: [] },
        { id: 'abbey-2', name: 'Abbey treasure', part: 'abbey', rows: [] },
      ],
      locations: [
        { id: 'abbey-grounds', name: 'The abbey grounds', type: 'site', part: 'abbey' },
        { id: 'nave', name: 'The nave', type: 'area', parentId: 'abbey-grounds', part: 'abbey' },
        { id: 'crypt', name: 'The crypt', type: 'area', parentId: 'abbey-grounds', part: 'abbey' },
      ],
    });

  // Purpose: each article's row says its source, then what it holds in 56's words ("3 creatures, 1 table"; places
  // first, by the screen's word for their type), its own rules left out of that line.
  it('says what each article holds', () => {
    const layout = supplementLayout(zineSource({}, articles()))!;
    expect(layout.toolkit?.rows.map((r) => [r.part.name, r.meta, r.allowed])).toEqual([
      ['Marsh creatures', 'Reed Zine 2. 3 creatures, 1 table', false],
      ['Fen herbs and remedies', 'Reed Zine 3. 2 things', false],
    ]);
    expect(layout.adventures?.rows[0]?.meta).toBe('Reed Zine 3. 1 area, 2 locations, 1 creature, 2 tables');
  });

  // Purpose: an article's places are counted by their pack's format version (lb-18): before version 4 `site` is an
  // area and `area` a location; in version 4 the words are read as written.
  it('counts places in the words of their pack’s version', () => {
    const places = (types: string[]) => types.map((type) => ({ kind: 'location', data: { type } }));
    expect(partHolds(places(['site', 'area', 'area']), 3)).toBe('1 area, 2 locations');
    expect(partHolds(places(['area', 'location', 'location']), 4)).toBe('1 area, 2 locations');
  });

  // Purpose: an article that holds nothing says only its source, and one without a source only what it holds.
  it('leaves out what an article has not', () => {
    expect(partHolds([])).toBe('');
    expect(partHolds([{ kind: 'statBlock', data: {} }, { kind: 'option', data: {} }])).toBe('1 creature');
    expect(partHolds([{ kind: 'location', data: { type: 'region' } }, { kind: 'location', data: { type: 'area', hex: '0101' } }, { kind: 'map', data: {} }])).toBe('1 region, 1 hex, 1 map');
  });

  // Purpose: an adventure's own rules are listed with it, each saying "From <adventure>" (sp-13), and are counted
  // neither among the Optional rules (Cantrips and the two pick lists) nor in the head; allowed, they start on with it (sp-4, through the stored choices).
  it('lists an adventure’s own rules under it, from the adventure', () => {
    const off = supplementLayout(zineSource({}, articles()))!;
    expect(off.holds).toBe('3 rules, 2 toolkit, 1 adventure, none on');
    expect(off.adventures?.rows[0]?.rules.map((r) => [r.rule.name, r.on])).toEqual([['Rising water', false], ['Lamp oil runs short', false]]);
    const on = supplementLayout(zineSource({ '$part:abbey': 'on', 'rising-water': 'on', 'lamp-oil': 'on' }, articles()))!;
    const own = on.adventures!.rows[0]!;
    expect(own.allowed).toBe(true);
    expect(own.rules.map((r) => [supplementSourceLine(r, 'Reed Zine'), r.on])).toEqual([[`From ${LONG}`, true], [`From ${LONG}`, true]]);
    expect(on.holds).toBe('3 rules, 2 toolkit, 1 adventure, 1 on');
    expect(on.rules?.count).toBe('3, none on');
  });

  const rows = (n: number, allowed: readonly number[] = []): PartRow[] =>
    Array.from({ length: n }, (_, i) => ({ part: { id: `a${i + 1}`, name: `Article ${i + 1}`, kind: 'toolkit' }, meta: '', allowed: allowed.includes(i + 1), rules: [] }));
  const ids = (list: readonly PartRow[]) => list.map((r) => r.part.id);

  // Purpose: with nothing allowed, the first two articles show and the rest fold, "28 more, none allowed" (56-1); every
  // allowed article shows wherever it sits, the fold counting what it hides (56-3, C9).
  it('folds the articles not allowed, past the first two', () => {
    const none = partFold(rows(30));
    expect([ids(none.shown), none.folded.length, none.name, none.count]).toEqual([['a1', 'a2'], 28, '28 more', 'none allowed']);
    const some = partFold(rows(30, [1, 2, 17]));
    expect([ids(some.shown), some.name, some.count]).toEqual([['a1', 'a2', 'a17'], '27 more', 'none allowed']);
    expect(partFold(rows(999)).name).toBe('997 more');
  });

  // Purpose: a fold never hides one row alone, and two articles or fewer have no fold at all.
  it('draws no fold for one row left over', () => {
    expect(partFold(rows(3)).folded).toEqual([]);
    expect(partFold(rows(2)).folded).toEqual([]);
    expect(partFold(rows(0)).shown).toEqual([]);
  });

  // Purpose: while the fold is open, a row switched on there stays in it, the fold's count saying so ("1 allowed").
  it('holds the folded rows while the fold is open', () => {
    const held = ids(partFold(rows(6)).folded);
    const after = partFold(rows(6, [4]), held);
    expect([ids(after.folded), after.name, after.count]).toEqual([['a3', 'a4', 'a5', 'a6'], '4 more', '1 allowed']);
  });

  // Purpose: the Rules tab's toast after an article's switch, in page 56's past tense.
  it('words the toast', () => {
    expect(partToastWords('Marsh creatures', true)).toBe('Allowed Marsh creatures.');
    expect(partToastWords('Marsh creatures', false)).toBe('Switched off Marsh creatures.');
  });

  // Purpose: an article switched off that characters hold things from names them (56-3's words, #328); switched on, it
  // names no one.
  it('names who uses an article switched off', () => {
    expect(partToastWords('Fen herbs and remedies', false, ['Wren'])).toBe('Switched off Fen herbs and remedies. Wren uses it.');
    expect(partToastWords('Fen herbs and remedies', true, ['Wren'])).toBe('Allowed Fen herbs and remedies.');
  });

  // Purpose: the library marks an entry of an article the campaign doesn't allow "Not in this campaign", and nothing
  // else: not an entry of an allowed article, of the rules part, or of a pack without parts.
  it('marks an entry of an article not allowed', () => {
    const pack = readOk(articles());
    const zinePack = { packId: 'zine', kind: 'homebrew' as const, optionChoices: { '$part:herbs': 'on' }, parts: pack.parts! };
    const packs = [zinePack, { packId: 'fen', kind: 'setting' as const, optionChoices: {} }];
    expect(notInCampaignWords({ packId: 'zine', data: { part: 'marsh' } }, packs)).toBe('Not in this campaign');
    expect(notInCampaignWords({ packId: 'zine', data: { part: 'herbs' } }, packs)).toBe('');
    expect(notInCampaignWords({ packId: 'zine', data: { part: 'reed-1' } }, packs)).toBe('');
    expect(notInCampaignWords({ packId: 'fen', data: { part: 'marsh' } }, packs)).toBe('');
  });
});
