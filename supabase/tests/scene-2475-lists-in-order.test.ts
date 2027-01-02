// Five lists of the Scene come in a fixed order (#2475), as the members (#2469) and the lights (#2414) do: two reads of the
// same state are the same. A local stack or the TEST project; invented names only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
  const moss = { campaign_id: world.campaignId, kind: 'pc', name: 'Moss', owner_type: 'user', owner_user_id: world.playerA.id };
  must(await world.admin.from('actors').insert([moss, { ...moss, name: 'Sedge' }]).select('id'));
  must(await world.admin.from('actors').update({ approval: 'approved' }).eq('campaign_id', world.campaignId).select('id'));
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const ids = (sql: string) => (JSON.parse(runSql(sqlTarget(), sql)) as { id: string }[]).map((row) => row.id);

// Purpose: each list keeps the order of its ids when its rows are written again, one after another, so that the last of
// them comes to lie before the first in the table.
it.each([
  ['scene_part_actor_names', 'id', 'actors'],
  ['scene_part_marchers', 'id', 'actors'],
  ['scene_part_group_members', 'actor_id', 'party_group_members'],
  ['scene_part_rests', 'id', 'character_rests'],
  ['scene_part_purses', 'id', 'purses'],
] as const)('#2475:%s keeps the order of its rows when they are written again', async (part, key, table) => {
  const read = () => ids(`select l ->> '${key}' as id from jsonb_array_elements(private.${part}('${world.campaignId}')) with ordinality t(l, n) order by n`);
  const inOrder = [...read()].sort();
  expect(inOrder.length).toBeGreaterThan(2);
  // `grimoire.regrouping`: what Split the party sets; a member's row refuses any other change.
  for (const id of [...inOrder].reverse()) {
    runSql(sqlTarget(), `do $$ begin perform set_config('grimoire.regrouping', 'on', true); update public.${table} set campaign_id = campaign_id where ${key} = '${id}'; end $$`);
  }
  expect(read()).toEqual(inOrder);
}, 60_000);
