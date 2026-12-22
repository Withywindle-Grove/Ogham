// What must not change places in a step of time (docs/specs/scene-advance.md, "Order rules get a pair of cases"; #1640),
// with no screen: one answer is held back or fails, so a wrong order gives a different result. The kinds of step are in
// stepAdvance.test.ts. Invented names only (hard rule 2). In plain words:
//   1. The words at the tap and the command come before the travel morning is read (the pair); the days it gives are in
//      the command's own request.
//   2. A travel morning that can't be read still moves the clock, and the toast says the travel didn't start.
//   3. The Undo is in the caller's hands before the command is sent, so an early Undo works, also when a read of the
//      step throws after the clock has moved.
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

  // Purpose 1 (the pair, 1): a step that waited for the read would have said and sent nothing yet.
  it('says the new time and hands the command over while the travel morning is still being read', async () => {
    const { t, did, step, answer } = await heldMorning();
    expect(did).toEqual(['say Fen trek, day 2.', 'send time.advance']);
    expect(t.clock()).toBe(0);
    answer();
    await step;
  });

  // Purpose 1 (the pair, 2): a command sent without the days would have moved the clock and left the day behind.
  it('the command waits for the days it was handed, so one request moves the clock and starts them', async () => {
    const { t, did, step, answer } = await heldMorning();
    answer();
    expect(await step).toMatchObject({ result: 'moved', toasts: [{ text: 'Day 2, Leagues 12, 12 unused points lost', undo: true }] });
    expect(did).toEqual(['say Fen trek, day 2.', 'send time.advance', 'saved time.advance']);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
  });

  // Purpose 2.
  it('a travel morning that can’t be read still moves the clock, and the toast says the travel didn’t start', async () => {
    const { t, advance } = await trek();
    const got = await advanceStep({ ...advance, handedIn: { ...advance.handedIn, travelMorning: () => Promise.reject(new Error('Failed to fetch')) } });
    expect(got).toMatchObject({ result: 'moved', toasts: [{ text: "Fen trek, day 2. The day's travel didn't start: the travel couldn't be read.", undo: true }] });
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 0']]);
  });
});

describe('the early Undo', () => {
  // Purpose 3.
  it('is given with the words at the tap, before the command is sent, and is the Undo the step gives back', async () => {
    const { t, s, advance } = await trek();
    const order: string[] = [];
    let early: Parameters<typeof advance.sending>[1] | null = null;
    const got = await advanceStep({
      ...advance,
      sending: (words, undo) => {
        early = undo;
        order.push(`given with ${words}`);
      },
      run: (command, input) => {
        order.push(`sent ${command.name}`);
        return advance.run(command, input);
      },
    });
    expect(order).toEqual(['given with Fen trek, day 2.', 'sent time.advance']);
    expect(got.result === 'moved' && got.undo).toBe(early);
    await s.undo(early!);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });

  // Purpose 3: the travel days as they started are the step's one read after its answer.
  it('still takes the step back when a read of the step throws after the clock has moved', async () => {
    const { t, s, advance, early } = await trek();
    const words = () => {
      throw new Error('Failed to fetch');
    };
    const travelMorning = async (at: number) => ({ ...(await advance.handedIn.travelMorning!(at))!, words });
    await expect(advanceStep({ ...advance, handedIn: { ...advance.handedIn, travelMorning } })).rejects.toThrow('Failed to fetch');
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
    await s.undo(early()!);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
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
      step: { moveOn: { placeId: 'place-market', turns: 1, way: null, throughCheck: null, intoNone: false, method: null, opens: null, ask: null, line: '1 turn.' } },
    });
    const count = vi.fn<CountOnArrival>(() => {
      did.push('count');
      return new Promise(() => undefined);
    });
    const got = await advanceStep({ ...advance, handedIn: { ...advance.handedIn, count } });
    expect(got.result).toBe('moved');
    expect(did).toEqual(['say nothing', 'send place.moveOn', 'saved place.moveOn', 'count']);
    expect(count.mock.calls[0]![3]).toEqual({ campaignId: t.campaign, placeId: 'place-market', group: 1 });
  });
});
