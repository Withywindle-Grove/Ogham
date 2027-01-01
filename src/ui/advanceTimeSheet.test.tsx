// @vitest-environment jsdom
// The Advance time sheet (#1682; docs/specs/scene-build.md, SB10; page 97, 97-G3, 97-G4): the number through zero, the
// button's words, and what a refusal does. What moves is the Scene's (src/app/sceneRollBack.test.tsx).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TimeOfDay } from '../modules/expedition/dawnAndDusk.ts';
import { ADVANCE_TIME_WORDS, AdvanceTimeSheet, type AdvanceUnit } from './AdvanceTimeSheet.tsx';
import { TIME_ROW_MAX, type TimeUnit } from './TimeRow.tsx';

const UNITS: readonly TimeUnit<AdvanceUnit>[] = [
  { value: 'turn', label: 'Turns', counted: true },
  { value: 'hour', label: 'Hours', counted: true },
  { value: 'day', label: 'Days', counted: true },
];

afterEach(cleanup);

function show({ units = UNITS, opening, onForward = vi.fn(() => true), onBack = vi.fn(() => Promise.resolve<string | null>(null)) }: { units?: typeof UNITS; opening?: { unit: AdvanceUnit; amount: number }; onForward?: (value: number, unit: AdvanceUnit) => boolean; onBack?: (value: number, unit: AdvanceUnit) => Promise<string | null> } = {}) {
  render(<AdvanceTimeSheet units={units} onForward={onForward} onBack={onBack} onClose={vi.fn()} {...(opening ? { opening } : {})} />);
  return { onForward, onBack, user: userEvent.setup() };
}
const go = () => document.querySelector<HTMLElement>('.advance-time__go')!;
const number = () => document.querySelector('.stepper__value')!.textContent;

describe('Advance time', () => {
  // Purpose: one row through zero; the button names what it does, in the singular where it is one.
  it('steps from 1 through 0 below zero, and the button says Advance or Roll back', async () => {
    const { user } = show();
    const seen = [`${number()} ${go().textContent}`];
    for (let i = 0; i < 3; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Less turns' }));
      seen.push(`${number()} ${go().textContent}`);
    }
    expect(seen).toEqual(['1 Advance 1 turn', '0 Advance 0 turns', '−1 Roll back 1 turn', '−2 Roll back 2 turns']);
    await user.click(screen.getByRole('button', { name: 'Days' }));
    expect(go().textContent).toBe('Roll back 2 days');
  });

  // Purpose (#1745): no title is drawn; the name stays for a screen reader, and the ✕ is there.
  it('has a spoken name, no title, and a ✕', () => {
    show();
    expect(screen.getByRole('dialog', { name: 'Advance time' })).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('offers only the units the clock has, the first picked', () => {
    show({ units: UNITS.slice(1) });
    expect(screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent)).toEqual(['Hours']);
    expect(screen.queryByRole('button', { name: 'Turns' })).toBeNull();
  });

  // Purpose (hard rule 10): each limit, and zero, says why in words.
  it.each([
    [0, () => go(), ADVANCE_TIME_WORDS.zero],
    [TIME_ROW_MAX, () => screen.getByRole('button', { name: 'More turns' }), 'The number stops at 999.'],
    [-TIME_ROW_MAX, () => screen.getByRole('button', { name: 'Less turns' }), 'The number stops at 999.'],
  ])('at %i the tap says why, and sends nothing', async (amount, tapped, words) => {
    const { user, onForward, onBack } = show({ opening: { unit: 'turn', amount } });
    await user.click(tapped());
    expect(screen.getByRole('alert').textContent).toBe(words);
    expect(onForward).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
  });

  // Purpose: a roll back is sent once however quick the taps; its refusal is said, and the button works again.
  it('sends one roll back for two quick taps, says a refusal, and can be tapped again', async () => {
    const answers: ((words: string | null) => void)[] = [];
    const onBack = vi.fn<(value: number, unit: AdvanceUnit) => Promise<string | null>>(() => new Promise((resolve) => answers.push(resolve)));
    const { user } = show({ opening: { unit: 'hour', amount: -2 }, onBack });
    await user.dblClick(go());
    expect(onBack.mock.calls).toEqual([[2, 'hour']]);
    answers[0]!('The last move was 6 hours. Roll back 6 hours or more.');
    expect((await screen.findByRole('alert')).textContent).toBe('The last move was 6 hours. Roll back 6 hours or more.');
    await user.click(go());
    expect(onBack).toHaveBeenCalledTimes(2);
  });

  it('sends one advance for two quick taps', async () => {
    const onForward = vi.fn(() => true);
    const { user } = show({ opening: { unit: 'day', amount: 3 }, onForward });
    await user.dblClick(go());
    expect(onForward.mock.calls).toEqual([[3, 'day']]);
  });

  // Purpose (hard rule 10; final review of the Scene): an advance that is held, here by a night, leaves the button
  // working: the next tap asks again, and a roll back still goes.
  it('can be tapped again after an advance that did not go', async () => {
    const { user, onForward, onBack } = show({ opening: { unit: 'hour', amount: 1 }, onForward: vi.fn(() => false) });
    await user.click(go());
    await user.click(go());
    expect(onForward).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 2; i += 1) await user.click(screen.getByRole('button', { name: 'Less hours' }));
    await user.click(go());
    expect(onBack).toHaveBeenCalledWith(1, 'hour');
  });
});

