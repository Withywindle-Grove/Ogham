// The title of a map as players read it (#2037; pn-1, rp-11): in the app's read of the maps and handouts a person may see,
// and in the rows of the maps themselves, as an app still open from before #2037 asks for them. Every name is invented.
import { expect } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { setPlaceMap } from '../../modules/expedition/placeMap.ts';
import { addPiece, loadRevealedImages } from '../../modules/expedition/placePlay.ts';
import { arrive, atTheHeron, show, showPieceThere, type Heron } from './heron.ts';
import { readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { FileValues, Row } from './sceneBuilder.ts';

const mirrors = {
  rule: 'private.told_title, public.shown_images and the policy "assets: read by visibility" (the migration of #2037)',
  test: "supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m5b-1b-place-picture.test.ts (a place's picture)",
};

/** What the app shows a person of the maps and handouts: each title, with whether its picture opens. */
const shownTo = (ctx: ScenarioContext, h: Heron, who: Who, asPlayer?: Who) =>
  ctx.read(who, async (db) => (await loadRevealedImages(db, h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined)).map((image) => [image.name, image.url !== null]));
/** The rows themselves, as an app from before asked for them. */
const rowsOf = (ctx: ScenarioContext, h: Heron, who: Who) =>
  ctx.read(who, async (db: Db) => ((await db.from('assets').select('*').eq('campaign_id', h.campaign.id).in('kind', ['map', 'handout']).order('created_at', { ascending: true })).data ?? []) as Row[]);
const namesOf = (rows: Row[]) => rows.map((r) => r.name);
const SECRETS = ['eel thief', 'liar', 'heron-secret-stair', '[['];
const secretsIn = (value: unknown) => SECRETS.filter((words) => readText(value).toLowerCase().includes(words));

export const scenarios: Scenario[] = [
  {
    says: "a title that names a place of the campaign's pack that the GM has not made follows the rule too, also with the map tied to nothing: the pack's name for players hides the other one, and a name alone is told once they know the place; a name for players that is the same name hides nothing",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const file = async (name: string) => (await ctx.build.file(h.campaign, { visibility: 'all', kind: 'map', name })).id;
      await file('Under the drowned shrine');
      await file('The Grey Fen');
      await file('The Eel Hut');
      const cellar = await h.place('cellar', { players_name: 'The bell cellar', map_asset_id: await file('The Bell Cellar') });
      const gate = await h.place('gate');
      const open = (names: string[]) => names.map((name) => [name, true]);
      expect(await shownTo(ctx, h, 'playerA'), `before they came anywhere (${ctx.side})`).toEqual(open(['A map', 'A map', 'A map', 'A map']));
      expect(await rowsOf(ctx, h, 'playerA'), `the rows, before (${ctx.side})`).toEqual([]);

      // The gate is in the shrine, and the shrine in the fen: once they are shown the gate, they know both. Not the hut.
      await arrive(ctx, cellar);
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      expect(await shownTo(ctx, h, 'playerA'), `once they know the fen (${ctx.side})`).toEqual(open(['A map', 'The Grey Fen', 'A map', 'The Bell Cellar']));
      expect(namesOf(await rowsOf(ctx, h, 'playerA')), `the rows, then (${ctx.side})`).toEqual(['The Grey Fen', 'The Bell Cellar']);
    },
  },
  {
    says: "a map's title that names a place it is not tied to keeps the same rule: a name the GM or the pack gives players another for is not told, nor the name of a place they never came to, also once its map is taken off; a name is told once they came to a place that has it",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const file = async (name: string) => (await ctx.build.file(h.campaign, { visibility: 'all', kind: 'map', name })).id;
      // Two titles that name another place: one the GM made with a name for players, one that only the pack holds.
      await h.place('hut', { name: "The eel thief's den", players_name: 'An old hut' });
      const gate = await h.place('gate', { map_asset_id: await file("The eel thief's den, upper floor") });
      const cellar = await h.place('cellar', { map_asset_id: await file('Under the drowned shrine') });
      // A place not shown, under one name, and its map; and one whose map is tied to nothing.
      const cryptMap = await file("The Liar's Crypt");
      const crypt = await h.place('crypt', { name: "The Liar's Crypt", map_asset_id: cryptMap });
      await file("The liar's larder");
      await ctx.build.place(h.campaign, { name: "The Liar's Larder" });
      for (const [place, row] of [[gate, 'posts'], [cellar, 'bell']] as const) {
        await arrive(ctx, place);
        await show(ctx, h, place, row);
      }
      const open = (names: string[]) => names.map((name) => [name, true]);
      expect(await shownTo(ctx, h, 'playerA'), `the crypt tied to its map (${ctx.side})`).toEqual(open(['The Reed Gate', 'The Bell Cellar', 'A map', 'A map']));

      await ctx.as('gm', setPlaceMap, { campaignId: h.campaign.id, place: { id: crypt.id, version: 1 }, assetId: null });
      expect(await shownTo(ctx, h, 'playerA'), `its map taken off (${ctx.side})`).toEqual(open(['The Reed Gate', 'The Bell Cellar', 'A map', 'A map']));
      expect(await rowsOf(ctx, h, 'playerA'), `the rows (${ctx.side})`).toEqual([]);
      const card = await ctx.read('playerA', async (db) => ((await db.rpc('map_for_players', { campaign: h.campaign.id })).data ?? []) as Row[]);
      expect(card.map((r) => r.title), `the map of the place they are at (${ctx.side})`).toEqual(['The Bell Cellar']);

      // They come to the crypt, nothing of it shown yet, and to a second larder, the pack's, and are shown a piece of it:
      // the name of a place comes on arrival, so both titles are theirs to read.
      const larder = await h.place('fen', { name: "The Liar's Larder" });
      await arrive(ctx, crypt);
      await arrive(ctx, larder);
      const piece = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: larder.id, kind: 'description', text: 'Bare shelves.' });
      await showPieceThere(ctx, h, piece);
      expect(await shownTo(ctx, h, 'playerA'), `once they came to both (${ctx.side})`).toEqual(open(['The Reed Gate', 'The Bell Cellar', "The Liar's Crypt", "The liar's larder"]));
      expect(namesOf(await rowsOf(ctx, h, 'playerA')), `their rows (${ctx.side})`).toEqual(["The Liar's Crypt", "The liar's larder"]);
    },
  },
  {
    says: "a map's title reaches a player as they read its place, in the app and in the row itself: never the GM's name of a place that has a name for players, nor of one they were not shown; every other map and handout keeps its title, and every picture opens",
    mirrors,
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const file = async (name: string, values: Partial<FileValues> = {}) => (await ctx.build.file(h.campaign, { visibility: 'all', kind: 'map', name, ...values })).id;
      // The map of a place with a name for players, and a copy of it tied to nothing.
      const hut = await h.place('hut', { name: "The eel thief's den", players_name: 'An old hut', map_asset_id: await file("The eel thief's den, plan") });
      await file("the EEL THIEF's den");
      // One map of two places, named after the one the party never sees.
      const both = await file("Under the liar's crypt, level 2");
      await h.place('crypt', { name: "The Liar's Crypt", map_asset_id: both });
      await h.place('shrine', { name: "the liar's crypt", map_asset_id: both });
      const cellar = await h.place('cellar', { map_asset_id: both });
      // A place with one name, a title with a link in it, a map of no place, a handout, and what is not theirs.
      const gate = await h.place('gate', { map_asset_id: await file('The Reed Gate') });
      await file('Below [[location:heron-secret-stair|the reeds]]');
      await file('The delta at low water');
      await file('Ferry timetable', { kind: 'handout' });
      await file('A note for Ash', { kind: 'handout', visibility: 'users', shownTo: ['playerB'] });
      await file('The GM’s own sketch', { visibility: 'gm' });
      const stored = ["The eel thief's den, plan", "the EEL THIEF's den", "Under the liar's crypt, level 2", 'The Reed Gate', 'Below [[location:heron-secret-stair|the reeds]]', 'The delta at low water', 'Ferry timetable', 'A note for Ash', 'The GM’s own sketch'];
      const opens = (names: string[]) => names.map((name) => [name, true]);

      // Nothing shown yet: a name of a place not shown is not told, and the map is still theirs to see.
      expect(await shownTo(ctx, h, 'playerA'), `before a place is shown (${ctx.side})`).toEqual(opens(['A map', 'A map', 'A map', 'A map', 'Below the reeds', 'The delta at low water', 'Ferry timetable']));
      expect(namesOf(await rowsOf(ctx, h, 'playerA')), `the rows (${ctx.side})`).toEqual(['The delta at low water', 'Ferry timetable']);

      await arrive(ctx, hut);
      await show(ctx, h, hut, 'nets');
      await arrive(ctx, cellar);
      await show(ctx, h, cellar, 'bell');
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      const told = ['An old hut', 'A map', 'The Bell Cellar', 'The Reed Gate', 'Below the reeds', 'The delta at low water', 'Ferry timetable'];
      expect(await shownTo(ctx, h, 'playerA'), `once the places are shown (${ctx.side})`).toEqual(opens(told));
      expect(await shownTo(ctx, h, 'playerB'), `the other player, with their own handout (${ctx.side})`).toEqual(opens([...told, 'A note for Ash']));
      for (const who of ['playerA', 'playerB'] as const) {
        const rows = await rowsOf(ctx, h, who);
        expect(namesOf(rows), `an app from before keeps every title that is ${who}'s to read (${ctx.side})`).toEqual(['The Reed Gate', 'The delta at low water', 'Ferry timetable', ...(who === 'playerB' ? ['A note for Ash'] : [])]);
        expect(secretsIn(rows), `the rows, ${who} (${ctx.side})`).toEqual([]);
      }

      // The GM keeps every stored title; as a player, the GM reads what that player reads.
      expect(await shownTo(ctx, h, 'gm'), `the GM (${ctx.side})`).toEqual(opens(stored));
      expect(namesOf(await rowsOf(ctx, h, 'gm')), `the GM's rows (${ctx.side})`).toEqual(stored);
      expect(await shownTo(ctx, h, 'gm', 'playerA'), `the GM as Player A (${ctx.side})`).toEqual(opens(told));
      expect(await shownTo(ctx, h, 'gm', 'playerB'), `the GM as Player B (${ctx.side})`).toEqual(opens([...told, 'A note for Ash']));

      // Nobody else: not a player who names another, not an outsider.
      expect(await shownTo(ctx, h, 'playerA', 'playerB'), `a player as another (${ctx.side})`).toEqual([]);
      expect([await shownTo(ctx, h, 'outsider'), await rowsOf(ctx, h, 'outsider')], `an outsider (${ctx.side})`).toEqual([[], []]);
    },
  },
];
