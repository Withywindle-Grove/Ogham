// Each screen opened again, through the drawer (spd-2; scripts/perf-shown.mjs, timeReopens; the menu put-away, #1167,
// took the tablet's tab row away). No browser: a stand-in page that notes each tap. Purposes, in plain words:
//   1. Each device leaves for another Sections row, opens the drawer before the clock starts, and is timed from its own
//      row's tap to its mark.
//   2. A mark that still shows on the other screen leaves that device's step not timed, said why, and the device still
//      goes back to its screen.
import { describe, expect, it } from 'vitest';
import { REOPEN, timeReopens } from './perf-shown.mjs';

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
