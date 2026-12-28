// The players' small first read, public.scene_now_for_players, and public.scene_ways_for_players beside it (#2318, #2336;
// hard rule 5). Tested on what the DATABASE sends and on its catalogue. TEST project or a local database only; invented
// names only. That each part equals the whole read's is checked where each part has rows: perf-723, -726, -727, -733 and
// -738 (sceneSmallReads.ts). Purposes, one sentence each:
//   - For both players and the GM, each part of the small reads is the whole read's, at the same tick, and the parts left
//     out are exactly the eight, so a part added to one function alone fails here.
//   - Somebody outside, and a member who was removed, get the refusal and nothing beside it; a visitor may not ask.
//   - Each runs with the reader's own rights, is stable, has an empty search_path, and takes the campaign alone, so
//     nobody can name another player.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readScene, smallReadsAsTheWhole } from './sceneSmallReads.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const SMALL = ['scene_now_for_players', 'scene_ways_for_players'] as const;
let world: World;
beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the players' small reads of the Scene", () => {
  it('#2318:send each reader the whole read’s own parts, less exactly the eight', async () => {
    for (const person of [world.playerA, world.playerB, world.gm]) await smallReadsAsTheWhole(person, world.campaignId);
  });

  it('#2318:refuse somebody outside and a removed member with nothing beside the refusal, and a visitor altogether', async () => {
    expect((await readScene(world.playerB, 'scene_now_for_players', world.campaignId)).role).toBe('player');
    must(await world.admin.from('members').delete().eq('campaign_id', world.campaignId).eq('user_id', world.playerB.id).select());
    const visitor = createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, { auth: { persistSession: false } });
    for (const name of SMALL) {
      for (const person of [world.outsider, world.playerB]) expect(await person.db.rpc(name, { campaign: world.campaignId }), name).toMatchObject({ data: { refused: true }, error: null });
      expect(Object.keys((await world.outsider.db.rpc(name, { campaign: world.campaignId })).data as object)).toEqual(['refused']);
      const asked = await visitor.rpc(name, { campaign: world.campaignId });
      expect(asked.data, name).toBeNull();
      expect(asked.error?.code, name).toBe('42501');
    }
  });

  it('#2318:run with the reader’s own rights, stable, with an empty search_path and the campaign as the one input', () => {
    const rows = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, pg_get_function_identity_arguments(p.oid) as inputs, p.prosecdef as definer, p.provolatile::text as volatile, p.proconfig::text as config, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as signed_in from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('scene_now_for_players', 'scene_ways_for_players') order by 1`,
      ),
    ) as unknown[];
    expect(rows).toEqual(SMALL.map((name) => ({ name, inputs: 'campaign uuid', definer: false, volatile: 's', config: '{"search_path=\\"\\""}', anon: false, signed_in: true })));
  });
});
