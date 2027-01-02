// Where the places that a player can name stand on the town's map (#2250; docs/specs/town.md, TWN2, L3 and L4): a tap there
// picks the place for Move on. The leaks come first. The world: inTown.ts, over stiltMarket.ts, with a spot on the map for
// each place of the pack. Every name is invented.
import { expect } from 'vitest';
import { assetPath, FILES_BUCKET } from '../../core/files.ts';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { addPlaceMap, setPlaceMap, shareMap } from '../../modules/expedition/placeMap.ts';
import { loadTownSpots } from '../../modules/expedition/townSpots.ts';
import { endTrip, everyTownRead, go, leaveWithout, whereabouts } from './inTown.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { CELLAR, CHAPEL, DEN, eye, HEALER, inTheMarket, keyEye, LOFT, MAP, type Market, NUMBERS, SMITHY, wordsOf } from './stiltMarket.ts';

const mirrors = { rule: "public.town_spots_for_players (#2250's migration)", test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const stayMirrors = { rule: "public.map_for_players, public.town_spots_for_players (#2751's migration)", test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** Each place's spot: no two alike in either number, so that a number in an answer names its place. */
const SPOT: Record<string, [number, number]> = {
  [SMITHY.key]: [11.25, 12.5],
  [HEALER.key]: [21.25, 22.5],
  [CHAPEL.key]: [31.25, 32.5],
  [CELLAR.key]: [41.25, 42.5],
  [DEN.key]: [51.25, 52.5],
  'place:hut': [61.25, 62.5],
};
const pin = (key: string, [x, y]: [number, number]) => ({ locationId: key.slice('place:'.length), x, y });
const PINS: unknown[] = Object.entries(SPOT).map(([key, at]) => pin(key, at));
const numbersOf = (...keys: string[]) => keys.flatMap((key) => SPOT[key]!.map(String));
/** What a player may read of the places that nobody named to them. */
const UNNAMED = [...wordsOf(CELLAR, NUMBERS.cellar), ...wordsOf(DEN, NUMBERS.den), ...numbersOf(CELLAR.key, DEN.key, 'place:hut')];

interface Mapped extends Market {
  assetId: string;
}
/** The party in the market, its map tied and shown, and the town shown to the players; `ended`: the expedition ended there. */
async function withMap(ctx: ScenarioContext, { pins = PINS as unknown, keepsMap = true, ended = true } = {}): Promise<Mapped> {
  const m = await inTheMarket(ctx, { maps: [{ ...MAP, pins } as Row], text: [{ id: 'lamps', p: 'Lamps hang from every stilt.' }] });
  const campaignId = m.h.campaign.id;
  const [row] = await ctx.stored('places', { id: m.market.id });
  const place = { id: m.market.id, name: String(row!.name), version: Number(row!.version) };
  const assetId = await ctx.as('gm', addPlaceMap, { campaignId, place, title: String(MAP.title), image: new Blob(['a map'], { type: 'image/png' }), ...(keepsMap ? { packMap: { packId: m.h.packId, mapId: String(MAP.id) } } : {}) });
  await ctx.as('gm', setPlaceMap, { campaignId, place, assetId });
  await ctx.as('gm', shareMap, { campaignId, assetId, shown: true });
  await ctx.as('gm', showBookRow, { campaignId, placeId: m.market.id, group: 1, rowId: 'lamps' });
  if (ended) await endTrip(ctx, m);
  return { ...m, assetId };
}
const share = (ctx: ScenarioContext, m: Mapped, shown: boolean) => ctx.as('gm', shareMap, { campaignId: m.h.campaign.id, assetId: m.assetId, shown });
/** The spots this person is sent, by the place's key. */
const spots = (ctx: ScenarioContext, who: Who, m: Market, { asPlayer, group = 1, stays = false }: { asPlayer?: Who; group?: number; stays?: boolean } = {}): Promise<Record<string, [number, number]>> =>
  ctx.read(who, async (db) => {
    const read = await loadTownSpots(db, m.h.campaign.id, group, asPlayer ? ctx.who(asPlayer).userId : undefined, stays ? m.market.id : null);
    if (!read) throw new Error(`The spots could not be read (${ctx.side})`);
    return Object.fromEntries(read.map(({ key, x, y }) => [key, [x, y]]));
  });
const only = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, SPOT[key]!]));
/** A new link to the map's picture, as the page asks for one; '' when it is refused. */
const newLink = (ctx: ScenarioContext, who: Who, m: Mapped): Promise<string> =>
  ctx.read(who, async (db) => (await db.storage.from(FILES_BUCKET).createSignedUrls([assetPath(m.h.campaign.id, m.assetId)], 60)).data?.[0]?.signedUrl ?? '');

