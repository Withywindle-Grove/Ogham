// Each screen opened again, through the drawer (spd-2; scripts/perf-shown.mjs, timeReopens; the menu put-away, #1167,
// took the tablet's tab row away). No browser: a stand-in page that notes each tap. Purposes, in plain words:
//   1. Each device leaves for another Sections row, opens the drawer before the clock starts, and is timed from its own
//      row's tap to its mark.
//   2. A mark that still shows on the other screen leaves that device's step not timed, said why, and the device still
//      goes back to its screen.
//   3. The GM's step is a tile beside Move on (#2357): it is waited for, and neither it nor Move on is tapped here.
//   4. A timed wait looks at the page every few ms, so a result is timed when it comes and not up to half a second
//      later (Playwright's waitFor looks only every 500 ms); a look that fails is not an answer; what never comes is null.
//   5. A tap whose result is that something leaves (a status removed) is timed until it has left (#916).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOK_EVERY_MS, openStep, REOPEN, seenAt, timeReopens, timeTap } from './perf-shown.mjs';

/** A stand-in page: taps are noted in `taps` as "menu" or "row:<words>"; a mark shows or not as the test says. */
function stagePage(taps, { early = false } = {}) {
  const shownMark = { filter: () => markHere, first: () => markHere, count: async () => (early ? 1 : 0), isVisible: async () => true };
  const markHere = shownMark;
  const button = (name) => ({ click: async () => void taps.push(name === 'Menu' ? 'menu' : `row:${String(name)}`), first: () => button(name) });
  return {
    evaluate: async () => undefined,
    getByRole: (role, { name }) => (role === 'region' && name === 'Sections' ? { getByRole: (_r, { name: row }) => button(row) } : role === 'button' && name === 'Menu' ? button('Menu') : markHere),
    getByText: () => markHere,
  };
}

describe('the GM’s step beside Move on (#2357)', () => {
  // Purpose 3.
  it('waits for the step’s tile in the bottom row, and taps nothing', async () => {
    const did = [];
    const step = { waitFor: async () => void did.push('waited'), click: async () => void did.push('step') };
    const page = {
      getByRole: (role, { name }) => {
        if (role === 'group' && name === 'Where to') return { getByRole: () => step };
        throw new Error(`Not on the page: ${role} ${String(name)}`);
      },
    };
    const found = await openStep(page);
    expect(did).toEqual(['waited']);
    await found.click();
    expect(did).toEqual(['waited', 'step']);
  });
});

describe('when a result is seen (seenAt)', () => {
  beforeEach(() => void vi.useFakeTimers({ now: 0 }));
  afterEach(() => void vi.useRealTimers());

  /** Runs `seenAt` on a stand-in locator that is on screen as `there(now)` says, on a clock the test moves. */
  const timed = async (there, options) => {
    const seen = seenAt({ isVisible: async () => there(Date.now()) }, options);
    await vi.advanceTimersByTimeAsync(2_000);
    return seen;
  };

  // Purpose 4.
  it('times what comes, and what goes, at most one look late', async () => {
    expect(LOOK_EVERY_MS).toBeLessThanOrEqual(20);
    for (const at of [0, 701, 1_103]) {
      for (const gone of [false, true]) {
        const seen = await timed((now) => now >= at !== gone, { gone });
        expect(seen).toBeGreaterThanOrEqual(at);
        expect(seen).toBeLessThanOrEqual(at + LOOK_EVERY_MS);
        vi.setSystemTime(0);
      }
    }
  });

  // Purpose 4.
  it('takes a look that fails for no answer, and gives null for what does not come in time', async () => {
    const seen = await timed(
      (now) => {
        if (now < 400) throw new Error('the page loads again');
        return false;
      },
      { gone: true },
    );
    expect(seen).toBeGreaterThanOrEqual(400);
    expect(seen).toBeLessThanOrEqual(400 + LOOK_EVERY_MS);
    vi.setSystemTime(0);
    expect(await timed(() => false, { timeout: 900 })).toBeNull();
  });

  // Purpose 5.
  it('times a tap whose result is that its mark leaves', async () => {
    let tappedAt = null;
    // The mark stands until 200 ms after the tap.
    const mark = { filter: () => mark, first: () => mark, isVisible: async () => tappedAt === null || Date.now() < tappedAt + 200 };
    const page = { evaluate: async () => undefined };
    const step = { step: 'remove-status', words: 'Remove a status', kind: 'tap', device: 'player-1', screen: 'player-tab' };
    const run = timeTap(page, async () => void (tappedAt = Date.now()), [{ mark, gone: true, step }]);
    await vi.advanceTimersByTimeAsync(2_000);
    const [shown] = await run;
    expect(shown.ms).toBeGreaterThanOrEqual(200);
    expect(shown.ms).toBeLessThanOrEqual(200 + LOOK_EVERY_MS);
  });
});

describe('each screen opened again through the drawer (spd-2)', () => {
  // Purpose 1.
  it('leaves by the drawer, opens it before the clock, and times its own row', async () => {
    const taps = [];
    const page = stagePage(taps);
    const shown = await timeReopens([{ id: 'gm', screen: 'gm-scene', page }], async () => undefined);
    expect(taps).toEqual(['menu', 'row:/^Players/', 'menu', 'row:/^Scene/']);
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ step: 'reopen', kind: 'reopen', device: 'gm', screen: 'gm-scene', words: 'Opened again' });
    expect(typeof shown[0].ms).toBe('number');
    expect(REOPEN['player-tab']).toMatchObject({ away: 'Scene', back: 'Player' });
  });

  // Purpose 2.
  it('says a step is not timed when its mark shows on the other screen, and still goes back', async () => {
    const taps = [];
    const page = stagePage(taps, { early: true });
    const shown = await timeReopens([{ id: 'pack-1', screen: 'pack-tab', page }], async () => undefined);
    expect(taps).toEqual(['menu', 'row:/^Player/', 'menu', 'row:/^Pack/']);
    expect(shown).toEqual([{ step: 'reopen', words: 'Opened again (its mark showed on the other tab: not timed)', kind: 'reopen', device: 'pack-1', screen: 'pack-tab', ms: null, untimed: true }]);
  });
});
