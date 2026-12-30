// A hidden way that gives no door point on a level (SB21; #1961; hard rule 5): it may be any door's, so it only holds doors
// back from players. It finds none that the map's file marks secret, and keeps back none that another way names by its
// point. One whose point misses every door finds the plain door it comes near, and no secret one. The rest of a door's life is in dungeonDoors.scenario.ts. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { revealWay } from '../../modules/expedition/dungeonTurn.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, level, linesOf, ROAD, sendTies, STORE_DOOR, STORE_WAY, tower, walkIn, type Entry } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'private.hidden_doors in supabase/migrations/20261227000031_scene_review_own_way_finds_door.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** The party in the hall with both doors in sight, the GM's device having sent the doors. `show`: way.reveal. */
async function inSight(ctx: ScenarioContext, routes: Entry[], secret: boolean) {
  const t = await tower(ctx, [ROAD, STORE_WAY, ...routes]);
  const gridId = await keepMap(ctx, t, [STORE_DOOR, { ...CISTERN_DOOR, ...(secret ? { secret } : {}) }]);
  await sendTies(ctx, t);
  await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
  const show = (route: string, shown = true) =>
    ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route, label: '3. Cistern', shown, ...(shown ? { sights: [{ group: 1, grid: gridId, doors: [0, 1] }] } : {}) });
  return { show, read: () => level(ctx, gridId) };
}

export const scenarios: Scenario[] = [
  {
    says: 'a hidden way with no door point, once shown, sends players no door that the file marks secret',
    mirrors,
    async run(ctx) {
      const { show, read } = await inSight(ctx, [{ ...CISTERN_WAY, door: undefined }], true);
      await show('gt-cistern-way');
      const sent = await read();
      expect([linesOf(sent.doors), linesOf(sent.looks)], ctx.side).toEqual([linesOf([STORE_DOOR]), linesOf([STORE_DOOR])]);
      expect(linesOf(sent.walls), `it reads as wall (${ctx.side})`).toContain(JSON.stringify(CISTERN_DOOR.line));
    },
  },
  {
    says: 'a hidden way whose door point misses every door, once shown, sends players the door it comes near, but never one that the file marks secret',
    mirrors,
    async run(ctx) {
      for (const secret of [true, false]) {
        const { show, read } = await inSight(ctx, [{ ...CISTERN_WAY, door: { x: 5.3, y: 0.9 } }], secret);
        const sent = async () => linesOf((await read()).doors);
        expect(await sent(), `the way not shown, secret in the file: ${secret} (${ctx.side})`).toEqual(linesOf([STORE_DOOR]));
        await show('gt-cistern-way');
        expect(await sent(), `the way shown, secret in the file: ${secret} (${ctx.side})`).toEqual(linesOf(secret ? [STORE_DOOR] : [STORE_DOOR, CISTERN_DOOR]));
      }
    },
  },
  {
    says: 'a hidden door with its own way on the map is sent once that way is shown, though another hidden way gives no door point',
    mirrors,
    async run(ctx) {
      for (const secret of [false, true]) {
        const { show, read } = await inSight(ctx, [CISTERN_WAY, { ...CISTERN_WAY, id: 'gt-flue', door: undefined }], secret);
        const looks = async () => linesOf((await read()).looks);
        await show('gt-flue');
        expect(await looks(), `only the other way shown, secret in the file: ${secret} (${ctx.side})`).toEqual(linesOf([STORE_DOOR]));
        await show('gt-flue', false);
        await show('gt-cistern-way');
        expect(await looks(), `its own way shown, secret in the file: ${secret} (${ctx.side})`).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
      }
    },
  },
];
