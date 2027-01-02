// Who watches which group, and who watches none (#2685; ssc-1): the limits of watchers.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { apart, arrive, atTheHeron, everything, type Heron, join, moveOn, show } from './heron.ts';
import { endTrip, inTown, leaveWith, leaveWithout } from './inTown.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { dies, ownNew, watches } from './watching.ts';

const MIGRATION = 'supabase/migrations/20270102002220_scene_2685_watchers.sql';
const mirrors = { rule: `private.watch_of in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** Two groups, each shown a row where it is: Wren with the party at the gate, Ash with the second at the cellar. */
async function twoGroups(ctx: ScenarioContext): Promise<{ h: Heron; two: number }> {
  const h = await atTheHeron(ctx);
  const two = await apart(ctx, h);
  const [gate, cellar] = [await h.place('gate'), await h.place('cellar')];
  await arrive(ctx, gate);
  await moveOn(ctx, h, cellar, two);
  await show(ctx, h, gate, 'posts');
  await show(ctx, h, cellar, 'bell', two);
  return { h, two };
}
/** The words of the two groups' rows that this person reads. */
const rowsRead = async (ctx: ScenarioContext, who: Who, h: Heron) => leaksIn((await everything(ctx, who, h)).all, ['Two posts lean', 'cracked bell']);
const groupOf = async (ctx: ScenarioContext, c: CharacterHandle) => Number((await ctx.stored('party_group_members', { actor_id: c.id }))[0]?.group_number ?? 1);

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak of a split party. A watcher of one group reads nothing of the other, and goes along when the
    // group joins another.
    says: 'a watcher of one group reads nothing of another; when the group joins another they read on with it',
    mirrors,
    async run(ctx) {
      const { h, two } = await twoGroups(ctx);
      // Someone lives on in the party.
      const sorrel = await ownNew(ctx, h, 'playerB', 'Sorrel of the Long Quay');
      if ((await groupOf(ctx, sorrel)) !== 1) await ctx.as('playerB', chooseGroup, { character: { id: sorrel.id, campaignId: h.campaign.id, ownerUserId: sorrel.ownerId }, group: 1 });
      await dies(ctx, h.wren);
      expect([await watches(ctx, 'playerA', h.campaign.id), await rowsRead(ctx, 'playerA', h)], ctx.side).toEqual([1, ['Two posts lean']]);
      await join(ctx, h, 1, two);
      const now = await groupOf(ctx, sorrel);
      expect([await watches(ctx, 'playerA', h.campaign.id), await groupOf(ctx, h.wren)], `joined (${ctx.side})`).toEqual([now, now]);
    },
  },
  {
    // Purpose: nothing changes for a player who still has someone in play, a hireling too.
    says: 'a player with another character or a hireling in play watches nobody, and reads the group of that one alone',
    mirrors,
    async run(ctx) {
      for (const kind of ['pc', 'hireling']) {
        const h = await atTheHeron(ctx);
        const two = await apart(ctx, h);
        const sorrel = await ownNew(ctx, h, 'playerB', 'Sorrel of the Long Quay', { kind });
        // Theirs is with the party, the one who dies with the second group.
        if ((await groupOf(ctx, sorrel)) !== 1) await ctx.as('gm', chooseGroup, { character: { id: sorrel.id, campaignId: h.campaign.id, ownerUserId: sorrel.ownerId }, group: 1 });
        const moth = await ownNew(ctx, h, 'playerA', 'Moth of the Long Quay');
        await ctx.as('gm', chooseGroup, { character: { id: moth.id, campaignId: h.campaign.id, ownerUserId: moth.ownerId }, group: two });
        const [gate, cellar] = [await h.place('gate'), await h.place('cellar')];
        await arrive(ctx, gate);
        await moveOn(ctx, h, cellar, two);
        await show(ctx, h, gate, 'posts');
        await show(ctx, h, cellar, 'bell', two);
        expect([await groupOf(ctx, sorrel), await groupOf(ctx, h.ash), await rowsRead(ctx, 'playerB', h)], `${kind}, before (${ctx.side})`).toEqual([1, two, ['Two posts lean', 'cracked bell']]);
        await dies(ctx, h.ash);
        expect([await watches(ctx, 'playerB', h.campaign.id), await rowsRead(ctx, 'playerB', h)], `${kind} (${ctx.side})`).toEqual([null, ['Two posts lean']]);
      }
    },
  },
  {
    // Purpose: someone who never had a character in play starts to read nothing.
    says: 'a player with no dead character of their own watches nobody: not with none, with one on the bench, or with a dead one that the GM never approved',
    mirrors,
    async run(ctx) {
      for (const values of [null, { status: 'benched' }, { status: 'dead', approval: 'pending' }]) {
        const campaign = await ctx.build.campaign();
        await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
        if (values) await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', ...values });
        expect(await watches(ctx, 'playerA', campaign.id), `${JSON.stringify(values)} (${ctx.side})`).toBeNull();
      }
    },
  },
  {
    // Purpose: with two dead the last death counts, not the newest character or the lowest group.
    says: 'a player whose characters died one after the other watches the group of the one who died last',
    mirrors,
    async run(ctx) {
      for (const last of ['older', 'newer'] as const) {
        const h = await atTheHeron(ctx);
        const sorrel = await ownNew(ctx, h, 'playerA', 'Sorrel of the Long Quay');
        const two = await apart(ctx, h, 'wren');
        // Somebody lives on in each group.
        const tamsin = await ownNew(ctx, h, 'playerB', 'Tamsin Reedwalker');
        await ctx.as('gm', chooseGroup, { character: { id: tamsin.id, campaignId: h.campaign.id, ownerUserId: tamsin.ownerId }, group: two });
        expect([await groupOf(ctx, h.wren), await groupOf(ctx, sorrel)], ctx.side).toEqual([two, 1]);
        for (const hero of last === 'older' ? [sorrel, h.wren] : [h.wren, sorrel]) await dies(ctx, hero);
        expect(await watches(ctx, 'playerA', h.campaign.id), `the ${last} one died last (${ctx.side})`).toBe(last === 'older' ? two : 1);
      }
    },
  },
  {
    // Purpose: one who stayed in a town was not with the group, so their death opens nothing of the trip. One who died in
    // the town with the party there was with it, and their player goes along on the next trip.
    says: 'the player of one who stayed in a town and died there watches nobody and reads nothing of the trip; of one who died with the party in the town, they read the next trip',
    mirrors,
    async run(ctx) {
      const away = await inTown(ctx);
      await leaveWithout(ctx, away, away.h.wren, away.hut);
      await show(ctx, away.h, away.hut, 'nets');
      await dies(ctx, away.h.wren);
      expect(await watches(ctx, 'playerA', away.h.campaign.id), `stayed (${ctx.side})`).toBeNull();
      expect(leaksIn((await everything(ctx, 'playerA', away.h)).all, ['Nets dry']), `the trip (${ctx.side})`).toEqual([]);
      await endTrip(ctx, away);
      expect(await watches(ctx, 'playerA', away.h.campaign.id), `the trip over, elsewhere (${ctx.side})`).toBeNull();

      const here = await inTown(ctx);
      await dies(ctx, here.h.wren);
      await leaveWith(ctx, here, [here.h.ash], here.hut);
      await show(ctx, here.h, here.hut, 'nets');
      expect(await watches(ctx, 'playerA', here.h.campaign.id), `with the party (${ctx.side})`).toBe(1);
      expect(leaksIn((await everything(ctx, 'playerA', here.h)).all, ['Nets dry']), `reads the trip (${ctx.side})`).toEqual(['Nets dry']);
    },
  },
];