export const scenarios: Scenario[] = [
  {
    says: "L3: each circle that a player reads stands at a place they can name, else on the town's own page; no spot, name, number or id of an unnamed place is sent, and the map says nothing of it",
    mirrors,
    async run(ctx) {
      const m = await withMap(ctx);
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'gm', m, [m.h.wren], SMITHY);
      await go(ctx, 'gm', m, [m.h.ash], CELLAR);
      const at = await whereabouts(ctx, 'playerA', m);
      expect(at.get(m.h.wren.id)?.at?.key, `their own (${ctx.side})`).toBe(SMITHY.key);
      expect(at.get(m.h.ash.id)?.at, `the other, at a place they cannot name (${ctx.side})`).toBeNull();
      expect(await spots(ctx, 'playerA', m), ctx.side).toEqual(only(SMITHY.key));
      expect(leaksIn(await everyTownRead(ctx, 'playerA', m), UNNAMED), `nothing of the places unnamed (${ctx.side})`).toEqual([]);
      // The player whose character the GM took there can name it, and so has its spot.
      expect(await spots(ctx, 'playerB', m), `the one who stands there (${ctx.side})`).toEqual(only(SMITHY.key, CELLAR.key));
    },
  },
  {
    says: "L4: once the map's eye is shut a player is given no new link to its picture and no spot on it, also with the map open on their device; a link they already hold may work for up to an hour (twn-56), which this test leaves out on purpose",
    mirrors,
    async run(ctx) {
      const m = await withMap(ctx);
      await eye(ctx, m, SMITHY, true);
      expect(await newLink(ctx, 'playerA', m), `while the eye is open (${ctx.side})`).not.toBe('');
      expect(await spots(ctx, 'playerA', m), `while the eye is open (${ctx.side})`).toEqual(only(SMITHY.key));
      await share(ctx, m, false);
      expect(await newLink(ctx, 'playerA', m), `no new link (${ctx.side})`).toBe('');
      expect(await newLink(ctx, 'outsider', m), `an outsider (${ctx.side})`).toBe('');
      expect(await spots(ctx, 'playerA', m), `no spot (${ctx.side})`).toEqual({});
      expect(leaksIn(await everyTownRead(ctx, 'playerA', m), [...numbersOf(...Object.keys(SPOT)), m.assetId]), `nothing of the map (${ctx.side})`).toEqual([]);
      await share(ctx, m, true);
      expect(await spots(ctx, 'playerA', m), `open again (${ctx.side})`).toEqual(only(SMITHY.key));
    },
  },
  {
    says: 'no player reads the spots as another player, the GM reads them as each, and an outsider reads none',
    mirrors,
    async run(ctx) {
      const m = await withMap(ctx);
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'gm', m, [m.h.ash], HEALER);
      expect(await spots(ctx, 'playerB', m), `their own (${ctx.side})`).toEqual(only(SMITHY.key, HEALER.key));
      expect(await spots(ctx, 'playerA', m, { asPlayer: 'playerB' }), `one player as another (${ctx.side})`).toEqual({});
      expect(await spots(ctx, 'gm', m, { asPlayer: 'playerB' }), `the GM as that player (${ctx.side})`).toEqual(only(SMITHY.key, HEALER.key));
      expect(await spots(ctx, 'gm', m, { asPlayer: 'playerA' }), `the GM as the other (${ctx.side})`).toEqual(only(SMITHY.key));
      expect(await spots(ctx, 'outsider', m), `an outsider (${ctx.side})`).toEqual({});
      expect(await spots(ctx, 'outsider', m, { asPlayer: 'playerA' }), `an outsider as a player (${ctx.side})`).toEqual({});
    },
  },
  {
    says: "the key's eye gives the spots of the places in the key, but not of one the pack hides; each eye shut takes its spot back; a place with no pin has none",
    mirrors,
    async run(ctx) {
      const m = await withMap(ctx);
      expect(await spots(ctx, 'playerA', m), `nothing is named (${ctx.side})`).toEqual({});
      await eye(ctx, m, HEALER, true);
      await eye(ctx, m, LOFT, true);
      expect(await spots(ctx, 'playerA', m), `the loft has no pin (${ctx.side})`).toEqual(only(HEALER.key));
      await keyEye(ctx, m, true);
      const keyed = Object.keys(await spots(ctx, 'playerA', m));
      expect(keyed, `the places in the key (${ctx.side})`).toEqual(expect.arrayContaining([HEALER.key, SMITHY.key]));
      expect(keyed, `not the hidden one (${ctx.side})`).not.toContain(CELLAR.key);
      expect(keyed, `nor the one whose name the pack keeps (${ctx.side})`).not.toContain(DEN.key);
      await keyEye(ctx, m, false);
      await eye(ctx, m, HEALER, false);
      expect(await spots(ctx, 'playerA', m), `all shut (${ctx.side})`).toEqual({});
    },
  },
  {
    says: 'a player has the spots on an expedition in the town too; while the party is away the one who stays keeps those of the town, by the names told to them there, and the one who went has none',
    mirrors: stayMirrors,
    async run(ctx) {
      const m = await withMap(ctx, { ended: false });
      await eye(ctx, m, SMITHY, true);
      expect(await spots(ctx, 'playerA', m), `on the expedition (${ctx.side})`).toEqual(only(SMITHY.key));
      await endTrip(ctx, m);
      await go(ctx, 'gm', m, [m.h.ash], SMITHY);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect(await spots(ctx, 'playerA', m, { stays: true }), `gone from the town (${ctx.side})`).toEqual({});
      expect(await spots(ctx, 'playerB', m, { stays: true }), `who stays (${ctx.side})`).toEqual(only(SMITHY.key));
      expect(await spots(ctx, 'playerB', m), `and nothing of the group's (${ctx.side})`).toEqual({});
      expect(await spots(ctx, 'gm', m, { stays: true, asPlayer: 'playerB' }), `the GM as the one who stays (${ctx.side})`).toEqual(only(SMITHY.key));
      expect(await spots(ctx, 'playerA', m, { stays: true, asPlayer: 'playerB' }), `another player as them (${ctx.side})`).toEqual({});
      // A place told to them in the town since has its spot; a shut one loses it; the map's own eye takes them all.
      await eye(ctx, m, HEALER, true);
      expect(await spots(ctx, 'playerB', m, { stays: true }), `named since (${ctx.side})`).toEqual(only(SMITHY.key, HEALER.key));
      await share(ctx, m, false);
      expect(await spots(ctx, 'playerB', m, { stays: true }), `the map's eye shut (${ctx.side})`).toEqual({});
      expect(leaksIn(await everyTownRead(ctx, 'playerB', m), [...UNNAMED, m.assetId]), `nothing of the map or the places unnamed (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a pin that is not written right has no spot, a place's first pin counts, and a map that is no copy of the pack's has none at all",
    mirrors,
    async run(ctx) {
      const [x, y] = SPOT[SMITHY.key]!;
      const odd = [null, 'x', { locationId: 7, x, y }, { ...pin(SMITHY.key, [x, y]), x: '11' }, { ...pin(SMITHY.key, [x, y]), y: 101 }, { locationId: 'reed-smithy', x }, pin(SMITHY.key, [x, y]), pin(SMITHY.key, [91, 92])];
      const m = await withMap(ctx, { pins: odd });
      await eye(ctx, m, SMITHY, true);
      expect(await spots(ctx, 'playerA', m), ctx.side).toEqual(only(SMITHY.key));
      const none = await withMap(ctx, { pins: { at: 'here' } });
      await eye(ctx, none, SMITHY, true);
      expect(await spots(ctx, 'playerA', none), `pins that are no list (${ctx.side})`).toEqual({});
      const own = await withMap(ctx, { keepsMap: false });
      await eye(ctx, own, SMITHY, true);
      expect(await spots(ctx, 'playerA', own), `a picture of the GM's own (${ctx.side})`).toEqual({});
    },
  },
];
