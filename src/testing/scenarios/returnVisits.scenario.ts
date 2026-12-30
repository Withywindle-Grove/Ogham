// A group comes back to a place (#2019; gp-5). The new Scene has an eye for three of the old pieces: the place's picture,
// the look of a hazard (Hidden here, which only takes it back since #2346) and a town's places. Only those come back shown, and only those reach a player as
// shown at the place where the group is; what a group was shown on an earlier visit stays in What we know. The rows of
// the book's text have eyes of their own (bookRowShows.scenario.ts). The world: heron.ts. Every name is invented.
import { expect } from 'vitest';
import { addPlacePicture, setPlacePicture } from '../../modules/expedition/placePicture.ts';
import { addPiece, hidePiece, loadGroupPlaces, showPiece, type Place } from '../../modules/expedition/placePlay.ts';
import { endExpedition, startExpedition } from '../../modules/expedition/play.ts';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { apart, arrive, atTheHeron, type Heron, heron, hide, moveOn, show, showPieceThere } from './heron.ts';
import type { PlaceHandle, Row, VisitHandle } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2019 (…_scene_2019_return_visits.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const LAMP = 'A lamp swings on a nail.';
const LOOK = 'One post leans more than the other.';
const NEST = 'A wasp nest hums under the beam.';
const POSTS = 'Two posts lean together.';
const NETS = 'Old nets hang from the rafters.';

/** The fen, its gate with a hazard the pack gives a look, and a market with two stalls. */
const fen = (): Row[] => heron().map((l) => (l.id === 'gate' ? { ...l, hazards: [{ name: 'Loose post', appearance: LOOK, trigger: 'Leaned on' }] } : l));

const READS = ['known_places_campaign','scene_pieces', 'scene_pictures', 'scene_town', 'scene_town_here', 'scene_town_pieces', 'place_card_for_players', 'scene_place_rows'] as const;
type Reads = Record<(typeof READS)[number], Row[]>;

/** Every read that may send an old piece, and the whole Scene; the GM's view of that player reads the same. */
async function reads(ctx: ScenarioContext, who: 'playerA' | 'playerB', h: Heron): Promise<Reads & { all: string }> {
  const as = (reader: Who, more: Row = {}) =>
    ctx.read(reader, async (db) => {
      const found: Partial<Reads> = {};
      for (const name of READS) {
        const { data, error } = await db.rpc(name as 'scene_pieces', { campaign: h.campaign.id, ...more });
        if (error) throw new Error(`${name} (${ctx.side}): ${error.message}`);
        found[name] = (data ?? []) as Row[];
      }
      const scene = (await db.rpc('scene_for_players', { campaign: h.campaign.id, ...more })).data as { parts?: Record<string, unknown> } | null;
      return { ...(found as Reads), scene };
    });
  const own = await as(who);
  const seen = await as('gm', { as_player: ctx.who(who).userId });
  for (const name of READS) expect(seen[name], `the GM's view of ${who}, ${name} (${ctx.side})`).toEqual(own[name]);
  return { ...own, all: readText(own) };
}

const kindsOf = (rows: Row[]) => rows.map((r) => String(r.kind)).sort();
/** What a read of What we know says was shown on that visit. */
const knownAt = (rows: Row[], visit: string) => rows.filter((r) => r.visit_id === visit);

interface Pieces {
  lamp: string;
  look: string;
  nest: string;
  picture: string;
}

/** The gate's old pieces: a description, the hazard's look, a hazard the GM wrote by hand, and its picture. */
async function piecesOf(ctx: ScenarioContext, h: Heron, gate: PlaceHandle): Promise<Pieces> {
  const add = (kind: 'description' | 'hazard', text: string) => ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: gate.id, kind, text });
  const [lamp, look, nest] = [await add('description', LAMP), await add('hazard', LOOK), await add('hazard', NEST)];
  const assetId = await ctx.as('gm', addPlacePicture, { campaignId: h.campaign.id, place: { id: gate.id }, image: new Blob(['invented picture'], { type: 'image/png' }) });
  const picture = (await ctx.as('gm', setPlacePicture, { campaignId: h.campaign.id, place: { id: gate.id }, assetId })).piece!;
  return { lamp, look, nest, picture };
}
const open = (ctx: ScenarioContext, h: Heron, visit: string, piece: string) => ctx.as('gm', showPiece, { campaignId: h.campaign.id, row: { id: visit }, piece: { id: piece } });
const close = (ctx: ScenarioContext, h: Heron, visit: string, piece: string) => ctx.as('gm', hidePiece, { campaignId: h.campaign.id, row: { id: visit }, piece: { id: piece } });

