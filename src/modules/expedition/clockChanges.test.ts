// The clock's changes a send's turn is read from ("Sent to Wren, turn 3.", TR1), in a campaign whose clock has moved
// more than 1,000 times (#1601). Invented names only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadClockChanges, secondsAtSend } from './findSend.ts';
import { sharedStep } from './placeKnowledge.ts';

const TURN = 600;

describe("the clock's changes around a send (#1601)", () => {
  let world: ReturnType<typeof createFakeDb>;
  let campaign: string;

  /** Clock moves at log places 10, 20, … (`moves` of them), each one turn, each request also writing another line. */
  function moved(moves: number) {
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    clock.seconds = moves * TURN;
    const base = { campaign_id: campaign, type: 'clock.advance', level: 'verbose', audience: 'all', actor_user_id: null, fiat: false, reason: null, reverts_event_id: null, created_at: '2026-12-22T10:00:00Z' };
    for (let n = 1; n <= moves; n += 1) {
      world.tables.events.push({ ...base, id: `c${n}`, seq: n * 10, request_id: `r${n}`, target_table: 'campaign_clocks', target_id: clock.id, before: { seconds: (n - 1) * TURN }, after: { seconds: n * TURN } });
      world.tables.events.push({ ...base, id: `o${n}`, seq: n * 10 + 1, request_id: `r${n}`, target_table: 'character_lights', target_id: 'light-1', before: {}, after: {} });
    }
  }

  /** How many times the log was asked while `read` ran. */
  async function asked(read: () => Promise<unknown>): Promise<number> {
    const from = vi.spyOn(world.db, 'from');
    await read();
    const times = from.mock.calls.filter(([table]) => table === 'events').length;
    from.mockRestore();
    return times;
  }

  /** The clock's seconds at a send at this place in the log. */
  const at = async (seq: number) => {
    const clock = (await loadClockChanges(world.db, campaign, Promise.resolve([{ seq }])))!;
    return secondsAtSend(seq, clock);
  };

  beforeEach(() => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@lantern.example', 'Priya');
    campaign = world.addCampaign('The Reed Marches', gmId);
    world.signInAs(gmId);
    world.tables.events.length = 0;
  });

  // Purpose: a send made just now names the turn the clock is at now, not the turn of the 1,000th move, and one request
  // for the log is enough.
  it('names the turn of a new send after more than 1,000 moves, with one read of the log', async () => {
    moved(2500);
    const expedition = { startedAt: 2490 * TURN, step: { value: 1, unit: 'turn' }, units: { turn: TURN, hour: 3600, day: 86400 } };
    expect(sharedStep((await at(25_005))!, expedition)).toBe('turn 11');
    expect(await asked(() => at(25_005))).toBe(1);
  });

  // Purpose: a send made long ago still reads the clock as it was then: the read goes back page by page until it has
  // the move before that send; a send before every move reads the clock before the first.
  it('goes back as far as the oldest send needs', async () => {
    moved(2500);
    expect(await at(3_005)).toBe(300 * TURN);
    expect(await at(5)).toBe(0);
  });

  // Purpose: of several sends the oldest sets how far back the read goes, so each of them reads its own time.
  it('reads far enough for the oldest of several sends', async () => {
    moved(2500);
    const sends = [{ seq: 25_005 }, { seq: 3_005 }, { seq: 16_005 }];
    const clock = (await loadClockChanges(world.db, campaign, Promise.resolve(sends)))!;
    expect(sends.map((s) => secondsAtSend(s.seq, clock)! / TURN)).toEqual([2500, 300, 1600]);
  });

  // Purpose: a send older than the changes read (they were read for a newer one) has no time, never a wrong one.
  it('gives no time for a send older than the changes read go back', async () => {
    moved(2500);
    const clock = (await loadClockChanges(world.db, campaign, Promise.resolve([{ seq: 25_005 }])))!;
    expect(secondsAtSend(25_005, clock)).toBe(2500 * TURN);
    expect(secondsAtSend(3_005, clock)).toBeNull();
  });

  // Purpose: with no send to place in time the read stops at one page; with the sends unread it takes every change.
  it('stops at one page with no send, and reads every change when the sends could not be read', async () => {
    moved(1500);
    expect(await asked(() => loadClockChanges(world.db, campaign, Promise.resolve([])))).toBe(1);
    const all = (await loadClockChanges(world.db, campaign, Promise.resolve(null)))!;
    expect(all.changes.map((e) => e.seq)).toEqual(Array.from({ length: 1500 }, (_, i) => (i + 1) * 10));
  });
});
