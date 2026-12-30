// The doors of several levels sent in one request, and the one read that says which levels are owed theirs (#2105; SB21;
// hard rule 5). What a level's doors do once sent is in dungeonDoors.scenario.ts and doorsAfterUpdates.scenario.ts. Every
// name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadBigMapLevels } from '../../modules/expedition/bigMap.ts';
import { addLevelGrid } from '../../modules/expedition/dungeonMaps.ts';
import { doorsToSend, loadDoorLevels, sendDoorsOfLevels, type SendDoorsInput } from '../../modules/expedition/levelDoors.ts';
import { updatePack } from '../../modules/library/library.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, level, linesOf, PLACES, ROAD, SIZE, STORE_DOOR, STORE_WAY, tower, towerPack, TUNNEL, WALLS, walkIn, type Entry, type Tower } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021632_scene_2105_doors_in_one_request.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const ROUTES = [ROAD, STORE_WAY, CISTERN_WAY, TUNNEL];
const DENIED = "You don't have permission to do that.";

/** The tower with a map on its ground floor and one on its cellar, and the party's way through the ground floor. */
async function twoLevels(ctx: ScenarioContext) {
  const t = await tower(ctx, ROUTES);
  const ground = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
  const place = await ctx.build.place(t.campaign, { name: 'Cellar', pack_id: t.packId, pack_entry_id: 'gt-cellar' });
  const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
  const cellar = (await ctx.as('gm', addLevelGrid, { campaignId: t.campaign.id, placeId: place.id, assetId: map.id, ...SIZE, walls: WALLS, doors: [STORE_DOOR] })).id;
  await walkIn(ctx, t, ground, { doors: [0], rooms: [] });
  return { ...t, groundGrid: ground, cellarGrid: cellar };
}

/** What the GM's device has to send of both levels, as it reads them now. */
const toSend = (ctx: ScenarioContext, t: Tower): Promise<SendDoorsInput[]> =>
  ctx.read('gm', async (db) => {
    const dungeon = await loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: 'gt-ground' } });
    return dungeon && dungeon !== 'none' ? doorsToSend(t.campaign.id, dungeon) : [];
  });

/** The database asked as the app never would: past its own check of who may send, and of how many levels. */
const askPastTheApp = (ctx: ScenarioContext, who: 'gm' | 'playerA' | 'outsider', levels: readonly SendDoorsInput[]) =>
  ctx.read(who, async (db) => {
    const asked = levels.map(({ gridId, ties, ways, shape }) => ({ grid: gridId, ties, ways, shape }));
    const { data, error } = await db.rpc('send_doors_of_levels', { levels: JSON.parse(JSON.stringify(asked)) });
    return { data, message: error?.message };
  });

const update = (ctx: ScenarioContext, t: Tower, routes: Entry[]) =>
  ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack: towerPack(routes, PLACES, '1.1.0') });

