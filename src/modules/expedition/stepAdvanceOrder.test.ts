// What must not change places in a step of time (docs/specs/scene-advance.md, "Order rules get a pair of cases"; #1640),
// with no screen: one answer is held back or fails, so a wrong order gives a different result. The kinds of step are in
// stepAdvance.test.ts. Invented names only (hard rule 2). In plain words:
//   1. The word to the screen and the command come before the travel morning is read (the pair); the days it gives are in
//      the command's own request.
//   2. A travel morning that can't be read still moves the clock, and an error says the travel didn't start.
//   3. The screen hears that the step is sending before the command goes. Next day reads nothing for words it doesn't
//      say, so no such read can fail it after the clock has moved.
//   4. An arrival is counted before the step's next read, and never waited for.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { stepAsker } from '../../testing/stepAsk.ts';
import { DAY, drownedMill, fenRules, fenTrekRules, firstDay, stepTable, underWay } from '../../testing/stepWorlds.ts';
import type { CountOnArrival } from './arrival.ts';
import { advanceStep, type TravelMorning } from './stepAdvance.ts';

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});

/** The party of one group on the Fen trek (days), its first travel day started; the state of a Next day. */
async function trek() {
  const t = stepTable(world);
  fenTrekRules(world, t);
  await underWay(world, t, 'fen-trek');
  await firstDay(world, t, [1]);
  const s = stepAsker(world, t);
  return { t, s, ...(await s.asking()) };
}

/** Lets everything that does not wait for a held answer come to its end. */
const settled = () => new Promise((done) => setTimeout(done, 50));

describe('the command and the travel morning', () => {
  /** Next day with the travel morning held back until `answer`. */
  async function heldMorning() {
    const { t, advance, did } = await trek();
    let answer = () => {};
    const open = new Promise<void>((resolve) => (answer = resolve));
    const read = advance.handedIn.travelMorning!;
    const travelMorning = async (at: number): Promise<TravelMorning | null> => {
      await open;
      return read(at);
    };
    const step = advanceStep({ ...advance, handedIn: { ...advance.handedIn, travelMorning } });
    await settled();
    return { t, did, step, answer };
  }

  // Purpose 1 (the pair, 1): a step that waited for the read would have sent nothing yet.
  it('tells the screen and hands the command over while the travel morning is still being read', async () => {
    const { t, did, step, answer } = await heldMorning();
    expect(did).toEqual(['sending', 'send time.advance']);
    expect(t.clock()).toBe(0);
    answer();
    await step;
  });

  // Purpose 1 (the pair, 2): a command sent without the days would have moved the clock and left the day behind.
  it('the command waits for the days it was handed, so one request moves the clock and starts them', async () => {
    const { t, did, step, answer } = await heldMorning();
    answer();
    expect(await step).toMatchObject({ result: 'moved', toasts: [] });
    expect(did).toEqual(['sending', 'send time.advance', 'saved time.advance']);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
  });

  // Purpose 2.
  it('a travel morning that can’t be read still moves the clock, and an error says the travel didn’t start',async () => {
    const { t, advance } = await trek();
    const got = await advanceStep({ ...advance, handedIn: { ...advance.handedIn, travelMorning: () => Promise.reject(new Error('Failed to fetch')) } });
    expect(got).toMatchObject({ result: 'moved', toasts: [{ text: "The day's travel didn't start: the travel couldn't be read.", error: true, undo: false }] });
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 0']]);
  });
});

describe('the send and the reads after it', () => {
  // Purpose 3.
  it('says that it is sending before the command goes, never after', async () => {
    const { advance, did } = await trek();
    await advanceStep(advance);
    expect(did).toEqual(['sending', 'send time.advance', 'saved time.advance']);
  });

  // Purpose 3 (the pair): Next day has no toast to word (pts-14), so it never reads the days as they started; Advance by
  // words its toast from that read, and says that it couldn't be read; the step has moved all the same (#1706).
  it('Next day never waits on the words of the day; Advance by, which says them, does', async () => {
    const { t, s, advance } = await trek();
    const words = () => {
      throw new Error('Failed to fetch');
    };
    const travelMorning = async (at: number) => ({ ...(await advance.handedIn.travelMorning!(at))!, words });
    const got = await advanceStep({ ...advance, handedIn: { ...advance.handedIn, travelMorning } });
    if (got.result !== 'moved') throw new Error(`expected a move, got ${got.result}`);
    expect([t.clock(), t.travelDays(), got.toasts]).toEqual([DAY, ['1: 1'], []]);
    await s.undo(got.undo);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
    const { advance: by } = await s.asking({ step: 'advanceBy', by: { value: 1, unit: 'day' }, title: '1 day' });
    const said = await advanceStep({ ...by, handedIn: { ...by.handedIn, travelMorning } });
    expect(said).toMatchObject({ result: 'moved', at: DAY, toasts: [{ text: "1 day passed. The day's travel couldn't be read.", undo: true }] });
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
  });
});

describe('the arrival', () => {
  // Purpose 4: the count is held for ever, so a step that waited for it would never end.
  it('is counted once the move is saved, and never waited for', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    drownedMill(world, t, await underWay(world, t, 'creep'));
    const { advance, did } = await stepAsker(world, t).asking({
      by: { value: 1, unit: 'turn' },
      title: 'Moved to The Eel Market',
      step: { moveOn: { placeId: 'place-market', turns: 1, way: null, throughCheck: null, intoNone: false, hexTables: null, method: null, opens: null, ask: null, line: '1 turn.' } },
    });
    const count = vi.fn<CountOnArrival>(() => {
      did.push('count');
      return new Promise(() => undefined);
    });
    const got = await advanceStep({ ...advance, handedIn: { ...advance.handedIn, count } });
    expect(got.result).toBe('moved');
    expect(did).toEqual(['sending', 'send place.moveOn', 'saved place.moveOn', 'count']);
    expect(count.mock.calls[0]![3]).toEqual({ campaignId: t.campaign, placeId: 'place-market', group: 1 });
  });
});
