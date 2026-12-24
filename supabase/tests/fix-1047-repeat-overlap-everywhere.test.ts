// Issue #1047: a retry under the same request id that began before its first copy wrote still reads that copy's lines
// as its own (private.made_by_request, private.request_targets; the same test as private.repeated_request's, #732).
// TEST project or CI's local database; invented names.
//   Purpose:
//   1. A retry of a travel-day start whose own transaction began before its first copy, and which looks for what its
//      request did only after that copy is done, finds the day the first copy started, so it gives that back; the day
//      starts once.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { encodeEventTag, taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { startTravelDay } from '../../src/modules/expedition/travelPlay.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. a retry begun before its first copy wrote', () => {
  it('reads the travel day its first copy started, and the day starts once', async () => {
    const registry = createAppRegistry();
    const gmDb = world.gm.db as unknown as Db;
    const gmUser = (await loadCurrentUser(gmDb)) as CurrentUser;
    const campaignId = world.campaignId;
    const begun = await runCommand(registry, gmDb, gmUser, startExpedition, { campaignId, mode: 'wilderness', place: 'The Sedge Ford' });
    if (!begun.ok) throw new Error(begun.message);
    const first = await runCommand(registry, gmDb, gmUser, startTravelDay, { campaignId, group: 1, day: 0, total: 8, pace: 'foot' as const, gmPerDay: null });
    if (!first.ok) throw new Error(first.message);
    const rowId = first.value.id;

    // Day 1's start, under one request id. The retry's own transaction begins first: it sets the request's tag, then
    // waits six seconds (as a copy held up on its way would) before it looks for what its request did.
    const requestId = crypto.randomUUID();
    const tag = encodeEventTag({ type: 'travel.dayStart', level: 'simple', requestId, part: 0 });
    const mark = `fix-1047 retry ${crypto.randomUUID()}`;
    const retry = runSqlLater(
      sqlTarget(),
      `do $$ declare done uuid[]; begin /* ${mark} */
         perform set_config('request.headers', '{"x-grimoire-command":"${tag}"}', true);
         perform set_config('request.jwt.claims', '{"sub":"${world.gm.id}","role":"authenticated"}', true);
         set local role authenticated;
         perform pg_sleep(6);
         done := private.request_targets('travel_groups');
         if not ('${rowId}'::uuid = any(done)) then
           raise exception 'The retry read its request as new: it found %, not the day its first copy started.', done;
         end if;
         perform public.start_travel_day('${campaignId}', 1, 1, 8, 'foot', null);
       end $$`,
    );
    let failed: unknown = null;
    retry.catch((error: unknown) => (failed = error));
    const waiting = () =>
      (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event = 'PgSleep' and query like '%${mark}%'`)) as { n: number }[])[0]!.n;
    for (let tries = 0; waiting() === 0; tries += 1) {
      // `waiting` blocks: this lets the retry's own error arrive.
      await new Promise((next) => setTimeout(next, 0));
      if (failed) throw failed;
      if (tries > 40) throw new Error('The retry never began its wait.');
    }
    // The first copy, sent now, begins after the retry and is done before the retry looks.
    const tagged = taggedDb(gmDb, { type: 'travel.dayStart', level: 'simple', requestId }) as unknown as World['admin'];
    const sent = await tagged.rpc('start_travel_day', { campaign: campaignId, group_no: 1, day: 1, total: 8, pace: 'foot' });
    expect(sent.error).toBeNull();
    await retry;

    const row = must(await world.admin.from('travel_groups').select('id, day').eq('id', rowId).single());
    expect(row.day).toBe(1);
    expect(must(await world.admin.from('events').select('id').eq('request_id', requestId).eq('target_table', 'travel_groups'))).toHaveLength(1);
  }, 90_000);
});
