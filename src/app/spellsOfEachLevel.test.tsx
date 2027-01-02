// @vitest-environment jsdom
// A class whose book counts its new spells by spell level (#2631; page 124, frames 1a to 1c, 1S; clw-1, clw-2). Invented
// names only (hard rule 2). In plain words:
//   1. At level up the row says how many of each spell level; the pop-up has one group a spell level, each with its own
//      count, and a pick past a group's count is refused.
//   2. A spell level with too few left asks for those left and says so; no pick moves to another spell level.
//   3. In creation above level 1 the spells of a spell level are one count, the first spells among them.
//   4. A class whose numbers do not follow its spells a day keeps one count for any spell it can cast.
//   5. A list's own word for a level stands in each of these places.
//   6. An undone level whose record holds more spells of a level than the count asks again.
//   7. A class of powers reads the pack's own word for them (#2657).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eachLevelTitle, chooseWanted, firstSpellsPlan, firstSpellsProblem, leftWords, NO_PICKS, spellsStepTitle, spellsStepWhy, tapProblem } from '../modules/characters/firstSpells.ts';
import { magicWords, powerWordOf } from '../modules/characters/powerWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LevelUpPreview, type LevelUpPicks } from './LevelUpPreview.tsx';
import { picksOfRecord } from './levelUpConfirm.ts';
import { levelUpFor, offeredSpells } from './levelUpPickers.tsx';

afterEach(cleanup);

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });
const ONE = ['lamp-a', 'lamp-b', 'lamp-c', 'lamp-d', 'lamp-e', 'lamp-f'];
const TWO = ['tide-a', 'tide-b', 'tide-c'];

/** Spells a day 1 / 2 / 4,1: level 2 brings one of the first, level 3 two of the first and one of the second. */
const witch = (casting: Record<string, unknown> = {}) => ({
  id: 'reed-witch',
  name: 'Reed witch',
  progression: [
    { level: 1, spellSlots: [1] },
    { level: 2, spellSlots: [2], hpGain: { fixed: 1, addCon: false } },
    { level: 3, spellSlots: [4, 1], hpGain: { fixed: 1, addCon: false } },
  ],
  spellcasting: { listId: 'witch-list', type: 'book', fromLevel: 1, firstSpells: { choose: 1 }, learnByLevel: [{ level: 2, count: 1 }, { level: 3, count: 3 }], ...casting },
});
const list = (extra: Record<string, unknown> = {}) => ({ id: 'witch-list', name: 'Witch spells', levels: [{ level: 1, spells: ONE }, { level: 2, spells: TWO }], ...extra });
const spells = [...ONE, ...TWO].map((id) => entry('spell', { id, name: id }));
const settingOf = (klass: Record<string, unknown> = witch(), spellList: Record<string, unknown> = list()) =>
  ({ all: [entry('class', klass), entry('spellList', spellList), ...spells], rulesSets: [], packs: [], items: [], ruleGroups: [], patches: [], choices: {} }) as unknown as CampaignSetting;
const planAt = (level: number, klass = witch(), spellList = list()) => firstSpellsPlan(entry('class', klass), level, { spells, lists: [entry('spellList', spellList)], tables: [], choices: {} })!;
const wren = (held: string[]) => ({ name: 'Wren', level: 2, hpMax: 5, fields: {}, creation: {}, classRef: 'reed-witch', raceRef: null, spellBook: held });
const learn = (setting: CampaignSetting, held: string[]) => levelUpFor(setting, wren(held), 3).preview.choices.find((c) => c.kind === 'spell');

function open(setting: CampaignSetting, held: string[]) {
  const onConfirm = vi.fn<(level: number, picks: LevelUpPicks) => void>();
  render(
    <ToastHost>
      <LevelUpPreview setting={setting} character={wren(held)} levels={[3]} onConfirm={onConfirm} onClose={() => {}} />
    </ToastHost>,
  );
  return { onConfirm, user: userEvent.setup(), sheet: screen.getByRole('dialog', { name: 'Wren reaches level 3' }) };
}

