// Each screen opened again, through the drawer (spd-2; scripts/perf-shown.mjs, timeReopens; the menu put-away, #1167,
// took the tablet's tab row away). No browser: a stand-in page that notes each tap. Purposes, in plain words:
//   1. Each device leaves for another Sections row, opens the drawer before the clock starts, and is timed from its own
//      row's tap to its mark.
//   2. A mark that still shows on the other screen leaves that device's step not timed, said why, and the device still
//      goes back to its screen.
//   3. The GM's step is behind Move on (#1669): folded, one tap on Move on shows it; already unfolded, Move on is not
//      tapped again (a second tap would fold it), and the step itself is never tapped here.
import { describe, expect, it } from 'vitest';
import { openStep, REOPEN, timeReopens } from './perf-shown.mjs';

/** A stand-in page: taps are noted in `taps` as "menu" or "row:<words>"; a mark shows or not as the test says. */
function stagePage(taps, { early = false } = {}) {
  const shownMark = { filter: () => markHere, first: () => markHere, count: async () => (early ? 1 : 0), waitFor: async () => undefined };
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
