// Where a player's ways lead on the map they are shown (#2390; mbm-6; hard rule 5): the caller taps such a place to
// suggest it. What a device is sent is the way's id and its spot, and only for a way in that player's own list; the map
// tells nothing that the list does not. Every name is invented ("The Reed March").
import { expect } from 'vitest';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { addPlaceMap, loadMapWays, setPlaceMap, shareMap } from '../../modules/expedition/placeMap.ts';
import { addPiece, loadGroupPlaces, showPiece } from '../../modules/expedition/placePlay.ts';
import { detachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries, rowsOf } from '../../modules/library/entryRead.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import { placeOf, reveal, tower, type Entry, type Tower } from './gullTower.ts';
import { readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';

const mirrors = { rule: "public.map_ways_for_players (#2390's migration)", test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const look = { playerView: { text: 'Reeds, and a path of planks.' } };
const PLACES: Entry[] = [
  { id: 'rm', name: 'The Reed March', type: 'area' },
  { id: 'rm-camp', name: 'Eel camp', type: 'site', parentId: 'rm', key: '1', ...look },
  { id: 'rm-hut', name: 'Net hut', type: 'site', parentId: 'rm', key: '2', ...look },
  { id: 'rm-ford', name: 'Heron ford', type: 'site', parentId: 'rm', key: '3', ...look },
  { id: 'rm-well', name: 'Sunken well', type: 'site', parentId: 'rm', key: '4' },
  { id: 'rm-shrine', name: 'Mud shrine', type: 'site', parentId: 'rm', key: '5' },
  { id: 'rm-later', name: 'Low bank', type: 'site', parentId: 'rm', key: '6' },
  // The pack keeps what it lies in for the GM.
  { id: 'rm-den', name: 'Otter den', type: 'site', parentId: 'rm', key: '8', ...look, gmOnly: ['parentId'] },
  { id: 'rf', name: 'The Rush Fen', type: 'area' },
  { id: 'rf-isle', name: 'Rush isle', type: 'site', parentId: 'rf', key: '7' },
];
const way = (id: string, from: string, to: string, extra: Partial<Entry> = {}): Entry => ({ id, from, to, type: 'path', travel: [{ by: 'walk', name: 'Walking', value: 1, unit: 'turn' }], ...extra });
const ROUTES: Entry[] = [
  way('to-hut', 'rm-camp', 'rm-hut'),
  // The same place by a second way, written from its far end.
  way('to-hut-by-boat', 'rm-hut', 'rm-camp'),
  way('to-ford', 'rm-camp', 'rm-ford'),
  way('to-well', 'rm-camp', 'rm-well', { hidden: true }),
  // Not open until someone stood at the shrine.
  way('to-later', 'rm-camp', 'rm-later', { opensAfter: 'rm-shrine' }),
  // Its far end is in an Area the party does not know: the list says only that it leads elsewhere.
  way('to-isle', 'rm-camp', 'rf-isle'),
  way('to-den', 'rm-camp', 'rm-den'),
  way('ford-to-shrine', 'rm-ford', 'rm-shrine'),
  // A way in that nobody can go back along.
  way('one-way-in', 'rm-shrine', 'rm-camp', { oneWay: true }),
];
/** Each place's spot: no two alike in either number, so a number in an answer names its place. */
const SPOT: Record<string, [number, number]> = {
  'rm-camp': [11.25, 12.5],
  'rm-hut': [21.25, 22.5],
  'rm-ford': [31.25, 32.5],
  'rm-well': [41.25, 42.5],
  'rm-shrine': [51.25, 52.5],
  'rm-later': [61.25, 62.5],
  'rf-isle': [71.25, 72.5],
  'rm-den': [81.25, 82.5],
};
const PINS = Object.entries(SPOT).map(([locationId, [x, y]]) => ({ locationId, x, y }));
const MAP = { id: 'rm-map', file: 'maps/reed-march.webp', type: 'map', title: 'The Reed March', alt: 'Reeds and planks', locationIds: ['rm'] };

interface March extends Tower {
  camp: PlaceHandle;
  assetId: string;
}

/** The party at the camp, its map there and not shown yet, nothing of the camp shown either. */
async function atTheCamp(ctx: ScenarioContext, { pins = PINS as unknown, keepsMap = true } = {}): Promise<March> {
  const t = await tower(ctx, ROUTES, { places: PLACES, groundId: 'rm', more: { images: [{ ...MAP, pins }] } });
  const campaignId = t.campaign.id;
  const camp = { ...(await placeOf(ctx, t, 'rm-camp')), campaignId, name: 'Eel camp' };
  await ctx.build.visit(camp);
  const [row] = await ctx.stored('places', { id: camp.id });
  const place = { id: camp.id, name: camp.name, version: Number(row!.version) };
  const assetId = await ctx.as('gm', addPlaceMap, { campaignId, place, title: MAP.title, image: new Blob(['a map'], { type: 'image/png' }), ...(keepsMap ? { packMap: { packId: t.packId, mapId: MAP.id } } : {}) });
  await ctx.as('gm', setPlaceMap, { campaignId, place, assetId });
  return { ...t, camp, assetId };
}
const eye = (ctx: ScenarioContext, m: March, shown: boolean) => ctx.as('gm', shareMap, { campaignId: m.campaign.id, assetId: m.assetId, shown });
/** The GM shows the first piece of where a group stands. */
async function showHere(ctx: ScenarioContext, m: March, group = 1) {
  const campaignId = m.campaign.id;
  const [trip] = await ctx.stored('expeditions', { campaign_id: campaignId });
  const visit = (await ctx.read('gm', (db) => loadGroupPlaces(db, campaignId, String(trip!.id))))!.get(group)!;
  await ctx.as('gm', showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
}
/** The rows as the database sends them. */
const raw = (ctx: ScenarioContext, m: March, who: Who, asPlayer?: Who) =>
  ctx.read(who, async (db) => ((await db.rpc('map_ways_for_players', { campaign: m.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) })).data ?? []) as Row[]);
/** The ways with a spot, by their pack ids, each with its spot; `here` is the group's own place, the row with no way. */
async function spots(ctx: ScenarioContext, m: March, who: Who = 'playerA', asPlayer?: Who): Promise<Record<string, [number, number]>> {
  const rows = await raw(ctx, m, who, asPlayer);
  const routes = await ctx.read('gm', async (db) => rowsOf(await readEntries(db, { packIds: [m.packId], kinds: ['route'] })));
  return Object.fromEntries(rows.map((r) => [r.route_id === null ? 'here' : routes!.find((e) => e.id === r.route_id)?.packEntryId ?? 'a way of no route', [Number(r.x), Number(r.y)]] as [string, [number, number]]).sort(([a], [b]) => a.localeCompare(b)));
}
const HUT_AND_FORD = { here: SPOT['rm-camp']!, 'to-ford': SPOT['rm-ford']!, 'to-hut': SPOT['rm-hut']!, 'to-hut-by-boat': SPOT['rm-hut']! };

export const scenarios: Scenario[] = [
  {
    says: "a player's map tells the spot of the place they are at and of a place that a way in that player's own list leads to, and never of a hidden way, a way not open yet, a way that leads elsewhere, a place whose whereabouts the pack keeps or a place no way reaches",
    mirrors,
    async run(ctx) {
      const m = await atTheCamp(ctx);
      expect(await raw(ctx, m, 'playerA'), `no map shown, nothing of the camp shown (${ctx.side})`).toEqual([]);
      await eye(ctx, m, true);
      expect(await raw(ctx, m, 'playerA'), `nothing of the camp shown (${ctx.side})`).toEqual([]);
      await eye(ctx, m, false);
      await showHere(ctx, m);
      expect(await raw(ctx, m, 'playerA'), `the map not shown (${ctx.side})`).toEqual([]);
      await eye(ctx, m, true);
      expect(await spots(ctx, m), ctx.side).toEqual(HUT_AND_FORD);

      // Each row but the own place's is a way of the list, and holds the group, the way and the spot, and nothing else.
      const rows = await raw(ctx, m, 'playerA');
      const listed = (await ctx.read('playerA', (db) => loadWaysOn(db, m.campaign.id)))!.map((w) => w.routeId);
      expect(rows.filter((r) => r.route_id !== null && !listed.includes(String(r.route_id))), `in the list (${ctx.side})`).toEqual([]);
      expect(rows.filter((r) => r.route_id === null), `one own place (${ctx.side})`).toHaveLength(1);
      for (const row of rows) expect(Object.keys(row).sort(), ctx.side).toEqual(['group_number', 'route_id', 'x', 'y']);
      const others = ['rm-well', 'rm-shrine', 'rm-later', 'rf-isle', 'rm-den'].flatMap((id) => SPOT[id]!.map(String));
      expect(others.filter((n) => readText(rows).includes(n)), `another place's spot (${ctx.side})`).toEqual([]);
      expect(await ctx.read('playerA', (db) => loadMapWays(db, m.campaign.id)), `as the app reads it (${ctx.side})`).toHaveLength(4);

      await eye(ctx, m, false);
      expect(await raw(ctx, m, 'playerA'), `the map hidden again (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'the spot of a hidden way comes when the GM shows the way, and goes when the GM hides it again',
    mirrors,
    async run(ctx) {
      const m = await atTheCamp(ctx);
      await eye(ctx, m, true);
      await showHere(ctx, m);
      await reveal(ctx, m, 'to-well', true);
      expect(await spots(ctx, m), `shown (${ctx.side})`).toEqual({ ...HUT_AND_FORD, 'to-well': SPOT['rm-well'] });
      await reveal(ctx, m, 'to-well', false);
      expect(await spots(ctx, m), `hidden again (${ctx.side})`).toEqual(HUT_AND_FORD);
    },
  },
  {
    says: "each player's map has the spots of their own group's ways alone; the GM who reads as a player gets that player's, and nobody else can ask for them",
    mirrors,
    async run(ctx) {
      const m = await atTheCamp(ctx);
      const campaignId = m.campaign.id;
      const ash = await ctx.build.character(m.campaign, { owner: 'playerB', name: 'Ash of the Low Road' });
      // Ash's group stands at the ford, whose way leads to the shrine; it is the same map.
      await ctx.as('playerB', chooseGroup, { character: { id: ash.id, campaignId, ownerUserId: ash.ownerId }, group: null });
      const ford = { ...(await placeOf(ctx, m, 'rm-ford')), campaignId, name: 'Heron ford' };
      await ctx.build.visit(ford, { group_number: 2 });
      await eye(ctx, m, true);
      await showHere(ctx, m, 1);
      expect(await raw(ctx, m, 'playerB'), `the other group, nothing of the ford shown to it (${ctx.side})`).toEqual([]);
      await showHere(ctx, m, 2);
      const theirs = { here: SPOT['rm-ford'], 'ford-to-shrine': SPOT['rm-shrine'], 'to-ford': SPOT['rm-camp'] };
      expect(await spots(ctx, m, 'playerB'), `the other group (${ctx.side})`).toEqual(theirs);
      expect(await spots(ctx, m, 'playerA'), `the first group (${ctx.side})`).toEqual(HUT_AND_FORD);
      expect(await spots(ctx, m, 'gm', 'playerA'), `the GM as the first (${ctx.side})`).toEqual(HUT_AND_FORD);
      expect(await spots(ctx, m, 'gm', 'playerB'), `the GM as the other (${ctx.side})`).toEqual(theirs);
      expect(await raw(ctx, m, 'playerA', 'playerB'), `one player as another (${ctx.side})`).toEqual([]);
      expect(await raw(ctx, m, 'outsider'), `someone outside (${ctx.side})`).toEqual([]);
      expect(await raw(ctx, m, 'outsider', 'playerA'), `someone outside, as a player (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the spot of the place a group has come to waits until the GM shows something of that place, though the last place's map is still up, and never comes for a place whose whereabouts the pack keeps",
    mirrors,
    async run(ctx) {
      const m = await atTheCamp(ctx);
      await eye(ctx, m, true);
      await showHere(ctx, m);
      const goTo = async (id: string, name: string) => ctx.build.visit({ ...(await placeOf(ctx, m, id)), campaignId: m.campaign.id, name });
      const maps = async () => ((await ctx.read('playerA', async (db) => (await db.rpc('map_for_players', { campaign: m.campaign.id })).data)) ?? []) as Row[];

      await goTo('rm-ford', 'Heron ford');
      expect(await maps(), `the camp's map is still up (${ctx.side})`).toHaveLength(1);
      expect(await raw(ctx, m, 'playerA'), `nothing of the ford shown (${ctx.side})`).toEqual([]);
      await showHere(ctx, m);
      expect((await spots(ctx, m)).here, `the ford shown (${ctx.side})`).toEqual(SPOT['rm-ford']);

      await goTo('rm-den', 'Otter den');
      await showHere(ctx, m);
      // The GM ties the map to the den's own place: it is up there, and so the pin behind it could be told.
      const den = await placeOf(ctx, m, 'rm-den');
      const [row] = await ctx.stored('places', { id: den.id });
      await ctx.as('gm', setPlaceMap, { campaignId: m.campaign.id, place: { id: den.id, version: Number(row!.version) }, assetId: m.assetId });
      expect(await maps(), `the map is up at the den (${ctx.side})`).toHaveLength(1);
      expect((await raw(ctx, m, 'playerA')).filter((r) => r.route_id === null), `the den shown (${ctx.side})`).toEqual([]);
      expect(readText(await raw(ctx, m, 'playerA')), `the den shown (${ctx.side})`).not.toContain(String(SPOT['rm-den']![0]));

      // Back at the camp, the den is the far end of a way of the list, and still has no spot there.
      await goTo('rm-camp', 'Eel camp');
      const camp = await placeOf(ctx, m, 'rm-camp');
      const [at] = await ctx.stored('places', { id: camp.id });
      await ctx.as('gm', setPlaceMap, { campaignId: m.campaign.id, place: { id: camp.id, version: Number(at!.version) }, assetId: m.assetId });
      await showHere(ctx, m);
      const listed = await spots(ctx, m);
      expect(listed['to-hut'], `the ways have their spots again (${ctx.side})`).toEqual(SPOT['rm-hut']);
      expect(listed['to-den'], `the way to the den (${ctx.side})`).toBeUndefined();
      expect(readText(await raw(ctx, m, 'playerA')), `the way to the den (${ctx.side})`).not.toContain(String(SPOT['rm-den']![0]));
    },
  },
  {
    says: 'the spot of the own place never comes for a place taken back, a place of a pack no longer attached, or a place the pack no longer holds',
    mirrors,
    async run(ctx) {
      const undone = await atTheCamp(ctx);
      await eye(ctx, undone, true);
      await showHere(ctx, undone);
      expect((await spots(ctx, undone)).here, `before (${ctx.side})`).toEqual(SPOT['rm-camp']);
      await ctx.read('gm', async (db) => db.from('places').update({ undone: true }).eq('id', undone.camp.id).select('undone'));
      expect(await raw(ctx, undone, 'playerA'), `the place taken back (${ctx.side})`).toEqual([]);

      const off = await atTheCamp(ctx);
      await eye(ctx, off, true);
      await showHere(ctx, off);
      const [link] = await ctx.stored('campaign_packs', { campaign_id: off.campaign.id, pack_id: off.packId });
      await ctx.as('gm', detachPack, { campaignId: off.campaign.id, campaignPackId: String(link!.id) });
      expect(await raw(ctx, off, 'playerA'), `the pack not attached (${ctx.side})`).toEqual([]);

      // A place the group came to under an id its pack has no entry for, with a pin for that id and a piece of the GM's.
      const gone = await atTheCamp(ctx, { pins: [...PINS, { locationId: 'rm-gone', x: 91.25, y: 92.5 }] });
      await eye(ctx, gone, true);
      const campaignId = gone.campaign.id;
      const [camp] = await ctx.stored('places', { id: gone.camp.id });
      const place = await ctx.build.place(gone.campaign, { name: 'Lost stage', pack_id: gone.packId, pack_entry_id: 'rm-gone', map_asset_id: String(camp!.map_asset_id) });
      await ctx.build.visit({ ...place, campaignId, name: 'Lost stage' });
      await ctx.as('gm', addPiece, { campaignId, placeId: place.id, kind: 'clue', text: 'A broken post.' });
      await showHere(ctx, gone);
      // The map is up there, so the pin behind it could be told.
      const maps = await ctx.read('playerA', async (db) => (await db.rpc('map_for_players', { campaign: campaignId })).data as Row[] | null);
      expect(maps, `its map is up (${ctx.side})`).toHaveLength(1);
      expect(await raw(ctx, gone, 'playerA'), `the pack no longer holds it (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a pin with no spot on the picture gives nothing and the first pin of a place counts, and a copy that does not say which map of the pack it is has no spots',
    mirrors,
    async run(ctx) {
      const odd = [null, 'rm-ford', { locationId: 5, x: 31, y: 32 },{ locationId: 'rm-ford', x: '31', y: 32 }, { locationId: 'rm-ford', x: 131, y: 32 }, { locationId: ' rm-hut ', x: 0, y: 100 }, { locationId: 'rm-hut', x: 21, y: 22 }];
      const m = await atTheCamp(ctx, { pins: odd });
      await eye(ctx, m, true);
      await showHere(ctx, m);
      expect(await spots(ctx, m), ctx.side).toEqual({ 'to-hut': [0, 100], 'to-hut-by-boat': [0, 100] });

      const old = await atTheCamp(ctx, { keepsMap: false });
      await eye(ctx, old, true);
      await showHere(ctx, old);
      expect((await ctx.read('playerA', (db) => loadWaysOn(db, old.campaign.id)))?.length, `its ways are listed (${ctx.side})`).toBeGreaterThan(0);
      expect(await raw(ctx, old, 'playerA'), `the old copy (${ctx.side})`).toEqual([]);

      const noList = await atTheCamp(ctx, { pins: { locationId: 'rm-hut', x: 1, y: 1 } });
      await eye(ctx, noList, true);
      await showHere(ctx, noList);
      expect(await raw(ctx, noList, 'playerA'), `pins that are no list (${ctx.side})`).toEqual([]);
    },
  },
];
