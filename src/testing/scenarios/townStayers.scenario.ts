// A character who stays in a town while the party leaves (#2245; docs/specs/town.md, TWN14): their player reads nothing of
// the travelling party's place, map, ways or words, gets none of its log lines, votes or suggestions; the player who
// travels still reads all of it. Both have the same group number, so each rule that asks for a group must know who stayed.
// The world: inTown.ts. Every name is invented.
import { expect } from 'vitest';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { sendSceneSuggestion } from '../../modules/expedition/sceneSuggestions.ts';
import { callSceneVote, loadSceneVotes } from '../../modules/expedition/sceneVotes.ts';
import { startTravelDay } from '../../modules/expedition/travelPlay.ts';
import { everything, moveOn } from './heron.ts';
import { everyTownRead, go, inTown, leaveWithout, seen, whereabouts } from './inTown.ts';
import { eye, SMITHY } from './stiltMarket.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000180_town_2245_who_is_where.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2245-who-is-where.test.ts' });
const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });

/** Ash is at the smithy; the party leaves for the gate, whose words the GM shows them, and starts a day of travel. */
async function ashStays(ctx: ScenarioContext) {
  const m = await inTown(ctx);
  await eye(ctx, m, SMITHY, true);
  await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
  const gate = await m.h.place('gate');
  await leaveWithout(ctx, m, m.h.ash, gate);
  await ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: gate.id, group: 1, rowId: 'posts' });
  return { m };
}
/** Everything of the party's way: its place, and what the GM showed there. (The place's id: the real database's own test.) */
const PARTY = ['The Reed Gate', 'Two posts lean together.'];
const allOf = async (ctx: ScenarioContext, who: Who, m: Awaited<ReturnType<typeof ashStays>>['m']) =>
  (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m)) + (await logRead(ctx, who, m.h.campaign.id)).all;

export const scenarios: Scenario[] = [
  {
    says: "the party leaves and one character stays: that player reads nothing of the party's place, its ways and its words, by any read, also after the party moves on; the player who travels reads them",
    mirrors: mirrors('private.in_my_group, private.group_read_as'),
    async run(ctx) {
      const { m } = await ashStays(ctx);
      expect(leaksIn(await allOf(ctx, 'playerA', m), PARTY), `the one who travels (${ctx.side})`).toEqual(PARTY);
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `the one who stays (${ctx.side})`).toEqual([]);
      const asStayer = await everything(ctx, 'gm', m.h, 'playerB');
      expect(leaksIn(asStayer.all, PARTY), `the GM as the one who stays (${ctx.side})`).toEqual([]);
      expect(leaksIn((await everything(ctx, 'gm', m.h, 'playerA')).all, PARTY), `the GM as the one who travels (${ctx.side})`).toEqual(PARTY);

      await moveOn(ctx, m.h, m.hut, 1);
      await ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: m.hut.id, group: 1, rowId: 'nets' });
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['The Eel Hut', 'Nets dry on a line.']), `the next place, on the way (${ctx.side})`).toEqual(['The Eel Hut', 'Nets dry on a line.']);
      expect(leaksIn(await allOf(ctx, 'playerB', m), [...PARTY, 'The Eel Hut', 'Nets dry on a line.']), `the next place, from the town (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the one who stays is still in the town, walks about it and has Undo; the one who left is in no town",
    mirrors: mirrors('private.characters_in_towns, private.went_without'),
    async run(ctx) {
      const { m } = await ashStays(ctx);
      for (const who of ['gm', 'playerB'] as const) expect(await seen(ctx, who, m), `${who} (${ctx.side})`).toEqual({ wren: 'nowhere', ash: SMITHY.name });
      expect((await whereabouts(ctx, 'playerA', m)).size, `the one who left (${ctx.side})`).toBe(0);
      const [move] = await go(ctx, 'playerB', m, [m.h.ash], null);
      expect(await seen(ctx, 'playerB', m), `walks on (${ctx.side})`).toEqual({ wren: 'nowhere', ash: null });
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `and still reads nothing of the party (${ctx.side})`).toEqual([]);
      const line = (await ctx.stored('events', { campaign_id: m.h.campaign.id, target_id: move!, type: 'town.moveTo' }))[0]!;
      await ctx.undo('playerB', { campaignId: m.h.campaign.id, eventId: String(line.id) });
      expect(await seen(ctx, 'playerB', m), `Undo (${ctx.side})`).toEqual({ wren: 'nowhere', ash: SMITHY.name });
      // The move from before the party left stays as it is: its Undo would put Ash back in the party's group.
      const first = (await ctx.stored('character_settlements', { actor_id: m.h.ash.id })).find((r) => r.spot === SMITHY.key)!;
      const made = (await ctx.stored('events', { target_id: first.id })).find((e) => e.before === null)!;
      await expect(ctx.undo('playerB', { campaignId: m.h.campaign.id, eventId: String(made.id) }), ctx.side).rejects.toThrow("That's changed since. Undo the later change first.");
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `after the refused Undo (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the party's travel lines, votes and suggestions reach the players who travel, and not the one who stayed, who can send the party no suggestion",
    mirrors: mirrors('private.group_readers, private.scene_voters, private.scene_player_group'),
    async run(ctx) {
      const { m } = await ashStays(ctx);
      const campaignId = m.h.campaign.id;
      await ctx.read('gm', async (db) => {
        const { error } = await db.from('campaigns').update({ settings: { caller: m.h.wren.id } }).eq('id', campaignId).select('id');
        if (error) throw new Error(error.message);
      });
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 1, total: 6, pace: 'foot', gmPerDay: null });
      await ctx.as('playerA', callSceneVote, { campaignId, caller: refOf(m.h.wren) });
      await ctx.as('playerA', sendSceneSuggestion, { character: refOf(m.h.wren), what: { kind: 'wait', wait: 'dusk' } });

      const lines = async (who: Who) =>
        [...new Set((await logRead(ctx, who, campaignId)).events.filter((e) => ['travel_groups', 'scene_votes', 'scene_suggestions'].includes(e.targetTable)).map((e) => e.targetTable))].sort();
      const votes = async (who: Who) => (await ctx.read(who, (db) => loadSceneVotes(db, campaignId)))?.length;
      expect(await lines('playerA'), `the lines of the one who travels (${ctx.side})`).toEqual(['scene_suggestions', 'scene_votes', 'travel_groups']);
      expect(await votes('playerA'), `their vote (${ctx.side})`).toBe(1);
      expect(await lines('playerB'), `the lines of the one who stays (${ctx.side})`).toEqual([]);
      expect(await votes('playerB'), `no vote of theirs (${ctx.side})`).toBe(0);
      await expect(ctx.as('playerB', sendSceneSuggestion, { character: refOf(m.h.ash), what: { kind: 'wait', wait: 'dawn' } }), ctx.side).rejects.toThrow();
    },
  },
];
