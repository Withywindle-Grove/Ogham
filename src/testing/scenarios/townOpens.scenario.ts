// The first place in a town that the GM shows opens the town to the group, and nothing more of it (#2098; review finding
// 2, ruled B): its name and its open places reach the players, its own words stay closed until the GM shows them. The
// world: heron.ts, with a town of the same pack by the hut. Every name is invented.
import { expect } from 'vitest';
import { addPiece, loadGroupPlaces, showPiece, type Place } from '../../modules/expedition/placePlay.ts';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { showTownPiece } from '../../modules/expedition/townParts.ts';
import { showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { apart, arrive, atTheHeron, type Heron, heron, moveOn } from './heron.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2098 (…_scene_2098_town_opens.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const TOWN = 'Stilt Market';
const WORDS = 'Stalls stand on stilts over the mud.';
const INN: TownPlaceRef = { key: 'lodging:the eel and oar', name: 'The Eel and Oar', group: 'lodging' };
const SMITHY: TownPlaceRef = { key: 'shop:reed smithy', name: 'Reed Smithy', group: 'shop' };
const CHAPEL: TownPlaceRef = { key: 'place:chapel', name: 'The Lantern Chapel', group: 'other' };
const CANDLES = 'Candles burn in green glass.';
const CRYPT = 'A stair goes down behind the altar.';
/** A rule of the town: open to players while the GM leaves it so, at a place shown to them (#1742). */
const RULE = { id: 'market-noise', name: 'Market noise', text: 'Nobody hears a whisper here.' };
const ROUTE = { id: 'causeway', from: 'market', to: 'hut', type: 'path', travel: [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }] };

interface Market {
  h: Heron;
  market: PlaceHandle;
  hut: PlaceHandle;
  /** A tap on a place in town, as the GM's screen sends it for the group there: whether it opened the town. */
  eye(entry: TownPlaceRef, shown: boolean, group?: number): Promise<boolean>;
}

/** The party at the hut, and the market with its two places closed; `words`: the town's description, closed too. */
async function byTheMarket(ctx: ScenarioContext, words = true): Promise<Market & { piece: string | null }> {
  const h = await atTheHeron(ctx, [...heron(), { id: 'market', name: TOWN, type: 'location', rules: [RULE] }, { id: 'chapel', name: CHAPEL.name, type: 'location', parentId: 'market' }], { routes: [ROUTE] });
  const market = await h.place('market', { safety: 'safe' });
  const hut = await h.place('hut');
  await arrive(ctx, hut);
  const piece = words ? await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: market.id, kind: 'description', text: WORDS }) : null;
  const eye = async (entry: TownPlaceRef, shown: boolean, group = 1) => {
    const visit = await here(ctx, h, group);
    return (await ctx.as('gm', showTownPlace, { campaignId: h.campaign.id, place: visit.place as Place, entry, shown, visitId: shown ? visit.id : null })).townOpened;
  };
  return { h, market, hut, eye, piece };
}

/** The group's visit where it is now, as the GM's screen reads it. */
async function here(ctx: ScenarioContext, h: Heron, group = 1) {
  const visit = await ctx.read('gm', async (db) => {
    const { data } = await db.from('expeditions').select('id').eq('campaign_id', h.campaign.id).is('ended_at', null).maybeSingle();
    return (await loadGroupPlaces(db, h.campaign.id, String(data!.id)))?.get(group);
  });
  if (!visit) throw new Error(`No place for group ${group} (${ctx.side})`);
  return visit;
}

const READS = ['scene_town', 'scene_town_here', 'scene_town_pieces', 'scene_pieces', 'known_places_campaign', 'visited_place_names', 'campaign_ways_on', 'party_moves', 'place_rules_for_players'] as const;
/** What a player reads of the town by every read that may name it, and the whole Scene and log. */
async function reads(ctx: ScenarioContext, who: 'playerA' | 'playerB', h: Heron) {
  return ctx.read(who, async (db) => {
    const found: Record<string, Row[]> = {};
    for (const name of READS) {
      const { data, error } = await db.rpc(name as 'scene_town', { campaign: h.campaign.id });
      if (error) throw new Error(`${name} (${ctx.side}): ${error.message}`);
      found[name] = (data ?? []) as Row[];
    }
    const scene = (await db.rpc('scene_for_players', { campaign: h.campaign.id })).data;
    const log = (await db.from('events').select('*').eq('campaign_id', h.campaign.id)).data;
    return { ...(found as Record<(typeof READS)[number], Row[]>), all: readText([found, scene, log]) };
  });
}
const stalls = (read: { scene_town: Row[] }) => read.scene_town.map((r) => r.name);
const waysOn = (read: { campaign_ways_on: Row[] }) => read.campaign_ways_on.map((r) => r.route_id !== null);
const rules = (read: { place_rules_for_players: Row[] }) => read.place_rules_for_players.map((r) => r.name);
/** When the town was opened on a visit by its first place: null, not on that visit. */
const mark = async (ctx: ScenarioContext, visit: string) => (await ctx.stored('group_places', { id: visit }))[0]?.town_shown_at ?? null;

