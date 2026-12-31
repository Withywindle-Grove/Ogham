// The rules a new campaign has still to pick (docs/specs/pick-before-start.md, PB1, Seam 1; ticket #2545). The packs
// are the invented test packs scripts/fixtures/pick-1-river-setting and pick-2-delta-zine, read by the app's own
// reader: River leaves "hold", "boarding" and losing the current open (`noDefault`), Delta has a default for the two topics.
import { describe, expect, it } from 'vitest';
import riverFixture from '../../../scripts/fixtures/pick-1-river-setting.fixture.json?raw';
import deltaFixture from '../../../scripts/fixtures/pick-2-delta-zine.fixture.json?raw';
import { rulesLeftToPick, topicsLeft } from './leftToPick.ts';
import { changeRule, defaultChoices, newCampaignChoices, readOptions, type Choices, type OptionalRule } from './options.ts';
import { readPackJson, type PackEntry } from './packFile.ts';
import { changesWith, choiceOf, decidedAbove, ruleClashes, type RuleGroupPicks, type RuleSource } from './ruleGroups.ts';

function entriesOf(fixture: string): PackEntry[] {
  const read = readPackJson(fixture);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries;
}
const riverRules = readOptions(entriesOf(riverFixture));
const deltaRules = readOptions(entriesOf(deltaFixture));

const source = (packId: string, rules: OptionalRule[], choices: Choices): RuleSource => ({ packId, name: packId, shortName: packId, kind: 'setting', rules, choices });
const river = (choices: Choices = {}) => source('River', riverRules, { ...newCampaignChoices(riverRules), ...choices });
const delta = () => source('Delta', deltaRules, newCampaignChoices(deltaRules));

/** An invented option as a pack writes it. */
const option = (id: string, data: Record<string, unknown>): PackEntry => ({
  kind: 'option',
  packEntryId: id,
  name: id,
  data: { id, default: 'early', choices: [{ id: 'early', name: 'Early' }, { id: 'late', name: 'Late' }], ...data },
});

describe('the mark noDefault', () => {
  // Purpose: only `noDefault: true` marks a rule, and a marked rule keeps the default that other readers fall back on.
  it('is read only when it is true, and the rule keeps its default', () => {
    const rules = readOptions([option('a', { noDefault: true }), option('b', { noDefault: false }), option('c', { noDefault: 'true' }), option('d', { noDefault: 1 }), option('e', {})]);
    expect(rules.filter((r) => r.noDefault).map((r) => r.id)).toEqual(['a']);
    expect(rules[1]).not.toHaveProperty('noDefault');
    expect(choiceOf(rules[0]!, {})).toBe('early');
  });

  // Purpose: a new campaign can start with nothing stored for a marked rule, while the full set of defaults stays for its other callers.
  it("is left out of a new campaign's starting choices, and of nothing else", () => {
    expect(newCampaignChoices(riverRules)).toEqual({ 'reed-songs': 'off' });
    expect(defaultChoices(riverRules)).toEqual({ 'hold-room': 'baskets', 'ferry-order': 'elders', 'lost-current': 'told', 'reed-songs': 'off' });
    expect(newCampaignChoices(deltaRules)).toEqual(defaultChoices(deltaRules));
  });
});

describe('the rules left to pick', () => {
  const addOn = readOptions([option('locks', { default: 'late' }), option('toll', { noDefault: true, requires: { locks: 'early' } })]);
  const renamed = readOptions([option('oar-count', { noDefault: true, replaces: ['oars'] })]);
  const all = { 'hold-room': 'stones', 'ferry-order': 'lots', 'lost-current': 'secret' };

  // Purpose: the one answer to "which rules are left" is right for each way a rule can be marked, on offer, shared and picked.
  it.each<[string, RuleSource[], RuleGroupPicks, string[]]>([
    ["nothing picked: every marked rule, in the pack's order", [river()], {}, ['River/hold-room', 'River/ferry-order', 'River/lost-current']],
    ['one picked: the others', [river({ 'ferry-order': 'lots' })], {}, ['River/hold-room', 'River/lost-current']],
    ['a pick that equals the default is a pick', [river({ 'ferry-order': 'elders' })], {}, ['River/hold-room', 'River/lost-current']],
    ['all picked: none', [river(all)], {}, []],
    ['a marked rule with one choice: nobody could pick it', [source('One', readOptions([option('lone', { noDefault: true, choices: [{ id: 'early', name: 'Early' }] })]), {})], {}, []],
    ['a stored choice that the rule does not have is no pick', [river({ ...all, 'lost-current': 'gone' })], {}, ['River/lost-current']],
    ['a pack with no mark: none', [delta()], {}, []],
    ['a mark that is not true: none', [source('Moor', readOptions([option('a', { noDefault: 'true' })]), {})], {}, []],
    ['an add-on that is not on offer is not asked', [source('Moor', addOn, { locks: 'late' })], {}, []],
    ['an add-on on offer is asked', [source('Moor', addOn, { locks: 'early' })], {}, ['Moor/toll']],
    ['a choice stored under an old id is a pick', [source('Moor', renamed, { oars: 'early' })], {}, []],
    ['two packs: the order they were picked in', [source('Moor', renamed, {}), river({ 'hold-room': 'sight', 'ferry-order': 'lots' })], {}, ['Moor/oar-count', 'River/lost-current']],
    // The pack picked last is on top, and wins a shared topic by default.
    ['a shared topic won by a pack that has a default is not asked', [river(), delta()], {}, ['River/lost-current']],
    ['a shared topic won by the marked pack, on top', [delta(), river()], {}, ['River/hold-room (hold)', 'River/ferry-order (boarding)', 'River/lost-current']],
    ["a shared topic won by the marked pack, by the GM's pick of it", [river(), delta()], { hold: 'River' }, ['River/hold-room (hold)', 'River/lost-current']],
    ['a shared topic won by the marked pack, with a choice stored', [river({ 'hold-room': 'baskets' }), delta()], { hold: 'River' }, ['River/lost-current']],
  ])('%s', (_case, sources, picks, left) => {
    expect(rulesLeftToPick(sources, picks).map((l) => `${l.packId}/${l.rule.id}${l.topic ? ` (${l.topic})` : ''}`)).toEqual(left);
  });

  // Purpose: where nothing is picked for a shared topic, the other pack's row says so and names no choice that nobody made.
  it("the other pack's row says that nothing is picked yet, until a choice is stored", () => {
    const said = (choices: Choices) => {
      const clashes = ruleClashes([delta(), river(choices)], { hold: 'River' });
      return decidedAbove(clashes, 'Delta', deltaRules[0]!, topicsLeft(clashes));
    };
    expect(said({})).toBe('Decided above: nothing picked yet');
    expect(said({ 'hold-room': 'baskets' })).toBe('Decided above: River, Count the baskets');
  });
});

