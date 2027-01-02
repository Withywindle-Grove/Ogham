// End expedition at a town (#2251; docs/specs/town.md, "TWN6: arrival and End expedition"): what players read when the
// party gets there comes first. Then who comes along, the place of a typed name, the clock on the way, and the one Undo.
// The world: inTown.ts, over stiltMarket.ts, with the party away at a hut. Every name is invented.
import { expect } from 'vitest';
import { undoEvent } from '../../core/undo.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { endDowntime, endExpedition, endExpeditionAt, loadScene, startDowntime } from '../../modules/expedition/play.ts';
import { apart, beenAt, everything, moveOn } from './heron.ts';
import { endTrip, everyTownRead, go, inTown, leaveWithout, seen, whereabouts } from './inTown.ts';
import { CELLAR, CHAPEL, DEN, eye, HEALER, inTheMarket, lists, type Market, NUMBERS, SMITHY, wordsOf } from './stiltMarket.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule = 'public.end_expedition_at') => ({ rule: `${rule} in supabase/migrations/20270102001780_town_2251_end_expedition_at.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2251-end-expedition.test.ts' });
const DAY = 86_400;

/** The party on its way: it was in the market, and is at the hut, which stands in no town. */
async function away(ctx: ScenarioContext): Promise<Market> {
  const m = await inTheMarket(ctx);
  // The builder's campaign is still in the downtime that each one begins in; a party on its way is in Adventure.
  await ctx.as('gm', endDowntime, { campaignId: m.h.campaign.id });
  await moveOn(ctx, m.h, m.hut, 1);
  return m;
}
const tripOf = async (ctx: ScenarioContext, m: Market) => (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!.expedition!;
const endAt = async (ctx: ScenarioContext, m: Market, at: { placeId: string } | { place: string }, days = 0) =>
  ctx.as('gm', endExpeditionAt, { campaignId: m.h.campaign.id, expedition: await tripOf(ctx, m), ...at, transitSeconds: days * DAY });
const seconds = async (ctx: ScenarioContext, m: Market) => Number((await ctx.stored('campaign_clocks', { campaign_id: m.h.campaign.id }))[0]?.seconds ?? 0);
/** Where each group stands now: the names of the places, by group. */
const stands = async (ctx: ScenarioContext, m: Market) => {
  const places = await ctx.stored('places', { campaign_id: m.h.campaign.id });
  const visits = await ctx.stored('group_places', { campaign_id: m.h.campaign.id, moved_on: false, undone: false });
  return Object.fromEntries(visits.map((v) => [String(v.group_number), String(places.find((p) => p.id === v.place_id)?.name)]));
};
const named = (ctx: ScenarioContext, m: Market, name: string) => ctx.stored('places', { campaign_id: m.h.campaign.id, name });
const undoEnd = async (ctx: ScenarioContext, m: Market, trip: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'expeditions', id: trip }, 'expedition.endAt') });
/** The town that each character is in, for the GM: Wren's and Ash's, 'nowhere' for no line. */
const towns = async (ctx: ScenarioContext, m: Market) => {
  const found = await whereabouts(ctx, 'gm', m);
  return [m.h.wren, m.h.ash].map((c) => found.get(c.id)?.townName ?? 'nowhere');
};
/** What the database says to a call as it stands, with its code. */
const answerTo = (ctx: ScenarioContext, who: Who, args: { expedition: string; place?: string; place_name?: string; transit_seconds?: number; seen_version?: number }) =>
  ctx.read(who, async (db) => {
    const { error } = await db.rpc('end_expedition_at', args);
    return { code: error?.code, message: error?.message };
  });

