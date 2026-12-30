// One who stays in a town while the party travels keeps the number of their group, but is not one of it (the middle review of
// the town, finding 1; docs/specs/town.md, TWN14; L3): the party's night, rest, camp, encounter and spells leave them out.
// The worlds: inTown.ts and rests.ts. Every name is invented.
import { expect } from 'vitest';
import { setHp } from '../../modules/characters/hp.ts';
import { castSpell, setSpells } from '../../modules/characters/magicState.ts';
import { applyActivity } from '../../modules/expedition/activityPlay.ts';
import { campSleep, openCamp, setCampWatches } from '../../modules/expedition/campPlay.ts';
import { setTurnAction } from '../../modules/expedition/dungeonTurn.ts';
import { meetEncounter } from '../../modules/expedition/encounterPlay.ts';
import { answerSurprise } from '../../modules/expedition/encounterSteps.ts';
import { endNight, loadGroupNights, startNight } from '../../modules/expedition/groupNights.ts';
import { advanceTimeBy } from '../../modules/expedition/play.ts';
import { answerGroupRest, callRest, restArg } from '../../modules/expedition/restFlow.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { refusal } from './buying.ts';
import { castPack } from './castPack.ts';
import { clockOf, dawn, HOUR } from './dawns.ts';
import type { Inns } from './inns.ts';
import { inTown, leaveWith, leaveWithout } from './inTown.ts';
import { atBed, gainsOf, rests } from './rests.ts';
import { logRead, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import type { Market } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of the middle repairs (…_town_middle_repairs.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const refOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user' as const, ownerUserId: c.ownerId, approval: 'approved' as const, archived: false });
const hpOf = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('actors', { id: c.id }))[0]!.hp_current;
const playOf = async (ctx: ScenarioContext, c: CharacterHandle) => {
  const [row] = await ctx.stored('character_play', { actor_id: c.id });
  return [row?.prepared ?? [], row?.spells_cast ?? {}];
};
const restRow = async (ctx: ScenarioContext, c: CharacterHandle): Promise<Row> => {
  const [row] = await ctx.stored('character_rests', { actor_id: c.id });
  const { chosen_at, pushing_at, called_at, rested_at, pushed_on_at } = row!;
  return { chosen_at, pushing_at, called_at, rested_at, pushed_on_at };
};
const statusesOf = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('character_statuses', { actor_id: c.id, undone: false })).filter((s) => s.ended_at === null).map((s) => s.name);
const NO_REST = { chosen_at: null, pushing_at: null, called_at: null, rested_at: null, pushed_on_at: null };
const NO_TRIP = 'Resting counts during an expedition. Start one first.';

/** Wren stays in the town; Ash is at the gate with the party. */
async function wrenStays(ctx: ScenarioContext): Promise<Market> {
  const m = await inTown(ctx);
  await leaveWithout(ctx, m, m.h.wren, await m.h.place('gate'));
  return m;
}
const groupTarget = (m: Market) => ({ campaignId: m.h.campaign.id, group: 1, mine: true });

/** What a cast of "Fen ward" by Ash's player on these answers: null when it went through. */
const castOn = (ctx: ScenarioContext, by: CharacterHandle, who: Who, targets: readonly CharacterHandle[]) =>
  refusal(ctx.as(who, castSpell, {
    character: { id: by.id, campaignId: by.campaignId, ownerUserId: by.ownerId }, spell: 'fen-ward', level: 1,
    effect: { targets: targets.map((c) => c.id), conditionId: 'reed-warded', length: { timer: { seconds: 1200, unit: 'turn' }, untilRest: false, figures: { level: 3 } }, cumulative: null, concentration: false },
  }));
async function withSpells(ctx: ScenarioContext, m: Market, casters: readonly CharacterHandle[]) {
  const packId = await ctx.as('gm', importPack, { pack: castPack() });
  await ctx.as('gm', attachPack, { campaignId: m.h.campaign.id, packId });
  for (const c of casters) {
    await ctx.as('gm', setSpells, { character: { id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId }, ready: Array.from({ length: 4 }, () => ({ spell: 'fen-ward', level: 1 })), spellsCast: {} });
  }
}
const NOT_HERE = "Someone you chose isn't in your party now. Choose again.";

