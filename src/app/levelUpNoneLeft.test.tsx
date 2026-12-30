// @vitest-environment jsdom
// A level that brings more new spells or powers than are left to pick (#2607; of-2, bq3-15). Invented names only (hard
// rule 2). In plain words:
//   1. With none left (every one is held, or the list has none at that level) the level asks for nothing, says "Nothing
//      to choose", and can be confirmed.
//   2. With fewer left than the class's count it asks for those that are left, and says that number.
//   3. With enough left it asks for the class's count, as before.
//   4. Where this device can't read the class's spells at all, the choice stays: a real pick is never passed over.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LevelUpPreview, type LevelUpPicks } from './LevelUpPreview.tsx';
import { levelUpFor } from './levelUpPickers.tsx';

afterEach(cleanup);

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });

const CHARMS = ['Frog chorus', 'Dry boots', 'Knot charm'];
const LAMPS = ['Marsh light', 'Still water', 'Long wick'];
const idOf = (name: string) => name.toLowerCase().replace(' ', '-');

/** A set gain of hit points, so the level's only question is its spells. */
const witch = (spellcasting: Record<string, unknown>) => ({
  id: 'reed-witch',
  name: 'Reed witch',
  progression: [
    { level: 1, spellSlots: [1] },
    { level: 2, spellSlots: [1], hpGain: { fixed: 1, addCon: false } },
  ],
  spellcasting: { listId: 'witch-list', type: 'book', fromLevel: 1, firstSpells: { choose: 1 }, ...spellcasting },
});
/** Two new level-0 spells at level 2. */
const TWO_KNOWN = { known: { byLevel: [{ level: 1, count: 1 }, { level: 2, count: 3 }], listLevel: 0 } };
/** Two new spells for the book at level 2. */
const TWO_LEARNED = { learnByLevel: [{ level: 2, count: 2 }] };

const settingOf = (spellcasting: Record<string, unknown>, charms: string[] = CHARMS) =>
  ({
    all: [
      entry('class', witch(spellcasting)),
      entry('spellList', { id: 'witch-list', name: 'Witch spells', levels: [{ level: 0, spells: charms.map(idOf) }, { level: 1, spells: LAMPS.map(idOf) }] }),
      ...[...CHARMS, ...LAMPS].map((name) => entry('spell', { id: idOf(name), name })),
    ],
    rulesSets: [],
    packs: [],
    items: [],
    ruleGroups: [],
    patches: [],
    choices: {},
  }) as unknown as CampaignSetting;

const wren = (held: string[]) => ({ name: 'Wren', level: 1, hpMax: 5, fields: {}, creation: {}, classRef: 'reed-witch', raceRef: null, spellBook: held.map(idOf) });

function open(setting: CampaignSetting, held: string[]) {
  const onConfirm = vi.fn<(level: number, picks: LevelUpPicks) => void>();
  render(
    <ToastHost>
      <LevelUpPreview setting={setting} character={wren(held)} levels={[2]} onConfirm={onConfirm} onClose={() => {}} />
    </ToastHost>,
  );
  return { onConfirm, user: userEvent.setup(), sheet: screen.getByRole('dialog', { name: 'Wren reaches level 2' }) };
}

/** Opens the level's one choice, picks these spells and taps Done. */
async function pick(user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement, choice: string, names: string[]) {
  await user.click(within(sheet).getByRole('button', { name: `${choice}, choose` }));
  const picker = screen.getByRole('dialog', { name: choice });
  for (const name of names) await user.click(within(picker).getByRole('checkbox', { name: new RegExp(name) }));
  await user.click(within(picker).getByRole('button', { name: 'Done' }));
}

describe('a level that asks for more spells than are left (#2607)', () => {
  // Purpose: with no spell left to pick, the level has no such choice and Confirm takes it.
  it.each([
    ['every level-0 spell is held', TWO_KNOWN, CHARMS, CHARMS],
    ['the list has no level-0 spell', TWO_KNOWN, [], []],
    ['every spell for the book is held', TWO_LEARNED, CHARMS, LAMPS],
  ] as const)('can be confirmed when %s', async (_case, spellcasting, charms, held) => {
    const { onConfirm, user, sheet } = open(settingOf(spellcasting, [...charms]), [...held]);
    expect(within(sheet).getByText('Nothing to choose at level 2.')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 2' }));
    expect(onConfirm).toHaveBeenCalledWith(2, expect.objectContaining({ spells: [], cantrips: [] }));
  });

  // Purpose: with one level-0 spell left of the two the class brings, the level asks for that one.
  it('asks for the one level-0 spell left, and can be confirmed with it', async () => {
    const { onConfirm, user, sheet } = open(settingOf(TWO_KNOWN), ['Frog chorus', 'Dry boots']);
    expect(within(sheet).getByText('Pick 1 more')).toBeTruthy();
    await pick(user, sheet, 'Level 0', ['Knot charm']);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 2' }));
    expect(onConfirm).toHaveBeenCalledWith(2, expect.objectContaining({ cantrips: ['knot-charm'] }));
  });

  // Purpose: the same for spells for the book: the choice's name and its line say the number that is left.
  it('asks for the one spell for the book left, and can be confirmed with it', async () => {
    const { onConfirm, user, sheet } = open(settingOf(TWO_LEARNED), ['Marsh light', 'Still water']);
    expect(within(sheet).getByText('Pick 1 for your book')).toBeTruthy();
    await pick(user, sheet, 'Learn a spell', ['Long wick']);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 2' }));
    expect(onConfirm).toHaveBeenCalledWith(2, expect.objectContaining({ spells: ['long-wick'] }));
  });

  // Purpose: with enough left, the class's count is asked in full, and one pick of two does not take the level.
  it.each([
    ['level-0 spells', TWO_KNOWN, 'Frog chorus', 'Level 0', 'Pick 2 more', ['Dry boots', 'Knot charm'], { cantrips: ['dry-boots', 'knot-charm'] }],
    ['spells for the book', TWO_LEARNED, 'Marsh light', 'Learn 2 spells', 'Pick 2 for your book', ['Still water', 'Long wick'], { spells: ['still-water', 'long-wick'] }],
  ] as const)('asks for both %s when two are left', async (_case, spellcasting, held, choice, line, names, picks) => {
    const { onConfirm, user, sheet } = open(settingOf(spellcasting), [held]);
    expect(within(sheet).getByText(line)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 2' }));
    expect(await tipSays('Not ready yet')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
    await closeTip(user);
    await pick(user, sheet, choice, [...names]);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 2' }));
    expect(onConfirm).toHaveBeenCalledWith(2, expect.objectContaining(picks));
  });

  // Purpose: a class whose spells this device can't read (no first spells and no known powers, so no plan) keeps its
  // choice: the pop-up says to ask the GM, and the level never passes over a spell the class does bring.
  it('keeps the choice when the class’s spells can’t be read here', () => {
    const { preview, pickers } = levelUpFor(settingOf({ firstSpells: undefined, ...TWO_LEARNED }), wren([]), 2);
    expect(pickers.spellPlan).toBeNull();
    expect(preview.choices).toEqual([{ kind: 'spell', key: 'spell', name: 'Learn 2 spells', count: 2, sub: 'Pick 2 for your book' }]);
  });
});
