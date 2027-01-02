// @vitest-environment jsdom
// Levels and the ways between them, and the GM putting the party anywhere (dungeon-maps DM4's party.place, DM7; user
// stories 19-21, 40-42; frames 82-5 and 82-9 of december/82, redrawn and approved 17 Dec 2026; #960), on the stand-in
// database. Every map, place and person is invented ("The Gull Tower"). jsdom measures nothing: the frame and the
// picture are both 1,000 by 600 here, so the map opens fitted at its own size and a square is 100 px.
// In plain words:
//   * a plan that ends on a way between levels, or a marker that stands on one, shows a small group at the stair, each way
//     named up or down by the pack's order of the levels (lowest first); a tap makes the way part of the plan and moves
//     nobody, a second tap takes it out (pts-20; 97-G64; #1792);
//   * a way to a level with no map file stays a button and says why in a pop-up;
//   * a marker held still, then dragged and let go, is put down there: no path, no feet, no time; a room becomes the
//     party's place, its plan ends, and the toast says so with Undo;
//   * on a level where the party has no marker, a tap on a square at any zoom puts it there, and that level becomes the
//     party's place;
//   * the party put in a room picked from the list, on a level with a grid, sets the marker down on the room's number
//     square.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels } from '../modules/expedition/bigMap.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { HOLD_MS } from '../ui/useMarkerDrag.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { markAtRoom } from './DungeonMapWays.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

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

let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const db = () => world.db as unknown as Db;

/**
 * The tower, levels in the pack's order, lowest first: Cellar, Ground floor, Roof. Both the cellar and the ground floor
 * keep a 10 by 6 grid of 5 ft squares; the roof has no map file. Room 1 is the ground floor's top-left 4 by 4. Stairs
 * join the ground floor's [9, 1] and the cellar's [2, 2]; a ladder joins the ground floor's [9, 4] and the roof.
 */
