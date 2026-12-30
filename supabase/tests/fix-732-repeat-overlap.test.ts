// Issue #732: a request sent twice under one request id, the two copies overlapping, applies once
// (private.repeated_request; supabase/migrations/20261029160000_m5_intents.sql). TEST project or CI's local database;
// invented names and coins.
//   Purpose:
//   1. Two copies of one spend, both begun while the purse is locked (so each began before the other wrote its line),
//      change the purse once and write one line; the copy that waited reads as a repeat, not as a new spend.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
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
  it('change the purse once and write one line', async () => {
    must(await world.admin.from('purses').update({ coins: { heron: 50 } }).eq('actor_id', world.wrenId).select('id'));
    const purse = must(await world.admin.from('purses').select('id').eq('actor_id', world.wrenId).single()).id as string;
    const requestId = crypto.randomUUID();
    // Another session locks the purse for a few seconds, as a slow first copy would; both copies begin meanwhile.
    await sendTwiceAtOnce(`public.purses where id = '${purse}'`, () =>
      tagged(world.playerA, 'purse.spend', requestId).rpc('purse_spend', { campaign: world.campaignId, actor: world.wrenId, coins: { heron: 10 } }),
    );
    expect(await coinsOf(world.wrenId)).toEqual({ heron: 40 });
    expect(must(await world.admin.from('events').select('id').eq('request_id', requestId))).toHaveLength(1);
  }, 90_000);
});
