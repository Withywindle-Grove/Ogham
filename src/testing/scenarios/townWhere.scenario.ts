// Where each character is in a town, and Move on there (#2245; docs/specs/town.md, TWN2, L3, L15): what a player reads of
// another's place and of a place hidden from them comes first. Then who may move, the place a GM's move names, the state
// with no row, and Undo. The world: inTown.ts, over stiltMarket.ts. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../core/events.ts';
import { endTrip, everyTownRead, go, inTown, leaveWith, notAllowed, seen, whereabouts } from './inTown.ts';
import { CELLAR, CHAPEL, eye, HEALER, inTheMarket, keyEye, lists, type Market, namesFor, NUMBERS, SMITHY, TOWN, TRADER, SERVICES, wordsOf } from './stiltMarket.ts';
import { arrive } from './heron.ts';
import { leaksIn, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000180_town_2245_who_is_where.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2245-who-is-where.test.ts' });
const registry = createAppRegistry();
const rowsOf = (ctx: ScenarioContext, m: Market) => ctx.stored('character_settlements', { campaign_id: m.h.campaign.id });
/** Undo of the move that made this row, not of the later one that closed it. */
const undoMove = async (ctx: ScenarioContext, who: Who, m: Market, id: string) => {
  const lines = await ctx.stored('events', { campaign_id: m.h.campaign.id, target_id: id, type: 'town.moveTo' });
  await ctx.undo(who, { campaignId: m.h.campaign.id, eventId: String(lines.find((l) => l.before === null)?.id) });
};
/** The database's own answer to a move, with its code. */
const answerTo = (ctx: ScenarioContext, who: Who, m: Market, spot: string) =>
  ctx.read(who, async (db) => {
    const { data, error } = await db.rpc('move_in_town', { campaign: m.h.campaign.id, who: [m.h.wren.id], spot });
    return { data, code: error?.code, message: error?.message };
  });

export const scenarios: Scenario[] = [
  {
    says: 'a character at a place that is not named to the reader reads as in the town, with nothing that says one was left out; once the place is named, it is read (L3)',
    mirrors: mirrors('public.town_whereabouts and the policies of public.character_settlements'),
    async run(ctx) {
      const m = await inTown(ctx);
      const before = JSON.stringify([...(await whereabouts(ctx, 'playerB', m))]);
      const [move] = await go(ctx, 'gm', m, [m.h.wren], CELLAR);
      expect(await seen(ctx, 'gm', m), `the GM (${ctx.side})`).toEqual({ wren: CELLAR.name, ash: null });
      expect(await seen(ctx, 'playerB', m), `the other player (${ctx.side})`).toEqual({ wren: null, ash: null });
      expect(JSON.stringify([...(await whereabouts(ctx, 'playerB', m))]), `the read, as before the move (${ctx.side})`).toBe(before);
      expect(await seen(ctx, 'gm', m, 'playerB'), `the GM as the other player (${ctx.side})`).toEqual({ wren: null, ash: null });
      expect(leaksIn(await everyTownRead(ctx, 'playerB', m), [...wordsOf(CELLAR, NUMBERS.cellar), move!, 'town.moveTo']), `any read of the other player (${ctx.side})`).toEqual([]);

      await eye(ctx, m, CELLAR, true);
      expect(await seen(ctx, 'playerB', m), `once it is named (${ctx.side})`).toEqual({ wren: CELLAR.name, ash: null });
      await eye(ctx, m, CELLAR, false);
      expect(await seen(ctx, 'playerB', m), `shut again (${ctx.side})`).toEqual({ wren: null, ash: null });
      expect((await whereabouts(ctx, 'outsider', m)).size, `an outsider (${ctx.side})`).toBe(0);
    },
  },
  {
    says: 'a move to a place the player cannot name gets the answer of a place that does not exist, the same words and the same code, and moves nobody (L15)',
    mirrors: mirrors('public.move_in_town'),
    async run(ctx) {
      const m = await inTown(ctx);
      await keyEye(ctx, m, true);
      const none = await answerTo(ctx, 'playerA', m, 'place:no-such-house');
      expect(none, ctx.side).toMatchObject({ message: "You don't know that place." });
      expect(await answerTo(ctx, 'playerA', m, CELLAR.key), `a hidden shop (${ctx.side})`).toEqual(none);
      expect(await answerTo(ctx, 'playerA', m, `key:${NUMBERS.cellar}:${CELLAR.name.toLowerCase()}`), `its printed line (${ctx.side})`).toEqual(none);
      expect(await answerTo(ctx, 'playerA', m, 'nothing of the kind'), `no key at all (${ctx.side})`).toEqual(none);
      expect(await rowsOf(ctx, m), `nobody moved (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "with no move yet, each character reads as on the page of the town where the last expedition ended, and no row is written; while an expedition is under way, or when it ended at no town, nobody does",
    mirrors: mirrors('private.characters_in_towns'),
    async run(ctx) {
      const under = await inTheMarket(ctx);
      expect(await seen(ctx, 'gm', under), `under way (${ctx.side})`).toEqual({ wren: 'nowhere', ash: 'nowhere' });
      await expect(go(ctx, 'gm', under, [under.h.wren], CHAPEL), ctx.side).rejects.toThrow('Only a character in a town can go there.');

      const m = await inTown(ctx);
      for (const who of ['gm', 'playerA', 'playerB'] as const) expect(await seen(ctx, who, m), `${who} (${ctx.side})`).toEqual({ wren: null, ash: null });
      expect([...(await whereabouts(ctx, 'gm', m)).values()], `the town (${ctx.side})`).toEqual([1, 2].map(() => ({ townId: m.market.id, townName: TOWN, at: null })));
      // The town itself was not shown to the players, so its name is not theirs to read.
      expect((await whereabouts(ctx, 'playerA', m)).get(m.h.wren.id), `a town not shown (${ctx.side})`).toEqual({ townId: m.market.id, townName: null, at: null });
      expect(await rowsOf(ctx, m), `no row (${ctx.side})`).toEqual([]);

      const out = await inTheMarket(ctx);
      await arrive(ctx, out.hut);
      await endTrip(ctx, out);
      expect(await seen(ctx, 'gm', out), `ended at the hut (${ctx.side})`).toEqual({ wren: 'nowhere', ash: 'nowhere' });
    },
  },
  {
    says: 'a player moves their own characters to a place they can name and back to the town, and nobody else\'s; the GM moves any, several at once; the clock stays, and one who is there already makes no move',
    mirrors: mirrors('public.move_in_town'),
    async run(ctx) {
      const m = await inTown(ctx);
      const clock = await ctx.stored('campaign_clocks', { campaign_id: m.h.campaign.id });
      await eye(ctx, m, SMITHY, true);
      expect(await go(ctx, 'playerA', m, [m.h.wren], SMITHY), ctx.side).toHaveLength(1);
      for (const who of ['gm', 'playerA', 'playerB'] as const) expect(await seen(ctx, who, m), `${who} (${ctx.side})`).toEqual({ wren: SMITHY.name, ash: null });
      expect((await whereabouts(ctx, 'playerB', m)).get(m.h.wren.id)?.at, ctx.side).toEqual({ key: SMITHY.key, name: SMITHY.name, mapNumber: NUMBERS.smithy });
      expect(await go(ctx, 'playerA', m, [m.h.wren], SMITHY), `there already (${ctx.side})`).toEqual([]);

      await notAllowed(ctx, 'playerA', m, [m.h.ash]);
      await notAllowed(ctx, 'playerA', m, [m.h.wren, m.h.ash]);
      await notAllowed(ctx, 'outsider', m, [m.h.wren]);
      expect(await go(ctx, 'gm', m, [m.h.wren, m.h.ash], HEALER), `both, by the GM (${ctx.side})`).toHaveLength(2);
      expect(await seen(ctx, 'gm', m), ctx.side).toEqual({ wren: HEALER.name, ash: HEALER.name });
      expect(await go(ctx, 'playerB', m, [m.h.ash], null), `back to the town (${ctx.side})`).toHaveLength(1);
      expect(await seen(ctx, 'gm', m), ctx.side).toEqual({ wren: HEALER.name, ash: null });
      const live = (await rowsOf(ctx, m)).filter((r) => r.left_by === null && !r.undone);
      expect(live.map((r) => r.actor_id).sort(), `one live row each (${ctx.side})`).toEqual([m.h.wren.id, m.h.ash.id].sort());
      expect(await ctx.stored('campaign_clocks', { campaign_id: m.h.campaign.id }), `the clock (${ctx.side})`).toEqual(clock);
    },
  },
  {
    says: "the GM's move to a place that is not named to a player names it to that player alone, and it stays named when they leave; one that is no place of the town is refused, and a common shop is no place to go",
    mirrors: mirrors('private.town_names_to, public.move_in_town'),
    async run(ctx) {
      const m = await inTown(ctx);
      await go(ctx, 'gm', m, [m.h.wren], CHAPEL);
      expect(await seen(ctx, 'playerA', m), `the player who was put there (${ctx.side})`).toEqual({ wren: CHAPEL.name, ash: null });
      expect(await seen(ctx, 'gm', m, 'playerA'), `the GM as them (${ctx.side})`).toEqual({ wren: CHAPEL.name, ash: null });
      expect(await seen(ctx, 'playerB', m), `the other (${ctx.side})`).toEqual({ wren: null, ash: null });
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect(await go(ctx, 'playerA', m, [m.h.wren], CHAPEL), `they know the way back (${ctx.side})`).toHaveLength(1);
      await expect(go(ctx, 'playerB', m, [m.h.ash], CHAPEL), `the other does not (${ctx.side})`).rejects.toThrow("You don't know that place.");
      // Player A named it by going there; the eye of the place is as shut as before.
      expect((await lists(ctx, 'playerB', m)).places, ctx.side).toEqual([]);

      for (const wrong of ['place:no-such-house', 'place:gate', TRADER.key, 'lodging:loft']) {
        await expect(go(ctx, 'gm', m, [m.h.wren], wrong), `${wrong} (${ctx.side})`).rejects.toThrow("That place isn't in this town.");
      }
    },
  },
  {
    says: "a place with its eye shut is named to a player while their own character stands there, and no more after an expedition took the character along and came back; one that the GM's move named stays named",
    mirrors: { ...mirrors(''), rule: 'private.town_names_to in supabase/migrations/20270102001590_town_2245_names_after_a_trip.sql' },
    async run(ctx) {
      const m = await inTown(ctx);
      /** Which of the two shut places this player's page names. */
      const knows = async (who: Who) => leaksIn(await ctx.read(who, async (db) => JSON.stringify((await db.rpc('scene_for_players', { campaign: m.h.campaign.id })).data)), [SMITHY.name, CHAPEL.name]);
      await go(ctx, 'gm', m, [m.h.ash], CHAPEL);
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'playerA', m, [m.h.wren], SMITHY);
      await eye(ctx, m, SMITHY, false);
      expect(await seen(ctx, 'playerA', m), `where the character stands (${ctx.side})`).toEqual({ wren: SMITHY.name, ash: null });
      expect([await knows('playerA'), await knows('playerB')], `before the expedition (${ctx.side})`).toEqual([[SMITHY.name], [CHAPEL.name]]);
      await leaveWith(ctx, m, [m.h.wren, m.h.ash], m.market);
      await endTrip(ctx, m);
      expect([await knows('playerA'), await knows('playerB')], `after the return (${ctx.side})`).toEqual([[], [CHAPEL.name]]);
      await expect(go(ctx, 'playerA', m, [m.h.wren], SMITHY), `no way back by its key (${ctx.side})`).rejects.toThrow("You don't know that place.");
      expect(await go(ctx, 'playerB', m, [m.h.ash], CHAPEL), `the one that the GM named (${ctx.side})`).toHaveLength(1);

      // A road that the map's key alone names, the same: in every read of the town, its spot on the map with them.
      const ROAD = 'The Old Weir';
      const road = async () => leaksIn((await ctx.read('playerA', async (db) => JSON.stringify((await db.rpc('scene_for_players', { campaign: m.h.campaign.id })).data))) + (await everyTownRead(ctx, 'playerA', m)), [ROAD]);
      await keyEye(ctx, m, true);
      await go(ctx, 'playerA', m, [m.h.wren], `key:${NUMBERS.weir}:${ROAD.toLowerCase()}`);
      await keyEye(ctx, m, false);
      expect(await road(), `on the road (${ctx.side})`).toEqual([ROAD]);
      await leaveWith(ctx, m, [m.h.wren, m.h.ash], m.market);
      await endTrip(ctx, m);
      expect(await road(), `the road, after the return (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a place with its eye shut, where a player's character stands, is named to that player no more once the character is no longer in play; the one that the GM's move named stays named",
    mirrors: { ...mirrors(''), rule: 'private.town_names_to in supabase/migrations/20270102001620_town_last_repairs.sql' },
    async run(ctx) {
      for (const status of ['dead', 'retired'] as const) {
        const m = await inTown(ctx);
        const knows = async (who: Who) => leaksIn(await everyTownRead(ctx, who, m), [SMITHY.name, CHAPEL.name]);
        await go(ctx, 'gm', m, [m.h.ash], CHAPEL);
        await eye(ctx, m, SMITHY, true);
        await go(ctx, 'playerA', m, [m.h.wren], SMITHY);
        await eye(ctx, m, SMITHY, false);
        // Each has another character in play, or the player would read no town at all.
        for (const owner of ['playerA', 'playerB'] as const) await ctx.build.character(m.h.campaign, { owner, name: 'Rook' });
        expect([await knows('playerA'), await knows('playerB')], `in play (${ctx.side})`).toEqual([[SMITHY.name], [CHAPEL.name]]);
        for (const c of [m.h.wren, m.h.ash]) await ctx.read('gm', async (db) => expect((await db.from('actors').update({ status }).eq('id', c.id).select('id')).error).toBeNull());
        expect([await knows('playerA'), await knows('playerB')], `${status} (${ctx.side})`).toEqual([[], [CHAPEL.name]]);
      }
    },
  },
  {
    says: "a common shop of the setting is named to every player, and is no place a character can be at",
    mirrors: mirrors('public.move_in_town'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { services: SERVICES });
      // Read while the party is still on its way: the names of a town are the group's (#2247 brings them to a character's own).
      expect((await namesFor(ctx, 'playerA', m)).get(1)?.map((n) => n.key), ctx.side).toContain(TRADER.key);
      await endTrip(ctx, m);
      await expect(go(ctx, 'playerA', m, [m.h.wren], TRADER), ctx.side).rejects.toThrow("You don't know that place.");
    },
  },
  {
    says: "Undo puts the character back where they were: the player their own move, the GM any; the newest first; and the line of a move is read by the GM and the character's own player alone",
    mirrors: mirrors('private.character_settlement_rules, private.log_audience_character_settlements, public.undoable_makings: town.moveTo'),
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      for (const place of [SMITHY, HEALER]) await eye(ctx, m, place, true);
      const [first] = await go(ctx, 'playerA', m, [m.h.wren], SMITHY);
      const [second] = await go(ctx, 'playerA', m, [m.h.wren], HEALER);
      await expect(undoMove(ctx, 'playerA', m, first!), `the older one first (${ctx.side})`).rejects.toThrow("That's changed since. Undo the later change first.");
      await expect(undoMove(ctx, 'playerB', m, second!), `another player (${ctx.side})`).rejects.toThrow();
      await undoMove(ctx, 'playerA', m, second!);
      expect(await seen(ctx, 'playerB', m), `back at the first (${ctx.side})`).toEqual({ wren: SMITHY.name, ash: null });
      await undoMove(ctx, 'gm', m, first!);
      expect(await seen(ctx, 'playerB', m), `back in the town, by the GM (${ctx.side})`).toEqual({ wren: null, ash: null });
      expect((await rowsOf(ctx, m)).map((r) => r.undone), `both rows are kept (${ctx.side})`).toEqual([true, true]);

      const [both] = await go(ctx, 'gm', m, [m.h.wren, m.h.ash], SMITHY);
      const said = (who: Who) =>
        ctx.read(who, async (db, user) => {
          const log = await loadLog(db, campaignId, { verbose: true });
          const names = await loadLogNames(db, campaignId, user.id);
          return groupEntries(log!.events).filter((e) => e.main.type === 'town.moveTo').map((e) => describeEntry(e, names, registry));
        });
      expect((await said('gm'))[0], ctx.side).toBe(`You moved ${m.h.ash.name} and ${m.h.wren.name} to another place in ${TOWN}.`);
      expect(await said('playerB'), `their own character's line alone (${ctx.side})`).toEqual([expect.stringMatching(new RegExp(`moved ${m.h.ash.name} to another place in the town\\.$`))]);
      expect((await said('playerA')).join(), `Player A's lines (${ctx.side})`).not.toContain(m.h.ash.name);
      await undoMove(ctx, 'gm', m, both!);
      expect(await seen(ctx, 'gm', m), `one Undo for both (${ctx.side})`).toEqual({ wren: null, ash: null });
    },
  },
];
