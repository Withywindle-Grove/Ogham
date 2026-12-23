// @vitest-environment jsdom
// A place made from a pack remembers its region, wherever on the GM's Scene it is made (#2085): from the town's list and
// from the dungeon map, as from the place picker. The groups' own screen (`PartyGroups`) is drawn, so the setting's
// regional tables go the whole way down to the tap. On the stand-in database; every place and table is invented. In plain
// words:
//   * a pack's shop shown to players from the town's list is made with the region of its encounter check;
//   * a place in town made by the eye on one of its parts is too;
//   * a room the party is put down in on the dungeon map is too;
//   * a place whose check names no region's table has none.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;

// jsdom measures nothing: the map's frame and its picture are both 1,000 by 600 here, so a square is 100 px.
const restore: (() => void)[] = [];
function fake<T extends object>(proto: T, key: string, get: (this: HTMLElement) => number) {
  const before = Object.getOwnPropertyDescriptor(proto, key);
  Object.defineProperty(proto, key, { configurable: true, get });
  restore.push(() => (before ? Object.defineProperty(proto, key, before) : delete (proto as Record<string, unknown>)[key]));
}
beforeAll(() => {
  fake(HTMLElement.prototype, 'clientWidth', function () {
    return this.classList.contains('map-picture') ? 1000 : 0;
  });
  fake(HTMLElement.prototype, 'clientHeight', function () {
    return this.classList.contains('map-picture') ? 600 : 0;
  });
  fake(HTMLImageElement.prototype, 'naturalWidth', () => 1000);
  fake(HTMLImageElement.prototype, 'naturalHeight', () => 600);
});
afterAll(() => restore.forEach((undo) => undo()));

const LOW_FEN = { encounterCheck: { tableRef: 'fen:enc-low-fen' } };
const NO_REGION = { encounterCheck: { tableRef: 'fen:enc-barge' } };

const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });

/** One pack: the setting's rules with the low fen's table, the town of Reedmouth, and the Gull Tower with one level's map. */
beforeEach(async () => {
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  world.addCharacter(campaign, 'Wenna', { ownerId: gmId });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'The Fen', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'The Fen', option_choices: {}, overrides: {}, priority: 1 });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    wildEncounters: { regionalTables: { 'low-fen': 'enc-low-fen' } },
    exploration: { modes: [{ id: 'delve', name: 'Dungeon', pace: 'turn', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: { kind: 'perStep', formula: '60', unit: 'ft' } }] },
  });
  entry('location', 'reedmouth', 'Reedmouth', { type: 'area', settlement: { size: 'small town' }, playerView: { text: 'Smoke over reed roofs.' } });
  entry('location', 'market', 'The Reed Market', { type: 'location', parentId: 'reedmouth', key: '1', identity: 'Open stalls.', ...LOW_FEN });
  entry('shop', 'reed-market', 'The Reed Market', { locationId: 'market' });
  entry('location', 'chapel', 'The Lantern Chapel', { type: 'location', parentId: 'reedmouth', key: '2', playerView: { text: 'A squat stone chapel.' }, ...LOW_FEN });
  entry('location', 'barge', 'The Old Barge', { type: 'location', parentId: 'reedmouth', key: '3', identity: 'It leaks.', ...NO_REGION });
  entry('shop', 'barge-shop', 'The Old Barge', { locationId: 'barge' });
  entry('location', 'gt', 'The Gull Tower', { type: 'area' });
  entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', exploration: 'dungeon', vtt: { file: 'maps/gull.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }] } });
  entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1', ...LOW_FEN });
  world.signInAs(gmId);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The party moves to a place of the pack, and the GM's Scene is drawn there. */
async function at(id: string) {
  const found = world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
  const moved = await runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: id, name: String(found.name), data: found.data as Record<string, unknown> } });
  if (!moved.ok) throw new Error(moved.message);
}
const draw = () =>
  render(
    <ToastHost>
      <PartyGroups db={world.db} user={gm} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
    </ToastHost>,
  );

/** The region kept on the campaign's place for a pack place: null for none, undefined while the place is not made. */
const regionOf = (id: string) => world.tables.places.find((p) => p.pack_entry_id === id && !p.undone)?.region_id;
const eyeOf = async (name: string) => within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('switch', { name: `Shown to players: ${name}` });

describe('the region of a place made on the GM’s Scene (#2085)', () => {
  // Purpose: showing a pack's shop from the town's list makes its place, with the region its check names; a shop whose
  // check names no region's table has none.
  it.fails('is kept on a shop made by its eye in the town’s list', async () => {
    await at('reedmouth');
    draw();
    const user = userEvent.setup();
    await user.click(await eyeOf('3. The Old Barge'));
    await waitFor(() => expect(regionOf('barge')).toBeNull());
    await user.click(await eyeOf('1. The Reed Market'));
    await waitFor(() => expect(regionOf('market')).toBeDefined());
    expect(regionOf('market')).toBe('low-fen');
  });

  // Purpose: the eye on a part of a place in town, never made before, makes the place with its region too.
  it.fails('is kept on a place in town made by the eye on one of its parts', async () => {
    await at('reedmouth');
    draw();
    const user = userEvent.setup();
    await user.click(await within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('button', { name: 'Open 2. The Lantern Chapel' }));
    await user.click(await screen.findByRole('switch', { name: 'Shown to players: the description' }));
    await waitFor(() => expect(regionOf('chapel')).toBeDefined());
    expect(regionOf('chapel')).toBe('low-fen');
  });

  // Purpose: the party put down in a room on the dungeon map makes the room's place, with its region.
  it.fails('is kept on a room the party is put down in on the dungeon map', async () => {
    await at('gt-ground');
    const place = world.tables.places.find((p) => p.pack_entry_id === 'gt-ground')!;
    Object.assign(place, { map_asset_id: 'asset-ground' });
    world.tables.assets.push({ id: 'asset-ground', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
    world.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: place.id, asset_id: 'asset-ground', width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], replaced: false, undone: false, version: 1 });
    await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['a map']));
    draw();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /show the map whole$/ }));
    const img = await screen.findByAltText('Ground floor, the map');
    act(() => {
      fireEvent.load(img);
    });
    // The party has no marker on the level yet: a tap on a square puts it there, here in room 1.
    await screen.findByText('The party has no marker on this level yet. Tap a square to put it there.');
    const frame = document.querySelector('.big-map__frame')!;
    const square = { clientX: 150, clientY: 150 };
    fireEvent.pointerDown(frame, { pointerId: 5, button: 0, ...square });
    fireEvent.pointerUp(frame, { pointerId: 5, ...square });
    await screen.findByText('The party is in 1. Gate hall');
    expect(regionOf('gt-1')).toBe('low-fen');
  });
});
