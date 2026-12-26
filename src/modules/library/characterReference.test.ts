// The Player tab's Reference, read (#1840; docs/specs/player-tab.md, PLT7; page 99, 99-P15 to P17): which section stands
// in which chapter. The invented pack of the mark's own ticket (#1829) and two small ones beside it (hard rule 2).
import { describe, expect, it } from 'vitest';
import reedMarsh from '../../../scripts/fixtures/character-rules.fixture.json';
import { characterReference } from './characterReference.ts';
import { readOptions } from './options.ts';
import { readPackJson } from './packFile.ts';
import type { RuleSource } from './ruleGroups.ts';
import type { ResolvedEntry } from './stack.ts';

type Off = { optionOff: string; offLabel?: string };
/** A pack file as a campaign's source, some of its entries switched off. */
function pack(packId: string, file: Record<string, unknown>, off: Record<string, Off> = {}, choices: Record<string, string> = {}): { source: RuleSource; entries: ResolvedEntry[] } {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, ...file }));
  if (!read.ok) throw new Error(read.message);
  const { parts, groups, entries: own, meta } = read.pack;
  const entries = own.map((e) => ({ ...e, packId, ...(off[e.packEntryId] ?? {}) })) as unknown as ResolvedEntry[];
  const requires = (file.meta as { requires?: string[] }).requires;
  const source: RuleSource = { packId, name: meta.name, shortName: meta.name, kind: 'setting', rules: readOptions(own), choices, supplement: { parts: parts ?? [], ...(groups ? { groups } : {}), entries, writtenFor: '', ...(requires ? { requires } : {}) } };
  return { source, entries };
}
const chaptersOf = (...packs: ReturnType<typeof pack>[]) => characterReference(packs.map((p) => p.source), (id) => packs.find((p) => p.source.packId === id)?.entries ?? []);
const titles = (...packs: ReturnType<typeof pack>[]) => chaptersOf(...packs).map((c) => [c.name, ...c.packs.map((p) => [p.name, ...p.sections.map((s) => s.title)])]);
const keys = (...packs: ReturnType<typeof pack>[]) => chaptersOf(...packs).flatMap((c) => c.packs.flatMap((p) => p.sections.map((s) => s.key)));

const mark = (chapter: string, place?: number) => ({ rulesFor: 'character', chapter, ...(place ? { place } : {}) });
const panel = (id: string, title: string, more: Record<string, unknown> = {}) => ({ id, title, entries: [{ text: `Words of ${title}.` }], ...more });
const klass = (id: string, name: string, more: Record<string, unknown> = {}) => ({ id, name, ...more });