/** The party at the hut, and the gate with its pieces. */
async function byTheGate(ctx: ScenarioContext) {
  const h = await atTheHeron(ctx, fen());
  const [gate, hut] = [await h.place('gate'), await h.place('hut')];
  const first: VisitHandle = await arrive(ctx, hut);
  return { h, gate, hut, first, pieces: await piecesOf(ctx, h, gate) };
}

/** A market town with no pack, its two stalls hidden, and the GM's row of it as it is now. */
const INN: TownPlaceRef = { key: 'lodging:the eel and oar', name: 'The Eel and Oar', group: 'lodging' };
const SMITHY: TownPlaceRef = { key: 'shop:reed smithy', name: 'Reed Smithy', group: 'shop' };
const WORDS = 'Stalls stand on stilts over the mud.';
async function atTheMarket(ctx: ScenarioContext, h: Heron) {
  const market = await ctx.build.place(h.campaign, { name: 'Stilt Market', safety: 'safe' });
  await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: market.id, kind: 'description', text: WORDS });
  const [trip] = await ctx.stored('expeditions', { campaign_id: h.campaign.id });
  const now = async (group = 1): Promise<Place> => {
    const place = (await ctx.read('gm', (db) => loadGroupPlaces(db, h.campaign.id, String(trip!.id))))?.get(group)?.place;
    if (!place) throw new Error(`No place for group ${group} (${ctx.side})`);
    return place;
  };
  /** The eye of a place in town; `visit`: the town opens with it, as the app's first tap does. */
  const eye = async (entry: TownPlaceRef, shown: boolean, visit?: string) => ctx.as('gm', showTownPlace, { campaignId: h.campaign.id, place: await now(), entry, shown, visitId: visit ?? null });
  return { market, eye };
}
const stalls = (read: Reads) => read.scene_town.map((r) => r.name);