describe('new spells by spell level, at level up (124-1a, 1b, 1S)', () => {
  // Purpose: the row names the count of each spell level, and no other.
  it('the row says how many of each spell level', () => {
    expect(learn(settingOf(), ['lamp-a', 'lamp-b'])).toMatchObject({ name: 'Learn 3 spells', count: 3, sub: '2 of level 1 and 1 of level 2, for your book' });
  });

  // Purpose: each group counts for itself, a pick past its count says why, and Confirm takes the picks of both.
  it('the pop-up has one group a spell level, and Confirm takes both', async () => {
    const { onConfirm, user, sheet } = open(settingOf(), ['lamp-a', 'lamp-b']);
    await user.click(within(sheet).getByRole('button', { name: 'Learn 3 spells, choose' }));
    const picker = screen.getByRole('dialog', { name: 'Learn 3 spells' });
    const tap = (name: string) => user.click(within(picker).getByRole('checkbox', { name: new RegExp(name) }));
    expect(within(picker).getByText('Level 1: pick 2')).toBeTruthy();
    expect(within(picker).getByText('Level 2: pick 1')).toBeTruthy();
    expect(within(picker).getByText('2 level 1 spells and 1 level 2 spell to go')).toBeTruthy();
    await tap('lamp-c');
    await tap('lamp-d');
    expect(within(picker).getByText('1 level 2 spell to go')).toBeTruthy();
    await tap('tide-a');
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 3' }));
    expect(onConfirm).toHaveBeenCalledWith(3, expect.objectContaining({ spells: ['lamp-c', 'lamp-d', 'tide-a'] }));
  });

  // Purpose (clw-2): with one spell of level 1 left of two, the level asks for that one; level 2 still asks for one only.
  it('a spell level with too few left gives fewer, and no pick moves', async () => {
    const held = ONE.slice(0, 5);
    expect(learn(settingOf(), held)).toMatchObject({ name: 'Learn 2 spells', sub: '1 of level 1 and 1 of level 2, for your book' });
    const { user, sheet } = open(settingOf(), held);
    await user.click(within(sheet).getByRole('button', { name: 'Learn 2 spells, choose' }));
    const picker = screen.getByRole('dialog', { name: 'Learn 2 spells' });
    expect(within(picker).getByText('Only 1 spell of this level is left. Your class gets 2.')).toBeTruthy();
    expect(within(picker).getByText('Level 2: pick 1')).toBeTruthy();
  });

  // Purpose: with every spell of a level held, its group says so and asks for none; the other level's pick is still asked.
  it('a spell level with none left asks for none', () => {
    const { preview, pickers } = levelUpFor(settingOf(), wren(ONE), 3);
    expect(preview.choices.find((c) => c.kind === 'spell')).toMatchObject({ name: 'Learn a spell', sub: '1 of level 2, for your book' });
    expect(pickers.spellPlan?.learned.map((g) => [g.level, g.count, !!g.held])).toEqual([[1, 0, true], [2, 1, false]]);
  });

  // Purpose: a record made before the count by spell level can hold three spells of level 1; only two stay, so it asks again.
  it('an undone level keeps no more of a spell level than its count', () => {
    const { preview, pickers } = levelUpFor(settingOf(), wren(['lamp-a', 'lamp-b']), 3);
    const kept = picksOfRecord({ picks: { spells: ['lamp-c', 'lamp-d', 'lamp-e'] } } as unknown as Parameters<typeof picksOfRecord>[0], preview, offeredSpells(pickers));
    expect(kept.spells.length).toBeLessThan(3);
    expect(kept.spells).not.toContain('lamp-e');
  });
});

describe('which classes count by spell level', () => {
  // Purpose: a class that learns one spell a level of any kind it can cast is not given a count for each spell level.
  it('a class whose numbers do not follow its spells a day keeps one count', () => {
    const free = witch({ learnByLevel: [{ level: 2, count: 1 }, { level: 3, count: 1 }] });
    expect(learn(settingOf(free), ['lamp-a', 'lamp-b'])).toMatchObject({ name: 'Learn a spell', sub: 'Pick 1 for your book' });
    expect(planAt(3, free).learned.map((g) => [g.level, g.count, g.at])).toEqual([[2, 1, undefined], [3, 1, undefined]]);
  });

  // Purpose: levels with one castable spell level prove nothing, so such a class keeps its headings by level.
  it('a class that casts one spell level only keeps one count', () => {
    const low = { ...witch({ learnByLevel: [{ level: 2, count: 1 }] }) };
    expect(planAt(2, low).learned.map((g) => [g.level, g.at])).toEqual([[2, undefined]]);
  });
});

