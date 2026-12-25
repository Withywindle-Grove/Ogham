// One rest answer for the whole group (M6 of the Scene build, #1662; docs/specs/scene-build.md, SB11). The caller's
// player, or the GM, answers Rest or Push on for everyone in the group; nobody else does. Its one Undo puts every
// answer back, today's pop-up still changes one character's, and no answer outlives its expedition (#1517). Every name
// is invented.
import { expect } from 'vitest';
import { updateCampaign } from '../../core/campaignCommands.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { endExpedition, startExpedition } from '../../modules/expedition/play.ts';
import { answerGroupRest, answerOf, answerRest, callRest } from '../../modules/expedition/restFlow.ts';
import { loadRests } from '../../modules/expedition/statusPlay.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021553_m6_1662_group_rest.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m6-1662-group-rest.test.ts' });

const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: c.ownerId ? 'user' : 'gm', ownerUserId: c.ownerId, approval: 'approved', archived: false });

interface Table {
  campaign: CampaignHandle;
  /** Player A's, the caller. */
  wren: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
  /** The GM's own. */
  moss: CharacterHandle;
}

/** A campaign with Wren (Player A's, the caller unless `caller` is false), Ash (Player B's) and Moss (the GM's), on an expedition unless `out` is false. */
async function atTheTable(ctx: ScenarioContext, { caller = true, out = true } = {}): Promise<Table> {
  const callerId = crypto.randomUUID();
  const campaign = await ctx.build.campaign({ mode: 'adventure', ...(caller ? { settings: { caller: callerId } } : {}) });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const moss = await ctx.build.character(campaign, { owner: 'gm', name: 'Moss, who carries the lamp', kind: 'hireling' });
  if (out) await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'dungeon' });
  return { campaign, wren, ash, moss };
}

/** The input a person's own screen would send: `as` is the character they answer as (null: the GM, or no caller known). */
const forGroup = (t: Table, as: CharacterHandle | null, answer: 'rest' | 'push', group = 1) => ({ target: { campaignId: t.campaign.id, group, caller: as && refOf(as) }, answer });
/** What each of the three answered: Wren, Ash, Moss. */
const answers = async (ctx: ScenarioContext, t: Table) => {
  const rests = (await ctx.read('gm', (db) => loadRests(db, t.campaign.id))) ?? [];
  return [t.wren, t.ash, t.moss].map((c) => answerOf(rests.find((r) => r.actorId === c.id)));
};
const NOBODY = ['waiting', 'waiting', 'waiting'];
const undoNewest = async (ctx: ScenarioContext, who: Who, t: Table, type: string) => {
  const lines = (await ctx.stored('events', { campaign_id: t.campaign.id, type })).filter((e) => !e.reverts_event_id);
  await ctx.undo(who, { campaignId: t.campaign.id, eventId: String([...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0]?.id) });
};
const makeCaller = (ctx: ScenarioContext, t: Table, caller: CharacterHandle | null) => ctx.as('gm', updateCampaign, { campaignId: t.campaign.id, settings: { caller: caller?.id ?? null } });

