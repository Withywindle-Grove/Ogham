// The book's whole words of an optional rule (ruleWords.ts; #2493; std-39). Invented content only.
import { describe, expect, it } from 'vitest';
import { TIDE_OPTIONS, TIDE_PANELS, WATCH_TABLE } from '../../testing/ruleWordsPack.ts';
import type { PackEntry } from './packFile.ts';
import { ruleWordsOf, type RuleWords, type WordsPack } from './ruleWords.ts';
import type { CampaignSetting } from './settingInPlay.ts';
import { stepWords } from './stepWords.ts';

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packEntryId: String(data.id), name: String(data.name ?? data.title), data }) as unknown as PackEntry;
const panel = (data: Record<string, unknown>) => entry('gmReferencePanel', data);
const pack = (packId: string, entries: PackEntry[], rules = TIDE_OPTIONS.map(({ id }) => ({ id }))): WordsPack => ({ packId, entries, rules });
const fen = pack('fen', [...TIDE_PANELS.map(panel), entry('table', WATCH_TABLE)]);
const packOf = (id: string) => ({ 'fen-rules': 'fen', 'reed-zine': 'reed' })[id];
const said = (words: RuleWords | undefined) => words?.sections.map((s) => `${s.title}, ${s.entries[0]!.source}`);

describe("the book's words of an optional rule (#2493)", () => {
  // Purpose: a rule has every entry that carries its mark, in the pack's order with its page, those of the GM's own panel
  // included; an entry with two marks is at both rules; a rule no entry names has none.
  it('gives each rule its marked entries in order, with their pages', () => {
    const words = ruleWordsOf([fen], packOf).get('fen')!;
    expect(said(words.tides)).toEqual(['Tides, p. 40', 'High Water in Fog, p. 41', 'Who Calls the Tide, p. 42']);
    expect(said(words.fog)).toEqual(['High Water in Fog, p. 41']);
    expect(words['eel-luck']).toBeUndefined();
    expect(words['night-watch']!.sections[0]!.entries[0]!.tableId).toBe('watch-table');
    expect(words['night-watch']!.tables.map((t) => [t.packId, t.packEntryId])).toEqual([['fen', 'watch-table']]);
  });

  // Purpose: the database gives a pack's panels back in no set order, so they are read by their first page: page 9 before
  // page 40 and not as words sort, and a panel with no page last.
  it("reads a pack's panels by their first page, however they come", () => {
    const late = panel({ id: 'a-late', title: 'Late', entries: [{ heading: 'No page', text: 'x', optionalRule: 'tides' }] });
    const early = panel({ id: 'z-early', title: 'Early', entries: [{ heading: 'Early', text: 'x', source: 'p. 9', optionalRule: 'tides' }] });
    const words = ruleWordsOf([pack('fen', [late, ...[...TIDE_PANELS].reverse().map(panel), early])], packOf).get('fen')!;
    expect(words.tides!.sections.map((s) => s.title)).toEqual(['Early', 'Tides', 'High Water in Fog', 'Who Calls the Tide', 'No page']);
  });

  // Purpose: a pack with no mark, or with a mark that names no rule, gives no words, so its rows show the short line.
  it('gives nothing without a mark that names a rule', () => {
    const plain = panel({ id: 'a', title: 'A', entries: [{ heading: 'Mud', text: 'Mud is mud.' }, { heading: 'Odd', text: 'x', optionalRule: 'no-such-rule' }, { heading: 'Odder', text: 'x', optionalRule: 3 }] });
    expect(ruleWordsOf([pack('fen', [plain])], packOf).size).toBe(0);
  });

  // Purpose: one marked lead inside an entry is read by itself under its own name; where the whole entry carries the same
  // mark, the lead is not read a second time.
  it('reads a marked lead by itself, and never twice', () => {
    const blocks = [{ p: 'Both are old.' }, { lead: 'Fog.', text: 'It comes off the river.', optionalRule: 'fog' }];
    const alone = ruleWordsOf([pack('fen', [panel({ id: 'a', title: 'A', entries: [{ heading: 'Weather', text: { blocks }, source: 'p. 9' }] })])], packOf).get('fen')!;
    expect(said(alone.fog)).toEqual(['Fog, p. 9']);
    expect(JSON.stringify(alone.fog!.sections)).not.toContain('Both are old');
    const whole = ruleWordsOf([pack('fen', [panel({ id: 'a', title: 'A', entries: [{ heading: 'Weather', text: { blocks }, source: 'p. 9', optionalRule: 'fog' }] })])], packOf).get('fen')!;
    expect(said(whole.fog)).toEqual(['Weather, p. 9']);
  });

  // Purpose: another pack's words on a rule stand after the rule's own pack's, though that pack is on top; a mark with no
  // pack names a rule of its own pack before another's.
  it("puts another pack's words after the rule's own pack's", () => {
    const reed = pack(
      'reed',
      [panel({ id: 'more', title: 'More', entries: [{ heading: 'Tides in Reeds', text: 'x', source: 'p. 2', optionalRule: 'fen-rules:tides=on' }, { heading: 'Reed Fog', text: 'x', source: 'p. 3', optionalRule: 'fog' }, { heading: 'Eels in Reeds', text: 'x', source: 'p. 4', optionalRule: 'eel-luck' }] })],
      [{ id: 'fog' }],
    );
    const words = ruleWordsOf([reed, fen], packOf);
    expect(said(words.get('fen')!.tides)?.at(-1)).toBe('Tides in Reeds, p. 2');
    expect(said(words.get('fen')!.tides)?.[0]).toBe('Tides, p. 40');
    expect(said(words.get('reed')!.fog)).toEqual(['Reed Fog, p. 3']);
    expect(said(words.get('fen')!.fog)).toEqual(['High Water in Fog, p. 41']);
    expect(said(words.get('fen')!['eel-luck'])).toEqual(['Eels in Reeds, p. 4']);
  });

  // Purpose: a mark may name a rule by the id it had before; a panel two packs hold is read once, the top pack's.
  it('follows a renamed rule, and reads a panel two packs hold once', () => {
    const renamed = { ...fen, rules: [{ id: 'high-tides', replaces: ['tides'] }] };
    expect(said(ruleWordsOf([renamed], packOf).get('fen')!['high-tides'])?.[0]).toBe('Tides, p. 40');
    const above = pack('reed', [panel({ id: 'fen-water', title: 'The water', entries: [{ heading: 'Tides, Again', text: 'x', source: 'p. 1', optionalRule: 'tides' }] })], []);
    expect(said(ruleWordsOf([above, fen], packOf).get('fen')!.tides)).toEqual(['Who Calls the Tide, p. 42', 'Tides, Again, p. 1']);
  });

  // Purpose (hard rule 5): the reader of a player's page still gives nothing from the GM's own panel, with the rule on.
  it("leaves a player's reader without the words of the GM's own panel", () => {
    const marked = TIDE_PANELS.map((p) => ({ ...p, entries: p.entries.map((e) => ({ ...e, step: 'method' })) }));
    const all = marked.map((p) => ({ ...panel(p), id: p.id, packId: 'fen' })) as unknown as CampaignSetting['all'];
    const read = stepWords({ all, choices: { tides: 'on', fog: 'on', 'night-watch': 'on' } }, 'method').map((s) => s.title);
    expect(read).toContain('Tides');
    expect(read).not.toContain('Who Calls the Tide');
    expect(read).not.toContain('The Watch');
  });
});
