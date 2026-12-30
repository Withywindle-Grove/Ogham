// "The Gull Tower", the invented dungeon the door and way scenarios play in (dungeonDoors.scenario.ts, #1791;
// renamedWays.scenario.ts, #1822; hiddenWays.scenario.ts, #2025; doorsAfterUpdates.scenario.ts, #1955): its pack, its ground floor's map, and the steps a scenario starts from. It meets the database only through the ScenarioContext.
import { expect } from 'vitest';
import { loadBigMapLevels } from '../../modules/expedition/bigMap.ts';
import { addLevelGrid, loadLevelForPlayers, placeParty, sendLevelView, setLevelView, stepParty, type GridDoor, type GridWall, type MoveSight, type Square } from '../../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../../modules/expedition/dungeonTurn.ts';
import { doorsToSend, sendDoors } from '../../modules/expedition/levelDoors.ts';
import { placeFromPack } from '../../modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, showPiece } from '../../modules/expedition/placePlay.ts';
import { asOfGrid, loadTakeBacks } from '../../modules/expedition/takeBacks.ts';
import { attachPack, loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { readEntries, rowsOf } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import type { ScenarioContext } from './scenario.ts';

export type Entry = Record<string, unknown> & { id: string };

/** An upright line between columns x-1 and x on row y, with the two squares it touches. */
export const upright = (x: number, y: number): GridWall => ({ line: [[x, y], [x, y + 1]], squares: [[x - 1, y], [x, y]] });
/** The ground floor, 9 by 2 squares in three rooms of 3 columns: the hall, the store and the cistern. */
export const SIZE = { width: 9, height: 2, feet: 5, pixels: 70 };
/** The hall's door to the store, and the store's to the cistern: each on row 0, over a wall on row 1. */
export const STORE_DOOR: GridDoor = { ...upright(3, 0), closed: true };
export const CISTERN_DOOR: GridDoor = { ...upright(6, 0), closed: true };
export const WALLS = [upright(3, 1), upright(6, 1)];
export const HALL_AND_STORE: Square[] = [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]];

