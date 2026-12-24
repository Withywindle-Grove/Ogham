// #2105: the doors of several levels in one request, when a level can't be reached (public.send_doors_of_levels in
// supabase/migrations/20261226020750_scene_2105_doors_in_one_request.sql). TEST project or CI's local database; invented
// places. The rest is in src/testing/scenarios/doorsOfLevels.scenario.ts. In plain words:
//   * a level that another request holds is given back at once, not waited for, and the others are kept;
//   * after four seconds the levels not reached yet are given back, and those done are kept; sent again, they go.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

/** Three levels of the GM's own places (no pack, so no way to name), by their grids' ids in order: the order they go in. */
async function threeLevels(): Promise<[string, string, string]> {
  const campaign_id = world.campaignId;
  const map = must(await world.admin.from('assets').insert({ campaign_id, kind: 'map', name: 'A plan', visibility: 'gm' }).select('id').single()).id as string;
  const places = must(await world.admin.from('places').insert(['The boathouse', 'The eel loft', 'The net store'].map((name) => ({ campaign_id, name: `${name} ${map}` }))).select('id'));
  const grids = must(await world.admin.from('level_grids').insert(places.map((p) => ({ campaign_id, place_id: p.id as string, asset_id: map, width: 4, height: 4, feet: 5, pixels: 70 }))).select('id'));
  return grids.map((g) => g.id as string).sort() as [string, string, string];
}

/** The three sent as the GM's device sends them; the grids given back. */
async function send(grids: readonly string[]): Promise<string[]> {
  const { data, error } = await world.gm.db.rpc('send_doors_of_levels', { levels: grids.map((grid) => ({ grid, ties: [], ways: {}, shape: null })) });
  if (error) throw new Error(error.message);
  return data as string[];
}
/** The levels whose doors are kept as the pack is now (these have no pack: no shape). */
const kept = async (grids: readonly string[]) => must(await world.admin.from('level_door_ties').select('grid_id').in('grid_id', [...grids]).is('shape', null)).map((row) => row.grid_id as string).sort();

/** Another request that locks one row (`lock`), then runs `then`; given once it has the row. `ended`: when it is over. */
async function holding(lock: string, then: string): Promise<{ ended: Promise<unknown> }> {
  const mark = `2105 ${crypto.randomUUID()}`;
  const held = runSqlLater(sqlTarget(), `do $$ begin /* ${mark} */ perform 1 from ${lock} for update; ${then} end $$`);
  let failed: unknown = null;
  held.catch((error: unknown) => (failed = error));
  const begun = () => (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event = 'PgSleep' and query like '%/* ${mark} */%' and pid <> pg_backend_pid()`)) as { n: number }[])[0]!.n > 0;
  for (let tries = 0; !begun(); tries += 1) {
    if (failed) throw failed;
    if (tries > 8) throw new Error('The other request never began its wait.');
  }
  return { ended: held };
}

describe('the doors of several levels in one request', () => {
  // Purpose: the request keeps the levels it has done until it ends. Waiting for a level that a "Hide again" holds, while
  // that waits for one of these, would end one of the two.
  it('a level that another request holds is given back at once, and the others are kept', async () => {
    const grids = await threeLevels();
    const other = await holding(`public.level_grids where id = '${grids[1]}'`, 'perform pg_sleep(12);');
    expect(await send(grids)).toEqual([grids[1]]);
    expect(await kept(grids)).toEqual([grids[0], grids[2]]);
    await other.ended;
    expect(await send(grids)).toEqual([]);
    expect(await kept(grids)).toEqual(grids);
  }, 60_000);

  // Purpose (hard rule 5): a person's request is ended after eight seconds and then keeps nothing, so a campaign with many
  // slow levels would never get one of them sent. The first level is made slow here: another request holds its doors until
  // it sees this one wait, and five seconds more.
  it('the levels not reached in four seconds are given back, and the one done is kept', async () => {
    const grids = await threeLevels();
    expect(await send(grids.slice(0, 1))).toEqual([]);
    must(await world.admin.from('level_door_ties').update({ shape: 'before an update' }).eq('grid_id', grids[0]).select('grid_id'));
    expect(await kept(grids)).toEqual([]);
    const slow = `for i in 1..600 loop
      exit when exists (select 1 from pg_locks l where not l.granted and l.transactionid = pg_current_xact_id()::xid);
      perform pg_sleep(0.05);
    end loop;
    perform pg_sleep(5);`;
    const other = await holding(`public.level_door_ties where grid_id = '${grids[0]}'`, slow);
    expect(await send(grids)).toEqual([grids[1], grids[2]]);
    expect(await kept(grids)).toEqual([grids[0]]);
    await other.ended;
    expect(await send(grids)).toEqual([]);
    expect(await kept(grids)).toEqual(grids);
  }, 60_000);
});