beforeEach(async () => {
  forgetCampaignSetting();
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
  entry('location', 'gt', 'The Gull Tower', { type: 'area' });
  entry('location', 'gt-cellar', 'Cellar', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' } });
  entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }] } });
  entry('location', 'gt-roof', 'Roof', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-roof.uvtt' } });
  entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1' });
  entry('route', 'gt-stairs', 'gt-stairs', { type: 'stairs', from: 'gt-ground', to: 'gt-cellar', fromSquare: { x: 9, y: 1 }, toSquare: { x: 2, y: 2 }, travel: { value: 1, unit: 'turn' } });
  entry('route', 'gt-ladder', 'gt-ladder', { type: 'stairs', from: 'gt-ground', to: 'gt-roof', fromSquare: { x: 9, y: 4 }, toSquare: { x: 1, y: 1 }, travel: { value: 1, unit: 'turn' } });
  for (const [level, name] of [['ground', 'Ground floor'], ['cellar', 'Cellar']] as const) {
    world.tables.places.push({ id: `p-${level}`, campaign_id: campaign, name, description: '', pack_id: 'pack-gull', pack_entry_id: `gt-${level}`, map_asset_id: `asset-${level}`, version: 1, undone: false });
    world.tables.assets.push({ id: `asset-${level}`, campaign_id: campaign, kind: 'map', name, visibility: 'gm' });
    world.tables.level_grids.push({ id: `grid-${level}`, campaign_id: campaign, place_id: `p-${level}`, asset_id: `asset-${level}`, width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], replaced: false, undone: false, version: 1 });
  }
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.signInAs(gmId);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['a map']));
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-cellar`, new Blob(['a map']));
  // The party, Wenna in it, stands in the ground floor's corridor.
  world.tables.actors.push({ id: 'wenna', campaign_id: campaign, name: 'Wenna', kind: 'pc', owner_type: 'user', owner_user_id: gmId, approval: 'approved', status: 'active' });
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[7, 1]], at_col: 7, at_row: 1, feet: 0, clock_seconds: 0, explored: [[7, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function open(entryId = 'gt-ground', page: { group?: number; expeditionId?: string } = {}) {
  return render(
    <ToastHost>
      <DungeonMap
        db={db()}
        user={gm()}
        campaignId={campaign}
        place={{ pack: { packId: 'pack-gull', entryId } }}
        group={1}
        perStep={{ formula: 'speed', familiarFormula: null, unit: 'ft' }}
        members={[{ id: 'wenna', name: 'Wenna', speed: 100 }]}
        turnAt={0}
        keyOf={(id) => (id === 'gt-ground' ? [{ number: '1', name: 'Gate hall' }] : [])}
        onNextTurn={() => true}
        onClose={() => undefined}
        {...page}
      />
    </ToastHost>,
  );
}

/** The map once the level's picture has come. */
async function loaded(level = 'Ground floor') {
  const img = await screen.findByAltText(`${level}, the map`);
  act(() => {
    fireEvent.load(img);
  });
  return document.querySelector('.big-map__frame') as HTMLElement;
}

/** A square's middle in the frame (100 px a square, fitted at its own size). */
const at = (x: number, y: number) => ({ clientX: x * 100 + 50, clientY: y * 100 + 50 });

/** Drags the party's marker from [7, 1] to a square; `hold`: held still past HOLD_MS first (82-9). */
async function drag(frame: HTMLElement, x: number, y: number, hold = false) {
  const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to draw a plan' });
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...at(7, 1) });
  if (hold) now += HOLD_MS + 100;
  fireEvent.pointerMove(frame, { pointerId: 1, ...at(x, y) });
  fireEvent.pointerUp(frame, { pointerId: 1, ...at(x, y) });
}

/** The small group at the stair. */
const STAIRS = { name: 'Ways from here' };
/** The party's plan as the database holds it; null: none stands. */
async function plan() {
  const { data } = await world.db.rpc('group_plans_now', { campaign } as never);
  const row = (data as unknown as { path: number[][]; way: string | null }[])[0];
  return row ? { path: row.path, way: row.way } : null;
}
const live = () => world.tables.grid_moves.filter((m) => m.id !== 'move-start' && !m.undone);
const placeOf = (entryId: string) => world.tables.places.find((p) => p.pack_entry_id === entryId && !p.undone);
const partyAt = () => world.tables.group_places.filter((g) => !g.undone && !g.moved_on).map((g) => world.tables.places.find((p) => p.id === g.place_id)?.pack_entry_id);

describe('the group at the stair (pts-20; 97-G64)', () => {
  const stairs = () => screen.findByRole('group', STAIRS);
  const way = (name: string) => within(screen.getByRole('group', STAIRS)).getByRole('button', { name });
  const foot = () => document.querySelector('.gm-map__feet')?.textContent;

  // Purpose: a plan that ends on the stair offers the far level by direction, with no pop-up; a tap makes the way part of
  // the plan, one square more, and moves nobody; a second tap takes it out again.
  it('puts the way in the plan with a tap and takes it out with a second, and nobody moves', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    await drag(frame, 9, 1);
    expect(within(await stairs()).getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])).toEqual([['Down to Cellar', 'false']]);
    expect(screen.queryByRole('dialog', { name: /stairs/i })).toBeNull();
    expect(foot()).toBe('90 of 100 ft left');
    await user.click(way('Down to Cellar'));
    await waitFor(async () => expect(await plan()).toEqual({ path: [[8, 1], [9, 1]], way: 'gt-stairs' }));
    expect(way('Down to Cellar').getAttribute('aria-pressed')).toBe('true');
    expect(foot()).toBe('85 of 100 ft left');
    await user.click(way('Down to Cellar'));
    await waitFor(async () => expect(await plan()).toEqual({ path: [[8, 1], [9, 1]], way: null }));
    expect(way('Down to Cellar').getAttribute('aria-pressed')).toBe('false');
    expect([live(), partyAt()]).toEqual([[], ['gt-ground']]);
  });

  // Purpose: a plan that ends beside the stair offers no way.
  it('is not there for a plan that ends elsewhere', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 8, 1);
    await waitFor(async () => expect(await plan()).toEqual({ path: [[8, 1]], way: null }));
    expect(screen.queryByRole('group', STAIRS)).toBeNull();
  });

  // Purpose: a party that stands on the stair with no plan can take it too: the way alone is the plan, and a second tap
  // leaves no plan.
  it('offers the way to a marker that stands on the stair', async () => {
    const user = userEvent.setup();
    Object.assign(world.tables.grid_moves[0]!, { path: [[9, 1]], at_col: 9, explored: [[9, 1]] });
    open();
    await loaded();
    await stairs();
    await user.click(way('Down to Cellar'));
    await waitFor(async () => expect(await plan()).toEqual({ path: [], way: 'gt-stairs' }));
    expect(foot()).toBe('95 of 100 ft left');
    await user.click(way('Down to Cellar'));
    await waitFor(async () => expect(await plan()).toBeNull());
    expect(live()).toEqual([]);
  });

  // Purpose (hard rule 10): a way to a level with no map file stays a button and says why in a pop-up; the plan stays as
  // it was drawn.
  it('explains a way to a level with no map file, and leaves the plan', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    await drag(frame, 9, 4);
    await stairs();
    await user.click(way('Up to Roof'));
    expect(await screen.findByText('Roof has no map file yet. Add it on the level’s place page, then take the way.')).toBeTruthy();
    expect(await plan()).toMatchObject({ way: null });
    expect(live()).toEqual([]);
  });
});

describe('the GM puts the party anywhere (82-9, stories 19, 21)', () => {
  // Purpose (stories 19, 21): held still, then let go in room 1, the marker is put down there with no path, no feet
  // and no time; the room becomes the party's place; the toast says so with Undo.
  it('puts a held marker down anywhere, with no feet and no time', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    await drag(frame, 2, 1, true);
    await screen.findByText('The party is in 1. Gate hall');
    expect(screen.getByText('Put there by the GM. No time passed; nothing was checked.')).toBeTruthy();
    const placed = live();
    expect(placed.map((m) => [m.kind, m.at_col, m.at_row, m.feet, m.clock_seconds])).toEqual([['place', 2, 1, 0, 0]]);
    expect(partyAt()).toEqual(['gt-1']);
    expect(world.tables.events.some((e) => e.type === 'clock.advance')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(live()).toHaveLength(0));
    expect(partyAt()).toEqual(['gt-ground']);
  });

  // Purpose (#2808): a group that stands in another hex, put down here from another group's page, stands on this hex's
  // ground, so its later checks do not go by the ground it left.
  it('stores this hex’s terrain for a group put down from another hex', async () => {
    forgetPackPlaces();
    const tower = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt')!;
    Object.assign(tower, { data: { ...(tower.data as object), hex: '0102', terrain: 'crag' } });
    world.tables.library_entries.push({ ...tower, id: 'entry-reeds', pack_entry_id: 'reeds', name: 'Reed hex', data: { id: 'reeds', name: 'Reed hex', type: 'location', hex: '0101', terrain: 'bog' } });
    world.tables.places.push({ ...world.tables.places[0]!, id: 'p-reeds', name: 'Reed hex', pack_entry_id: 'reeds', map_asset_id: null });
    Object.assign(world.tables.group_places[0]!, { place_id: 'p-reeds' });
    world.tables.travel_groups.push({ id: 'travel-1', campaign_id: campaign, expedition_id: 'trip', group_number: 1, day: 0, total: 12, pace: 'foot', spent: 0, forced: 0, terrain_id: 'bog', route_id: null, undone: false, version: 1 });
    open('gt-ground', { group: 2, expeditionId: 'trip' });
    await drag(await loaded(), 2, 1, true);
    await screen.findByText('The party is in 1. Gate hall');
    expect(partyAt()).toEqual(['gt-1']);
    expect(world.tables.travel_groups[0]!.terrain_id).toBe('crag');
  });

  // Purpose: a marker dragged at once draws a plan and stays, so holding is what puts it down.
  it('draws a plan for a marker dragged at once', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 9, 2);
    await waitFor(async () => expect((await plan())?.path.at(-1)).toEqual([9, 2]));
    expect(live()).toEqual([]);
  });

  // Purpose (Claude's, SB20; pts-10): the plan starts at the old square, so a marker put down elsewhere has none.
  it('ends the group’s plan when its marker is put down', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 8, 1);
    await waitFor(async () => expect(await plan()).not.toBeNull());
    vi.restoreAllMocks();
    await drag(frame, 2, 1, true);
    await screen.findByText('The party is in 1. Gate hall');
    expect(await plan()).toBeNull();
    await waitFor(() => expect(document.querySelector('.gm-map__line')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  // Purpose (story 19): on a level where the party has no marker, a tap on a square at Fit puts it there, and that
  // level becomes the party's place.
  it('puts the party on a level where it has no marker with a tap', async () => {
    const user = userEvent.setup();
    open();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Cellar' }));
    const frame = await loaded('Cellar');
    expect(screen.getByText('The party has no marker on this level yet. Tap a square to put it there.')).toBeTruthy();
    fireEvent.pointerDown(frame, { pointerId: 5, button: 0, ...at(3, 3) });
    fireEvent.pointerUp(frame, { pointerId: 5, ...at(3, 3) });
    await screen.findByText('The party is in Cellar');
    expect(live().map((m) => [m.grid_id, m.kind, m.at_col, m.at_row])).toEqual([['grid-cellar', 'place', 3, 3]]);
    expect(partyAt()).toEqual(['gt-cellar']);
  });

  // Purpose (82-9's ⓘ): a room picked from the list, on a level with a grid, sets the marker on the room's number
  // square, the room cleared whole, no feet.
  it('sets the marker on the number of a room picked from the list', async () => {
    const made = await markAtRoom(db(), gm(), campaign, 1, { packId: 'pack-gull', entryId: 'gt-1' });
    expect(made?.name).toBe('party.place');
    const placed = live();
    expect(placed.map((m) => [m.kind, m.at_col, m.at_row, m.feet])).toEqual([['place', 2, 2, 0]]);
    expect(new Set((placed[0]!.explored as number[][]).map((s) => s.join(','))).has('0,0')).toBe(true);
    // A level itself, not a room on it: nothing to set down.
    expect(await markAtRoom(db(), gm(), campaign, 1, { packId: 'pack-gull', entryId: 'gt-ground' })).toBeNull();
    expect(placeOf('gt-ground')).toBeTruthy();
  });
});

describe('a level with no map file (crosshatch-maps CM1)', () => {
  // Purpose: a level that names no file but writes its grid's size and a room is a level of the dungeon like the others:
  // opened from a room on it, it stands in the pack's order with its room, and the ladder leads to it. One that writes
  // no squares either is no level.
  it('is one of the dungeon’s levels when the pack writes its squares', async () => {
    const roof = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-roof')!;
    const data = roof.data as Record<string, unknown>;
    data.vtt = { columns: 8, rows: 6, rooms: [{ key: '9', squares: [[0, 0, 3, 3]] }] };
    world.tables.library_entries.push({ ...roof, id: 'entry-gt-9', pack_entry_id: 'gt-9', name: '9. Lamp room', data: { id: 'gt-9', name: '9. Lamp room', type: 'room', parentId: 'gt-roof', key: '9' } });
    const read = await loadBigMapLevels(db(), campaign, { pack: { packId: 'pack-gull', entryId: 'gt-9' } });
    if (!read || read === 'none') throw new Error('not read');
    expect(read.levels.map((l) => l.entryId)).toEqual(['gt-cellar', 'gt-ground', 'gt-roof']);
    expect(read.at).toBe(2);
    expect(read.levels[2]).toMatchObject({ grid: null, rooms: [{ key: '9', entryId: 'gt-9' }] });
    expect(read.ways.map((w) => [w.routeId, w.to.level])).toContainEqual(['gt-ladder', 2]);
    data.vtt = { columns: 8, rows: 6 };
    expect(await loadBigMapLevels(db(), campaign, { pack: { packId: 'pack-gull', entryId: 'gt-9' } })).toBe('none');
  });
});

describe('a level a pack update renamed (#1811)', () => {
  /** The pack gives `entryId` in place of `oldId`; the campaign's place keeps the id it was made with. */
  const renamed = (entryId: string, oldId: string) => {
    const entry = world.tables.library_entries.find((e) => e.pack_entry_id === entryId)!;
    Object.assign(entry.data as Record<string, unknown>, { replaces: [oldId] });
    for (const p of world.tables.places) if (p.pack_entry_id === entryId) p.pack_entry_id = oldId;
  };
  const levelsFrom = async (entryId: string) => {
    const read = await loadBigMapLevels(db(), campaign, { pack: { packId: 'pack-gull', entryId } });
    if (!read || read === 'none') throw new Error('not read');
    return read;
  };

  // Purpose: opened from the renamed level itself, the big map draws its picture, the party's marker, and as clear the
  // explored square and the revealed one; the stored id stays as it was.
  it('opens its map with its grid, its moves and its reveals', async () => {
    renamed('gt-ground', 'gt-old-ground');
    world.tables.grid_reveals.push({ id: 'reveal-1', campaign_id: campaign, grid_id: 'grid-ground', label: 'Gate hall', squares: [[0, 0]], hidden: false, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
    open('gt-old-ground');
    await loaded();
    expect(await screen.findByRole('img', { name: 'The party’s marker: drag it to draw a plan' })).toBeTruthy();
    await waitFor(() => {
      const dim = document.querySelector('.big-map__dim')?.getAttribute('d') ?? '';
      expect(dim).toContain('M100 0h900');
      expect(dim).toContain('M0 100h700');
      expect(dim).toContain('M800 100h200');
    });
    expect(placeOf('gt-old-ground')?.id).toBe('p-ground');
    expect(placeOf('gt-ground')).toBeUndefined();
  });

  // Purpose: from a sibling level, the renamed level's button shows its map, not "no map file yet".
  it('shows its map from another level', async () => {
    const user = userEvent.setup();
    renamed('gt-cellar', 'gt-old-cellar');
    open();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Cellar' }));
    await loaded('Cellar');
    expect(screen.queryByText('This level has no map file yet. Add it on the level’s place page.')).toBeNull();
  });

  // Purpose: a place made under the id now comes before one made under an old id, and of two old ones the first made
  // comes first, as the database picks them; an undone place is never picked.
  it('picks the place the database would pick', async () => {
    renamed('gt-cellar', 'gt-old-cellar');
    const cellar = world.tables.places.find((p) => p.id === 'p-cellar')!;
    cellar.created_at = '2026-12-02T10:00:00.000Z';
    const add = (id: string, entryId: string, created: string, undone = false) => world.tables.places.push({ ...cellar, id, pack_entry_id: entryId, created_at: created, undone });
    const picked = async () => (await levelsFrom('gt-ground')).levels.find((l) => l.entryId === 'gt-cellar')?.placeId;
    const cellarEntry = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-cellar')!;
    (cellarEntry.data as Record<string, unknown>).replaces = ['gt-old-cellar', 'gt-older-cellar'];
    add('p-undone', 'gt-cellar', '2026-11-30T10:00:00.000Z', true);
    expect(await picked()).toBe('p-cellar');
    add('p-older', 'gt-older-cellar', '2026-12-01T10:00:00.000Z');
    expect(await picked()).toBe('p-older');
    add('p-now', 'gt-cellar', '2026-12-03T10:00:00.000Z');
    expect(await picked()).toBe('p-now');
  });

  // Purpose: an old id two levels both claim opens neither, so one level never shows another's map.
  it('gives a contested old id to no level', async () => {
    renamed('gt-cellar', 'gt-old-cellar');
    const roof = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-roof')!;
    (roof.data as Record<string, unknown>).replaces = ['gt-old-cellar'];
    const read = await levelsFrom('gt-ground');
    expect(read.levels.map((l) => [l.entryId, l.placeId])).toEqual([['gt-cellar', null], ['gt-ground', 'p-ground'], ['gt-roof', null]]);
    expect(await loadBigMapLevels(db(), campaign, { pack: { packId: 'pack-gull', entryId: 'gt-old-cellar' } })).toBe('none');
  });

  // Purpose: a renamed room picked from the list still sets the marker on the room's number square.
  it('sets the marker down in a renamed room', async () => {
    renamed('gt-1', 'gt-old-1');
    const made = await markAtRoom(db(), gm(), campaign, 1, { packId: 'pack-gull', entryId: 'gt-old-1' });
    expect(made?.name).toBe('party.place');
    expect(live().map((m) => [m.grid_id, m.at_col, m.at_row])).toEqual([['grid-ground', 2, 2]]);
  });
});