export const scenarios: Scenario[] = [
  {
    says: 'the doors of several levels go in one request, and a level that is refused gives back its id alone and stops no other',
    mirrors: mirrors('public.send_doors_of_levels'),
    async run(ctx) {
      const t = await twoLevels(ctx);
      const campaignId = t.campaign.id;
      const levels = await toSend(ctx, t);
      expect(levels, ctx.side).toHaveLength(2);
      const doors = async () => linesOf((await level(ctx, t.groundGrid)).doors);
      expect(await doors(), `before (${ctx.side})`).toEqual([]);
      // The cellar's names a door that its map does not have.
      const wrong = levels.map((l) => (l.gridId === t.cellarGrid ? { ...l, ties: [{ door: 7, route: 'gt-store-way', hidden: false }] } : l));
      expect(await ctx.as('gm', sendDoorsOfLevels, { campaignId, levels: wrong }), `one refused (${ctx.side})`).toEqual([t.cellarGrid]);
      expect(await doors(), `the other's stand (${ctx.side})`).toEqual(linesOf([STORE_DOOR]));
      expect(await ctx.stored('level_door_ties', { grid_id: t.cellarGrid }), `nothing kept of it (${ctx.side})`).toEqual([]);
      expect(await ctx.as('gm', sendDoorsOfLevels, { campaignId, levels }), `both (${ctx.side})`).toEqual([]);
      expect(await ctx.stored('level_door_ties', { grid_id: t.cellarGrid }), ctx.side).toHaveLength(1);
      // Worked out from the pack of before an update: each is refused, as one level's alone is.
      await update(ctx, t, [ROAD, STORE_WAY, { ...CISTERN_WAY, type: 'door' }, TUNNEL]);
      expect((await ctx.as('gm', sendDoorsOfLevels, { campaignId, levels })).sort(), `late (${ctx.side})`).toEqual([t.groundGrid, t.cellarGrid].sort());
    },
  },
  {
    says: 'the GM is told which levels are owed their doors: before the first send, not after it, and again after a pack update',
    mirrors: mirrors('public.door_levels'),
    async run(ctx) {
      const t = await twoLevels(ctx);
      const campaignId = t.campaign.id;
      // A map of a place that no pack gave: it has no way to send.
      const own = await ctx.build.place(t.campaign, { name: 'The boathouse' });
      const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
      await ctx.as('gm', addLevelGrid, { campaignId, placeId: own.id, assetId: map.id, ...SIZE, walls: WALLS, doors: [STORE_DOOR] });
      const owed = async () => {
        const read = await ctx.read('gm', (db) => loadDoorLevels(db, campaignId));
        expect(read?.every((l) => l.pack.packId === t.packId), ctx.side).toBe(true);
        return Object.fromEntries(read!.map((l) => [l.pack.entryId, { map: l.gridId, sent: l.sent }]));
      };
      const both = (ground: boolean, cellar: boolean) => ({ 'gt-ground': { map: t.groundGrid, sent: ground }, 'gt-cellar': { map: t.cellarGrid, sent: cellar } });
      expect(await owed(), `nothing sent (${ctx.side})`).toEqual(both(false, false));
      const levels = await toSend(ctx, t);
      await ctx.as('gm', sendDoorsOfLevels, { campaignId, levels: levels.filter((l) => l.gridId === t.cellarGrid) });
      expect(await owed(), `the cellar's sent (${ctx.side})`).toEqual(both(false, true));
      await ctx.as('gm', sendDoorsOfLevels, { campaignId, levels });
      expect(await owed(), `both sent (${ctx.side})`).toEqual(both(true, true));
      await update(ctx, t, [ROAD, STORE_WAY, { ...CISTERN_WAY, type: 'door' }, TUNNEL]);
      expect(await owed(), `updated (${ctx.side})`).toEqual(both(false, false));
    },
  },
  {
    says: 'a player is given nothing by either: no level that has a map, and no word of which doors were refused',
    mirrors: mirrors('public.door_levels and public.send_doors_of_levels'),
    async run(ctx) {
      const t = await twoLevels(ctx);
      const levels = await toSend(ctx, t);
      for (const who of ['playerA', 'outsider'] as const) {
        expect(await ctx.read(who, (db) => loadDoorLevels(db, t.campaign.id)), `${who} (${ctx.side})`).toEqual([]);
        expect(await askPastTheApp(ctx, who, levels), `${who} (${ctx.side})`).toEqual({ data: null, message: DENIED });
      }
      expect(await ctx.stored('level_door_ties', { campaign_id: t.campaign.id }), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a request with a level that is not the GM’s own, or with more than 50 levels, is refused whole and keeps nothing',
    mirrors: mirrors('public.send_doors_of_levels'),
    async run(ctx) {
      const t = await twoLevels(ctx);
      const levels = await toSend(ctx, t);
      const strange = [...levels, { ...levels[0]!, gridId: crypto.randomUUID() }];
      expect(await askPastTheApp(ctx, 'gm', strange), `a level not theirs (${ctx.side})`).toEqual({ data: null, message: DENIED });
      const many = (count: number) => Array.from({ length: count }, () => levels[0]!);
      expect(await askPastTheApp(ctx, 'gm', many(51)), `51 (${ctx.side})`).toEqual({ data: null, message: "Those doors aren't on this map." });
      expect(await ctx.stored('level_door_ties', { campaign_id: t.campaign.id }), ctx.side).toEqual([]);
      expect(await askPastTheApp(ctx, 'gm', many(50)), `50 (${ctx.side})`).toEqual({ data: [], message: undefined });
    },
  },
];