describe('a pick of a rule left open', () => {
  const pick = (from: RuleSource, ruleId: string, choiceId: string) => {
    const made = changeRule(from.rules, from.choices, ruleId, choiceId, { attaching: true });
    return made.ok ? changesWith([from], { [from.packId]: made.choices }) : [];
  };

  // Purpose: a first pick that equals the default is stored, so the rule is picked; the same tap again changes nothing.
  it('is a change when it equals the default, the first time only', () => {
    const first = pick(river(), 'ferry-order', 'elders');
    expect(first).toEqual([{ packId: 'River', previous: { 'reed-songs': 'off' }, next: { 'reed-songs': 'off', 'ferry-order': 'elders' } }]);
    expect(pick(river(first[0]!.next), 'ferry-order', 'elders')).toEqual([]);
  });

  // Purpose: for a rule without the mark, choosing the default where nothing is stored is still no change.
  it('is no change for a rule without the mark', () => {
    expect(pick(source('Delta', deltaRules, {}), 'delta-hold', 'logs')).toEqual([]);
  });

  // Purpose: when its parent hides an add-on the book leaves open, the GM's pick goes and no default stands in for it,
  // so the add-on is asked when it is on offer again. An add-on without the mark is stored at its default, as before.
  it('goes when its parent hides it, and the rule is asked again', () => {
    const rules = readOptions([
      option('locks', {}),
      option('toll', { noDefault: true, requires: { locks: 'early' }, replaces: ['tithe'] }),
      option('bell', { requires: { locks: 'early' } }),
    ]);
    const hidden = pick(source('Moor', rules, { locks: 'early', tithe: 'late', bell: 'late' }), 'locks', 'late')[0]!.next;
    expect(hidden).toEqual({ locks: 'late', bell: 'early' });
    const back = pick(source('Moor', rules, hidden), 'locks', 'early')[0]!.next;
    expect(rulesLeftToPick([source('Moor', rules, back)]).map((l) => l.rule.id)).toEqual(['toll']);
  });

  // Purpose: a pick that equals the rule's default is a pick too, so it also goes when its parent hides the add-on.
  it('goes when its parent hides it, also when it equals the default', () => {
    const rules = readOptions([option('locks', {}), option('toll', { noDefault: true, requires: { locks: 'early' } })]);
    expect(pick(source('Moor', rules, { locks: 'early', toll: 'early' }), 'locks', 'late')[0]!.next).toEqual({ locks: 'late' });
  });

  // Purpose: a setting in chapters keeps the GM's pick of a hidden add-on for its parent's return, so it is not asked twice.
  it('comes back with its parent in a setting in chapters', () => {
    const rules = readOptions([option('locks', {}), option('toll', { noDefault: true, requires: { locks: 'early' } })]);
    const chapters = (choices: Choices): RuleSource => ({ ...source('Moor', rules, choices), supplement: { parts: [{ id: 'water', name: 'Water', kind: 'rules' }], entries: [], writtenFor: '' } });
    const hidden = pick(chapters({ locks: 'early', toll: 'late' }), 'locks', 'late')[0]!.next;
    expect(hidden).toEqual({ locks: 'late', '$kept:toll': 'late' });
    expect(rulesLeftToPick([chapters(hidden)])).toEqual([]);
    expect(pick(chapters(hidden), 'locks', 'early')[0]!.next).toEqual({ locks: 'early', toll: 'late' });
  });
});
