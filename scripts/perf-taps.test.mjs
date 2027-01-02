// One timed tap of each group the device copy shows at once (#916; scripts/perf-taps.mjs). No browser and no database: a
// stand-in page and a stand-in for the secret key's writes. Purposes, in plain words:
//   1. Each group of taps the ticket lists has one step, the gate times it, and none is owed.
//   2. All five are tapped in order, on the Pack and Player devices, each heard with its time; the pack that names the
//      coin is off the campaign and gone afterwards.
//   3. A step that cannot be driven is said as not timed, with why; the others are still timed and the pack still goes.
//   4. When the things cannot be made, all five are said as not timed, with why, no pack is left, and nothing is tapped.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OWED_STEPS, stepId, TIMED_STEPS } from './perf-count.mjs';
import { DEVICES } from './perf-run.mjs';
import { GROUP_TAPS, timeGroupTaps } from './perf-taps.mjs';

vi.mock('../tests/layout/playerTabs.ts', () => ({ openTab: async () => undefined }));

const IDS = ['undo-spend.tap.pack-tab', 'give-coin.tap.pack-tab', 'item-count.tap.pack-tab', 'use-charge.tap.pack-tab', 'remove-status.tap.player-tab'];

/** A stand-in page: every button is there but the one named `broken`; the status's ring goes once Remove is tapped. */
function stagePage(taps, broken) {
  let removed = false;
  const locator = (name) => {
    const self = {
      click: async () => {
        if (name === broken) throw new Error(`Timeout 10000ms exceeded.\nwaiting for ${name}`);
        if (name === 'Remove') removed = true;
        taps.push(name);
      },
      fill: async () => undefined,
      waitFor: async () => undefined,
      isVisible: async () => !(removed && name.includes('char-statuses')),
      filter: () => self,
      first: () => self,
      locator: (css) => locator(css),
      getByText: (words) => locator(String(words)),
      getByRole: (role, options) => locator(String(options?.name ?? role)),
    };
    return self;
  };
  return { ...locator('page'), url: () => 'http://localhost/', goto: async () => undefined, evaluate: async () => undefined, setDefaultTimeout: () => undefined };
}

/** A stand-in for the secret key's writes: notes each, and refuses the write `refused` names ("purses update"). */
function stageAdmin(writes, refused) {
  return {
    from: (table) => {
      let what = `${table} select`;
      const answer = () => (what === refused ? { data: null, error: { message: 'refused' } } : { data: what === 'purses update' ? [{ id: 'purse' }] : { id: `${table}-1` }, error: null });
      const query = { then: (done, fail) => Promise.resolve(answer()).then(done, fail) };
      for (const verb of ['insert', 'update', 'delete']) {
        query[verb] = () => {
          what = `${table} ${verb}`;
          writes.push(what);
          return query;
        };
      }
      for (const step of ['select', 'eq', 'single']) query[step] = () => query;
      return query;
    },
  };
}

/** A run of the five taps on the counter's devices. */
async function runTaps({ broken, refused } = {}) {
  const taps = [];
  const writes = [];
  const heard = [];
  const pictures = [];
  const devices = DEVICES.map((device) => ({ ...device, page: stagePage(taps, broken) }));
  const world = { admin: stageAdmin(writes, refused), campaignId: 'muster', people: Array.from({ length: 7 }, (_, i) => ({ id: `person-${i}` })) };
  const shown = await timeGroupTaps(devices, async () => undefined, world, 'The Lantern Coast Muster', {
    noted: async (m, at) => void heard.push([m.step, typeof at]),
    untimed: async (_page, step) => void pictures.push(step),
  });
  return { taps, writes, heard, pictures, shown };
}

describe('one tap of each group of the device copy (#916)', () => {
  let run;
  beforeEach(() => {
    run = undefined;
  });

  // Purpose 1.
  it('has one step for each group, timed by the gate and not owed', () => {
    expect(Object.values(GROUP_TAPS).map(stepId)).toEqual(IDS);
    for (const id of IDS) {
      expect(TIMED_STEPS).toContain(id);
      expect(OWED_STEPS).not.toHaveProperty(id);
    }
    // DC4's tap, the GM's Next turn, has its own step.
    expect(TIMED_STEPS).toContain('next-turn.tap.gm-scene');
    for (const { device, screen } of Object.values(GROUP_TAPS)) expect(DEVICES.find((d) => d.id === device).screen).toBe(screen);
  });

  // Purpose 2.
  it('times all five in order, and takes the pack off again', async () => {
    run = await runTaps();
    expect(run.shown.map(stepId)).toEqual(IDS);
    for (const m of run.shown) {
      expect(m.untimed).toBeUndefined();
      expect(typeof m.ms).toBe('number');
    }
    expect(run.heard).toEqual(run.shown.map(({ step }) => [step, 'number']));
    const timed = ['Undo', 'Give', 'More Bog salts', 'Use a charge of Ember rod', 'Remove'];
    expect(run.taps.filter((tap, i) => timed.includes(tap) && run.taps.indexOf(tap, i + 1) === -1)).toEqual(timed);
    expect(run.writes.slice(-2)).toEqual(['campaign_packs delete', 'packs delete']);
  });

  // Purpose 3.
  it('says a step it cannot drive is not timed, and times the others', async () => {
    run = await runTaps({ broken: 'More Bog salts' });
    expect(run.shown.map(({ step, untimed }) => [step, untimed ?? false])).toEqual([
      ['undo-spend', false],
      ['give-coin', false],
      ['item-count', true],
      ['use-charge', false],
      ['remove-status', false],
    ]);
    expect(run.shown[2].words).toBe('One more of a thing (not timed: Timeout 10000ms exceeded.)');
    expect(run.pictures).toEqual(['item-count']);
    expect(run.writes.slice(-2)).toEqual(['campaign_packs delete', 'packs delete']);
  });

  // Purpose 4.
  it('says all five are not timed when their things cannot be made, and leaves no pack', async () => {
    run = await runTaps({ refused: 'purses update' });
    expect(run.shown.map(stepId)).toEqual(IDS);
    for (const m of run.shown) expect(m).toMatchObject({ ms: null, untimed: true, words: expect.stringContaining("not timed: Couldn't fill the purse: refused") });
    expect(run.taps).toEqual([]);
    expect(run.writes.at(-1)).toBe('packs delete');
  });
});
