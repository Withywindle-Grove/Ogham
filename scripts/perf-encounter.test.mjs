// The GM's encounter taps in the request counter's run (ST4, #1204; scripts/perf-encounter.mjs). No browser: a
// stand-in page whose buttons and marks the test sets. Purposes, in plain words:
//   1. With the card's buttons there, the run times "Show players" and the take-back, as two taps on the GM's Scene.
//   2. A card whose "Reveal…" never shows leaves both steps not timed, each saying why, and stops nothing else.
//   3. A take-back that cannot be driven leaves only that step not timed.
//   4. Each of ST4's 20 commands is timed by a step of the gate or listed as not timed, with why; the list is written out
//      here in full, so it cannot grow unseen.
import { describe, expect, it } from 'vitest';
import { TIMED_STEPS } from './perf-count.mjs';
import { timeEncounterTaps, UNTIMED_TAPS } from './perf-encounter.mjs';

/** A stand-in locator: a click that works or fails, a mark that shows or not. */
function locator({ clicks = true, shows = true } = {}) {
  const self = {
    click: async () => {
      if (!clicks) throw new Error('Timeout 10000ms exceeded.\nwaiting for button');
    },
    filter: () => self,
    first: () => self,
    waitFor: async () => {
      if (!shows) throw new Error('not shown');
    },
  };
  return self;
}

/** The page and its encounter card, with the named buttons broken as the test says. */
function stage(broken = []) {
  const ok = locator();
  const named = (name) => (broken.includes(name) ? locator({ clicks: false, shows: false }) : ok);
  const card = { getByRole: (_role, { name }) => named(name) };
  const page = {
    evaluate: async () => undefined,
    getByRole: () => ({ getByRole: (_role, { name }) => named(name) }),
    getByText: () => ok,
  };
  const quiet = async () => undefined;
  return { page, card, quiet };
}

describe('the GM’s encounter taps in the run (ST4, #1204)', () => {
  // Purpose 1.
  it('times Show players and the take-back as taps on the GM’s Scene', async () => {
    const { page, card, quiet } = stage();
    const shown = await timeEncounterTaps(page, card, quiet);
    expect(shown.map(({ step, kind, device, screen, untimed }) => ({ step, kind, device, screen, untimed }))).toEqual([
      { step: 'reveal', kind: 'tap', device: 'gm', screen: 'gm-scene', untimed: undefined },
      { step: 'take-back', kind: 'tap', device: 'gm', screen: 'gm-scene', untimed: undefined },
    ]);
    for (const m of shown) expect(typeof m.ms).toBe('number');
  });

  // Purpose 2.
  it('says both steps are not timed when Reveal… cannot be tapped', async () => {
    const { page, card, quiet } = stage(['Reveal…']);
    const shown = await timeEncounterTaps(page, card, quiet);
    expect(shown.map(({ step, ms, untimed }) => ({ step, ms, untimed }))).toEqual([
      { step: 'reveal', ms: null, untimed: true },
      { step: 'take-back', ms: null, untimed: true },
    ]);
    expect(shown[0].words).toBe('Show players (not timed: Timeout 10000ms exceeded.)');
  });

  // Purpose 3.
  it('says only the take-back is not timed when Revealed cannot be tapped', async () => {
    const { page, card, quiet } = stage(['Revealed: take it back']);
    const shown = await timeEncounterTaps(page, card, quiet);
    // "Revealed" is the reveal's mark too: never shown, the reveal is measured as not shown (ms null), not "untimed".
    expect(shown.map(({ step, untimed }) => ({ step, untimed: untimed ?? false }))).toEqual([
      { step: 'reveal', untimed: false },
      { step: 'take-back', untimed: true },
    ]);
    expect(shown[0].ms).toBeNull();
  });
});

describe('ST4’s commands in the speed gate (#1204)', () => {
  // Purpose 4.
  it('times Show players and the take-back, and lists each other command with why it is not timed', () => {
    const timed = { 'check.showWords': 'reveal.tap.gm-scene', 'check.takeBackWords': 'take-back.tap.gm-scene' };
    for (const step of Object.values(timed)) expect(TIMED_STEPS).toContain(step);
    expect(Object.keys(UNTIMED_TAPS).sort()).toEqual(
      [
        'check.again', 'check.dismiss', 'check.now', 'check.record', 'check.reveal', 'check.setRoll', 'encounter.dismiss', 'encounter.distance', 'encounter.initiative',
        'encounter.meet', 'encounter.queue', 'encounter.reaction', 'encounter.start', 'encounter.surprise', 'encounter.watch', 'place.showItemTruth', 'reminder.add', 'reminder.edit',
      ].sort(),
    );
    expect(Object.keys(timed).length + Object.keys(UNTIMED_TAPS).length).toBe(20);
    for (const why of Object.values(UNTIMED_TAPS)) expect(why.length).toBeGreaterThan(10);
  });
});