/** "Fen": a chapter of rules, then a marked list of classes. */
const FEN = {
  meta: { id: 'fen', name: 'Fen', kind: 'setting' },
  groups: [{ id: 'you', name: 'Your character' }, { id: 'classes', name: 'Classes', ...mark('classes', 1) }, { id: 'rising', name: 'Rising in level' }],
  parts: [{ id: 'winter', name: 'Winter', kind: 'rules', group: 'rising', ...mark('rising') }],
  options: [{ id: 'hard-winters', name: 'Hard winters', part: 'winter', notes: 'Each winter costs a friend.', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
  classes: [klass('warden', 'Warden', { group: 'classes' }), klass('witch', 'Witch', { group: 'classes' }), klass('hermit', 'Hermit')],
  gmReference: [panel('trades', 'Trades', mark('you', 3)), panel('scores', 'Scores', mark('you', 1)), panel('drowned', 'The drowned', { ...mark('you', 2), gmOnly: true })],
};
/** "Eel Market": a supplement with a class of its own and a rule in the setting's chapters, and a chapter of its own. */
const EEL = {
  meta: { id: 'eel', name: 'Eel Market', kind: 'setting', requires: ['fen'] },
  parts: [{ id: 'two', name: 'Two classes', kind: 'rules', ...mark('classes', 1) }],
  classes: [klass('pirate', 'Pirate', { part: 'two' }), klass('alchemist', 'Alchemist', { group: 'classes' })],
  gmReference: [panel('childhoods', 'Childhoods', mark('Your character')), panel('stalls', 'Stalls', mark('Market days')), panel('bribes', 'Bribes', { ...mark('Bribery'), gmOnly: true })],
};

describe('what stands in Reference (#1840)', () => {
  // Purpose: the chapters stand in the setting's order and the sections by their place, a panel's, a part's, a group's
  // and one entry's mark alike, in the invented pack of #1829.
  it('sets the invented pack in its chapters', () => {
    expect(titles(pack('rm', reedMarsh))).toEqual([
      ['Making a marsher', [null, 'Rolling scores', 'Left-handed marshers']],
      ['Growing older', [null, 'Years on the water']],
    ]);
  });

  // Purpose: each class of a marked group is a section, one outside it is not; a supplement's sections stand after the
  // setting's under its name, and a chapter only it has stands last.
  it('gives the classes of a marked list, and a supplement’s under its name', () => {
    expect(titles(pack('eel', EEL), pack('fen', FEN))).toEqual([
      ['Your character', [null, 'Scores', 'Trades'], ['Eel Market', 'Childhoods']],
      ['Classes', [null, 'Warden', 'Witch'], ['Eel Market', 'Pirate', 'Alchemist']],
      ['Rising in level', [null, 'Hard winters']],
      ['Market days', ['Eel Market', 'Stalls']],
    ]);
  });

  // Purpose: a small pack with no chapters above the setting in the order does not take the setting's place.
  it('reads the chapters of the pack that has them', () => {
    const small = pack('small', { meta: { id: 'small', name: 'House rules', kind: 'setting' }, gmReference: [panel('oaths', 'Oaths', mark('you'))] });
    expect(titles(small, pack('fen', FEN))[0]).toEqual(['Your character', [null, 'Scores', 'Trades'], ['House rules', 'Oaths']]);
  });

  // Purpose (hard rule 5): a rule the GM keeps, in the middle of a chapter or alone in one, leaves nothing: what is read
  // is the same as of a pack that never had it.
  it('says nothing of what the GM keeps', () => {
    const without = (file: typeof FEN | typeof EEL) => ({ ...file, gmReference: file.gmReference.filter((p) => !('gmOnly' in p)) });
    const said = JSON.stringify(chaptersOf(pack('fen', FEN), pack('eel', EEL)));
    expect(said).toBe(JSON.stringify(chaptersOf(pack('fen', without(FEN)), pack('eel', without(EEL)))));
    expect(said).not.toMatch(/drowned|Bribe/);
  });

  // Purpose: the GM's device holds a class with the fields the pack hides and the list that names them (the import lists
  // a credit line there), a player's holds neither: both read the same section. A mark that is no list shuts the class.
  it('reads a class with hidden fields as the player does', () => {
    const file = (more: Record<string, unknown>) => ({ ...FEN, classes: [klass('warden', 'Warden', { group: 'classes', blurb: 'Keeps the lamps.', ...more })] });
    const gm = pack('fen', file({ provenance: 'Drawn by a friend', secret: 'The lamps are bait.', gmOnly: ['secret'] }));
    expect(gm.entries.find((e) => e.kind === 'class')!.data.gmOnly).toEqual(['secret', 'provenance']);
    const said = JSON.stringify(chaptersOf(gm));
    expect(said).toContain('Keeps the lamps.');
    expect(said).toBe(JSON.stringify(chaptersOf(pack('fen', file({})))));
    expect(keys(pack('fen', file({ gmOnly: true }))).filter((key) => key.startsWith('class:'))).toEqual([]);
  });

  // Purpose: what an option switches off is read, marked off; what the campaign does not allow, or its pack no longer
  // has, is not read at all.
  it('marks a switched-off rule, and leaves out what the campaign does not have', () => {
    const states = (off: Record<string, Off>, choices = {}) => chaptersOf(pack('fen', FEN, off, choices)).flatMap((c) => c.packs.flatMap((p) => p.sections.map((s) => [s.title, s.off])));
    expect(states({})).toEqual([['Scores', false], ['Trades', false], ['Warden', false], ['Witch', false], ['Hard winters', true]]);
    expect(states({}, { 'hard-winters': 'on' }).at(-1)).toEqual(['Hard winters', false]);
    expect(states({ witch: { optionOff: 'covens=on', offLabel: 'Off: Covens' }, trades: { optionOff: 'covens=on', offLabel: 'Off: Covens' } }).filter(([, off]) => off)).toEqual([['Trades', true], ['Witch', true], ['Hard winters', true]]);
    expect(states({ witch: { optionOff: '$pick:witch' }, warden: { optionOff: 'removed', offLabel: 'Off: no longer in Fen' }, trades: { optionOff: 'removed', offLabel: 'Off: no longer in Fen' } }).map(([title]) => title)).toEqual(['Scores', 'Hard winters']);
  });

  // Purpose: a rules set an option switches off keeps its rules on characters, marked off.
  it('marks the rules of a switched-off rules set', () => {
    const { source, entries } = pack('fen', { ...FEN, classes: [], gmReference: [] });
    const rulesSet = { kind: 'rulesSet', packEntryId: 'core', name: 'Core', packId: 'fen', data: { gmReference: [panel('feasts', 'Feasts', mark('you'))] }, optionOff: 'feasts=on', offLabel: 'Off: Feasts' } as unknown as ResolvedEntry;
    expect(characterReference([source], () => [...entries, rulesSet]).flatMap((c) => c.packs.flatMap((p) => p.sections.map((s) => [s.key, s.off])))).toEqual([['core:feasts', true], ['option:hard-winters', true]]);
  });

  // Purpose: a pin finds its section again after an update of the pack puts others before it: no key is a place in a list.
  it('keeps each key when the pack’s order changes', () => {
    const moved = structuredClone(reedMarsh);
    moved.gmReference.reverse();
    moved.gmReference[0]!.entries.unshift({ heading: 'Mud', text: 'Mud is deep.' });
    expect(keys(pack('rm', reedMarsh))).toEqual(['rm-rolling', 'rm-mixed:Left-handed marshers', 'rm-years']);
    expect(keys(pack('rm', moved))).toEqual(keys(pack('rm', reedMarsh)));
    expect(keys(pack('fen', { ...FEN, classes: [...FEN.classes].reverse() })).filter((k) => k.startsWith('class:')).sort()).toEqual(['class:warden', 'class:witch']);
  });

  // Purpose: panels of a rules set with no id are known by their titles, and two of one title are both read.
  it('reads every panel that has no id', () => {
    const { source, entries } = pack('fen', { ...FEN, classes: [], gmReference: [] });
    const say = (title: string, text: string) => ({ title, entries: [{ text }], ...mark('you') });
    const rulesSet = { kind: 'rulesSet', packEntryId: 'core', name: 'Core', packId: 'fen', data: { gmReference: [say('Oaths', 'One.'), say('Oaths', 'Two.'), say('Feasts', 'Three.')] } } as unknown as ResolvedEntry;
    expect(characterReference([source], () => [...entries, rulesSet]).flatMap((c) => c.packs.flatMap((p) => p.sections.map((s) => s.key)))).toEqual(['core:Oaths', 'core:1', 'core:Feasts', 'option:hard-winters']);
  });

  // Purpose: with no mark in any pack there is no chapter, so the tile stays grey.
  it('gives no chapter with no mark', () => {
    expect(chaptersOf(pack('fen', { meta: FEN.meta, groups: [{ id: 'you', name: 'Your character' }], classes: [klass('warden', 'Warden', { group: 'you' })], gmReference: [panel('scores', 'Scores')] }))).toEqual([]);
  });
});
