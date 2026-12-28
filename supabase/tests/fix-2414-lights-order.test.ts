// The Scene's lights come in a fixed order (#2414): two reads of the same state are the same, so a page that skips what
// did not change (#2336) is equal to a fresh read. A local stack or the TEST project; invented names only.
import { describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

describe("the order of the Scene's lights (fix)", () => {
  // Purpose: the lights are sent in the order of their ids, whatever order the database holds them in.
  it.fails(
    '#2414:sends the lights in the order of their ids, whichever was stored or changed last',
    async () => {
      let world: World | undefined;
      try {
        world = await buildWorld();
        const { admin, campaignId, wrenId, ashId } = world;
        const read = () =>
          (JSON.parse(runSql(sqlTarget(), `select l ->> 'id' as id from jsonb_array_elements(private.scene_part_lights('${campaignId}')) with ordinality t(l, n) order by n`)) as { id: string }[]).map((l) => l.id);
        const first = `0${crypto.randomUUID().slice(1)}`;
        const last = `f${crypto.randomUUID().slice(1)}`;
        // Each character has a light's row from the start; these take their place. The last id is stored first.
        must(await admin.from('character_lights').delete().eq('campaign_id', campaignId).select('id'));
        must(await admin.from('character_lights').insert({ id: last, actor_id: wrenId, campaign_id: campaignId, name: 'Rushlight' }).select('id'));
        must(await admin.from('character_lights').insert({ id: first, actor_id: ashId, campaign_id: campaignId, name: 'Rushlight' }).select('id'));
        expect(read()).toEqual([first, last]);
        // A change stores the row anew.
        must(await admin.from('character_lights').update({ name: 'Lantern' }).eq('id', first).select('id'));
        expect(read()).toEqual([first, last]);
      } finally {
        if (world) await tearDownWorld(world);
      }
    },
    60_000,
  );
});