export const scenarios: Scenario[] = [
  {
    says: "the party sleeps on the road while one stays in the town: the one who stays keeps their hit points and spells and reads no line of what the night gave, and the town's dawn rests them once",
    mirrors: mirrors('private.night_members, public.end_group_night, private.leave_out_stayers'),
    async run(ctx) {
      const m: Inns = await atBed(ctx);
      const { wren, ash } = m.h;
      const campaignId = m.h.campaign.id;
      for (const c of [wren, ash]) await ctx.as('gm', setHp, { character: refOf(c), hpCurrent: 2 });
      await rests(ctx, m, 'sleep');
      await leaveWithout(ctx, m, wren, await m.h.place('gate'));
      const spells = await playOf(ctx, wren);
      await ctx.as('gm', startNight, { campaignId, group: 1, endsAt: dawn(1) + HOUR });
      const night = (await ctx.read('gm', (db) => loadGroupNights(db, campaignId)))!.get(1)!;
      // The GM's page names everyone with the group's number.
      const results = [wren, ash].map((c) => ({ characterId: c.id, well: true, heal: 3, spells: { ready: [{ spell: 'mire-lamp-7q', level: 1 }] } }));
      await ctx.as('gm', endNight, { campaignId, nightId: night.id, clock: await clockOf(ctx, m), results, nextDue: null });
      expect((await clockOf(ctx, m)).seconds, ctx.side).toBe(dawn(1) + HOUR);
      expect([await hpOf(ctx, ash), await hpOf(ctx, wren)], ctx.side).toEqual([5, 2]);
      expect(await playOf(ctx, wren), ctx.side).toEqual(spells);
      expect((await playOf(ctx, ash))[0], ctx.side).toEqual([{ spell: 'mire-lamp-7q', level: 1 }]);
      expect([(await restRow(ctx, wren)).rested_at, (await restRow(ctx, ash)).rested_at], ctx.side).toEqual([null, dawn(1) + HOUR]);
      expect(await gainsOf(ctx, m), `the town's dawn (${ctx.side})`).toEqual([[dawn(1), 'night', 1]]);
      // What the night gave is told to each one's own player. That the party rested is a public line, as for another group's player.
      const nightLines = async (who: Who) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.type === 'night.slept').length;
      expect(await nightLines('playerA'), ctx.side).toBe(0);
      expect(await nightLines('playerB'), ctx.side).toBeGreaterThan(0);
      const restsOf = async (who: Who) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.type === 'night.rested');
      expect((await restsOf('gm')).length, `one line, for the one who slept (${ctx.side})`).toBe(1);
    },
  },
  {
    says: "a step of the clock and the party's rest leave out one who stays: no rest, no pushed-on status, no answer; their player cannot call a rest for the party",
    mirrors: mirrors('public.advance_clock, public.call_rest, public.answer_group_rest, private.actor_in_group'),
    async run(ctx) {
      const m = await wrenStays(ctx);
      const { wren, ash } = m.h;
      const campaignId = m.h.campaign.id;
      const read = async () => ({ campaignId, clock: (await ctx.stored('campaign_clocks', { campaign_id: campaignId })).map((c) => ({ id: String(c.id), seconds: Number(c.seconds), version: Number(c.version) }))[0]! as never });
      const worn = { name: 'Worn thin', conditionId: null, icon: null, stacks: false, levels: null as never, note: null };
      await ctx.as('gm', advanceTimeBy, { ...(await read()), seconds: HOUR, rest: restArg({ actors: [wren.id, ash.id], condition: worn }) });
      expect([await statusesOf(ctx, ash), await statusesOf(ctx, wren)], ctx.side).toEqual([['Worn thin'], []]);
      expect(await restRow(ctx, wren), ctx.side).toEqual(NO_REST);
      const asked = (c: CharacterHandle) => ({ character: refOf(c) });
      expect(await refusal(ctx.as('playerA', callRest, asked(wren))), ctx.side).toBe(NO_TRIP);
      expect((await restRow(ctx, ash)).called_at, ctx.side).toBeNull();
      await ctx.as('playerB', callRest, asked(ash));
      await ctx.as('gm', answerGroupRest, { target: { campaignId, group: 1, caller: null }, answer: 'rest' });
      expect(await restRow(ctx, wren), ctx.side).toEqual(NO_REST);
      expect((await restRow(ctx, ash)).chosen_at, ctx.side).not.toBeNull();
      await ctx.as('gm', advanceTimeBy, { ...(await read()), seconds: HOUR, rest: restArg({ actors: [wren.id, ash.id], condition: worn }) });
      expect([await restRow(ctx, wren), await statusesOf(ctx, ash)], ctx.side).toEqual([NO_REST, []]);
    },
  },
  {
    says: "one who stays is not in the party's camp or its activities, and chooses no action of its turn",
    mirrors: mirrors('private.actor_in_group, private.turn_action_rules'),
    async run(ctx) {
      const m = await wrenStays(ctx);
      const { wren, ash } = m.h;
      const camp = await ctx.as('gm', openCamp, { target: groupTarget(m), day: 1 });
      const inCamp = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });
      const only = 'Only someone in the camp can do that.';
      expect(await refusal(ctx.as('gm', campSleep, { campId: camp.id, actor: inCamp(wren), roll: '3' })), ctx.side).toBe(only);
      expect(await refusal(ctx.as('playerB', setCampWatches, { campId: camp.id, actor: inCamp(ash), watches: [[ash.id], [wren.id]] })), ctx.side).not.toBeNull();
      expect(await refusal(ctx.as('playerB', setCampWatches, { campId: camp.id, actor: inCamp(ash), watches: [[ash.id]] })), ctx.side).toBeNull();
      const forage = (actors: CharacterHandle[]) =>
        ctx.as('gm', applyActivity, {
          target: { ...groupTarget(m), who: 'several', ownersNamed: actors.map((a) => a.ownerId) }, activity: { id: 'forage', name: 'Forage' },
          actorIds: actors.map((a) => a.id), finderId: null, rolls: [], outcome: 'done', spend: 0, yield: null,
        });
      expect(await refusal(forage([ash, wren])), ctx.side).toBe('Everyone acting must be in the group.');
      expect(await refusal(forage([ash])), ctx.side).toBeNull();
      const search = (who: Who, c: CharacterHandle) => refusal(ctx.as(who, setTurnAction, { character: refOf(c), actionId: 'search', actionName: 'Search' }));
      expect(await search('playerA', wren), ctx.side).toBe("There's no expedition under way.");
      expect(await search('playerB', ash), ctx.side).toBeNull();
      expect((await ctx.stored('turn_actions', { campaign_id: m.h.campaign.id })).map((t) => t.actor_id), ctx.side).toEqual([ash.id]);
    },
  },
  {
    says: "the answer to the party's encounter is the travelling party's: the player of one who stays reads no line of it",
    mirrors: mirrors('private.party_split'),
    async run(ctx) {
      const m = await inTown(ctx);
      const gate = await m.h.place('gate');
      await leaveWithout(ctx, m, m.h.wren, gate);
      const campaignId = m.h.campaign.id;
      const card = await ctx.as('gm', meetEncounter, { campaignId, placeId: gate.id, group: 1, pieces: [{ statBlockId: 'bog-lurker' }] });
      await ctx.as('gm', answerSurprise, { campaignId, encounterId: String(card.id), run: 1, otherName: 'Bog lurkers', answer: 'others' });
      const reads = async (who: Who) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.type === 'encounter.surprise').length;
      expect([await reads('playerA'), await reads('playerB')], ctx.side).toEqual([0, 1]);    },
  },
  {
    says: 'a spell reaches those who are together: not from the road to one who stays or back, but between two who stay in the same town',
    mirrors: mirrors('private.cast_statuses, private.together'),
    async run(ctx) {
      const m = await inTown(ctx);
      const { wren, ash } = m.h;
      const rook = await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Rook of the Sluice' });
      const porter = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Tansy the porter', kind: 'hireling' });
      await withSpells(ctx, m, [wren, ash]);
      await leaveWith(ctx, m, [ash], await m.h.place('gate'));
      expect(await castOn(ctx, ash, 'playerB', [wren]), `from the road (${ctx.side})`).toBe(NOT_HERE);
      expect(await castOn(ctx, wren, 'playerA', [ash]), `to the road (${ctx.side})`).toBe(NOT_HERE);
      expect(await castOn(ctx, wren, 'playerA', [wren, rook, porter]), `in the town (${ctx.side})`).toBeNull();
      expect([await statusesOf(ctx, ash), await statusesOf(ctx, rook), await statusesOf(ctx, porter)], ctx.side).toEqual([[], ['Reed-warded'], ['Reed-warded']]);
    },
  },
];
