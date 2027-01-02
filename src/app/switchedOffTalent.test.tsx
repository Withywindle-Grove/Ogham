// @vitest-environment jsdom
// A talent that an optional rule switches off (#2817; design/rulings/switched-off-talent-2027-01-02.md, sot-1 to sot-8).
// Invented content only (hard rule 2). In plain words:
//   1. The setting's reader marks the entry and names the rule; its list keeps the entry, in its place.
//   2. The list shows the warning line and no Pick; the entry says why, with the book's words and no button.
//   3. A character who has the talent keeps it, in level up and in To finish.
//   4. A pick that is owed never becomes impossible: with no other talent left, none is owed.
//   5. Picked in creation and switched off before the approval: the step asks for another, and neither Send nor Approve passes it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { addTraitOther, leftToTake, offPickProblem, picksOwed, tapTraitPick, traitListsOf, traitPicksProblem, type TraitPick } from '../modules/characters/traitLists.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { finishSteps } from './FinishCreation.tsx';
import { levelUpFor, TraitPicker } from './levelUpPickers.tsx';
import { switchedOffPick } from './switchedOffPick.ts';
import { TraitListStep } from './TraitListStep.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

const LINE = 'Not with Weapon drills';
const WHY = 'This campaign uses Weapon drills, so Blade oath can’t be picked.';

const OATH = { id: 'blade-oath', name: 'Blade oath', blurb: 'You swore on one blade.', notes: 'Hit more often with the blade you swore on.', option: 'weapon-drills=off' };
const WICK = { id: 'long-wick', name: 'Long wick', blurb: 'The lamp burns on.' };
const MOTH = { id: 'moth-call', name: 'Moth call', blurb: 'Moths come to you.' };

const field: FieldDefinition = { id: 'tricks', campaignId: 'c1', key: 'tricks', label: 'Tricks', type: 'list', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'lamp-tricks' };

