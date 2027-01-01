// A player's suggestion of a place to go to (#2255; docs/specs/town.md, "TWN14", "A player's sheet"; L12, L15): that no
// answer tells whether a place the player does not know is there comes first. Then what the sheet may list, who reads a
// suggestion made in a town, where there is no caller, and what stays as it was on an expedition. The world: inTown.ts.
// Every name is invented.
import { expect } from 'vitest';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { loadPlacesToSuggest } from '../../modules/expedition/exploration.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { answerGroupRest } from '../../modules/expedition/restFlow.ts';
import { loadSceneSuggestions, passOnSceneSuggestion, sendSceneSuggestion, type Suggested } from '../../modules/expedition/sceneSuggestions.ts';
import { callSceneVote, loadSceneVotes } from '../../modules/expedition/sceneVotes.ts';
import { sentences } from './buying.ts';
import { apart, atTheHeron, moveOn } from './heron.ts';
import { endTrip, go, inTown, leaveWithout } from './inTown.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { eye, inTheMarket, type Market, SMITHY, TOWN } from './stiltMarket.ts';

const mirrors = (rule = 'public.send_scene_suggestion') => ({ rule: `${rule} in supabase/migrations/20270102001920_town_2255_known_road.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2255-known-road.test.ts' });
const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });
const UNKNOWN = { code: 'P0001', message: "You don't know that place.", details: null, hint: null };
const NO_PERMISSION = "You don't have permission to do that.";

const makeCaller = (ctx: ScenarioContext, m: Market, caller: CharacterHandle) =>
  ctx.read('gm', async (db) => {
    const { error } = await db.from('campaigns').update({ settings: { caller: caller.id } }).eq('id', m.h.campaign.id).select('id');
    if (error) throw new Error(error.message);
  });
/** What the database says to a suggestion as it stands: the whole of its refusal, or null when it is sent. */
const answerTo = (ctx: ScenarioContext, who: Who, as: CharacterHandle, what: Record<string, string | null | undefined | string[]>) =>
  ctx.read(who, async (db) => {
    const { error } = await db.rpc('send_scene_suggestion', { actor: as.id, what });
    return error && { code: error.code, message: error.message, details: error.details ?? null, hint: error.hint ?? null };
  });
const send = (ctx: ScenarioContext, who: Who, as: CharacterHandle, what: Suggested) => ctx.as(who, sendSceneSuggestion, { character: refOf(as), what });
const now = async (ctx: ScenarioContext, who: Who, m: Market) => {
  const found = await ctx.read(who, (db) => loadSceneSuggestions(db, m.h.campaign.id));
  if (!found) throw new Error(`The suggestions could not be read (${ctx.side})`);
  return found;
};
/** The places this person's sheet lists, by the names they read. */
const sheet = async (ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who) => {
  const found = await ctx.read(who, (db) => loadPlacesToSuggest(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined));
  if (!found) throw new Error(`The places could not be read (${ctx.side})`);
  return found.map((p) => p.name).sort();
};
/** All that a person's device can get of the suggestions: the table asked directly, the read, the events and the log. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market) =>
  (await ctx.read(who, async (db) =>
    readText([
      (await db.from('scene_suggestions').select('*').eq('campaign_id', m.h.campaign.id)).data,
      (await db.rpc('scene_suggestions_now', { campaign: m.h.campaign.id })).data,
      (await db.from('events').select('*').eq('campaign_id', m.h.campaign.id)).data,
    ]),
  )) + (await logRead(ctx, who, m.h.campaign.id)).all;

export const scenarios: Scenario[] = [
  {
    says: 'the id or the exact name of a place that the player does not know gets the same answer, letter for letter, as an id that does not exist and a misspelt name; nothing is kept, and the player reads no more',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const gate = await m.h.place('gate');
      const elsewhere = await (await atTheHeron(ctx)).place('gate');
      const before = await allOf(ctx, 'playerA', m);
      const asked = {
        'the id of a hidden place': gate.id,
        'its exact name': 'The Reed Gate',
        'a misspelt name': 'The Reed Gaet',
        'an id that does not exist': crypto.randomUUID(),
        "another campaign's place": elsewhere.id,
        nothing: '',
        'the name of a place they know': TOWN,
      };
      for (const [what, place] of Object.entries(asked)) expect(await answerTo(ctx, 'playerA', m.h.wren, { kind: 'travel', place }), `${what} (${ctx.side})`).toEqual(UNKNOWN);
      expect(await answerTo(ctx, 'playerA', m.h.wren, { kind: 'travel', place: null }), `null (${ctx.side})`).toEqual(UNKNOWN);
      expect(await ctx.stored('scene_suggestions', { campaign_id: m.h.campaign.id }), ctx.side).toEqual([]);
      expect(await allOf(ctx, 'playerA', m), ctx.side).toBe(before);
      expect(await sheet(ctx, 'playerA', m), ctx.side).toEqual([TOWN]);
      // The same place once the group has been there, so the answers above mean something.
      await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: gate.id });
      await endTrip(ctx, m);
      expect(await answerTo(ctx, 'playerA', m.h.wren, { kind: 'travel', place: gate.id }), ctx.side).toBeNull();
    },
  },
  {
    says: 'a place that only another group has been at is unknown: it is not in the sheet, its id gets the answer of a place that is not there, and the GM who looks as that player reads the same sheet',
    mirrors: mirrors('public.places_to_suggest'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      const gate = await m.h.place('gate');
      const two = await apart(ctx, m.h);
      await ctx.build.visit(gate, { group_number: two });
      expect(await sheet(ctx, 'playerA', m), ctx.side).toEqual([TOWN]);
      expect(await sheet(ctx, 'playerB', m), ctx.side).toContain('The Reed Gate');
      expect(await answerTo(ctx, 'playerA', m.h.wren, { kind: 'travel', place: gate.id }), ctx.side).toEqual(UNKNOWN);
      expect(await answerTo(ctx, 'playerB', m.h.ash, { kind: 'travel', place: gate.id }), ctx.side).toBeNull();
      for (const who of ['playerA', 'playerB'] as const) expect(await sheet(ctx, 'gm', m, who), `the GM as ${who} (${ctx.side})`).toEqual(await sheet(ctx, who, m));
    },
  },
  {
    says: "a place in town that one character found alone is not in the sheet, for them or for another; and a place with a name for players has that name, never the GM's",
    mirrors: mirrors('public.places_to_suggest'),
    async run(ctx) {
      const m = await inTown(ctx);
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      for (const who of ['playerA', 'playerB'] as const) expect(await sheet(ctx, who, m), `${who} (${ctx.side})`).toEqual([TOWN]);

      const shrine = await m.h.place('shrine', { players_name: 'A sunken roof' });
      await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: shrine.id });
      await endTrip(ctx, m);
      expect(await sheet(ctx, 'playerA', m), ctx.side).toEqual(['A sunken roof', TOWN]);
      await send(ctx, 'playerA', m.h.wren, { kind: 'travel', place: shrine.id });
      expect((await now(ctx, 'playerA', m)).map((s) => s.place), ctx.side).toEqual([{ id: shrine.id, name: 'A sunken roof' }]);
      expect((await now(ctx, 'gm', m)).map((s) => s.place), ctx.side).toEqual([{ id: shrine.id, name: 'The Drowned Shrine' }]);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['The Drowned Shrine']), ctx.side).toEqual([]);
    },
  },
  {
    says: 'in a town there is no caller: a suggestion goes to the GM, the player who called on the road reads nothing of it, by any read, row or log line, and their own goes to the GM too; each writer can take theirs back with Undo',
    mirrors: mirrors('private.scene_caller, public.scene_suggestions_now'),
    async run(ctx) {
      const m = await inTown(ctx);
      await makeCaller(ctx, m, m.h.wren);
      const before = await allOf(ctx, 'playerA', m);
      const id = await send(ctx, 'playerB', m.h.ash, { kind: 'travel', place: m.market.id });
      expect(await now(ctx, 'gm', m), ctx.side).toMatchObject([{ id, to: 'gm', passed: false, rest: null, wait: null, way: null, path: null, place: { id: m.market.id, name: TOWN } }]);
      expect(await now(ctx, 'playerB', m), ctx.side).toMatchObject([{ id, mine: true, to: 'gm' }]);
      expect(await now(ctx, 'playerA', m), ctx.side).toEqual([]);
      expect(await allOf(ctx, 'playerA', m), `the one who called (${ctx.side})`).toBe(before);
      await expect(ctx.as('playerA', passOnSceneSuggestion, { suggestion: { id, campaignId: m.h.campaign.id, mine: false }, caller: refOf(m.h.wren) }), `passes nothing on (${ctx.side})`).rejects.toThrow();
      for (const who of ['gm', 'playerB'] as const) expect(await sentences(ctx, who, m), `${who} (${ctx.side})`).toContainEqual(expect.stringMatching(/ suggested where to go next\.$/));

      const own = await send(ctx, 'playerA', m.h.wren, { kind: 'wait', wait: 'dusk' });
      expect((await now(ctx, 'gm', m)).map((s) => s.id).sort(), ctx.side).toEqual([id, own].sort());
      expect((await now(ctx, 'playerB', m)).map((s) => s.id), ctx.side).toEqual([id]);

      await ctx.undo('playerB', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'scene_suggestions', id }, 'sceneSuggestion.send') });
      expect((await now(ctx, 'gm', m)).map((s) => s.id), `after Undo (${ctx.side})`).toEqual([own]);
    },
  },
  {
    says: 'on an expedition a suggestion of a place goes to the caller as every other does, who may pass it on; the GM reads it, and a player of another group does not',
    mirrors: mirrors('private.scene_caller, public.scene_suggestions_now'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      await makeCaller(ctx, m, m.h.wren);
      const id = await send(ctx, 'playerB', m.h.ash, { kind: 'travel', place: m.market.id });
      expect(await now(ctx, 'playerA', m), ctx.side).toMatchObject([{ id, mine: false, to: 'caller', place: { name: TOWN } }]);
      expect(await now(ctx, 'gm', m), ctx.side).toMatchObject([{ id, to: 'caller' }]);
      await ctx.as('playerA', passOnSceneSuggestion, { suggestion: { id, campaignId: m.h.campaign.id, mine: false }, caller: refOf(m.h.wren) });
      expect(await now(ctx, 'gm', m), ctx.side).toMatchObject([{ id, to: 'gm', passed: true }]);
      await moveOn(ctx, m.h, m.market, await apart(ctx, m.h));
      await send(ctx, 'playerB', m.h.ash, { kind: 'travel', place: m.market.id });
      expect(leaksIn(await ctx.read('playerA', async (db) => readText((await db.rpc('scene_suggestions_now', { campaign: m.h.campaign.id })).data)), [TOWN, m.market.id]), `another group (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a suggestion never holds a way of exploring, a route or a path beside its place, and a suggestion of a place changes nothing in the game',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      for (const more of [{ way: crypto.randomUUID() }, { by: 'foot' }, { grid: crypto.randomUUID() }, { path: [] }, { doors: [] }])
        expect((await answerTo(ctx, 'playerA', m.h.wren, { kind: 'travel', place: m.market.id, ...more }))?.message, `${JSON.stringify(more)} (${ctx.side})`).toBe('Suggest a rest, a wait or a way on.');
      // A field that no suggestion has is left out, not kept.
      expect(await answerTo(ctx, 'playerA', m.h.wren, { kind: 'travel', place: m.market.id, exploration: 'Marked by hand' }), ctx.side).toBeNull();
      const kept = await ctx.stored('scene_suggestions', { campaign_id: m.h.campaign.id });
      expect(kept, ctx.side).toMatchObject([{ kind: 'travel', place_id: m.market.id }]);
      expect(leaksIn(readText(kept) + (await allOf(ctx, 'gm', m)), ['Marked by hand', 'exploration']), ctx.side).toEqual([]);
      expect((await ctx.stored('expeditions', { campaign_id: m.h.campaign.id })).filter((x) => x.ended_at === null && !x.undone), ctx.side).toEqual([]);
    },
  },
  {
    says: "with no caller in a town, a vote there and a rest's answer: a vote is called as before, a rest is the GM's word; on an expedition the caller answers for the group, one who stays never does",
    mirrors: mirrors('private.scene_caller'),
    async run(ctx) {
      const m = await inTown(ctx);
      await makeCaller(ctx, m, m.h.wren);
      const answerRest = (who: Who) =>
        ctx.read(who, async (db) => (await db.rpc('answer_group_rest', { campaign: m.h.campaign.id, group_no: 1, answer: 'rest' })).error?.message ?? null);
      const NOT_OUT = 'Resting counts during an expedition. Start one first.';
      expect([await answerRest('playerA'), await answerRest('playerB'), await answerRest('gm')], `in the town (${ctx.side})`).toEqual([NO_PERMISSION, NO_PERMISSION, NOT_OUT]);
      await ctx.as('playerA', callSceneVote, { campaignId: m.h.campaign.id, caller: refOf(m.h.wren) });
      expect(await ctx.read('playerB', (db) => loadSceneVotes(db, m.h.campaign.id)), `the vote (${ctx.side})`).toHaveLength(1);

      // Ash leaves alone; Wren, who called on the road, stays.
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      expect(await answerRest('playerA'), `the caller who stays (${ctx.side})`).toBe(NO_PERMISSION);
      const id = await send(ctx, 'playerB', m.h.ash, { kind: 'wait', wait: 'dusk' });
      expect(await now(ctx, 'gm', m), `no caller among those who went (${ctx.side})`).toMatchObject([{ id, to: 'gm' }]);
      expect(await now(ctx, 'playerA', m), ctx.side).toEqual([]);

      const n = await inTheMarket(ctx);
      await makeCaller(ctx, n, n.h.wren);
      await ctx.as('playerA', answerGroupRest, { target: { campaignId: n.h.campaign.id, group: 1, caller: refOf(n.h.wren) }, answer: 'rest' });
    },
  },
];
