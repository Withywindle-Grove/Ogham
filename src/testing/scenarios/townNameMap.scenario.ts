// The name of the place where a player's character stands in a town, and the town's map, after the expedition ended there
// (#2248; docs/specs/town.md, TWN3 and "What each player may read", L1 to L4). The leaks come first. The world: inTown.ts,
// over stiltMarket.ts. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { shareMap } from '../../modules/expedition/placeMap.ts';
import { editPlace, toPlace } from '../../modules/expedition/placePlay.ts';
import { playersTownOf } from '../../modules/expedition/townForPlayers.ts';
import { arrive, moveOn } from './heron.ts';
import { endTrip, everyTownRead, go, leaveWithout } from './inTown.ts';
import type { CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { CELLAR, HEALER, inMarket, inTheMarket, type Market, NUMBERS, TOWN, wordsOf } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2248 (…_town_2248_name_and_map.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const LAMPS = 'Lamps hang from every stilt.';
const TEXT: Row[] = [{ id: 'lamps', p: LAMPS }];

const partsOf = (ctx: ScenarioContext, who: Who, m: Market, read: 'scene_for_players' | 'scene_now_for_players', asPlayer?: Who): Promise<Row> =>
  ctx.read(who, async (db) => ((await db.rpc(read, { campaign: m.h.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) })).data as { parts?: Row } | null)?.parts ?? {});
/** The name of the place where a character of this reader stands; undefined: they have no line for it. */
const nameAt = async (ctx: ScenarioContext, who: Who, m: Market, actor: CharacterHandle, asPlayer?: Who) => playersTownOf((await partsOf(ctx, who, m, 'scene_for_players', asPlayer)).town, null).here.get(actor.id)?.name;
const maps = (ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who): Promise<Row[]> =>
  ctx.read(who, async (db) => ((await db.rpc('map_for_players', { campaign: m.h.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) })).data ?? []) as Row[]);
/** The GM gives a place a name for players, or takes it off ('' ). */
const rename = async (ctx: ScenarioContext, m: Market, place: PlaceHandle, playersName: string) =>
  ctx.as('gm', editPlace, { campaignId: m.h.campaign.id, place: toPlace((await ctx.stored('places', { id: place.id }))[0]!, null), playersName });
/** A character goes to the healer's and back to the town's page: who stays in a town is told by their own move there. */
const backAndForth = async (ctx: ScenarioContext, m: Market, who: CharacterHandle) => {
  await go(ctx, 'gm', m, [who], HEALER);
  await go(ctx, 'gm', m, [who], null);
};
const lamps = (m: Market) => ({ campaignId: m.h.campaign.id, placeId: m.market.id, group: 1, rowId: 'lamps' });
/** A map file on the town, with its eye open or shut. */
const mapped = async (ctx: ScenarioContext, visibility: 'all' | 'gm') => {
  let assetId = '';
  const m = await inTheMarket(ctx, { text: TEXT });
  assetId = (await ctx.build.file(m.h.campaign, { visibility, kind: 'map', name: 'The stilts, drawn' })).id;
  // The town's row takes the map as the GM's own command ties it.
  await ctx.read('gm', async (db) => {
    const { error } = await db.from('places').update({ map_asset_id: assetId }).eq('id', m.market.id).select('id');
    if (error) throw new Error(error.message);
  });
  return { m, assetId };
};

