// The patron's page as data (specs/magic-tab.md, MGT12, #2136; page 104, frames 104-F1 to F5 and F8). Invented words
// only (hard rule 2). Purposes, each a plain sentence:
//   1. The printed entry is cut into a leaf at each source line, and a leaf into parts at its headings, no word lost.
//   2. A name and a title that the entry opens with are not said twice; a later leaf that opens with two headings has the
//      first as its page name.
//   3. A patron with no printed entry reads from its fields; one with only its followers has no page.
//   4. The rule on disfavour is the panel the patron's kind names, whole; with no name, or a panel this device does not
//      hold or an option switched off, the magic chapter's own section; with neither, nothing.
//   5. A spell the words name opens at the level of the patron's swap, also when an Update renamed the spell; else at 1.
//   6. A patron with no printed entry keeps the links in its fields for the page's taps; the character's sheet, which
//      draws no tap, gets their words (#2203).
import { describe, expect, it } from 'vitest';
import { patronWordsOf } from '../library/magicTabFields.ts';
import type { CampaignSetting } from '../library/settingInPlay.ts';
import { magicChapter } from './magicChapter.ts';
import { disfavourRule, partsOf, patronPage, swapLevel } from './patronPage.ts';
import { patronLadder, readPatron } from './patrons.ts';

type Entry = { kind: string; packEntryId: string; name: string; packId: string; data: Record<string, unknown>; optionOff?: string };
const entry = (kind: string, id: string, data: Record<string, unknown>, more: Partial<Entry> = {}): Entry => ({ kind, packEntryId: id, name: id, packId: 'fen', data, ...more });
const settingOf = (all: Entry[]) => ({ packs: [{ packId: 'fen', name: 'Fen Rules', shortName: 'Fen', kind: 'setting', sourceTitles: {} }], all }) as unknown as CampaignSetting;

const names = { spell: () => undefined, words: patronWordsOf(null, null) };
const pageOf = (data: Record<string, unknown>) => {
  const patron = { ...readPatron({ packEntryId: 'heron', name: 'Old Heron', data }), packId: 'fen' };
  return patronPage(patron, settingOf([entry('patron', 'heron', data)]), names);
};

describe('the patron’s page', () => {
  it('1. cuts a leaf at each source line and a part at each heading', () => {
    const page = pageOf({ title: 'The Grey Wader', spread: { blocks: [{ p: 'She waits.' }, { h: 'Followers' }, { lead: 'Garb:', text: 'Grey.' }, { source: 'p. 4' }, { h: 'Marks' }, { p: 'Wet feet.' }] } });
    expect(page).toEqual({
      byname: 'The Grey Wader',
      leaves: [
        { name: null, source: 'Fen, p. 4', parts: [{ heading: null, blocks: [{ kind: 'p', text: 'She waits.' }] }, { heading: 'Followers', blocks: [{ kind: 'lead', lead: 'Garb:', text: 'Grey.' }] }] },
        // One heading and then words: a part, not a page's name.
        { name: null, source: '', parts: [{ heading: 'Marks', blocks: [{ kind: 'p', text: 'Wet feet.' }] }] },
      ],
    });
    expect(partsOf([])).toEqual([]);
  });

  it('2. drops the name and title it opens with, and names a later leaf by its first heading of two', () => {
    const page = pageOf({ title: 'The Grey Wader', spread: { blocks: [{ h: 'OLD HERON' }, { p: 'The Grey Wader' }, { h: 'Followers' }, { p: 'Few.' }, { source: 'p. 4' }, { h: 'Prayers of Old Heron' }, { h: 'Hush' }, { p: 'Be still.' }, { source: 'p. 5' }] } });
    expect(page.leaves.map((leaf) => [leaf.name, leaf.parts.map((p) => p.heading)])).toEqual([
      [null, ['Followers']],
      ['Prayers of Old Heron', ['Hush']],
    ]);
  });

  it('3. reads the fields of a patron with no printed entry, and has no page for followers alone', () => {
    const page = pageOf({ blurb: 'She waits.', prayer: 'Be still.', marks: [{ atSpellLevel: 1, text: 'Wet feet.' }], needsGm: true });
    expect(page.leaves).toHaveLength(1);
    expect(page.leaves[0]!.source).toBe('Fen Rules');
    expect(page.leaves[0]!.parts[0]).toEqual({ heading: null, blocks: [{ kind: 'p', text: 'She waits.' }, { kind: 'lead', lead: 'Prayer', text: 'Be still.' }] });
    expect(page.leaves[0]!.parts[1]!.heading).toBe('Marks');
    // The app's own sentence about the GM's approval is creation's, never the patron's words.
    expect(JSON.stringify(page)).not.toContain('approv');
    expect(pageOf({ title: 'The Grey Wader', followers: { alignments: ['Neutral'] } })).toEqual({ byname: 'The Grey Wader', leaves: [] });
  });

  it('6. keeps a link in a field for the page to draw as a tap; the sheet’s ladder has its words', () => {
    const raw = 'Say [[spell:still-water|still water]].';
    const data = { blurb: raw, prayer: raw, holyGarb: [{ atSpellLevel: 0, text: raw }], marks: [{ atSpellLevel: 1, text: raw }] };
    const page = JSON.stringify(pageOf(data));
    expect(page.split('[[spell:still-water|still water]]').length - 1).toBeGreaterThanOrEqual(3);
    const ladder = patronLadder(readPatron({ packEntryId: 'heron', name: 'Old Heron', data }), 1, 'fen-cleric', names);
    expect(ladder.lines[0]!.value).toBe('Say still water.');
    expect(JSON.stringify(ladder)).not.toContain('[[');
  });
});