describe('creation above level 1 (124-1c)', () => {
  // Purpose: one of level 1 at the start, one at level 2 and two at level 3 are one count of four; level 2 asks for one.
  it('counts the spells of a spell level together, the first spells among them', () => {
    const plan = planAt(3);
    expect(eachLevelTitle(plan.choose!.at!, chooseWanted(plan, NO_PICKS))).toBe('Level 1: pick 4');
    expect(plan.learned.map((g) => eachLevelTitle(g.at!, g.count))).toEqual(['Level 2: pick 1']);
    expect(firstSpellsProblem(plan, NO_PICKS)).toBe('4 level 1 spells and 1 level 2 spell to go');
    expect(firstSpellsProblem(plan, { ...NO_PICKS, chosen: ONE.slice(0, 4), learned: { 2: ['tide-a'] } })).toBeNull();
  });

  // Purpose: a fifth spell of level 1 is refused although level 2 still has a pick open.
  it('refuses a pick past the count of its spell level', () => {
    expect(tapProblem(planAt(3), { ...NO_PICKS, chosen: ONE.slice(0, 4) }, 'choose', 'lamp-e')).toBe('4 of 4 picked: take one off to pick another.');
  });

  // Purpose: at level 1 nothing changes: the class has only its first spells to pick.
  it('leaves level 1 as it was', () => {
    expect(planAt(1)).toMatchObject({ choose: { count: 1 }, learned: [] });
    expect(planAt(1).choose!.at).toBeUndefined();
  });
});

describe("the setting's own words", () => {
  const named = list({ levelNames: { 1: { one: 'glimmer', many: 'glimmers' }, 2: { one: 'spark', many: 'sparks' } } });

  // Purpose: a level that has a name in the list is never called "level 1" in this row, its headings or its foot.
  it("a list's word for a level is used in the row, the heading and the foot", () => {
    expect(learn(settingOf(witch(), named), ['lamp-a', 'lamp-b'])?.sub).toBe('2 glimmers and 1 spark, for your book');
    const plan = planAt(3, witch(), named);
    expect(eachLevelTitle(plan.choose!.at!, 4)).toBe('Glimmers: pick 4');
    expect(firstSpellsProblem(plan, NO_PICKS)).toBe('4 glimmers and 1 spark to go');
  });

  // Purpose: one left and several left are both said in good words, and enough left says nothing.
  it('the line of a short level', () => {
    expect(leftWords({ count: 2, options: [] }, 1)).toBe('Only 1 spell of this level is left. Your class gets 2.');
    expect(leftWords({ count: 2, options: [], wanted: 3 }, 2)).toBe('Only 2 spells of this level are left. Your class gets 3.');
    expect(leftWords({ count: 2, options: [] }, 2)).toBeNull();
  });
});

describe('a class of powers (#2657, point 3; clw-11)', () => {
  const powers = list({ levelNames: { 1: { one: 'mental power', many: 'mental powers' }, 2: { one: 'mental power', many: 'mental powers' } } });
  const mind = witch({ type: undefined, learnByLevel: [{ level: 3, count: 2 }] });
  const lists = [entry('spellList', powers)];

  // Purpose: with one word for every level the class's step, line, row and class fit say that word, not "spell".
  it("reads the pack's word in the step, its line, the level's row and the class row", () => {
    const plan = planAt(1, mind, powers);
    expect(spellsStepTitle(plan, 'First spells')).toBe('First mental powers');
    expect(spellsStepWhy(plan, 'The spells your character starts with.')).toBe('The mental powers your character starts with.');
    expect(learn(settingOf(mind, powers), ['lamp-a'])).toMatchObject({ name: 'Learn 2 mental powers', sub: 'Pick 2' });
    expect(magicWords(mind.spellcasting, lists)).toBe('has mental powers');
  });

  // Purpose: a class that casts from a book keeps "spells", whatever its list calls a level; so does a list with two words.
  it('leaves a book and a list with two words alone', () => {
    expect(powerWordOf(witch().spellcasting, lists)).toBeNull();
    expect(magicWords(witch().spellcasting, lists)).toBe('casts');
    const two = entry('spellList', list({ levelNames: { 1: { one: 'glimmer', many: 'glimmers' }, 2: { one: 'spark', many: 'sparks' } } }));
    expect(powerWordOf(mind.spellcasting, [two])).toBeNull();
    // A list that names its level 0 alone has no word for the levels above.
    const zero = entry('spellList', list({ levelNames: { 0: { one: 'glimmer', many: 'glimmers' } } }));
    expect(powerWordOf(mind.spellcasting, [zero])).toBeNull();
  });
});
