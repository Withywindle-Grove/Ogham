// A place that its pack marks outdoors or indoors (#2438; spec big-test-repairs, BT10; tsr-12, tsr-24; hard rule 5). What a
// player's device is told of its group's place: whether it is outdoors, and never where the answer comes from. The order
// of the marks is the case table, src/testing/outdoorsCases.ts. The pack is imported by the GM through the app; every
// name is invented.
import { expect } from 'vitest';
import { loadGroupSkies, loadGroupWays } from '../../modules/expedition/exploration.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { OUTDOORS_CASES, outdoorsPlaces } from '../outdoorsCases.ts';
import type { Row } from './sceneBuilder.ts';
import { type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({
  rule: `${rule} in supabase/migrations/20270102000290_scene_2438_outdoors.sql`,
  test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/scene-2438-outdoors.test.ts',
});

function heathPack(locations: Row[]): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'heath-walls', name: 'Heath walls', version: '1.0.0', kind: 'adventure' }, locations }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign with the pack and Player A's character in the party. */
async function onTheHeath(ctx: ScenarioContext, locations: Row[]) {
  const campaign = await ctx.build.campaign();
  await ctx.build.character(campaign, { owner: 'playerA' });
  const packId = await ctx.as('gm', importPack, { pack: heathPack(locations) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const goTo = async (entryId: string, minute: number) =>
    ctx.build.visit(await ctx.build.place(campaign, { name: String(locations.find((l) => l.id === entryId)?.name), pack_id: packId, pack_entry_id: entryId }), { created_at: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString() });
  /** What a player's device is sent, as it stands. */
  const sent = async () =>
    ctx.read('playerA', async (db) => ({
      rows: (await db.rpc('group_exploration', { campaign: campaign.id })).data as Row[],
      scene: ((await db.rpc('scene_for_players', { campaign: campaign.id })).data as { parts: Record<string, unknown> }).parts.group_exploration,
      sky: [...((await loadGroupSkies(db, campaign.id)) ?? [])][0]?.[1],
      way: [...((await loadGroupWays(db, campaign.id)) ?? [])][0]?.[1],
    }));
  return { campaign, packId, goTo, sent };
}

export const scenarios: Scenario[] = [
  {
    says: "the nearest mark up the place's chain says whether it is outdoors, else whether it is played as a Dungeon; a player is told that answer and the way, and nothing of the mark",
    mirrors: mirrors('public.group_exploration, private.outdoors_of_place'),
    async run(ctx) {
      const id = (c: number) => (i: number) => `o${c}-p${i}`;
      const f = await onTheHeath(ctx, OUTDOORS_CASES.flatMap(({ chain }, c) => outdoorsPlaces(chain, id(c))));
      for (const [c, { what, outdoors, sky }] of OUTDOORS_CASES.entries()) {
        await f.goTo(id(c)(0), c);
        const { rows, scene, sky: read } = await f.sent();
        expect([rows[0]?.outdoors, read], `${what} (${ctx.side})`).toEqual([outdoors, sky]);
        // The whole of what is sent, in the Scene's one read too.
        expect(rows.map((r) => Object.keys(r).sort()), `${what}: nothing more (${ctx.side})`).toEqual([['group_number', 'outdoors', 'way']]);
        expect(scene, `${what}: the same in the Scene's read (${ctx.side})`).toEqual(rows);
      }
    },
  },
  {
    says: 'an Update of the pack brings a new mark to a place that is there already, and takes it away again; the way of exploring stays',
    mirrors: mirrors('private.outdoors_of_place'),
    async run(ctx) {
      const yard = (more: Row = {}): Row[] => [{ id: 'yard', name: 'The Broken Yard', type: 'location', exploration: 'dungeon', ...more }];
      const f = await onTheHeath(ctx, yard());
      const updateTo = (locations: Row[]) => ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: heathPack(locations) });
      const now = async () => {
        const { sky, way } = await f.sent();
        return [way, sky];
      };
      await f.goTo('yard', 0);
      expect(await now(), `no mark (${ctx.side})`).toEqual(['dungeon', 'dungeon']);
      await updateTo(yard({ outdoors: true }));
      expect(await now(), `the mark (${ctx.side})`).toEqual(['dungeon', 'wilderness']);
      await updateTo(yard());
      expect(await now(), `gone again (${ctx.side})`).toEqual(['dungeon', 'dungeon']);
    },
  },
];