describe('the level of a spell the words name', () => {
  it('5. is the swap’s, under the spell’s old name too, and 1 when no swap names it', () => {
    const setting = settingOf([entry('spell', 'heron-sight', { replaces: ['heron-eye'] }), entry('spell', 'mire-grip', {}), entry('spell', 'glimmer', {})]);
    const patron = { swaps: [{ level: 2, with: 'heron-eye', replaces: 'mire-grip' }] };
    expect(['heron-sight', 'heron-eye', 'mire-grip', 'glimmer'].map((id) => swapLevel(patron, setting, id))).toEqual([2, 2, 2, 1]);
  });
});

describe('the rule on disfavour', () => {
  const panel = { id: 'silence', title: 'Silence', entries: [{ heading: 'Silence', text: 'The reeds stop.\nSo do you.', source: 'p. 7' }, { heading: 'After', text: { blocks: [{ p: 'Wade home.' }] }, source: 'p. 7' }] };
  const rules = entry('rulesSet', 'fen-magic', { gmReference: [panel], magic: { text: { blocks: [{ h: 'Casting' }, { p: 'Speak.' }, { h: 'Deity disfavour' }, { p: 'Nothing answers.' }] } } });
  const read = (all: Entry[], ruleId: string) => {
    const setting = settingOf(all);
    return disfavourRule(setting, magicChapter(setting.packs, setting.all), ruleId);
  };

  it('4. is the panel the kind names, whole, its title said once', () => {
    expect(read([rules], 'silence')).toEqual({
      title: 'Silence',
      packId: 'fen',
      source: 'Fen, p. 7',
      parts: [
        { heading: null, blocks: [{ kind: 'p', text: 'The reeds stop.' }, { kind: 'p', text: 'So do you.' }] },
        { heading: 'After', blocks: [{ kind: 'p', text: 'Wade home.' }] },
      ],
    });
    // A panel that stands on its own in the pack reads the same.
    expect(read([entry('gmReferencePanel', 'silence', panel)], 'silence')?.title).toBe('Silence');
  });

  it.each([
    ['the kind names none', [rules], ''],
    ['this device does not hold the panel', [rules], 'kept-from-you'],
    ['an option switched it off', [entry('rulesSet', 'fen-magic', { magic: rules.data.magic }), entry('gmReferencePanel', 'silence', panel, { optionOff: 'quiet' })], 'silence'],
  ])('4. is the chapter’s own section when %s', (_, all, ruleId) => {
    expect(read(all, ruleId)).toMatchObject({ title: 'Deity disfavour', parts: [{ heading: null, blocks: [{ kind: 'p', text: 'Nothing answers.' }] }] });
  });

  it('4. is nothing in a setting that has neither', () => {
    expect(read([], 'silence')).toBeNull();
  });
});