describe('Advance time in a town (#2276; M75)', () => {
  function inTown(onTo = vi.fn<(what: TimeOfDay) => boolean>(() => true)) {
    const onForward = vi.fn(() => true);
    render(<AdvanceTimeSheet units={UNITS} town={{ times: ['dusk', 'midnight', 'dawn', 'midday'], onTo }} onForward={onForward} onBack={() => Promise.resolve(null)} onClose={vi.fn()} />);
    return { onTo, onForward, user: userEvent.setup() };
  }
  const pressed = () => screen.queryAllByRole('button', { pressed: true }).map((b) => b.textContent);
  const tap = (name: string) => screen.getByRole('button', { name });

  // Purpose: the row keeps the caller's order (the next one first), and at the start nothing is picked: the tap says what to do.
  it('has the four times in the order given, none picked, and the button then says what is missing', async () => {
    const { user, onTo, onForward } = inTown();
    expect(within(screen.getByRole('group', { name: 'Time of day' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Dusk', 'Midnight', 'Dawn', 'Midday']);
    expect(pressed()).toEqual([]);
    expect([number(), go().textContent]).toEqual(['0', 'Advance time']);
    await user.click(go());
    expect(screen.getByRole('alert').textContent).toBe('Pick a time of day, or tap + or −.');
    expect([onTo.mock.calls, onForward.mock.calls]).toEqual([[], []]);
  });

  // Purpose: the time of day and the number never stand together, whichever comes last; the button names the one that stands.
  it('a time of day clears the number, and the number clears the time of day', async () => {
    const { user, onTo, onForward } = inTown();
    await user.click(tap('Hours'));
    await user.click(tap('More hours'));
    expect([number(), go().textContent, pressed()]).toEqual(['2', 'Advance 2 hours', ['Hours']]);
    await user.click(tap('Dusk'));
    expect([number(), go().textContent, pressed()]).toEqual(['0', 'Advance to dusk', ['Dusk']]);
    await user.click(tap('Less time'));
    expect([number(), go().textContent, pressed()]).toEqual(['−1', 'Roll back 1 turn', ['Turns']]);
    await user.click(tap('Midnight'));
    await user.click(go());
    expect([onTo.mock.calls, onForward.mock.calls]).toEqual([[['midnight']], []]);
  });

  // Purpose: two quick taps move the clock once; one that was held (a night) leaves the button working.
  it('goes once for two quick taps, and again after one that did not go', async () => {
    const once = inTown();
    await once.user.click(tap('Dawn'));
    await once.user.dblClick(go());
    expect(once.onTo).toHaveBeenCalledTimes(1);
    cleanup();
    const held = inTown(vi.fn(() => false));
    await held.user.click(tap('Dawn'));
    await held.user.click(go());
    await held.user.click(go());
    expect(held.onTo).toHaveBeenCalledTimes(2);
  });
});