export const scenarios: Scenario[] = [
  {
    says: 'the party ends its expedition at a town: a player reads no more of the town than when the party walks in and ends there, and no name, number or id of what is not open to them',
    mirrors: mirrors(),
    async run(ctx) {
      const HIDDEN = [...wordsOf(CELLAR, NUMBERS.cellar), DEN.name, DEN.key, ...wordsOf(HEALER, NUMBERS.healer), ...wordsOf(CHAPEL, NUMBERS.chapel)];
      const reads = async (m: Market) => {
        const reader = async (who: Who) => (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m)) + (await logRead(ctx, who, m.h.campaign.id)).all;
        return {
          lists: [await lists(ctx, 'playerA', m), await lists(ctx, 'playerB', m)],
          seen: await seen(ctx, 'playerA', m),
          town: (await whereabouts(ctx, 'playerA', m)).get(m.h.wren.id)?.townName ?? null,
          card: (await everything(ctx, 'playerA', m.h)).place_card_for_players.map((r) => [r.kind, r.name]),
          leaks: [leaksIn(await reader('playerA'), HIDDEN), leaksIn(await reader('playerB'), HIDDEN)],
        };
      };
      const walked = await away(ctx);
      await eye(ctx, walked, SMITHY, true);
      await moveOn(ctx, walked.h, walked.market, 1);
      await endTrip(ctx, walked);

      const m = await away(ctx);
      await eye(ctx, m, SMITHY, true);
      await endAt(ctx, m, { placeId: m.market.id }, 2);
      const found = await reads(m);
      expect(found.leaks, ctx.side).toEqual([[], []]);
      expect(found, `as a normal arrival (${ctx.side})`).toEqual(await reads(walked));
      expect((await whereabouts(ctx, 'outsider', m)).size, `an outsider (${ctx.side})`).toBe(0);
    },
  },
  {
    says: "a player's log says that the expedition ended, with neither the name nor the id of the place that the GM typed; the GM's log has the name",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await away(ctx);
      const ended = await endAt(ctx, m, { place: 'Thornwick Ferry' }, 1);
      const [made] = await named(ctx, m, 'Thornwick Ferry');
      for (const who of ['playerA', 'playerB'] as const) {
        const { events, all } = await logRead(ctx, who, m.h.campaign.id);
        expect(events.filter((e) => e.type === 'expedition.endAt').map((e) => e.targetTable), `${who}'s lines (${ctx.side})`).toContain('expeditions');
        expect(leaksIn(all, ['Thornwick Ferry']), `${who}'s log (${ctx.side})`).toEqual([]);
        expect(leaksIn(readText(events), [`"${String(made!.id)}"`]), `the lines of ${who} (${ctx.side})`).toEqual([]);
        expect(beenAt(await everything(ctx, who, m.h)), `What we know has it, as each place the party was at (${ctx.side})`).toContain('Thornwick Ferry');
      }
      expect(leaksIn((await logRead(ctx, 'gm', m.h.campaign.id)).all, ['Thornwick Ferry']), `the GM's log has it (${ctx.side})`).toEqual(['Thornwick Ferry']);
      expect(ended.endedAt, ctx.side).toBe(DAY);
    },
  },
  {
    says: "only the GM ends it: the database refuses a player and an outsider with the words of any refusal, and nothing has changed",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await away(ctx);
      const trip = await tripOf(ctx, m);
      for (const who of ['playerA', 'outsider'] as const) {
        await ctx.refused(who, endExpeditionAt, { campaignId: m.h.campaign.id, expedition: trip, placeId: m.market.id, transitSeconds: DAY });
        expect(await answerTo(ctx, who, { expedition: trip.id, place: m.market.id, transit_seconds: DAY }), `${who} (${ctx.side})`).toEqual({ code: '42501', message: "You don't have permission to do that." });
      }
      expect((await answerTo(ctx, 'gm', { expedition: trip.id })).message, ctx.side).toBe('Pick where the party is.');
      expect((await answerTo(ctx, 'gm', { expedition: trip.id, place_name: '  ' })).message, ctx.side).toBe('Pick where the party is.');
      expect((await answerTo(ctx, 'gm', { expedition: trip.id, place_name: 'x'.repeat(201) })).message, ctx.side).toBe("A place's name is at most 200 characters.");
      expect((await answerTo(ctx, 'gm', { expedition: trip.id, place: m.market.id, transit_seconds: -1 })).message, ctx.side).toBe("The transit time can't be below 0.");
      // The end is refused last, after the clock and the moves: all of it is given back.
      expect((await answerTo(ctx, 'gm', { expedition: trip.id, place: m.market.id, transit_seconds: DAY, seen_version: 99 })).message, ctx.side).toBeTruthy();
      expect({ clock: await seconds(ctx, m), stands: await stands(ctx, m), trip: (await tripOf(ctx, m)).id }, `nothing changed (${ctx.side})`).toEqual({ clock: 0, stands: { 1: 'The Eel Hut' }, trip: trip.id });
      await endAt(ctx, m, { placeId: m.market.id });
      expect((await answerTo(ctx, 'gm', { expedition: trip.id, place: m.hut.id })).message, `ended already (${ctx.side})`).toBe('That expedition has already ended.');
    },
  },
  {
    says: "the clock moves by the transit time, the expedition ends then, and each one who went is on the town's own page, with no row of their own; one Undo brings back the place, the clock and the open expedition together",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await away(ctx);
      const trip = await tripOf(ctx, m);
      const ended = await endAt(ctx, m, { placeId: m.market.id }, 2);
      expect([ended.endedAt, (ended.summary as { seconds?: number } | null)?.seconds], ctx.side).toEqual([2 * DAY, 2 * DAY]);
      expect(await seconds(ctx, m), ctx.side).toBe(2 * DAY);
      expect([await stands(ctx, m), await towns(ctx, m)], ctx.side).toEqual([{ 1: 'Stilt Market' }, ['Stilt Market', 'Stilt Market']]);
      expect(await seen(ctx, 'gm', m), ctx.side).toEqual({ wren: null, ash: null });
      expect(await ctx.stored('character_settlements', { campaign_id: m.h.campaign.id }), ctx.side).toEqual([]);

      await undoEnd(ctx, m, trip.id);
      const again = await tripOf(ctx, m);
      expect([again?.id, again?.endedAt, await seconds(ctx, m), await stands(ctx, m), await towns(ctx, m)], `after Undo (${ctx.side})`).toEqual([trip.id, null, 0, { 1: 'The Eel Hut' }, ['nowhere', 'nowhere']]);
    },
  },
  {
    says: 'what ends on the way ends: a status due after a day is over when the party gets there after two, past midnight and dawn, and Undo brings it back',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await away(ctx);
      const trip = await tripOf(ctx, m);
      const cough = await ctx.build.status(m.h.wren, { name: 'Marsh cough', ends_at: DAY, total_seconds: DAY });
      const over = async () => (await ctx.stored('character_statuses', { id: cough.id }))[0]!.ended_at !== null;
      await endAt(ctx, m, { placeId: m.market.id }, 2);
      expect(await over(), ctx.side).toBe(true);
      await undoEnd(ctx, m, trip.id);
      expect(await over(), `after Undo (${ctx.side})`).toBe(false);
    },
  },
  {
    says: 'a party that went split comes together: each group is at the picked town, and Undo puts each back where it was',
    mirrors: mirrors('private.travelling_groups'),
    async run(ctx) {
      const m = await away(ctx);
      const trip = await tripOf(ctx, m);
      const two = await apart(ctx, m.h);
      await moveOn(ctx, m.h, await m.h.place('gate'), two);
      const before = await stands(ctx, m);
      expect(before, ctx.side).toEqual({ 1: 'The Eel Hut', [two]: 'The Reed Gate' });
      await endAt(ctx, m, { placeId: m.market.id });
      expect([await stands(ctx, m), await towns(ctx, m)], ctx.side).toEqual([{ 1: 'Stilt Market', [two]: 'Stilt Market' }, ['Stilt Market', 'Stilt Market']]);
      await undoEnd(ctx, m, trip.id);
      expect(await stands(ctx, m), `after Undo (${ctx.side})`).toEqual(before);
    },
  },
  {
    says: 'a character who stayed behind in a town went on no journey: they keep their place there, and the one who went is at the new place',
    mirrors: mirrors('private.travelling_groups'),
    async run(ctx) {
      const m = await inTown(ctx);
      await go(ctx, 'gm', m, [m.h.ash], SMITHY);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await endAt(ctx, m, { place: 'Reed Cross' }, 1);
      expect([await towns(ctx, m), await seen(ctx, 'gm', m)], ctx.side).toEqual([['Reed Cross', 'Stilt Market'], { wren: null, ash: SMITHY.name }]);
    },
  },
  {
    says: "a typed name makes a settlement, whose page the party is on; Undo takes the place back too",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await away(ctx);
      const trip = await tripOf(ctx, m);
      await endAt(ctx, m, { place: '  Camp at the Drowned Chapel ' });
      const [made] = await named(ctx, m, 'Camp at the Drowned Chapel');
      expect({ settlement: made?.settlement, pack: made?.pack_entry_id ?? null, undone: made?.undone }, ctx.side).toEqual({ settlement: {}, pack: null, undone: false });
      expect(await towns(ctx, m), ctx.side).toEqual(['Camp at the Drowned Chapel', 'Camp at the Drowned Chapel']);
      await undoEnd(ctx, m, trip.id);
      expect((await named(ctx, m, 'Camp at the Drowned Chapel')).map((p) => p.undone), `after Undo (${ctx.side})`).toEqual([true]);
      expect(await stands(ctx, m), `after Undo (${ctx.side})`).toEqual({ 1: 'The Eel Hut' });
    },
  },
  {
    says: "a typed name that the campaign has already is that place, as it is: one made by hand first, else the pack's own, which does not change",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await away(ctx);
      const before = (await named(ctx, m, 'Stilt Market'))[0];
      await endAt(ctx, m, { place: 'stilt market' });
      expect(await named(ctx, m, 'Stilt Market'), `the pack's (${ctx.side})`).toEqual([before]);
      expect(await stands(ctx, m), ctx.side).toEqual({ 1: 'Stilt Market' });

      const n = await away(ctx);
      const byHand = await ctx.build.place(n.h.campaign, { name: 'Stilt Market' });
      await endAt(ctx, n, { place: 'Stilt Market' });
      const visits = await ctx.stored('group_places', { campaign_id: n.h.campaign.id, moved_on: false, undone: false });
      expect(visits.map((v) => v.place_id), `the one made by hand (${ctx.side})`).toEqual([byHand.id]);
      expect(await named(ctx, n, 'Stilt Market'), `no third (${ctx.side})`).toHaveLength(2);
    },
  },
  {
    says: "a party that is at the picked place already stays on its visit, with what it was shown there",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      const visits = () => ctx.stored('group_places', { campaign_id: m.h.campaign.id });
      const before = (await visits()).map((v) => v.id);
      await endAt(ctx, m, { placeId: m.market.id });
      expect((await visits()).map((v) => v.id), ctx.side).toEqual(before);
    },
  },
  {
    says: "Undo is refused where today's end refuses it: once downtime has started",
    mirrors: mirrors(),
    async run(ctx) {
      const after = async (type: 'expedition.end' | 'expedition.endAt') => {
        const m = await away(ctx);
        const trip = await tripOf(ctx, m);
        if (type === 'expedition.end') await ctx.as('gm', endExpedition, { campaignId: m.h.campaign.id, expedition: trip });
        else await endAt(ctx, m, { placeId: m.market.id }, 1);
        await ctx.as('gm', startDowntime, { campaignId: m.h.campaign.id, refills: {} });
        const eventId = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'expeditions', id: trip.id }, type);
        const done = await ctx.read('gm', (db, user) => undoEvent(createAppRegistry(), db, user, m.h.campaign.id, eventId, null));
        return done.ok ? 'undone' : done.message;
      };
      const today = await after('expedition.end');
      expect(today, ctx.side).not.toBe('undone');
      expect(await after('expedition.endAt'), ctx.side).toBe(today);
    },
  },
];
