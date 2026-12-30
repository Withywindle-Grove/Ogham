// The database functions that nothing calls are gone (whole-app audit, rows 44 and 64;
// supabase/migrations/20261226020310_audit_44_dead_functions.sql). What each was replaced by has tests of its own
// (m5-marching, ho-2-dm-copy-per-group, the messages' tests); this file checks the removal alone. Invented names.
//
// Purposes, each a test below:
//   As the GM and as a player: a call of each removed public function finds no such function.
//   As the GM: the marching order, whose one-argument reader went, can still be set and changed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** What the API answers when the database has no function of that name and those arguments. */
const NO_SUCH_FUNCTION = 'PGRST202';
const NOBODY = '00000000-0000-4000-8000-000000000000';

describe('the functions nothing calls', () => {
  it.each([
    ['set_level_view', { grid: NOBODY, asset: NOBODY }],
    ['send_message', { campaign: NOBODY, body: 'The ferry is late.' }],
    ['close_message', { message: NOBODY }],
  ])('%s is no longer there, for the GM or a player', async (name, args) => {
    for (const person of [world.gm, world.playerA]) {
      expect((await person.db.rpc(name, args)).error?.code).toBe(NO_SUCH_FUNCTION);
    }
  });

  it('a marching order can still be set, and changed', async () => {
    const order = async (rows: string[][]) => {
      must(await world.gm.db.rpc('set_marching_order', { campaign: world.campaignId, new_rows: rows }));
      return must(await world.admin.from('marching_orders').select('rows').eq('campaign_id', world.campaignId)).map((o) => o.rows);
    };
    expect(await order([[world.ashId], [world.wrenId]])).toEqual([[[world.ashId], [world.wrenId]]]);
    expect(await order([[world.wrenId, world.ashId]])).toEqual([[[world.wrenId, world.ashId]]]);
  });
});
