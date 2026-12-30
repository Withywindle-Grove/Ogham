// #1619 (hard rule 5): the players' copies sent before the app left secret doors out of them are held back once
// (supabase/migrations/20270102001070_maps_1590_1619_1863.sql, part 4). TEST project or a local database; invented names.
// In plain words: the migration's own step holds back the shown copy of a live level with a secret door, by the file's
// mark or by the hidden way it is tied to, and counts it as a take-back, so a picture painted before it is refused too;
// the copy of a level with plain doors alone stays shown; nothing is deleted.
// The step reads every level there is, so it runs here in a transaction that is taken back: another test's copies stay.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await buildWorld();
}, 120_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const door = (secret: boolean) => ({ line: [[5, 3], [5, 4]], squares: [[4, 3], [5, 3]], closed: true, ...(secret ? { secret: true } : {}) });

/** A level of the campaign with one door and a copy its players are shown; `tied`: the door is a hidden way's of `pack`. */
async function level(name: string, secret: boolean, pack: string, tied = false): Promise<{ grid: string; copy: string }> {
  const campaign_id = world.campaignId;
  const asset = async (kind: string, visibility: string) => must(await world.admin.from('assets').insert({ campaign_id, kind, name, visibility }).select('id').single()).id as string;
  const place = must(await world.admin.from('places').insert({ campaign_id, name, pack_id: pack, pack_entry_id: name.toLowerCase() }).select('id').single()).id as string;
  const grid = must(
    await world.admin.from('level_grids').insert({ campaign_id, place_id: place, asset_id: await asset('map', 'gm'), width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [door(secret)] }).select('id').single(),
  ).id as string;
  if (tied) must(await world.admin.from('level_door_ties').insert({ grid_id: grid, campaign_id, pack_id: pack, ties: [{ door: 0, route: 'eel-door', hidden: true }] }).select());
  const copy = await asset('mapView', 'users');
  must(await world.admin.from('level_grid_views').insert({ campaign_id, grid_id: grid, group_number: 1, asset_id: copy }).select());
  return { grid, copy };
}

describe('the copies sent before are held back once (#1619)', () => {
  it('holds back and counts the copy of a level with a secret door, and leaves the others shown', async () => {
    // Purpose: a player's old copy, which may show a secret door, is gone from their screen until the GM's device sends
    // a new one; a level with nothing to hide is not touched, and no copy is deleted.
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Reed Stair', version: '1', kind: 'adventure' }).select('id').single()).id as string;
    const levels = { marked: await level('Marked', true, pack), tied: await level('Tied', false, pack, true), plain: await level('Plain', false, pack) };
    const ids = Object.values(levels);
    // As in the migration: a retired campaign's copies are held too, so that rule is off while the step runs.
    const sql = `do $$ declare told jsonb; begin
      alter table public.assets disable trigger refuse_when_retired;
      perform private.hide_copies_with_secret_doors();
      select jsonb_object_agg(g.id, jsonb_build_array(a.visibility, coalesce(t.take_backs, 0))) into told
      from public.level_grids g join public.level_grid_views v on v.grid_id = g.id join public.assets a on a.id = v.asset_id
      left join private.level_take_backs t on t.grid_id = g.id where g.id in (${ids.map(({ grid }) => `'${grid}'`).join()});
      raise exception 'told:%:end', told; end $$`;
    let told = '';
    try {
      runSql(sqlTarget(), sql);
    } catch (error) {
      told = /told:(\{.*?\}):end/.exec(String(error).replaceAll('\\"', '"'))?.[1] ?? String(error);
    }
    expect(JSON.parse(told)).toEqual({ [levels.marked.grid]: ['gm', 1], [levels.tied.grid]: ['gm', 1], [levels.plain.grid]: ['users', 0] });
  });
});
