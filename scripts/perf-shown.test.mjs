// Each screen opened again, through the drawer (spd-2; scripts/perf-shown.mjs, timeReopens; the menu put-away, #1167,
// took the tablet's tab row away). No browser: a stand-in page that notes each tap. Purposes, in plain words:
//   1. Each device leaves for another Sections row, opens the drawer before the clock starts, and is timed from its own
//      row's tap to its mark.
//   2. A mark that still shows on the other screen leaves that device's step not timed, said why, and the device still
//      goes back to its screen.
//   3. The GM's step is behind Move on (#1669): folded, one tap on Move on shows it; already unfolded, Move on is not
//      tapped again (a second tap would fold it), and the step itself is never tapped here.
//   4. A timed wait looks at the page every few ms, so a result is timed when it comes and not up to half a second
//      later (Playwright's waitFor looks only every 500 ms); a look that fails is not an answer; what never comes is null.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOK_EVERY_MS, openStep, REOPEN, seenAt, timeReopens } from './perf-shown.mjs';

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

/** A stand-in GM's page with the Move on tile: the step shows in Move on's group only while the tile is unfolded. */
function stageMoveOn(taps, open) {
  let unfolded = open;
  const mark = (shows, tap) => ({
    count: async () => (shows() ? 1 : 0),
    waitFor: async () => {
      if (!shows()) throw new Error('not shown');
    },
    click: async () => {
      if (!shows()) throw new Error('not shown');
      tap();
    },
    first() {
      return this;
    },
    or(other) {
      return mark(() => shows() || other.shows(), () => undefined);
    },
    shows,
  });
  const step = mark(() => unfolded, () => taps.push('step'));
  const folded = mark(() => !unfolded, () => {
    taps.push('Move on');
    unfolded = true;
  });
  return {
    getByRole: (role, { name, expanded }) => {
      if (role === 'group' && name === 'Move on') return { getByRole: () => step };
      if (role === 'button' && name === 'Move on' && expanded === false) return folded;
      throw new Error(`Not on the page: ${role} ${String(name)}`);
    },
  };
}

describe('the GM’s step behind Move on (#1669)', () => {
  // Purpose 3.
  it('unfolds Move on with one tap when it is folded, and leaves it alone when it is not', async () => {
    for (const [open, before] of [[false, ['Move on']], [true, []]]) {
      const taps = [];
      const step = await openStep(stageMoveOn(taps, open));
      expect(taps).toEqual(before);
      await step.click();
      expect(taps).toEqual([...before, 'step']);
    }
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