/** A campaign whose Weapon drills are `drills`, with a list a Lantern Warden picks from at levels 2 and 4. */
const settingWith = (drills: string, entries: Record<string, unknown>[] = [WICK, OATH, MOTH], list: Record<string, unknown> = {}) =>
  settingOfEntries(
    [
      entryOf('option', { id: 'weapon-drills', name: 'Weapon drills', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }),
      entryOf('option', { id: 'night-rule', name: 'Night rule', default: 'short', choices: [{ id: 'short', name: 'Short nights' }, { id: 'long', name: 'Long nights' }] }),
      entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', progression: [1, 2, 3, 4].map((level) => ({ level, hpGain: { fixed: 1, addCon: false } })) }),
      entryOf('fieldTemplate', { id: 'fen-sheet', appliesTo: 'pc', fields: [{ key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks' }] }),
      entryOf('traitList', { id: 'lamp-tricks', name: 'Lamp tricks', atLevels: [2, 4], forClasses: ['lantern-warden'], distinct: true, entries, ...list }),
    ],
    { choices: { 'weapon-drills': drills, 'night-rule': 'short' } },
  );
const listOf = (setting: ReturnType<typeof settingWith>) => traitListsOf(setting.all)[0]!;
const pick = (...ids: string[]): TraitPick[] => ids.map((entryId) => ({ entryId }));

describe('the setting’s reader marks the entry', () => {
  // Purpose: sot-1 and sot-5: the entry stays in its place, with the rule's own name and whether it needs the rule or can't stand it.
  it('names the rule, and leaves the entry alone while it may be picked', () => {
    expect(listOf(settingWith('on')).entries.map((e) => [e.name, e.off])).toEqual([['Long wick', undefined], ['Blade oath', { rule: 'Weapon drills' }], ['Moth call', undefined]]);
    expect(listOf(settingWith('off')).entries.every((e) => !e.off)).toBe(true);
    expect(listOf(settingWith('off', [{ ...OATH, option: 'weapon-drills=on' }])).entries[0]!.off).toEqual({ rule: 'Weapon drills', needs: true });
    expect(listOf(settingWith('on', [{ ...OATH, option: 'weapon-drills' }])).entries[0]!.off).toBeUndefined();
  });

  // Purpose: an option with choices of its own is no on or off: the line names the choice the talent needs.
  it('names the choice of an option that is not on or off', () => {
    expect(listOf(settingWith('on', [{ ...OATH, option: 'night-rule=long' }])).entries[0]!.off).toEqual({ rule: 'Long nights', needs: true });
  });

  // Purpose: hard rule 4: the whole list a homebrew copy is built from holds no mark, so the copy never keeps one.
  it('leaves the list in full unmarked', () => {
    expect(JSON.stringify(settingWith('on').traitListsInFull)).not.toContain('switchedOff');
  });
});

describe('what may be picked', () => {
  // Purpose: neither a tap nor its name typed under Other… picks it; one that is picked can be taken off.
  it('refuses a tap and the typed name', () => {
    const list = listOf(settingWith('on'));
    expect(tapTraitPick(list, [], 'blade-oath')).toEqual({ problem: WHY });
    expect(addTraitOther(list, [], 'blade OATH', '')).toEqual({ problem: WHY });
    expect(tapTraitPick({ ...list, rolls: 3 }, pick('blade-oath'), 'blade-oath')).toEqual({ picks: [] });
  });

  // Purpose: sot-8: a list asks for no more than it can still give; where an entry may be taken again there is no end.
  it('never asks for more than is left', () => {
    const two = { ...listOf(settingWith('on', [WICK, OATH])), rolls: 2 };
    expect([picksOwed(two, []), picksOwed(two, pick('long-wick')), picksOwed(two, [], pick('long-wick'))]).toEqual([1, 0, 0]);
    expect(traitPicksProblem(two, [], false)).toBe('Pick 1 more to go on.');
    expect(traitPicksProblem(two, pick('long-wick'), false)).toBeNull();
    const again = { ...listOf(settingWith('on', [WICK, OATH], { distinct: false })), rolls: 2 };
    expect(picksOwed(again, pick('long-wick'))).toBe(1);
    // A list with nothing switched off counts as before.
    expect(leftToTake(listOf(settingWith('off', [WICK])), pick('long-wick'))).toBe(Infinity);
  });

  // Purpose: sot-6: what holds a character says why and what to do, and "Take it off" only where nothing else is left.
  it('says what to do with a pick switched off since', () => {
    expect(offPickProblem(listOf(settingWith('on')), pick('blade-oath'))).toBe(`${WHY} Pick another.`);
    expect(offPickProblem(listOf(settingWith('on', [OATH])), pick('blade-oath'))).toBe(`${WHY} Take it off.`);
    expect(offPickProblem(listOf(settingWith('on')), pick('long-wick'))).toBeNull();
    expect(offPickProblem(listOf(settingWith('off')), pick('blade-oath'))).toBeNull();
  });

  // Purpose: Send to the GM and Approve read the character's own fields; freeform is never held.
  it('holds a guided character, not a freeform one', () => {
    const who = { classRef: 'lantern-warden', raceRef: null, fields: { tricks: 'blade-oath' }, creation: {} };
    expect(switchedOffPick(settingWith('on'), [field], who)).toBe(`${WHY} Pick another.`);
    expect(switchedOffPick(settingWith('off'), [field], who)).toBeNull();
    expect(switchedOffPick(settingWith('on'), [field], { ...who, creation: { freeform: true } })).toBeNull();
  });
});

describe('creation’s step and To finish', () => {
  function openStep(setting: ReturnType<typeof settingWith>, chosen: TraitPick[] = [], keeps = false) {
    const onSave = vi.fn(async () => true);
    render(
      <ToastHost>
        <TraitListStep list={listOf(setting)} chosen={chosen} keeps={keeps} why="Pick one." help={null} onSave={onSave} onBack={() => {}} />
      </ToastHost>,
    );
    return { user: userEvent.setup(), onSave };
  }

  // Purpose: sot-1, sot-2, sot-7: the row has the line and no Pick, the count is the whole list's, and the entry says why with no button.
  it('shows why it can’t be picked, in the row and in the entry', async () => {
    const { user } = openStep(settingWith('on'));
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Blade oath/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Long wick/ })).toBeTruthy();
    expect(screen.getByText(/3 to choose from/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Blade oath/ }));
    const entry = within(await screen.findByRole('dialog', { name: 'Blade oath' }));
    expect(entry.getByText(LINE)).toBeTruthy();
    expect(entry.getByText(WHY)).toBeTruthy();
    expect(entry.getByText(OATH.notes)).toBeTruthy();
    expect(entry.queryByRole('button', { name: /Pick/ })).toBeNull();
  });

  // Purpose: sot-6: before the approval the pick is gone from the step, and Next asks for another.
  it('asks for another pick before the approval', async () => {
    const { user, onSave } = openStep(settingWith('on'), pick('blade-oath'));
    expect(screen.queryByText(/Yours stays/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onSave).not.toHaveBeenCalled();
    await user.click(screen.getByRole('checkbox', { name: /Moth call/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(pick('moth-call'), null));
  });

  // Purpose: sot-3: after the approval it stays, and the row says so.
  it('keeps it after the approval', async () => {
    const { user, onSave } = openStep(settingWith('on'), pick('blade-oath'), true);
    expect(screen.getByText(`${LINE}. Yours stays.`)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(pick('blade-oath'), null));
  });

  // Purpose: sot-8: with every talent switched off, Next goes on with none.
  it('goes on with no pick when none is left', async () => {
    const { user, onSave } = openStep(settingWith('on', [OATH]));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith([], null));
  });

  const owed = (entries: Record<string, unknown>[], kept: string, toFinish: string[] = []) =>
    finishSteps({ creation: { toFinish }, classRef: 'lantern-warden', raceRef: null, fieldDefs: [field], campaignFields: [field], setting: settingWith('on', entries), level: 4, weaponSkills: [], fields: { tricks: kept }, approved: true }).map((s) => s.name);

  // Purpose: sot-8 on the To finish card: two picks at level 4, less what the list can't give.
  it('To finish lists no pick that can’t be made', () => {
    expect(owed([WICK, OATH, MOTH], '')).toEqual(['Lamp tricks: 2 to pick']);
    expect(owed([WICK, OATH], '')).toEqual(['Lamp tricks: 1 to pick']);
    expect(owed([WICK, OATH], 'long-wick')).toEqual([]);
    expect(owed([OATH], '', ['lamp-tricks'])).toEqual([]);
  });
});

describe('level up', () => {
  const wren = (tricks: string) => ({ name: 'Wren', level: 3, hpMax: 5, fields: { tricks }, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: [] });

  // Purpose: sot-3 and sot-4: the level's list shows the same line, and a character who has the talent reads that it stays.
  it('says that the talent the character has stays', async () => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <TraitPicker list={listOf(settingWith('on'))} chosen={[]} held={pick('blade-oath')} itemName={() => undefined} onDone={() => {}} onClose={() => {}} />
      </ToastHost>,
    );
    expect(screen.getByText(`${LINE}. Yours stays.`)).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Blade oath/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Blade oath/ }));
    expect(await screen.findByText('This campaign uses Weapon drills, so Blade oath can’t be picked any more. You had it before, and you keep it.')).toBeTruthy();
  });

  // Purpose: sot-8: the level asks for a talent only while one is left that the character lacks.
  it('asks for no talent when none is left', () => {
    const asked = (entries: Record<string, unknown>[], tricks: string) => levelUpFor(settingWith('on', entries), wren(tricks), 4, [field]).preview.choices.map((c) => c.name);
    expect(asked([WICK, OATH, MOTH], 'long-wick')).toEqual(['Lamp tricks']);
    expect(asked([WICK, OATH], 'long-wick')).toEqual([]);
    expect(asked([WICK, OATH], 'blade-oath')).toEqual(['Lamp tricks']);
  });
});