export const scenarios: Scenario[] = [
  {
    says: "a group that comes back to a place is shown its picture and its hazard's look again, each closed by its own eye; an old piece with no eye is not shown there by any read, and stays in What we know from the visit before",
    mirrors: mirrors('public.back_at_place, private.piece_has_eye, public.scene_pieces, public.known_places_campaign'),
    async run(ctx) {
      const { h, gate, hut, pieces } = await byTheGate(ctx);
      const came = await moveOn(ctx, h, gate, 1);
      for (const piece of [pieces.lamp, pieces.look, pieces.nest, pieces.picture]) await open(ctx, h, came.id, piece);
      await show(ctx, h, gate, 'posts');

      // On the visit where they were opened (one still under way when the Scene goes live): only those with an eye.
      const eyed = ['other', 'picture'];
      const there = await reads(ctx, 'playerA', h);
      expect(leaksIn(there.all, [LAMP, NEST]), `at the gate (${ctx.side})`).toEqual([]);
      expect(kindsOf(there.scene_pieces), `the pieces at the gate (${ctx.side})`).toEqual(eyed);
      expect(there.all, `the hazard's look (${ctx.side})`).toContain(LOOK);

      // Gone on: What we know has all of that visit.
      await moveOn(ctx, h, hut, 1);
      const away = await reads(ctx, 'playerA', h);
      expect(away.scene_pieces, `at the hut (${ctx.side})`).toEqual([]);
      expect(kindsOf(knownAt(away.known_places_campaign, came.id)), `What we know, gone on (${ctx.side})`).toEqual(['description', 'other', 'other', 'picture']);

      // Back: the two with an eye are written as shown, no other.
      const back = await moveOn(ctx, h, gate, 1);
      expect(back.backShown, `brought back (${ctx.side})`).toBe(2);
      const written = await ctx.stored('piece_shows', { group_place_id: back.id });
      expect(written.map((s) => s.piece_id).sort(), `the shows written (${ctx.side})`).toEqual([pieces.look, pieces.picture].sort());
      const again = await reads(ctx, 'playerA', h);
      expect(kindsOf(again.scene_pieces), `the pieces, back at the gate (${ctx.side})`).toEqual(eyed);
      expect(again.scene_pictures, `its picture (${ctx.side})`).toHaveLength(1);
      expect(kindsOf(knownAt(again.known_places_campaign, back.id)), `What we know, this visit (${ctx.side})`).toEqual(eyed);
      expect(kindsOf(knownAt(again.known_places_campaign, came.id)), `What we know, the visit before (${ctx.side})`).toEqual(['description', 'other', 'other', 'picture']);

      // Each eye closes its own: the look, the picture, the row of the book's text.
      await close(ctx, h, back.id, pieces.look);
      expect(kindsOf((await reads(ctx, 'playerA', h)).scene_pieces), `the look closed (${ctx.side})`).toEqual(['picture']);
      await close(ctx, h, back.id, pieces.picture);
      const shut = await reads(ctx, 'playerA', h);
      expect([shut.scene_pieces, shut.scene_pictures], `both closed (${ctx.side})`).toEqual([[], []]);
      expect(readText(shut.scene_place_rows), `the row, still shown after the return (${ctx.side})`).toContain(POSTS);
      await hide(ctx, h, gate, 'posts');
      expect((await reads(ctx, 'playerA', h)).scene_place_rows, `the row closed (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a group that was never at a place reads no old piece without an eye that another group was shown there, on arrival or later in What we know; the picture and the hazard's look come as for any return",
    mirrors: mirrors('public.back_at_place, private.piece_has_eye'),
    async run(ctx) {
      const { h, gate, hut, pieces } = await byTheGate(ctx);
      const two = await apart(ctx, h);
      const came = await moveOn(ctx, h, gate, 1);
      for (const piece of [pieces.lamp, pieces.look, pieces.nest, pieces.picture]) await open(ctx, h, came.id, piece);

      const other = await moveOn(ctx, h, gate, two);
      const there = await reads(ctx, 'playerB', h);
      expect(leaksIn(there.all, [LAMP, NEST]), `on arrival (${ctx.side})`).toEqual([]);
      expect(kindsOf(there.scene_pieces), `what has an eye (${ctx.side})`).toEqual(['other', 'picture']);

      await moveOn(ctx, h, hut, two);
      const away = await reads(ctx, 'playerB', h);
      expect(leaksIn(away.all, [LAMP, NEST]), `gone on (${ctx.side})`).toEqual([]);
      expect(kindsOf(knownAt(away.known_places_campaign, other.id)), `What we know (${ctx.side})`).toEqual(['other', 'picture']);
    },
  },
  {
    says: "Undo of what a return visit brought back closes the picture and the hazard's look again, and leaves What we know as it was",
    mirrors: mirrors('public.back_at_place'),
    async run(ctx) {
      const { h, gate, hut, pieces } = await byTheGate(ctx);
      const came = await moveOn(ctx, h, gate, 1);
      for (const piece of [pieces.lamp, pieces.look, pieces.picture]) await open(ctx, h, came.id, piece);
      await moveOn(ctx, h, hut, 1);
      const back = await moveOn(ctx, h, gate, 1);
      const [brought] = await ctx.stored('piece_shows', { group_place_id: back.id });
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'piece_shows', id: String(brought!.id) }, 'place.backAt') });
      const after = await reads(ctx, 'playerA', h);
      expect([after.scene_pieces, after.scene_pictures, knownAt(after.known_places_campaign, back.id)], `at the gate (${ctx.side})`).toEqual([[], [], []]);
      expect(kindsOf(knownAt(after.known_places_campaign, came.id)), `the visit before (${ctx.side})`).toEqual(['description', 'other', 'picture']);
    },
  },
  {
    says: 'after End expedition the party is still at its place: an old piece without an eye stays closed there, until the party is somewhere else',
    mirrors: mirrors('public.known_places_campaign'),
    async run(ctx) {
      const { h, gate, pieces } = await byTheGate(ctx);
      const came = await moveOn(ctx, h, gate, 1);
      for (const piece of [pieces.lamp, pieces.look])await open(ctx, h, came.id, piece);
      const [trip] = await ctx.stored('expeditions', { campaign_id: h.campaign.id });
      await ctx.as('gm', endExpedition, { campaignId: h.campaign.id, expedition: { id: String(trip!.id), version: Number(trip!.version) } as never });
      const home = await reads(ctx, 'playerA', h);
      expect(leaksIn(home.all, [LAMP]), `the expedition ended (${ctx.side})`).toEqual([]);
      expect(home.known_places_campaign.map((r) => r.body), `the look, in What we know (${ctx.side})`).toEqual([LOOK]);
      // The next expedition starts at the gate: a return, and the visit before is one of What we know.
      const started = await ctx.as('gm', startExpedition, { campaignId: h.campaign.id, mode: 'dungeon', placeId: gate.id });
      expect(started.backShown, `brought back at the start (${ctx.side})`).toBe(1);
      const next = await reads(ctx, 'playerA', h);
      expect(next.scene_pieces.map((r) => r.body), `the next expedition (${ctx.side})`).toEqual([LOOK]);
      expect(knownAt(next.known_places_campaign, came.id).map((r) => r.body).sort(), `the visit before (${ctx.side})`).toEqual([LAMP, LOOK].sort());
      expect(next.known_places_campaign.filter((r) => r.visit_id !== came.id).map((r) => r.body), `this visit (${ctx.side})`).toEqual([LOOK]);
    },
  },
  {
    says: 'the place where the party is stays the place under way after Undo of an older End expedition: an old piece without an eye is not read there, and a place of the later expedition is one of What we know',
    mirrors: mirrors('private.group_here, public.known_places_campaign'),
    async run(ctx) {
      const { h, gate, hut, pieces } = await byTheGate(ctx);
      const nets = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: hut.id, kind: 'description', text: NETS });
      const end = async (): Promise<string> => {
        const trip = (await ctx.stored('expeditions', { campaign_id: h.campaign.id })).find((x) => (x.ended_at ?? null) === null)!;
        await ctx.as('gm', endExpedition, { campaignId: h.campaign.id, expedition: { id: String(trip.id), version: Number(trip.version) } as never });
        return String(trip.id);
      };
      const came = await moveOn(ctx, h, gate, 1);
      await open(ctx, h, came.id, pieces.lamp);
      const first = await end();
      await ctx.as('gm', startExpedition, { campaignId: h.campaign.id, mode: 'dungeon', placeId: hut.id });
      await showPieceThere(ctx, h, nets);
      await end();
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'expeditions', id: first }, 'expedition.end') });

      const now = await reads(ctx, 'playerA', h);
      expect(leaksIn(now.all, [LAMP]), `at the gate again (${ctx.side})`).toEqual([]);
      expect(now.known_places_campaign.map((r) => r.body), `What we know (${ctx.side})`).toEqual([NETS]);
    },
  },
  {
    says: "a hazard's look has its eye too when the pack keeps the hazards for the GM, writes blanks round the words, or gave the place a new id; a look with no name, trigger or effect has none",
    mirrors: mirrors('private.piece_has_eye'),
    async run(ctx) {
      const hazards = [{ name: 'Loose post', appearance: `  ${LOOK} ` }, { appearance: NEST }];
      const h = await atTheHeron(ctx, heron().map((l) => (l.id === 'gate' ? { ...l, replaces: ['old-gate'], hazards, gmOnly: ['hazards'] } : l)));
      const [entry] = await ctx.stored('library_entries', { pack_id: h.packId, pack_entry_id: 'gate' });
      expect((entry!.data as Row).hazards, `kept for the GM (${ctx.side})`).toBeUndefined();
      const gate = await ctx.build.place(h.campaign, { name: 'The Heron Gate', pack_id: h.packId, pack_entry_id: 'old-gate' });
      await arrive(ctx, gate);
      for (const text of [LOOK, NEST]) await showPieceThere(ctx, h, await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: gate.id, kind: 'hazard', text }));
      expect((await reads(ctx, 'playerA', h)).scene_pieces.map((r) => r.body), `at the gate (${ctx.side})`).toEqual([LOOK]);
    },
  },
  {
    says: "a town the group comes back to shows its open places again, though nothing of the town itself is written as shown; each place's eye closes it, and the town's own words stay closed",
    mirrors: mirrors('private.town_open, public.scene_town, public.scene_town_here'),
    async run(ctx) {
      const { h, hut } = await byTheGate(ctx);
      const two = await apart(ctx, h);
      const { market, eye } = await atTheMarket(ctx, h);

      // The town isn't shown yet: an open eye in it tells a player nothing (review finding 2, ruled B).
      const came = await moveOn(ctx, h, market, 1);
      await eye(SMITHY, true);
      const before = await reads(ctx, 'playerA', h);
      expect([before.scene_town, before.scene_town_here], `the town not shown (${ctx.side})`).toEqual([[], []]);
      // Group 2 gets there before the town is shown to the party: it stays closed for them.
      await moveOn(ctx, h, market, two);
      await eye(INN, true, came.id);
      const first = await reads(ctx, 'playerA', h);
      expect(stalls(first), `shown with the inn (${ctx.side})`).toEqual([SMITHY.name, INN.name].sort());
      expect(leaksIn(first.all, [WORDS]), `the town's words (${ctx.side})`).toEqual([]);
      const early = await reads(ctx, 'playerB', h);
      expect([early.scene_town, early.scene_town_here], `the group there before (${ctx.side})`).toEqual([[], []]);

      await moveOn(ctx, h, hut, 1);
      expect(stalls(await reads(ctx, 'playerA', h)), `at the hut (${ctx.side})`).toEqual([]);
      const back = await moveOn(ctx, h, market, 1);
      expect(back.backShown, `nothing written as shown (${ctx.side})`).toBe(0);
      expect(await ctx.stored('piece_shows', { group_place_id: back.id }), `no row either (${ctx.side})`).toEqual([]);
      const again = await reads(ctx, 'playerA', h);
      expect(stalls(again), `back in town (${ctx.side})`).toEqual([SMITHY.name, INN.name].sort());
      expect(again.scene_town_here.map((r) => r.group_number), `in a town shown (${ctx.side})`).toEqual([1]);
      expect(again.scene_pieces, `the town's words (${ctx.side})`).toEqual([]);

      await eye(SMITHY, false);
      expect(stalls(await reads(ctx, 'playerA', h)), `the smithy closed (${ctx.side})`).toEqual([INN.name]);
      await eye(INN, false);
      expect(stalls(await reads(ctx, 'playerA', h)), `both closed (${ctx.side})`).toEqual([]);
      await eye(INN, true);

      // Group 2 comes back now that the town was shown: its open places, never the words.
      await moveOn(ctx, h, hut, two);
      await moveOn(ctx, h, market, two);
      const late = await reads(ctx, 'playerB', h);
      expect(stalls(late), `another group, on arrival (${ctx.side})`).toEqual([INN.name]);
      expect(leaksIn(late.all, [WORDS]), `another group, the town's words (${ctx.side})`).toEqual([]);
    },
  },
];