export const scenarios: Scenario[] = [
  {
    says: "the caller's player answers a rest for everyone in the group, and changes it to Push on; so may the GM",
    mirrors: mirrors('public.answer_group_rest'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      expect(await answers(ctx, t)).toEqual(NOBODY);
      expect(await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'))).toHaveLength(3);
      expect(await answers(ctx, t)).toEqual(['resting', 'resting', 'resting']);
      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'push'));
      expect(await answers(ctx, t)).toEqual(['pushing', 'pushing', 'pushing']);
      await ctx.as('gm', answerGroupRest, forGroup(t, null, 'rest'));
      expect(await answers(ctx, t)).toEqual(['resting', 'resting', 'resting']);
      expect(await ctx.as('gm', answerGroupRest, forGroup(t, null, 'rest')), `given already: nothing changes (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the database checks who the caller is now: a co-player, a caller who is one no longer, an outsider, and any player while there is no caller are each refused",
    mirrors: mirrors('public.answer_group_rest and private.scene_caller'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      // Each device names its own character as the caller, as an old or a changed one could.
      await ctx.refused('playerB', answerGroupRest, forGroup(t, t.ash, 'rest'));
      await ctx.refused('outsider', answerGroupRest, forGroup(t, t.wren, 'rest'));
      await makeCaller(ctx, t, t.ash);
      await ctx.refused('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'));
      expect(await answers(ctx, t)).toEqual(NOBODY);
      await ctx.as('playerB', answerGroupRest, forGroup(t, t.ash, 'push'));
      expect(await answers(ctx, t)).toEqual(['pushing', 'pushing', 'pushing']);

      await makeCaller(ctx, t, null);
      await ctx.refused('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'));
      await ctx.refused('playerB', answerGroupRest, forGroup(t, t.ash, 'rest'));
      await ctx.as('gm', answerGroupRest, forGroup(t, null, 'rest'));
      expect(await answers(ctx, t)).toEqual(['resting', 'resting', 'resting']);
    },
  },
  {
    says: "a split party: the caller answers for their own group alone, and the GM for either",
    mirrors: mirrors('public.answer_group_rest'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const other = (await ctx.as('gm', chooseGroup, { character: { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId }, group: null })) as number;
      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'));
      expect(await answers(ctx, t)).toEqual(['resting', 'waiting', 'resting']);
      await ctx.refused('playerA', answerGroupRest, forGroup(t, t.wren, 'rest', other));
      await ctx.refused('playerB', answerGroupRest, forGroup(t, t.ash, 'rest', other));
      await ctx.as('gm', answerGroupRest, forGroup(t, null, 'push', other));
      expect(await answers(ctx, t)).toEqual(['resting', 'pushing', 'resting']);
      await expect(ctx.as('gm', answerGroupRest, forGroup(t, null, 'rest', 7)), `nobody in it (${ctx.side})`).rejects.toThrow('Nobody is in that group.');
    },
  },
  {
    says: 'with no expedition open nobody answers for the group, the GM neither',
    mirrors: mirrors('public.answer_group_rest'),
    async run(ctx) {
      const t = await atTheTable(ctx, { out: false });
      const closed = 'Resting counts during an expedition. Start one first.';
      await expect(ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'))).rejects.toThrow(closed);
      await expect(ctx.as('gm', answerGroupRest, forGroup(t, null, 'push'))).rejects.toThrow(closed);
      expect(await answers(ctx, t)).toEqual(NOBODY);
    },
  },
  {
    says: "today's rest pop-up still works beside it: after the group's answer a player changes their own character's alone",
    mirrors: mirrors('public.answer_group_rest, beside public.answer_rest'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'));
      const ash = { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId };
      await ctx.as('playerB', answerRest, { target: { campaignId: t.campaign.id, characters: [ash] }, answer: 'push' });
      expect(await answers(ctx, t)).toEqual(['resting', 'pushing', 'resting']);
    },
  },
  {
    says: "the GM's ⋯ Rest: a rest called on the first of the group, whose answer goes back to waiting, asks for the whole group's; both undone in turn leave no rest (#1684)",
    mirrors: mirrors('public.answer_group_rest, after public.call_rest and public.answer_rest'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const wren = { id: t.wren.id, campaignId: t.campaign.id, ownerUserId: t.wren.ownerId };
      const called = async () => (await ctx.stored('character_rests', { campaign_id: t.campaign.id })).filter((r) => r.called_at !== null).length;
      const openRest = async () => {
        await ctx.as('gm', callRest, { character: wren });
        await ctx.as('gm', answerRest, { target: { campaignId: t.campaign.id, characters: [wren] }, answer: 'wait' });
      };
      await openRest();
      expect([await called(), await answers(ctx, t)], `called for all, nobody answered (${ctx.side})`).toEqual([3, NOBODY]);
      await undoNewest(ctx, 'gm', t, 'rest.answer');
      await undoNewest(ctx, 'gm', t, 'rest.call');
      expect([await called(), await answers(ctx, t)], `taken back whole (${ctx.side})`).toEqual([0, NOBODY]);

      await openRest();
      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'push'));
      expect(await answers(ctx, t)).toEqual(['pushing', 'pushing', 'pushing']);
    },
  },
  {
    says: "the caller's one Undo puts back every answer it changed; another player can't undo it, nor the caller once they are one no longer, and the GM can",
    mirrors: mirrors('private.undo_group_rest and public.undo_request'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const ash = { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId };
      await ctx.as('playerB', answerRest, { target: { campaignId: t.campaign.id, characters: [ash] }, answer: 'push' });
      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'));
      await expect(undoNewest(ctx, 'playerB', t, 'rest.answerGroup'), `a co-player (${ctx.side})`).rejects.toThrow();
      expect(await answers(ctx, t)).toEqual(['resting', 'resting', 'resting']);
      await undoNewest(ctx, 'playerA', t, 'rest.answerGroup');
      expect(await answers(ctx, t)).toEqual(['waiting', 'pushing', 'waiting']);

      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'rest'));
      await makeCaller(ctx, t, t.ash);
      await expect(undoNewest(ctx, 'playerA', t, 'rest.answerGroup'), `a caller no longer (${ctx.side})`).rejects.toThrow();
      expect(await answers(ctx, t)).toEqual(['resting', 'resting', 'resting']);
      await undoNewest(ctx, 'gm', t, 'rest.answerGroup');
      expect(await answers(ctx, t)).toEqual(['waiting', 'pushing', 'waiting']);
    },
  },
  {
    says: 'an answer or a called rest left from an earlier expedition is gone when the next one starts, though no time has passed; the Undo of that start gives it back',
    mirrors: mirrors('private.clear_rest_answers'),
    async run(ctx) {
      const t = await atTheTable(ctx, { out: false });
      const first = await ctx.as('gm', startExpedition, { campaignId: t.campaign.id, mode: 'dungeon' });
      await ctx.as('playerB', callRest, { character: { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId } });
      await ctx.as('playerA', answerGroupRest, forGroup(t, t.wren, 'push'));
      const left = await ctx.stored('character_rests', { campaign_id: t.campaign.id });
      await ctx.as('gm', endExpedition, { campaignId: t.campaign.id, expedition: first });
      expect(await answers(ctx, t), `the end changes nothing (${ctx.side})`).toEqual(['pushing', 'pushing', 'pushing']);

      await ctx.as('gm', startExpedition, { campaignId: t.campaign.id, mode: 'dungeon' });
      const clean = { chosen_at: null, pushing_at: null, called_at: null, called_by: null };
      expect(await ctx.stored('character_rests', { campaign_id: t.campaign.id })).toMatchObject([clean, clean, clean]);

      await undoNewest(ctx, 'gm', t, 'expedition.start');
      const answered = (rows: Record<string, unknown>[]) => rows.map((r) => [r.actor_id, r.chosen_at, r.pushing_at, r.called_at, r.called_by]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      expect(answered(await ctx.stored('character_rests', { campaign_id: t.campaign.id }))).toEqual(answered(left));
    },
  },
];