export const PLACES: Entry[] = [
  { id: 'gt-moor', name: 'The moor', type: 'area' },
  { id: 'gt', name: 'The Gull Tower', type: 'area' },
  { id: 'gt-ground', name: 'Ground floor', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt' } },
  { id: 'gt-hall', name: 'Gate hall', type: 'room', parentId: 'gt-ground', key: '1' },
  { id: 'gt-store', name: 'Store', type: 'room', parentId: 'gt-ground', key: '2' },
  { id: 'gt-cistern', name: 'Cistern', type: 'room', parentId: 'gt-ground', key: '3' },
  { id: 'gt-cellar', name: 'Cellar', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' } },
];
const travel = { value: 1, unit: 'turn' };
export const ROAD: Entry = { id: 'gt-road', from: 'gt-moor', to: 'gt-hall', type: 'road', toSquare: { x: 0, y: 0 }, travel };
export const STORE_WAY: Entry = { id: 'gt-store-way', from: 'gt-hall', to: 'gt-store', type: 'door', door: { x: 3, y: 0.5 }, travel };
export const CISTERN_WAY: Entry = { id: 'gt-cistern-way', from: 'gt-store', to: 'gt-cistern', type: 'secret', hidden: true, door: { x: 6, y: 0.5 }, travel };
export const STAIR: Entry = { id: 'gt-stair', from: 'gt-hall', to: 'gt-cellar', type: 'stairs', travel };
/** A hidden way into the cellar alone: the ground floor has no part in it. */
export const TUNNEL: Entry = { id: 'gt-tunnel', from: 'gt-moor', to: 'gt-cellar', type: 'secret', hidden: true, toSquare: { x: 1, y: 1 }, travel };

export interface Tower {
  campaign: CampaignHandle;
  packId: string;
  ground: PlaceHandle;
  /** Player A's character. */
  wren: CharacterHandle;
}

/** The tower's pack at a version, as the app reads its file; `more`: other lists of the file (its parts, options, patches). */
export function towerPack(routes: Entry[], places: Entry[] = PLACES, version = '1.0.0', more: Record<string, unknown> = {}): ReadPack {
  const items = [{ id: 'gt-key', name: 'Brass key', category: 'gear' }];
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'gull-tower', name: 'The Gull Tower', version, kind: 'adventure' }, locations: places, routes, items, ...more }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign with the tower's pack and its ground floor's place; `groundId`: the id that place was made under. */
export async function tower(ctx: ScenarioContext, routes: Entry[], { places = PLACES, groundId = 'gt-ground', more = {} as Record<string, unknown> } = {}): Promise<Tower> {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: towerPack(routes, places, undefined, more) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const ground = await ctx.build.place(campaign, { name: 'Ground floor', pack_id: packId, pack_entry_id: groundId });
  return { campaign, packId, ground, wren };
}

/** The ground floor's map kept beside its place, as place.addGrid does; its grid's id. */
export async function keepMap(ctx: ScenarioContext, t: Tower, doors: readonly GridDoor[], walls: readonly GridWall[] = WALLS): Promise<string> {
  const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
  return (await ctx.as('gm', addLevelGrid, { campaignId: t.campaign.id, placeId: t.ground.id, assetId: map.id, ...SIZE, walls, doors })).id;
}

/** A level as Player A's device reads it, and the lines of its doors or walls, to compare. */
export const level = async (ctx: ScenarioContext, gridId: string) => (await ctx.read('playerA', (db) => loadLevelForPlayers(db, gridId)))!;
export const linesOf = (pieces: readonly { line: unknown }[]) => pieces.map((p) => JSON.stringify(p.line));

/** The party walks from the hall into the store and sees both doors; `sight`: what the GM's device sends of them. */
export async function walkIn(ctx: ScenarioContext, t: Tower, gridId: string, sight?: MoveSight) {
  await ctx.as('gm', placeParty, { campaignId: t.campaign.id, group: 1, gridId, at: [0, 0] });
  await ctx.as('gm', stepParty, { campaignId: t.campaign.id, group: 1, gridId, path: HALL_AND_STORE, ...(sight ? { sight } : {}) });
}

/** The players' painted copy of a level sent as the GM's device sends it, from the take-backs counted now (#1925); tied to
 *  group 1, or in the place of `replaces`. Gives back the copy's id. */
export async function sendCopy(ctx: ScenarioContext, campaignId: string, gridId: string, words: string, replaces: string | null = null): Promise<string> {
  const asOf = asOfGrid(await ctx.read('gm', (db) => loadTakeBacks(db, campaignId)), gridId);
  const image = new Blob([words], { type: 'image/png' });
  const copy = await ctx.as('gm', sendLevelView, { campaignId, gridId, viewAssetId: replaces, asOf, name: 'Map', image });
  if (!replaces) await ctx.as('gm', setLevelView, { campaignId, gridId, group: 1, assetId: copy, asOf });
  return copy;
}

/** The tower's places, the hall and the store with a look to show: players are sent no way on until one is shown. */
export const PLACES_WITH_LOOKS = PLACES.map((p) => (p.id === 'gt-hall' || p.id === 'gt-store' ? { ...p, playerView: { text: 'Nets on hooks.' } } : p));

export interface Hall extends Tower {
  hall: PlaceHandle;
  gridId: string;
  expeditionId: string;
}

/** The party in the hall, something of it shown to them (without that, players are sent no way on), the map kept. */
export async function inTheHall(ctx: ScenarioContext, routes: Entry[], { places = PLACES_WITH_LOOKS, more = {} as Record<string, unknown> } = {}): Promise<Hall> {
  const t = await tower(ctx, routes, { places, more });
  const campaignId = t.campaign.id;
  const hall = { ...(await placeOf(ctx, t, 'gt-hall')), campaignId, name: 'Gate hall' };
  const gridId = await keepMap(ctx, t, [STORE_DOOR]);
  await ctx.build.visit(hall);
  const [trip] = await ctx.stored('expeditions', { campaign_id: campaignId });
  const expeditionId = String(trip!.id);
  const visit = (await ctx.read('gm', (db) => loadGroupPlaces(db, campaignId, expeditionId)))!.get(1)!;
  await ctx.as('gm', showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
  return { ...t, hall, gridId, expeditionId };
}

/** The campaign's place of one of the pack's. */
export async function placeOf(ctx: ScenarioContext, t: Tower, id: string): Promise<{ id: string }> {
  const entry = entryByRef(await ctx.read('gm', (db) => loadCampaignEntries(db, t.campaign.id, undefined, async () => {})), 'location', id);
  return ctx.as('gm', placeFromPack, { campaignId: t.campaign.id, entry: entry! });
}

/** The GM shows a way to the players, or hides it again. */
export const reveal = (ctx: ScenarioContext, t: Tower, route: string, shown: boolean) => ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route, label: '2. Store', shown });

/** The pack ids of the ways Player A is sent. */
export async function sent(ctx: ScenarioContext, t: Tower): Promise<string[]> {
  const ways = await ctx.read('playerA', (db) => loadWaysOn(db, t.campaign.id));
  const routes = await ctx.read('gm', async (db) => rowsOf(await readEntries(db, { packIds: [t.packId], kinds: ['route'] })));
  if (!ways || !routes) throw new Error(`The ways could not be read (${ctx.side})`);
  return ways.map((w) => routes.find((r) => r.id === w.routeId)?.packEntryId ?? 'a way of no route').sort();
}

/** What the GM's device has to send of the dungeon's doors when it opens the map; `groundId`: the ground floor's id in the pack. */
export const readTies = (ctx: ScenarioContext, t: Tower, groundId = 'gt-ground') =>
  ctx.read('gm', async (db) => {
    const dungeon = await loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: groundId } });
    return dungeon && dungeon !== 'none' ? doorsToSend(t.campaign.id, dungeon) : [];
  });

/** The dungeon's doors sent as the GM's device sends them then; `levels`: how many keep a map. */
export async function sendTies(ctx: ScenarioContext, t: Tower, levels = 1, groundId?: string) {
  const inputs = await readTies(ctx, t, groundId);
  expect(inputs).toHaveLength(levels);
  for (const input of inputs) await ctx.as('gm', sendDoors, input);
}
