// The log's reads of a whole history (#1601): the database sends at most 1,000 rows a request, so a long history is read
// newest first, a page at a time, and a request names a short list of ids. Invented names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb } from '../testing/fakeDb.ts';
import { loadCommandLog, loadTargetEnds } from './events.ts';

describe('log reads past 1,000 rows (#1601)', () => {
  let world: ReturnType<typeof createFakeDb>;
  let campaign: string;
  let gmId: string;

  beforeEach(() => {
    world = createFakeDb();
    gmId = world.addPerson('priya@lantern.example', 'Priya');
    campaign = world.addCampaign('The Reed Marches', gmId);
    world.signInAs(gmId);
    world.tables.events.length = 0;
  });
  afterEach(() => vi.restoreAllMocks());

  /** A line of the log, its request its own unless given. */
  const line = (seq: number, extra: Record<string, unknown> = {}) =>
    world.tables.events.push({
      id: `e${seq}`, seq, campaign_id: campaign, type: 'find.give', level: 'simple', audience: 'all', actor_user_id: gmId, target_table: 'inventory_lines', target_id: `line-${seq}`,
      before: null, after: {}, fiat: false, reason: null, reverts_event_id: null, request_id: `r${seq}`, created_at: '2026-12-22T10:00:00Z', ...extra,
    });

  /** The most ids any one request on the log named (`in`), counted while `read` runs. */
  async function longestIdList(read: () => Promise<unknown>): Promise<number> {
    let most = 0;
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never) as unknown as { in: (column: string, ids: readonly unknown[]) => unknown };
      const real = query.in.bind(query);
      query.in = (column, ids) => {
        most = Math.max(most, ids.length);
        return real(column, ids);
      };
      return query;
    }) as never);
    await read();
    return most;
  }

  // Purpose: a command with more than 1,000 lines gives them all, the newest included, oldest first, each once.
  it('gives every line of a command past 1,000, the newest included', async () => {
    for (let seq = 1; seq <= 2100; seq += 1) line(seq);
    const log = (await loadCommandLog(world.db, campaign, 'find.give'))!;
    expect(log.map((e) => e.seq)).toEqual(Array.from({ length: 2100 }, (_, i) => i + 1));
  });

  // Purpose: the lines that reversed a command's lines come too, for its newest line and its oldest alike, and no
  // request names more than 100 ids, so its address stays short.
  it('gives the reversals of a long command, asked for by at most 100 ids at a time', async () => {
    for (let seq = 1; seq <= 1100; seq += 1) line(seq);
    line(1101, { type: 'find.undo', reverts_event_id: 'e1' });
    line(1102, { type: 'find.undo', reverts_event_id: 'e1100' });
    let log: Awaited<ReturnType<typeof loadCommandLog>> = null;
    const most = await longestIdList(async () => (log = await loadCommandLog(world.db, campaign, 'find.give')));
    expect(log!.filter((e) => e.revertsEventId).map((e) => e.seq)).toEqual([1101, 1102]);
    expect(most).toBe(100);
  });

  // Purpose: a row with more than 1,000 log lines gives its newest entry and its first, each with every line of its
  // request, and nothing between them.
  it("gives a row's newest entry and its first past 1,000 lines, each with its whole request", async () => {
    const onStatus = { type: 'status.setTime', target_table: 'character_statuses', target_id: 'status-sneeze' };
    line(1, { ...onStatus, type: 'status.apply', request_id: 'first' });
    line(2, { request_id: 'first' });
    for (let seq = 3; seq <= 1200; seq += 1) line(seq, onStatus);
    line(1201, { ...onStatus, request_id: 'last' });
    line(1202, { request_id: 'last' });
    const ends = (await loadTargetEnds(world.db, campaign, 'character_statuses', 'status-sneeze'))!;
    expect(ends.newest.events.map((e) => e.seq)).toEqual([1201, 1202]);
    expect(ends.first.events.map((e) => e.seq)).toEqual([1, 2]);
  });

  // Purpose: a row with one log line gives that entry as both ends; a row with none gives null.
  it('gives one entry as both ends, and null for a row with no line', async () => {
    line(1, { target_id: 'line-rope' });
    const ends = (await loadTargetEnds(world.db, campaign, 'inventory_lines', 'line-rope'))!;
    expect([ends.newest.main.id, ends.first.main.id]).toEqual(['e1', 'e1']);
    expect(await loadTargetEnds(world.db, campaign, 'inventory_lines', 'line-none')).toBeNull();
  });

  // Purpose: a failed read answers null, never a history with nothing in it.
  it('gives null when the log could not be read', async () => {
    line(1, { target_id: 'line-rope' });
    const failed: unknown = new Proxy({}, { get: (_, key) => (key === 'then' ? (done: (v: unknown) => void) => done({ data: null, error: { message: 'offline' } }) : () => failed) });
    vi.spyOn(world.db, 'from').mockImplementation((() => failed) as never);
    expect(await loadTargetEnds(world.db, campaign, 'inventory_lines', 'line-rope')).toBeNull();
    expect(await loadCommandLog(world.db, campaign, 'find.give')).toBeNull();
  });
});
