// Issue #732: a request sent twice under one request id, the two copies overlapping, applies once
// (private.repeated_request; supabase/migrations/20261029160000_m5_intents.sql). TEST project or CI's local database;
// invented names and coins.
//   Purpose:
//   1. Two copies of one spend, both begun while the purse is locked (so each began before the other wrote its line),
//      change the purse once and write one line; the copy that waited reads as a repeat, not as a new spend.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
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

const coinsOf = async (actorId: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actorId).single()).coins as Record<string, number>;

describe('1. two overlapping copies of one request', () => {
  it.fails('change the purse once and write one line', async () => {
    must(await world.admin.from('purses').update({ coins: { heron: 50 } }).eq('actor_id', world.wrenId).select('id'));
    const purse = must(await world.admin.from('purses').select('id').eq('actor_id', world.wrenId).single()).id as string;
    const requestId = crypto.randomUUID();
    const mark = `fix-732 hold ${crypto.randomUUID()}`;
    // Another session locks the purse for a few seconds, as a slow first copy would.
    const held = runSqlLater(sqlTarget(), `do $$ begin /* ${mark} */ perform 1 from public.purses where id = '${purse}' for update; perform pg_sleep(6); end $$`);
    const sleeping = () =>
      (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event = 'PgSleep' and query like '%${mark}%'`)) as { n: number }[])[0]!.n;
    for (let tries = 0; sleeping() === 0; tries += 1) {
      if (tries > 40) throw new Error('The lock was never held.');
    }
    // Both copies begin now, while it is held, and wait for it.
    const spend = async () => {
      const started = Date.now();
      const db = taggedDb(world.playerA.db as unknown as Db, { type: 'purse.spend', level: 'simple', requestId }) as unknown as World['admin'];
      const answer = await db.rpc('purse_spend', { campaign: world.campaignId, actor: world.wrenId, coins: { heron: 10 } });
      return { error: answer.error, waited: Date.now() - started };
    };
    const both = await Promise.all([spend(), spend()]);
    await held;
    expect(both.map((b) => b.error)).toEqual([null, null]);
    // Each copy waited on the lock: they overlapped.
    expect(both.every((b) => b.waited >= 500)).toBe(true);
    expect(await coinsOf(world.wrenId)).toEqual({ heron: 40 });
    expect(must(await world.admin.from('events').select('id').eq('request_id', requestId))).toHaveLength(1);
  }, 90_000);
});