export const scenarios: Scenario[] = [
  {
    says: "with nothing open in the town, a player reads the name for players of the place where their own character stands, and never the GM's own name, an id or a word of it; a player elsewhere and an outsider read no name",
    mirrors: mirrors('private.scene_part_town'),
    async run(ctx) {
      const SECRET = "The Eel Thief's Rest";
      const locations = inMarket().map((l) => (l.id === 'leech-house' ? { ...l, name: SECRET } : l));
      const m = await inTheMarket(ctx, { text: TEXT, locations, row: { name: "The smugglers' market", players_name: TOWN } });
      const house = await m.h.place('leech-house', { name: SECRET, players_name: HEALER.name });
      await endTrip(ctx, m);
      expect(await nameAt(ctx, 'playerA', m, m.h.wren), `the town's, by its name for players (${ctx.side})`).toBe(TOWN);
      expect((await partsOf(ctx, 'playerA', m, 'scene_now_for_players')).town, `the small read has it too (${ctx.side})`).toMatchObject({ here: [{ place_id: null, place_name: TOWN, rules: [] }] });

      await go(ctx, 'gm', m, [m.h.wren], HEALER);
      expect(await nameAt(ctx, 'playerA', m, m.h.wren), `the place's (${ctx.side})`).toBe(HEALER.name);
      expect(await nameAt(ctx, 'gm', m, m.h.wren, 'playerA'), `the GM who reads as that player (${ctx.side})`).toBe(HEALER.name);
      const a = await everyTownRead(ctx, 'playerA', m);
      expect(leaksIn(a, [SECRET, 'Eel Thief', 'smugglers', LAMPS]), `the GM's own names (${ctx.side})`).toEqual([]);
      // The raw visits and moves are the readers' own rows; the town's part has no id for a place with nothing open.
      expect(leaksIn(readText((await partsOf(ctx, 'playerA', m, 'scene_for_players')).town), [house.id, 'leech-house', NUMBERS.healer, SECRET]), `its id (${ctx.side})`).toEqual([]);

      expect(await nameAt(ctx, 'playerB', m, m.h.ash), `the other player, in the town (${ctx.side})`).toBe(TOWN);
      expect(await nameAt(ctx, 'playerB', m, m.h.wren), `whose character it is not (${ctx.side})`).toBeUndefined();
      expect(leaksIn(await everyTownRead(ctx, 'playerB', m), [...wordsOf(HEALER, NUMBERS.healer), SECRET, house.id]), `nothing of the place (${ctx.side})`).toEqual([]);
      expect((await partsOf(ctx, 'outsider', m, 'scene_for_players')).town, `an outsider (${ctx.side})`).toBeUndefined();
    },
  },
  {
    says: "a town with no name for players on the GM's row is told by the one its pack has; one whose name the pack keeps for the GM is told by none",
    mirrors: mirrors('private.scene_part_town'),
    async run(ctx) {
      const OWN = "The smugglers' market";
      const named = await inTheMarket(ctx, { row: { name: OWN }, entry: { name: OWN, playerView: { name: 'Lamps on the water' } } });
      await endTrip(ctx, named);
      expect(await nameAt(ctx, 'playerA', named, named.h.wren), `the pack's name for players (${ctx.side})`).toBe('Lamps on the water');
      expect(leaksIn(readText((await partsOf(ctx, 'playerA', named, 'scene_for_players')).town), [OWN]), `not the GM's (${ctx.side})`).toEqual([]);

      const kept = await inTheMarket(ctx, { row: { name: OWN }, entry: { name: OWN, gmOnly: ['name'] } });
      await endTrip(ctx, kept);
      expect((await partsOf(ctx, 'playerA', kept, 'scene_now_for_players')).town, `the line has no name (${ctx.side})`).toMatchObject({ here: [{ place_id: null, place_name: null }] });
      expect(leaksIn(readText((await partsOf(ctx, 'playerA', kept, 'scene_for_players')).town), [OWN]), `nor anywhere in the town's part (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a new name for players reaches the page at the next small read, and so does the end of one; the name goes when the character is in no town',
    mirrors: mirrors('private.scene_part_town'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT });
      const small = async (): Promise<unknown> => ((await partsOf(ctx, 'playerA', m, 'scene_now_for_players')).town as { here: Row[] }).here[0]?.place_name;
      const tick = () => ctx.read('playerA', async (db) => Number(((await db.rpc('scene_now_for_players', { campaign: m.h.campaign.id })).data as Row).tick));
      expect(await small(), `on the expedition the town's part has no line (${ctx.side})`).toBeUndefined();
      await endTrip(ctx, m);
      expect(await small(), ctx.side).toBe(TOWN);
      const before = await tick();
      await rename(ctx, m, m.market, 'The Long Quay');
      expect(await small(), `named for players (${ctx.side})`).toBe('The Long Quay');
      expect(await tick(), `so that the page asks (${ctx.side})`).toBeGreaterThan(before);
      await rename(ctx, m, m.market, '');
      expect(await small(), `the name taken off (${ctx.side})`).toBe(TOWN);

      await backAndForth(ctx, m, m.h.ash);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect(await small(), `gone from the town (${ctx.side})`).toBeUndefined();
      expect(await nameAt(ctx, 'playerB', m, m.h.ash), `the one who stays keeps it (${ctx.side})`).toBe(TOWN);
    },
  },
  {
    says: 'after the expedition ended in a town its players read the shared map of the town, and nothing with it but the title they are told; never one the GM has not shared, nor before anything of the town is shown (L4)',
    mirrors: mirrors('public.map_for_players'),
    async run(ctx) {
      const { m, assetId } = await mapped(ctx, 'all');
      await endTrip(ctx, m);
      expect(await maps(ctx, 'playerA', m), `nothing of the town is shown (${ctx.side})`).toEqual([]);
      await ctx.as('gm', showBookRow, lamps(m));
      const sent = await maps(ctx, 'playerA', m);
      expect(sent, `the map (${ctx.side})`).toEqual([{ group_number: 1, asset_id: assetId, title: 'The stilts, drawn', town: null }]);
      expect((await partsOf(ctx, 'playerA', m, 'scene_now_for_players')).map_for_players, `in the small read (${ctx.side})`).toEqual(sent);
      expect(await maps(ctx, 'gm', m, 'playerA'), `the GM as that player (${ctx.side})`).toEqual(sent);
      expect(await maps(ctx, 'outsider', m), `an outsider (${ctx.side})`).toEqual([]);
      expect(await maps(ctx, 'playerB', m, 'playerA'), `one player as another (${ctx.side})`).toEqual([]);
      // The key's names, the places and the hidden shop stay behind: neither the read nor the picture's row says them.
      expect(leaksIn(await everyTownRead(ctx, 'playerA', m), [...wordsOf(CELLAR, NUMBERS.cellar), ...wordsOf(HEALER, NUMBERS.healer), 'The Old Weir', NUMBERS.weir]), `nothing of the key (${ctx.side})`).toEqual([]);

      await ctx.as('gm', hideBookRow, lamps(m));
      expect(await maps(ctx, 'playerA', m), `the row hidden again (${ctx.side})`).toEqual([]);
      await ctx.as('gm', showBookRow, lamps(m));
      await ctx.as('gm', shareMap, { campaignId: m.h.campaign.id, assetId, shown: false });
      expect(await maps(ctx, 'playerA', m), `its eye shut (${ctx.side})`).toEqual([]);

      const shut = await mapped(ctx, 'gm');
      await ctx.as('gm', showBookRow, lamps(shut.m));
      await endTrip(ctx, shut.m);
      expect(await maps(ctx, 'playerA', shut.m), `a map never shared (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everyTownRead(ctx, 'playerA', shut.m), [shut.assetId, 'The stilts, drawn']), `no file and no title of it (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a map ends with an expedition that ended in no town; when the next expedition starts the town's map goes from those who left and stays with the one who stays behind, who reads no map of the party's",
    mirrors: mirrors('public.map_for_players'),
    async run(ctx) {
      const { m } = await mapped(ctx, 'all');
      const hutMap = (await ctx.build.file(m.h.campaign, { visibility: 'all', kind: 'map', name: 'The hut, drawn' })).id;
      await ctx.read('gm', async (db) => {
        const { error } = await db.from('places').update({ map_asset_id: hutMap }).eq('id', m.hut.id).select('id');
        if (error) throw new Error(error.message);
      });
      await ctx.as('gm', showBookRow, lamps(m));
      await endTrip(ctx, m);
      expect((await maps(ctx, 'playerB', m)).map((r) => r.title), ctx.side).toEqual(['The stilts, drawn']);
      await backAndForth(ctx, m, m.h.ash);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect(await maps(ctx, 'playerA', m), `nothing of the hut is shown (${ctx.side})`).toEqual([]);
      await ctx.as('gm', showBookRow, { ...lamps(m), placeId: m.hut.id, rowId: 'nets' });
      expect((await maps(ctx, 'playerA', m)).map((r) => r.title), `on the road, the place they are at (${ctx.side})`).toEqual(['The hut, drawn']);
      expect((await maps(ctx, 'playerB', m)).map((r) => [r.title, r.town]), `the one who stays (${ctx.side})`).toEqual([['The stilts, drawn', m.market.id]]);

      const wild = await mapped(ctx, 'all');
      await ctx.as('gm', showBookRow, lamps(wild.m));
      await arrive(ctx, wild.m.hut);
      await endTrip(ctx, wild.m);
      expect(await maps(ctx, 'playerA', wild.m), `ended at a hut (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: the leak, in both directions, and the end of it: what the party's trip shows gives the one who stays no map,
    // the town's map tells those on the road nothing, and the row goes once the trip ends in the town.
    says: "one who stays reads the town's map only once the town is shown, to the group before it left or to everyone in the town since; nothing of a place the party came to is in it, and after the trip ends there they read the group's map again",
    mirrors: { rule: 'public.map_for_players, private.place_shown_before in the migration of #2751 (…_town_2751_stayers_map_and_eyes.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const { m, assetId } = await mapped(ctx, 'all');
      const ROAD = 'The hut, drawn';
      const hutMap = (await ctx.build.file(m.h.campaign, { visibility: 'gm', kind: 'map', name: ROAD })).id;
      await ctx.read('gm', async (db) => {
        const { error } = await db.from('places').update({ map_asset_id: hutMap }).eq('id', m.hut.id).select('id');
        if (error) throw new Error(error.message);
      });
      await endTrip(ctx, m);
      await backAndForth(ctx, m, m.h.ash);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await ctx.as('gm', showBookRow, { ...lamps(m), placeId: m.hut.id, rowId: 'nets' });
      expect(await maps(ctx, 'playerB', m), `nothing of the town is shown (${ctx.side})`).toEqual([]);

      await ctx.as('gm', showBookRow, lamps(m));
      const own = [{ group_number: 1, asset_id: assetId, title: 'The stilts, drawn', town: m.market.id }];
      expect(await maps(ctx, 'playerB', m), `shown to everyone in the town (${ctx.side})`).toEqual(own);
      expect(await maps(ctx, 'gm', m, 'playerB'), `the GM as them (${ctx.side})`).toEqual(own);
      expect(await maps(ctx, 'playerA', m), `those on the road (${ctx.side})`).toEqual([]);
      expect(await maps(ctx, 'playerA', m, 'playerB'), `one of them as the one who stays (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everyTownRead(ctx, 'playerB', m), [ROAD, hutMap]), `nothing of the road (${ctx.side})`).toEqual([]);

      await moveOn(ctx, m.h, m.market, 1);
      await endTrip(ctx, m);
      expect((await maps(ctx, 'playerB', m)).map((r) => [r.title, r.town]), `together again (${ctx.side})`).toEqual([['The stilts, drawn', null]]);
    },
  },
];