export const scenarios: Scenario[] = [
  {
    says: "the first place shown in a town opens the town: players read its name, that place, the ways on and its open rules, as at any place shown to them, and not its description, there and after they go on, until the GM shows that",
    mirrors: mirrors('public.show_town_place, private.visit_shown, public.campaign_ways_on'),
    async run(ctx) {
      const { h, market, hut, eye, piece } = await byTheMarket(ctx);
      const came = await moveOn(ctx, h, market, 1);
      const before = await reads(ctx, 'playerA', h);
      expect([before.scene_town, before.scene_town_here, before.campaign_ways_on], `the town closed (${ctx.side})`).toEqual([[], [], []]);

      expect(await eye(INN, true), `the first place opens it (${ctx.side})`).toBe(true);
      const there = await reads(ctx, 'playerA', h);
      expect(stalls(there), `its open place (${ctx.side})`).toEqual([INN.name]);
      expect(there.scene_town_here.map((r) => r.group_number), `in a town (${ctx.side})`).toEqual([1]);
      expect([waysOn(there), rules(there)], `the way on and the open rule (${ctx.side})`).toEqual([[true], [RULE.name]]);
      expect(leaksIn(there.all, [WORDS, SMITHY.name]), `the town's words and its closed place (${ctx.side})`).toEqual([]);
      expect(await ctx.stored('piece_shows', { group_place_id: came.id }), `no piece marked as shown (${ctx.side})`).toEqual([]);

      // A second place writes nothing of the town.
      expect(await eye(SMITHY, true), `a second place (${ctx.side})`).toBe(false);
      expect(stalls(await reads(ctx, 'playerA', h)).sort(), `both places (${ctx.side})`).toEqual([SMITHY.name, INN.name].sort());

      await moveOn(ctx, h, hut, 1);
      const away = await reads(ctx, 'playerA', h);
      expect(leaksIn(away.all, [WORDS]), `gone on (${ctx.side})`).toEqual([]);
      expect(away.known_places_campaign, `What we know (${ctx.side})`).toEqual([]);

      // Back: still open, so a tap writes nothing of the town here either.
      const back = await moveOn(ctx, h, market, 1);
      expect(stalls(await reads(ctx, 'playerA', h)).sort(), `back in town (${ctx.side})`).toEqual([SMITHY.name, INN.name].sort());
      await eye(INN, false);
      expect(await eye(INN, true), `shown again on the return (${ctx.side})`).toBe(false);
      expect(await mark(ctx, back.id), `nothing marked (${ctx.side})`).toBeNull();

      // The GM shows the words: they are read once the group is somewhere else (an old piece has no eye here, #2019).
      await ctx.as('gm', showPiece, { campaignId: h.campaign.id, row: { id: back.id }, piece: { id: piece! } });
      await moveOn(ctx, h, hut, 1);
      expect((await reads(ctx, 'playerA', h)).known_places_campaign.map((r) => r.body), `the words shown by the GM (${ctx.side})`).toEqual([WORDS]);
    },
  },
  {
    says: 'a town with no description opens with its first place, and Undo of that tap closes the place and the town in one step',
    mirrors: mirrors('public.show_town_place, private.visit_shown'),
    async run(ctx) {
      const { h, market, eye } = await byTheMarket(ctx, false);
      const came = await moveOn(ctx, h, market, 1);
      expect(await eye(INN, true), ctx.side).toBe(true);
      expect(stalls(await reads(ctx, 'playerA', h)), `open (${ctx.side})`).toEqual([INN.name]);

      const line = await newestLine(ctx, { campaignId: h.campaign.id, table: 'places', id: market.id }, 'town.showPlace');
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: line });
      expect(await mark(ctx, came.id), `the town closed (${ctx.side})`).toBeNull();
      const after = await reads(ctx, 'playerA', h);
      expect([after.scene_town, after.scene_town_here, after.campaign_ways_on], `after Undo (${ctx.side})`).toEqual([[], [], []]);
      // The next first place opens it again.
      expect(await eye(SMITHY, true), `opened again (${ctx.side})`).toBe(true);
      expect(stalls(await reads(ctx, 'playerA', h)), `the other place alone (${ctx.side})`).toEqual([SMITHY.name]);
    },
  },
  {
    says: 'a part of a place in town is read once the town opened with that place, and no other part and no words of the town',
    mirrors: mirrors('public.show_town_place'),
    async run(ctx) {
      const { h, market, eye } = await byTheMarket(ctx);
      const chapel = await h.place('chapel');
      const add = (text: string) => ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: chapel.id, kind: 'description', text });
      const [candles] = [await add(CANDLES), await add(CRYPT)];
      const came = await moveOn(ctx, h, market, 1);
      expect(await eye(CHAPEL, true), ctx.side).toBe(true);
      await ctx.as('gm', showTownPiece, { campaignId: h.campaign.id, visitId: came.id, pieceId: candles });
      const there = await reads(ctx, 'playerA', h);
      expect(there.scene_town_pieces.map((r) => r.body), `the part (${ctx.side})`).toEqual([CANDLES]);
      expect(leaksIn(there.all, [CRYPT, WORDS]), `nothing else (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'Undo of the arrival works after a tap opened the town there, and closes it; the taps can be undone after it',
    mirrors: mirrors('private.undo_check_made, private.group_place_rules'),
    async run(ctx) {
      const { h, market, eye } = await byTheMarket(ctx);
      const came = await moveOn(ctx, h, market, 1);
      await eye(INN, true);
      await eye(SMITHY, true);
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'group_places', id: came.id }, 'place.set') });
      const after = await reads(ctx, 'playerA', h);
      expect([after.scene_town, after.scene_town_here, after.campaign_ways_on, after.place_rules_for_players], `not there any more (${ctx.side})`).toEqual([[], [], [], []]);
      // Then Undo of the taps, the newest first: both places close.
      const taps = (await ctx.stored('events', { campaign_id: h.campaign.id, target_table: 'places', target_id: market.id, type: 'town.showPlace' })).sort((a, b) => Number(b.seq) - Number(a.seq));
      for (const line of taps) await ctx.undo('gm', { campaignId: h.campaign.id, eventId: String(line.id) });
      const [town] = await ctx.stored('places', { id: market.id });
      expect(Object.values((town!.town ?? {}) as Record<string, { shown: boolean }>).filter((p) => p.shown), `both closed (${ctx.side})`).toEqual([]);
      // They come again: closed, for the visit it was opened on is undone.
      await moveOn(ctx, h, market, 1);
      expect((await reads(ctx, 'playerA', h)).scene_town, `there again (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a town opened to one group stays closed to a group that was there before; only the GM opens a town, only where the group is, and only a town',
    mirrors: mirrors('public.show_town_place, private.town_open'),
    async run(ctx) {
      const { h, market, hut, eye } = await byTheMarket(ctx);
      const two = await apart(ctx, h);
      const came = await moveOn(ctx, h, market, 1);
      await moveOn(ctx, h, market, two);
      await eye(INN, true);
      const early = await reads(ctx, 'playerB', h);
      expect([early.scene_town, early.scene_town_here], `the other group (${ctx.side})`).toEqual([[], []]);
      expect(leaksIn(early.all, [INN.name, WORDS]), `nothing of the town (${ctx.side})`).toEqual([]);

      /** The write of a tap that closes every place in town, on a visit: the error's words, or null. */
      const tap = async (who: 'gm' | 'playerB', visit: string, place: PlaceHandle, behind = 0) => {
        const [now] = await ctx.stored('places', { id: place.id });
        return ctx.read(who, async (db) => (await db.rpc('show_town_place', { visit, list: {}, seen_version: Number(now!.version) - behind })).error?.message ?? null);
      };
      const theirs = await here(ctx, h, two);
      expect(await tap('playerB', theirs.id, market), `a player (${ctx.side})`).toBe("You don't have permission to do that.");
      expect(await tap('gm', theirs.id, market, 1), `a page read before a change (${ctx.side})`).toBe("That's changed since. Here's the latest.");
      expect(await mark(ctx, theirs.id), `still closed (${ctx.side})`).toBeNull();
      // They go on and come back: the town was opened when they arrive.
      await moveOn(ctx, h, hut, two);
      expect(await tap('gm', theirs.id, market), `a visit left (${ctx.side})`).toBe('That group has moved on from there.');
      expect(await tap('gm', (await here(ctx, h, two)).id, hut), `not a town (${ctx.side})`).toBe("That place isn't a town.");
      await moveOn(ctx, h, market, two);
      // The refused taps wrote nothing: the inn is still open.
      const late = await reads(ctx, 'playerB', h);
      expect([stalls(late), waysOn(late), rules(late)], `on their return (${ctx.side})`).toEqual([[INN.name], [true], [RULE.name]]);
      expect(leaksIn(late.all, [WORDS]), `the town's words (${ctx.side})`).toEqual([]);
      expect(await tap('gm', came.id, market), `open already (${ctx.side})`).toBeNull();
    },
  },
];
