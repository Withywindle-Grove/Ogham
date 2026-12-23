// @vitest-environment jsdom
// Reveal, the Players' view and the players' copy on the GM's big map (dungeon-maps DM6; sb-1; user stories 28-32,
// 35-37; frames 82-2 P and 82-4 of december/82, redrawn and approved 17 Dec 2026; #959), on the stand-in database.
// Every map, place and person is invented ("The Gull Tower"). jsdom measures nothing: the frame and the picture are
// 1,000 by 600, so a square is 100 px. In plain words:
//   * Reveal lists the rooms by number, the whole level and another level; ticking a room and tapping Reveal shows it
//     to players (map.reveal with the room's squares); the toast names it with Undo, and Undo from the toast and from
//     the log leave the same state;
//   * a shown row says so, and Hide again hides it (map.hide), with Undo;
//   * with nothing ticked, Reveal and Hide again say why and write nothing (never a dead button);
//   * Players' view draws the level as players see it: the squares they don't see dark, no secret door, no room
//     number, nothing to drag, its own foot line; it is never stored, and a reopened map has it off;
//   * after a short wait the GM's device sends the players' copy once (a `mapView` asset tied to the grid for the
//     group), and after a move sends a new one in its place, with the newly explored squares clear; two groups on a
//     level get a copy each, with their own explored squares and every revealed one (HO-2);
//   * a copy painted before something was taken back elsewhere is refused and painted again from a fresh read (#1925);
//     one that a take-back held back is sent again, one this device could not send uses the copy it started, a closed map
//     leaves a refused one, and the map's read counts the take-backs before all else.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { findLatestChange, undoChange } from '../core/undo.ts';
import { loadBigMapLevels } from '../modules/expedition/bigMap.ts';
import { hideGridReveal, sendLevelView, type Square } from '../modules/expedition/dungeonMaps.ts';
import { asOfGrid, loadTakeBacks, type TakeBacks } from '../modules/expedition/takeBacks.ts';
import { revealWay } from '../modules/expedition/dungeonTurn.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { forgetCopies } from './copySends.ts';
import { loadMapRead } from './dungeonMapRead.ts';
import { registry } from './services.ts';
import { COPY_FAILED_WORDS, COPY_WAIT_MS, type CopyMaker } from './usePlayersCopies.ts';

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

/** The ground floor: 10 by 6 squares of 5 ft, room 1 the top-left 4 by 4, a secret door on a wall east of it. */
const WALLS = [0, 1, 2, 3].map((y) => ({ line: [[5, y], [5, y + 1]], squares: [[4, y], [5, y]] }));
const SECRET_DOOR = { line: [[5, 3], [5, 4]], squares: [[4, 3], [5, 3]], closed: true, secret: true };
const ROOM_1: Square[] = [];
for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) ROOM_1.push([x, y]);

beforeEach(async () => {
  forgetCampaignSetting();
  // Senders take turns on a device (#1910): a copy one test leaves unmade must not hold up the next test's.
  forgetCopies();
  localStorage.clear();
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
  entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1' });
  for (const [id, name] of [['ground', 'Ground floor'], ['cellar', 'Cellar']] as const) {
    world.tables.places.push({ id: `p-${id}`, campaign_id: campaign, name, description: '', pack_id: 'pack-gull', pack_entry_id: `gt-${id}`, map_asset_id: `asset-${id}`, version: 1, undone: false });
    world.tables.assets.push({ id: `asset-${id}`, campaign_id: campaign, kind: 'map', name, visibility: 'gm' });
    world.tables.level_grids.push({ id: `grid-${id}`, campaign_id: campaign, place_id: `p-${id}`, asset_id: `asset-${id}`, width: 10, height: 6, feet: 5, pixels: 100, walls: WALLS, doors: [SECRET_DOOR], view_asset_id: null, replaced: false, undone: false, version: 1 });
  }
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.signInAs(gmId);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['a map'], { type: 'image/png' }));
  // The party stands in the corridor east of the wall.
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[7, 1]], at_col: 7, at_row: 1, feet: 0, clock_seconds: 0, explored: [[7, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
});
afterEach(cleanup);

/** No copy is made unless a test says how. */
const noCopy: CopyMaker = async () => null;

function open(make: CopyMaker = noCopy) {
  return render(
    <ToastHost>
      <DungeonMap
        db={db()}
        user={gm()}
        campaignId={campaign}
        place={{ pack: { packId: 'pack-gull', entryId: 'gt-ground' } }}
        group={1}
        perStep={{ formula: 'speed', familiarFormula: null, unit: 'ft' }}
        members={[{ id: 'wenna', name: 'Wenna', speed: 100 }]}
        turnAt={0}
        keyOf={(id) => (id === 'gt-ground' ? [{ number: '1', name: 'Gate hall' }] : [])}
        onClose={() => undefined}
        makeCopy={make}
      />
    </ToastHost>,
  );
}

async function loaded() {
  const img = await screen.findByAltText('Ground floor, the map');
  act(() => {
    fireEvent.load(img);
  });
  return document.querySelector('.big-map__frame') as HTMLElement;
}

const liveReveals = () => world.tables.grid_reveals.filter((r) => !r.undone && !r.hidden);

/** Opens Reveal and gives back the pop-up. */
async function openReveal() {
  await userEvent.click(await screen.findByRole('button', { name: 'Reveal' }));
  return screen.findByRole('dialog', { name: /Reveal to the players/ });
}

describe('Reveal (82-4, stories 35-37)', () => {
  it('lists the rooms by number, the whole level and another level', async () => {
    // Purpose: the pop-up offers room 1 by its number and name, the whole ground floor (a found map) and the cellar.
    open();
    await loaded();
    const popup = await openReveal();
    const names = within(popup).getAllByRole('checkbox').map((box) => box.closest('label')?.textContent);
    expect(names).toEqual(['1. Gate hall', 'The whole Ground floora found map', 'Cellaranother level']);
  });

  it('says what a reveal shows behind ⓘ', async () => {
    // Purpose (82-4; finding 9 of the PR 972 review): the note stands behind ⓘ, not in the open.
    open();
    await loaded();
    const popup = await openReveal();
    const words = 'A revealed room shows its walls and doors. Secret doors stay hidden, and a whole level leaves out the rooms that only a secret door leads to.';
    expect(screen.queryByText(words)).toBeNull();
    await userEvent.click(within(popup).getByRole('button', { name: 'About Reveal' }));
    expect(await screen.findByText(words)).toBeTruthy();
  });

  /** A closed-off closet: columns 0 and 1 of the ground floor and the cellar behind a wall with a secret door on row 0. */
  const CLOSET_DOOR = { line: [[2, 0], [2, 1]], squares: [[1, 0], [2, 0]], closed: true, secret: true };
  function addCloset() {
    const walls = [1, 2, 3, 4, 5].map((y) => ({ line: [[2, y], [2, y + 1]], squares: [[1, y], [2, y]] }));
    for (const g of world.tables.level_grids) Object.assign(g, { walls, doors: [CLOSET_DOOR] });
    const route = (id: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind: 'route', pack_entry_id: id, name: id, removed: false, data: { id, name: id, ...data } });
    route('gt-front', { type: 'path', from: 'the-road', to: 'gt-ground', toSquare: { x: 9, y: 5 } });
    route('gt-closet', { type: 'secret', from: 'gt-ground', to: 'gt-ground', door: { x: 2, y: 0.5 } });
  }
  const tickAndReveal = async (name: RegExp) => {
    const popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    return popup;
  };

  it('shows a whole level without the room behind an unfound secret door, in the players’ read and copy', async () => {
    // Purpose (#1785, pts-22), the leak: after "The whole Ground floor", neither what the players' app is sent nor the
    // squares their copy keeps clear hold a square of the closet, though a stair comes down into it from an attic the
    // pack has no map of, and the read says only that it is a found map (#1816); Hide again takes the reveal back.
    addCloset();
    const inPack = (kind: string, id: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name: id, removed: false, data: { id, name: id, ...data } });
    inPack('location', 'gt-attic', { type: 'floor', parentId: 'gt' });
    inPack('route', 'gt-attic-stair', { type: 'stairs', from: 'gt-attic', to: 'gt-ground', toSquare: { x: 0, y: 3 } });
    const cleared: (Square[])[] = [];
    open(async (g, squares) => {
      if (g.id === 'grid-ground') cleared.push(squares);
      return new Blob(['a copy'], { type: 'image/png' });
    });
    await loaded();
    await tickAndReveal(/The whole Ground floor/);
    await screen.findByText('Shown to the players: Ground floor');
    const { data } = await db().rpc('level_for_players', { grid: 'grid-ground', party_group: 1 });
    expect(data).toMatchObject({ found: true, squares: [], walls: [] });
    await waitFor(() => expect(cleared.at(-1)).toHaveLength(48), { timeout: 4000 });
    expect(cleared.every((c) => c.every(([x]) => x >= 2))).toBe(true);
    const popup = await openReveal();
    expect(within(popup).getByRole('checkbox', { name: /The whole Ground floor/ }).closest('label')?.textContent).toContain('a found map, shown');
    await userEvent.click(within(popup).getByRole('checkbox', { name: /The whole Ground floor/ }));
    await userEvent.click(within(popup).getByRole('button', { name: 'Hide again' }));
    await waitFor(() => expect(liveReveals()).toEqual([]));
  });

  it('shows the players’ own copy in the Players’ view of a level shown whole, or the dark when it can’t be made', async () => {
    // Purpose (#1816; hard rule 5): the view shows the picture made as the players' is (the level's rooms told to the
    // maker, so what is left out is rock), with nothing dark over it; while it is made, and where it can't be, the GM's
    // picture with the closet dark, so the switch and the map never go away.
    addCloset();
    const links = { make: URL.createObjectURL, drop: URL.revokeObjectURL };
    URL.createObjectURL = () => 'blob:the-copy';
    URL.revokeObjectURL = () => undefined;
    try {
      const rooms: (Square[] | null)[] = [];
      // The maker answers the view and the players' copies alike, when told to.
      const waiting: ((image: Blob | null) => void)[] = [];
      const answer = (image: Blob | null) => waiting.splice(0).forEach((done) => done(image));
      open((_g, _cleared, _campaign, _db, _unfound, whole) => {
        rooms.push(whole);
        return new Promise((done) => waiting.push(done));
      });
      await loaded();
      await tickAndReveal(/The whole Ground floor/);
      await screen.findByText('Shown to the players: Ground floor');
      const dark = () => document.querySelector('.big-map__dim--dark')?.getAttribute('d');
      const source = () => document.querySelector('img[alt$=", the map"]')?.getAttribute('src') ?? null;
      const darkened = async () => {
        await waitFor(() => expect(dark()).toMatch(/^M0 0h/));
        expect(source()).toMatch(/asset-ground/);
      };
      const toggle = () => userEvent.click(screen.getByRole('switch', { name: 'Players’ view' }));
      rooms.length = 0;
      await toggle();
      await waitFor(() => expect(rooms.length).toBeGreaterThan(0));
      expect(rooms[0]).not.toBeNull();
      await darkened();
      await act(async () => answer(null));
      await darkened();
      await toggle();
      rooms.length = 0;
      await toggle();
      await waitFor(() => expect(rooms.length).toBeGreaterThan(0));
      await act(async () => answer(new Blob(['the copy'])));
      await waitFor(() => expect(source()).toBe('blob:the-copy'));
      expect(dark()).toBe('');
    } finally {
      URL.createObjectURL = links.make;
      URL.revokeObjectURL = links.drop;
    }
  });

  it('tells the dungeon from the outside by what the pack keeps for the GM and by its format version', async () => {
    // Purpose (#1785): a pack of format 3 writes the tower as a `site` and a wing in it as an `area`; the floors lie in
    // the wing, an attic lies in the tower, and its parent, like a crack's secret type, is kept for the GM. The attic's
    // stair is still no way in (level -1), the crack is still hidden, and the road from outside is one. A plain drain whose
    // square alone is kept for the GM is hidden too, and a parent written with a blank after it is read without it. A
    // ladder and a shed that still name the loft and the tower by their old ids (`replaces`) are inside; a way from a
    // place the pack doesn't have is no way in.
    const entryOf = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!;
    const add = (kind: string, id: string, data: Record<string, unknown>, forGm: Record<string, unknown> = {}) => {
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name: id, removed: false, data: { id, name: id, ...data } });
      world.tables.library_entry_secrets.push({ id: `entry-${id}`, pack_id: 'pack-gull', data: forGm });
    };
    world.tables.packs.find((p) => p.id === 'pack-gull')!.format_version = 3;
    (entryOf('gt').data as Record<string, unknown>).type = 'site';
    add('location', 'gt-wing', { type: 'area', parentId: 'gt' });
    for (const id of ['gt-ground', 'gt-cellar']) (entryOf(id).data as Record<string, unknown>).parentId = 'gt-wing';
    add('location', 'gt-attic', { type: 'floor' }, { parentId: 'gt' });
    add('route', 'attic-stair', { type: 'stairs', from: 'gt-attic', to: 'gt-ground', toSquare: { x: 0, y: 3 } });
    add('route', 'crack', { from: 'moor', to: 'gt-ground', toSquare: { x: 1, y: 3 } }, { type: 'secret' });
    add('route', 'road', { type: 'road', from: 'moor', to: 'gt-ground', toSquare: { x: 9, y: 5 } });
    add('route', 'drain', { type: 'path', from: 'moor', to: 'gt-ground' }, { toSquare: { x: 0, y: 5 } });
    add('location', 'moor', { type: 'site' });
    add('location', 'gt-loft', { type: 'floor', parentId: 'gt ', replaces: ['gt-hayloft'] });
    add('route', 'loft-ladder', { type: 'path', from: 'gt-loft', to: 'gt-ground', toSquare: { x: 0, y: 4 } });
    add('route', 'old-ladder', { type: 'path', from: 'gt-hayloft', to: 'gt-ground', toSquare: { x: 0, y: 2 } });
    (entryOf('gt').data as Record<string, unknown>).replaces = ['old-tower'];
    add('location', 'gt-shed', { type: 'floor', parentId: 'old-tower' });
    add('route', 'shed-hatch', { type: 'path', from: 'gt-shed', to: 'gt-ground', toSquare: { x: 0, y: 1 } });
    add('route', 'lost-way', { type: 'path', from: 'nowhere', to: 'gt-ground', toSquare: { x: 0, y: 0 } });
    // Old ids where the rename alone gives the answer: outside, a level, a level's parent and the arrival place.
    (entryOf('moor').data as Record<string, unknown>).replaces = ['old-moor'];
    add('route', 'old-road', { type: 'road', from: 'old-moor', to: 'gt-ground', toSquare: { x: 9, y: 4 } });
    (entryOf('gt-wing').data as Record<string, unknown>).replaces = ['old-wing'];
    Object.assign(entryOf('gt-cellar').data as Record<string, unknown>, { replaces: ['old-cellar'], parentId: 'old-wing' });
    add('route', 'old-stair', { type: 'stairs', from: 'gt-ground', to: 'old-cellar', fromSquare: { x: 8, y: 4 }, toSquare: { x: 1, y: 1 } });
    (entryOf('gt').data as Record<string, unknown>).arrivalId = 'old-porch';
    add('location', 'gt-porch', { type: 'building', parentId: 'gt', replaces: ['old-porch'] });
    add('route', 'porch-door', { type: 'door', from: 'gt-porch', to: 'gt-ground', toSquare: { x: 9, y: 3 } });
    const read = await loadBigMapLevels(db(), campaign, { pack: { packId: 'pack-gull', entryId: 'gt-ground' } });
    if (!read || read === 'none') throw new Error('not read');
    const ground = read.levels.findIndex((l) => l.entryId === 'gt-ground');
    const cellar = read.levels.findIndex((l) => l.entryId === 'gt-cellar');
    expect(cellar).toBeGreaterThanOrEqual(0);
    expect(read.ways.map((w) => w.routeId)).toContain('old-stair');
    expect(read.links).toEqual([
      { from: { level: -1, square: null }, to: { level: ground, square: [0, 3] }, oneWay: false, hidden: false },
      { from: null, to: { level: ground, square: [1, 3] }, oneWay: false, hidden: true },
      { from: null, to: { level: ground, square: [9, 5] }, oneWay: false, hidden: false },
      { from: null, to: { level: ground, square: [0, 5] }, oneWay: false, hidden: true },
      { from: { level: -1, square: null }, to: { level: ground, square: [0, 4] }, oneWay: false, hidden: false },
      { from: { level: -1, square: null }, to: { level: ground, square: [0, 2] }, oneWay: false, hidden: false },
      { from: { level: -1, square: null }, to: { level: ground, square: [0, 1] }, oneWay: false, hidden: false },
      { from: { level: -1, square: null }, to: { level: ground, square: [0, 0] }, oneWay: false, hidden: false },
      { from: null, to: { level: ground, square: [9, 4] }, oneWay: false, hidden: false },
      { from: { level: ground, square: [8, 4] }, to: { level: cellar, square: [1, 1] }, oneWay: false, hidden: false },
      { from: null, to: { level: ground, square: [9, 3] }, oneWay: false, hidden: false },
    ]);
  });

  it('shows the rest once the secret door is found, and Hide again takes back both reveals', async () => {
    // Purpose (#1785): the row of a level shown before says "shown in part" when its door is found; Reveal shows all of
    // it; Hide again leaves nothing of the level shown, and Undo puts both reveals back.
    addCloset();
    world.tables.way_reveals.push({ id: 'reveal-closet', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-closet', shown: true, undone: false, version: 1 });
    const outside: Square[] = [];
    for (let y = 0; y < 6; y++) for (let x = 2; x < 10; x++) outside.push([x, y]);
    world.tables.grid_reveals.push({ id: 'reveal-part', campaign_id: campaign, grid_id: 'grid-ground', label: 'The whole Ground floor', squares: outside, hidden: false, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
    open();
    await loaded();
    const popup = await tickAndReveal(/The whole Ground floora found map, shown in part/);
    expect(popup.isConnected).toBe(false);
    await waitFor(() => expect(liveReveals().map((r) => (r.squares as Square[] | null)?.length ?? null)).toEqual([48, 60]));
    const again = await openReveal();
    await userEvent.click(within(again).getByRole('checkbox', { name: /The whole Ground floor/ }));
    await userEvent.click(within(again).getByRole('button', { name: 'Hide again' }));
    await screen.findByText('Hidden from the players again: Ground floor');
    expect(liveReveals()).toEqual([]);
    await userEvent.click(screen.getAllByRole('button', { name: 'Undo' }).at(-1)!);
    await waitFor(() => expect(liveReveals()).toHaveLength(2));
  });

  it('says why a level with no known way in isn’t shown, and still shows a room by hand', async () => {
    // Purpose (#1785): the cellar has no way in marked and no marker: Reveal says so in the pop-up and writes nothing.
    // Room 1, which lies partly behind the secret door, is shown whole when the GM ticks it.
    addCloset();
    open();
    await loaded();
    const popup = await tickAndReveal(/Cellar/);
    expect(within(popup).getByRole('status').textContent).toBe('No open way into Cellar is known. Reveal its rooms one by one, or put the party on it first.');
    expect(world.tables.grid_reveals).toEqual([]);
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Cellar/ }));
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Gate hall/ }));
    await userEvent.click(within(popup).getByRole('button', { name: 'Reveal 1 room' }));
    await waitFor(() => expect(liveReveals().map((r) => r.squares)).toEqual([ROOM_1]));
  });

  it('shows a ticked room to players, and Undo from the toast and from the log leave the same state', async () => {
    // Purpose: Reveal sends map.reveal with the room's squares; the toast names the room with Undo; Undo from the
    // toast hides it again, and Undo of the log's line does the same.
    open();
    await loaded();
    let popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Gate hall/ }));
    await userEvent.click(within(popup).getByRole('button', { name: 'Reveal 1 room' }));
    await screen.findByText('Shown to the players: 1');
    expect(liveReveals().map((r) => [r.label, (r.squares as Square[]).length])).toEqual([['1. Gate hall', 16]]);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(liveReveals()).toEqual([]));
    const afterToast = world.tables.grid_reveals.map((r) => [r.undone, r.hidden]);

    popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Gate hall/ }));
    await userEvent.click(within(popup).getByRole('button', { name: 'Reveal 1 room' }));
    await screen.findAllByText('Shown to the players: 1');
    const found = await findLatestChange(db(), campaign, 'map.reveal', gmId, null);
    expect(found.kind).toBe('found');
    if (found.kind !== 'found') return;
    expect((await runCommand(registry, db(), gm(), undoChange, { campaignId: campaign, eventId: found.eventId, authorUserId: gmId })).ok).toBe(true);
    expect(liveReveals()).toEqual([]);
    expect(world.tables.grid_reveals.slice(-1).map((r) => [r.undone, r.hidden])).toEqual(afterToast);
  });

  it('says a shown row is shown, and Hide again hides it with Undo', async () => {
    // Purpose: a whole-level reveal makes its row "shown"; Hide again sends map.hide; the toast's Undo shows it again.
    world.tables.grid_reveals.push({ id: 'reveal-whole', campaign_id: campaign, grid_id: 'grid-ground', label: 'The whole Ground floor', squares: Array.from({ length: ALL }, (_, i) => [i % 10, Math.floor(i / 10)]), hidden: false, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
    open();
    await loaded();
    const popup = await openReveal();
    const row = within(popup).getByRole('checkbox', { name: /The whole Ground floor/ });
    expect(row.closest('label')?.textContent).toContain('a found map, shown');
    await userEvent.click(row);
    await userEvent.click(within(popup).getByRole('button', { name: 'Hide again' }));
    await screen.findByText('Hidden from the players again: Ground floor');
    expect(world.tables.grid_reveals.find((r) => r.id === 'reveal-whole')?.hidden).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.grid_reveals.find((r) => r.id === 'reveal-whole')?.hidden).toBe(false));
  });

  it('says why when nothing is ticked, and writes nothing', async () => {
    // Purpose: neither button is a dead button: each says what to tick, and nothing is sent.
    open();
    await loaded();
    const popup = await openReveal();
    await userEvent.click(within(popup).getByRole('button', { name: 'Reveal' }));
    expect(within(popup).getByRole('status').textContent).toBe('Tick a room or a level that players don’t see yet.');
    await userEvent.click(within(popup).getByRole('button', { name: 'Hide again' }));
    expect(within(popup).getByRole('status').textContent).toBe('Tick something shown to hide it again.');
    expect(world.tables.grid_reveals).toEqual([]);
  });
});

describe("Players' view (82-2 P, story 34)", () => {
  it('draws the level as players see it, and is never stored', async () => {
    // Purpose: on, the squares players don't see are dark, the secret door, the room number and the legend go, the
    // marker can't be dragged and the foot says how to see the rest; nothing is written; a reopened map has it off.
    const written = () => JSON.stringify([world.tables.events, world.tables.level_grids, world.tables.grid_moves, world.tables.grid_reveals, world.tables.assets]);
    const before = written();
    const view = open();
    await loaded();
    expect(document.querySelector('.big-map__door--secret')).not.toBeNull();
    await userEvent.click(screen.getByRole('switch', { name: 'Players’ view' }));
    await screen.findByText('Players’ view: switch off to see the key and the S');
    expect(document.querySelector('.big-map__dim--dark')).not.toBeNull();
    expect(document.querySelector('.big-map__door--secret')).toBeNull();
    expect(document.querySelector('.big-map__room')).toBeNull();
    expect(screen.getByRole('img', { name: 'The party’s marker' })).toBeTruthy();
    expect(document.querySelector('.big-map__legend')).toBeNull();
    expect(written()).toBe(before);
    view.unmount();
    open();
    await loaded();
    expect((await screen.findByRole('switch', { name: 'Players’ view' })).getAttribute('aria-checked')).toBe('false');
  });
});

/** The copy tied to a grid for a group (HO-2), or undefined. */
const tiedCopy = (gridId: string, group = 1) => world.tables.level_grid_views.find((v) => v.grid_id === gridId && v.group_number === group && !v.undone)?.asset_id;

/** Every square of a level: the wall ends two rows short, so from any one of them all are reached. */
const ALL = 60;
/** Takes the secret doors off these levels and leads a road from outside onto each: "The whole …" is all of it (#1785). */
const openUp = (...grids: string[]) =>
  world.tables.level_grids
    .filter((g) => grids.includes(String(g.id)))
    .forEach((g) => {
      g.doors = [];
      const to = String(g.id).replace('grid-', 'gt-');
      world.tables.library_entries.push({ id: `entry-road-${to}`, pack_id: 'pack-gull', kind: 'route', pack_entry_id: `road-${to}`, name: 'road', removed: false, data: { id: `road-${to}`, name: 'road', type: 'road', from: 'moor', to, toSquare: { x: 0, y: 5 } } });
      if (!world.tables.library_entries.some((e) => e.id === 'entry-moor')) world.tables.library_entries.push({ id: 'entry-moor', pack_id: 'pack-gull', kind: 'location', pack_entry_id: 'moor', name: 'The moor', removed: false, data: { id: 'moor', name: 'The moor', type: 'site' } });
    });

describe("the map's read and its count of take-backs (#1925)", () => {
  const read = (from: Db) => loadMapRead(from, gmId, campaign, { pack: { packId: 'pack-gull', entryId: 'gt-ground' } }, 1);

  it('counts the take-backs before any other read begins, so one that lands during the reads refuses the picture', async () => {
    // Purpose (hard rule 5): the read shows a room, and Hide again lands before it is all in. Were the count read beside
    // or after the rest, it would hold the take-back while the picture painted from the read still shows the room, and the
    // database would let it through. Here the count waits a moment before it is taken; if any other read has begun by
    // then, Hide again lands first, else right after the read. Players have a copy, so only the count can refuse the send.
    world.tables.grid_reveals.push({ id: 'reveal-room', campaign_id: campaign, grid_id: 'grid-ground', label: '9. Well', squares: [[9, 5]], hidden: false, undone: false, version: 1 });
    world.tables.assets.push({ id: 'asset-view', campaign_id: campaign, kind: 'mapView', name: 'Level 1', visibility: 'users' });
    world.tables.level_grid_views.push({ id: 'view-ground-1', campaign_id: campaign, grid_id: 'grid-ground', group_number: 1, asset_id: 'asset-view', undone: false, version: 1 });
    let begun = false;
    let hidden = false;
    const hide = async () => {
      if (hidden) return;
      hidden = true;
      expect((await runCommand(registry, db(), gm(), hideGridReveal, { campaignId: campaign, revealId: 'reveal-room' })).ok).toBe(true);
    };
    const watched = new Proxy(db(), {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key === 'from') return (table: string) => ((begun = true), (value as (t: string) => unknown).call(target, table));
        if (key !== 'rpc') return value;
        return (name: string, args: unknown) => {
          const call = () => (value as (n: string, a: unknown) => PromiseLike<unknown>).call(target, name, args);
          if (name === 'level_take_backs') return (async () => (await new Promise((done) => setTimeout(done)), begun && (await hide()), await call()))();
          begun = true;
          return call();
        };
      },
    });
    const found = await read(watched);
    await hide();
    if (!found || found === 'none') throw new Error('The map was not read.');
    expect(found.reveals?.map((r) => r.id)).toEqual(['reveal-room']);
    const send = (counted: TakeBacks | null) => runCommand(registry, db(), gm(), sendLevelView, { campaignId: campaign, gridId: 'grid-ground', viewAssetId: 'asset-view', asOf: asOfGrid(counted, 'grid-ground'), name: 'x', image: new Blob(['the room'], { type: 'image/png' }) });
    expect(await send(found.asOf)).toMatchObject({ ok: false, reason: 'stale' });
    expect(tiedCopy('grid-ground')).toBe('asset-view');
    // The same send with a fresh count goes: the count alone refused it.
    expect((await send(await loadTakeBacks(db(), campaign))).ok).toBe(true);
  });

  it('fails as a whole when the count cannot be read, and nothing is sent from it', async () => {
    // Purpose (review of #1925, finding 2): a read without its count once went on, and every copy painted from it was
    // refused and tried again every 2 seconds, each try leaving a row and a file.
    const without = new Proxy(db(), {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key !== 'rpc') return value;
        return (name: string, args: unknown) =>
          name === 'level_take_backs' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : (value as (n: string, a: unknown) => PromiseLike<unknown>).call(target, name, args);
      },
    });
    expect(await read(without)).toBeNull();
    const sent = await runCommand(registry, db(), gm(), sendLevelView, { campaignId: campaign, gridId: 'grid-ground', viewAssetId: null, asOf: null, name: 'x', image: new Blob(['x'], { type: 'image/png' }) });
    expect(sent).toMatchObject({ ok: false, reason: 'stale' });
    expect(world.tables.assets.filter((a) => a.kind === 'mapView')).toEqual([]);
  });
});

describe("the players' copy (sb-1, story 31)", () => {
  it('is sent once after a short wait, tied to the party under a neutral name, and again after a move as a new copy in its place', async () => {
    // Purpose: the GM's device makes the copy with the squares players see clear, sends it as a `mapView` asset (shown
    // to the group it is tied to: `users`, HO-2) and ties it to the grid for the party; after a move it sends a new
    // copy, an asset of its own (#1925), with the new squares clear.
    const made: { grid: string; cleared: Square[] }[] = [];
    const make: CopyMaker = async (grid, cleared) => {
      made.push({ grid: grid.id, cleared });
      return new Blob(['a copy'], { type: 'image/png' });
    };
    open(make);
    const frame = await loaded();
    await waitFor(() => expect(tiedCopy('grid-ground')).toBeTruthy(), { timeout: 4000 });
    const copyId = tiedCopy('grid-ground');
    // The copy's name is neutral (hard rule 5; review of PR 972, finding 3).
    expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => [a.id, a.visibility, a.name])).toEqual([[copyId, 'users', 'The players’ map']]);
    expect(made).toEqual([{ grid: 'grid-ground', cleared: [[7, 1]] }]);
    // The cellar: nobody explored it and nothing is revealed, so no copy is made.
    expect(tiedCopy('grid-cellar')).toBeUndefined();

    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, clientX: 750, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(made[1]!.cleared).toEqual(expect.arrayContaining([[7, 1], [8, 1]]));
    // The new copy is shown in the first one's place, and the first one is gone, row and file (#1925).
    await waitFor(() => expect(tiedCopy('grid-ground')).not.toBe(copyId), { timeout: 4000 });
    await waitFor(() => expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => [a.id, a.visibility])).toEqual([[tiedCopy('grid-ground'), 'users']]));
    expect([...world.files.keys()].sort()).toEqual([`${campaign}/asset-ground`, `${campaign}/${String(tiedCopy('grid-ground'))}`].sort());
  });

  it('paints again from a fresh read when something was taken back elsewhere while its copy was being made', async () => {
    // Purpose (#1925, hard rule 5): another device hides a room again after this one read the map and before it sends:
    // the database refuses the picture with the room clear, it is never shown, and this device reads again and sends one
    // without the room, with nothing tapped here.
    world.tables.grid_reveals.push({ id: 'reveal-room', campaign_id: campaign, grid_id: 'grid-ground', label: '9. Well', squares: [[9, 5]], hidden: false, undone: false, version: 1 });
    const shownNow = async () => {
      const id = tiedCopy('grid-ground');
      if (world.tables.assets.find((a) => a.id === id)?.visibility !== 'users') return null;
      return world.files.get(`${campaign}/${String(id)}`)!.text();
    };
    let tries = 0;
    let hidden = false;
    const make: CopyMaker = async (_grid, cleared) => {
      tries += 1;
      if (tries === 2) {
        const done = await runCommand(registry, db(), gm(), hideGridReveal, { campaignId: campaign, revealId: 'reveal-room' });
        hidden = done.ok;
      }
      return new Blob([JSON.stringify(cleared)], { type: 'image/png' });
    };
    open(make);
    const frame = await loaded();
    await waitFor(async () => expect(await shownNow()).toContain('[9,5]'), { timeout: 4000 });
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, clientX: 750, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    await waitFor(() => expect(hidden).toBe(true), { timeout: 4000 });
    // From the take-back on, whatever is shown is without the room.
    const seen: (string | null)[] = [];
    await waitFor(
      async () => {
        seen.push(await shownNow());
        expect(seen.at(-1)).toContain('[8,1]');
      },
      { timeout: 9000 },
    );
    expect(seen.filter((words) => words?.includes('[9,5]'))).toEqual([]);
    expect(tries).toBe(3);
  }, 20_000);

  it('sends a copy again, painted as before, when a take-back elsewhere held it back', async () => {
    // Purpose (review of #1925, finding 1): a way hidden again holds back every copy of its adventure that may show a
    // secret door. This level's own squares and doors stay as they were, but players have no picture of it until it is
    // sent again: the open map does so on its next read. The way is in the yard, on neither level.
    // Room 1 is shown already, with two squares more, so revealing it below changes nothing in the copy.
    world.tables.grid_reveals.push({ id: 'reveal-hall', campaign_id: campaign, grid_id: 'grid-ground', label: 'The hall and its step', squares: [...ROOM_1, [0, 4], [1, 4]], hidden: false, undone: false, version: 1 });
    world.tables.library_entries.push({ id: 'entry-gt-yard', pack_id: 'pack-gull', kind: 'location', pack_entry_id: 'gt-yard', name: 'The yard', removed: false, data: { id: 'gt-yard', name: 'The yard', type: 'room', parentId: 'gt' } });
    world.tables.library_entries.push({ id: 'entry-gt-drain', pack_id: 'pack-gull', kind: 'route', pack_entry_id: 'gt-drain', name: 'gt-drain', removed: false, data: { id: 'gt-drain', name: 'gt-drain', type: 'secret', hidden: true, from: 'gt-yard', to: 'gt-yard' } });
    const way = { campaignId: campaign, packId: 'pack-gull', route: 'gt-drain', label: 'The drain' };
    expect((await runCommand(registry, db(), gm(), revealWay, { ...way, shown: true })).ok).toBe(true);
    const made: { squares: number; doors: number[] }[] = [];
    const make: CopyMaker = async (grid, cleared, _campaign, _db, unfound) => {
      if (grid.id === 'grid-ground') made.push({ squares: cleared.length, doors: [...unfound] });
      return new Blob(['a copy'], { type: 'image/png' });
    };
    const shown = () => world.tables.assets.find((a) => a.id === tiedCopy('grid-ground'))?.visibility;
    open(make);
    await loaded();
    await waitFor(() => expect(shown()).toBe('users'), { timeout: 4000 });
    expect((await runCommand(registry, db(), gm(), revealWay, { ...way, shown: false })).ok).toBe(true);
    expect(shown()).toBe('gm');
    // Any change makes the map read again: here the room is revealed.
    const popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Gate hall/ }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    await waitFor(() => expect(shown()).toBe('users'), { timeout: 4000 });
    // Its square in the corridor, the room's 16 and the two beside it, both times.
    expect(made).toEqual([{ squares: 19, doors: [0] }, { squares: 19, doors: [0] }]);
  }, 15_000);

  it('sends a copy again when the doors, sent just after it, prove one more to be hidden', async () => {
    // Purpose (review of the Scene's merge of #1925, finding 2): the map file does not mark the door, so the doors the
    // map sends hold back the copy that went before them. No line in the log tells of it: without a look of its own the
    // open map left players with no picture until the GM's next change.
    for (const g of world.tables.level_grids) Object.assign(g, { doors: [{ ...SECRET_DOOR, secret: false }] });
    world.tables.library_entries.push({ id: 'entry-gt-store-door', pack_id: 'pack-gull', kind: 'route', pack_entry_id: 'gt-store-door', name: 'gt-store-door', removed: false, data: { id: 'gt-store-door', name: 'gt-store-door', type: 'secret', hidden: true, from: 'gt-ground', to: 'gt-ground', door: { x: 5, y: 3.5 } } });
    const rpc = world.db.rpc.bind(world.db);
    let send = () => {};
    const wait = new Promise<void>((done) => (send = done));
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: never) => {
      if (name === 'send_door_ties') await wait;
      return rpc(name as never, args);
    }) as never);
    const shown = () => world.tables.assets.find((a) => a.id === tiedCopy('grid-ground'))?.visibility;
    open(async () => new Blob(['a copy'], { type: 'image/png' }));
    await loaded();
    await waitFor(() => expect(shown()).toBe('users'), { timeout: 4000 });
    const first = tiedCopy('grid-ground');
    // The read that follows a first copy is over.
    await act(() => new Promise((done) => setTimeout(done, 300)));
    await act(async () => send());
    await waitFor(() => expect(tiedCopy('grid-ground')).not.toBe(first), { timeout: 4000 });
    await waitFor(() => expect(shown()).toBe('users'));
  }, 15_000);

  it('takes the place of the copy another device sent since, at the first try, and leaves none behind', async () => {
    // Purpose (review of #1925, finding 3): two devices of the GM. This one sent a copy, then the other did; after the
    // next move this one's read names the other's copy, so its send takes that one's place and is not refused.
    let tries = 0;
    const make: CopyMaker = async () => (tries += 1, new Blob(['ours'], { type: 'image/png' }));
    open(make);
    const frame = await loaded();
    await waitFor(() => expect(tiedCopy('grid-ground')).toBeTruthy(), { timeout: 4000 });
    const theirs = await runCommand(registry, db(), gm(), sendLevelView, { campaignId: campaign, gridId: 'grid-ground', viewAssetId: String(tiedCopy('grid-ground')), asOf: 0, name: 'x', image: new Blob(['theirs'], { type: 'image/png' }) });
    if (!theirs.ok) throw new Error(theirs.message);
    expect(tiedCopy('grid-ground')).toBe(theirs.value);
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, clientX: 750, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    await waitFor(() => expect(tiedCopy('grid-ground')).not.toBe(theirs.value), { timeout: 4000 });
    await waitFor(() => expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => [a.id, a.visibility])).toEqual([[tiedCopy('grid-ground'), 'users']]));
    expect(tries).toBe(2);
  }, 15_000);

  it('uses the copy it started again when the upload fails, however often', async () => {
    // Purpose (review of #1925, finding 3): each try once started a copy of its own and left it. Two uploads fail and the
    // third goes: one copy was started, and it is the one players have.
    const storage = world.db.storage;
    const from = storage.from.bind(storage);
    let uploads = 0;
    const spy = vi.spyOn(storage, 'from').mockImplementation((bucket) => {
      const real = from(bucket);
      return { ...real, upload: async (path: string, blob: Blob) => ((uploads += 1) <= 2 ? { data: null, error: { message: 'Failed to fetch' } } : real.upload(path, blob)) } as typeof real;
    });
    try {
      open(async () => new Blob(['a copy'], { type: 'image/png' }));
      await loaded();
      await waitFor(() => expect(uploads).toBe(1), { timeout: 4000 });
      expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => a.visibility)).toEqual(['gm']);
      const started = world.tables.assets.find((a) => a.kind === 'mapView')!.id;
      await waitFor(() => expect(tiedCopy('grid-ground')).toBe(started), { timeout: 9000 });
      expect(uploads).toBe(3);
      expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => [a.id, a.visibility])).toEqual([[started, 'users']]);
    } finally {
      spy.mockRestore();
    }
  }, 15_000);

  it('stops when a tie went but its answer was lost, and the map was read again before the next try', async () => {
    // Purpose (second review of #1925, finding 2): the read finds the copy this device started tied already. It was sent
    // in its own place, refused as a fault, and tried every 2 seconds without end. Now the map is read again and a new
    // copy takes its place: players have one picture, and the GM's note goes.
    // Room 1 is shown already, so revealing it below makes the map read again with the same squares.
    world.tables.grid_reveals.push({ id: 'reveal-hall', campaign_id: campaign, grid_id: 'grid-ground', label: 'The hall and its step', squares: [...ROOM_1, [0, 4], [1, 4]], hidden: false, undone: false, version: 1 });
    const real = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => PromiseLike<{ data: unknown; error: unknown }>;
    let lost = 0;
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args?: unknown) => {
      if (name !== 'set_level_group_view' || lost > 0) return real(name, args);
      lost += 1;
      return Promise.resolve(real(name, args)).then(() => ({ data: null, error: { message: 'Failed to fetch' } }));
    }) as unknown as typeof world.db.rpc);
    let made = 0;
    const make: CopyMaker = async (grid) => (grid.id === 'grid-ground' && (made += 1), new Blob(['a copy'], { type: 'image/png' }));
    try {
      open(make);
      await loaded();
      const popup = await openReveal();
      await userEvent.click(within(popup).getByRole('checkbox', { name: /Gate hall/ }));
      await waitFor(() => expect(lost).toBe(1), { timeout: 4000 });
      const first = tiedCopy('grid-ground');
      expect(first).toBeTruthy();
      await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
      await waitFor(() => expect(tiedCopy('grid-ground')).not.toBe(first), { timeout: 4000 });
      await waitFor(() => expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => [a.id, a.visibility])).toEqual([[tiedCopy('grid-ground'), 'users']]));
      const tries = made;
      // Longer than the wait before a failed copy is tried again.
      await act(() => new Promise((done) => setTimeout(done, 2500)));
      expect(made).toBe(tries);
      expect(screen.queryByText(COPY_FAILED_WORDS)).toBeNull();
    } finally {
      spy.mockRestore();
    }
  }, 20_000);

  it('leaves a refused copy when the map was closed:players get no picture, and a map opened later sends a right one', async () => {
    // Purpose (review of #1925, finding 5; hard rule 5): the map closes while its copy is being made, and the room in it
    // is hidden again. The send is refused and not tried again; the level stays held back until a map is opened.
    world.tables.grid_reveals.push({ id: 'reveal-room', campaign_id: campaign, grid_id: 'grid-ground', label: '9. Well', squares: [[9, 5]], hidden: false, undone: false, version: 1 });
    const made: string[] = [];
    let finish = () => {};
    const make: CopyMaker = async (_grid, cleared) => {
      const words = JSON.stringify(cleared);
      made.push(words);
      if (made.length === 2) await new Promise<void>((done) => (finish = done));
      return new Blob([words], { type: 'image/png' });
    };
    const shownNow = async () => {
      const id = tiedCopy('grid-ground');
      return world.tables.assets.find((a) => a.id === id)?.visibility === 'users' ? world.files.get(`${campaign}/${String(id)}`)!.text() : null;
    };
    const view = open(make);
    const frame = await loaded();
    await waitFor(async () => expect(await shownNow()).toContain('[9,5]'), { timeout: 4000 });
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, clientX: 750, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    view.unmount();
    expect((await runCommand(registry, db(), gm(), hideGridReveal, { campaignId: campaign, revealId: 'reveal-room' })).ok).toBe(true);
    finish();
    // Longer than the wait before a failed copy is tried again.
    await new Promise((done) => setTimeout(done, 2500));
    expect(made).toHaveLength(2);
    expect(await shownNow()).toBeNull();
    open(make);
    await loaded();
    await waitFor(async () => expect(await shownNow()).toContain('[8,1]'), { timeout: 4000 });
    expect(await shownNow()).not.toContain('[9,5]');
  }, 20_000);

  it('drops the squares of a move taken back inside the wait, and shows the copy the Undo held back again', async () => {
    // Purpose (review of PR 972, finding 1): drag by mistake, tap Undo before the copy goes: the waiting copy with the
    // undone squares is dropped. The Undo holds back the copy players had (HO-1), so one painted the same is sent
    // (review of #1925): before, players had no picture until the GM opened the map again.
    const made: (Square[] | 'whole')[] = [];
    const make: CopyMaker = async (_grid, cleared) => (made.push(cleared), new Blob(['a copy'], { type: 'image/png' }));
    open(make);
    const frame = await loaded();
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, clientX: 750, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.grid_moves.filter((m) => !m.undone)).toHaveLength(1));
    await act(() => new Promise((done) => setTimeout(done, 2500)));
    expect(made).toEqual([[[7, 1]], [[7, 1]]]);
    expect(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => [a.id, a.visibility])).toEqual([[tiedCopy('grid-ground'), 'users']]);
  });

  it('sends no copy when a reveal is taken back inside the wait', async () => {
    // Purpose (finding 1): Reveal the cellar, Undo at once: no copy of the cellar is made, so its picture never leaves
    // the GM.
    openUp('grid-ground', 'grid-cellar');
    const made: string[] = [];
    const make: CopyMaker = async (grid) => (made.push(grid.id), new Blob(['a copy'], { type: 'image/png' }));
    open(make);
    await loaded();
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    const popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Cellar/ }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(liveReveals()).toEqual([]));
    await act(() => new Promise((done) => setTimeout(done, 2500)));
    expect(made.filter((g) => g === 'grid-cellar')).toEqual([]);
    expect(tiedCopy('grid-cellar')).toBeUndefined();
  });

  it('sends an all-dark copy at once when a revealed level is hidden again', async () => {
    // Purpose (finding 1): once the cellar's copy exists, Hide again sends a copy with nothing clear, without the wait.
    openUp('grid-ground', 'grid-cellar');
    const made: { grid: string; cleared: Square[] }[] = [];
    const make: CopyMaker = async (grid, cleared) => (made.push({ grid: grid.id, cleared }), new Blob(['a copy'], { type: 'image/png' }));
    const ofCellar = () => made.filter((m) => m.grid === 'grid-cellar');
    open(make);
    await loaded();
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    let popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Cellar/ }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    await waitFor(() => expect(tiedCopy('grid-cellar')).toBeTruthy(), { timeout: 4000 });
    expect(ofCellar().map((m) => m.cleared.length)).toEqual([ALL]);
    popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Cellar/ }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Hide again/ }));
    await waitFor(() => expect(ofCellar()).toHaveLength(2), { timeout: 1000 });
    expect(ofCellar()[1]).toEqual({ grid: 'grid-cellar', cleared: [] });
  });

  it('sends once at once on open when a copy exists', async () => {
    // Purpose (finding 1): another device may have sent a copy since; on open this device sends its own without the
    // wait, whatever key it kept from before.
    world.tables.assets.push({ id: 'asset-view', campaign_id: campaign, kind: 'mapView', name: 'Level 1', visibility: 'users' });
    world.tables.level_grid_views.push({ id: 'view-ground-1', campaign_id: campaign, grid_id: 'grid-ground', group_number: 1, asset_id: 'asset-view', undone: false, version: 1 });
    localStorage.setItem('tome.playersCopy.grid-ground', '10x6:7,1');
    const made: { grid: string; cleared: Square[] }[] = [];
    const make: CopyMaker = async (grid, cleared) => (made.push({ grid: grid.id, cleared }), new Blob(['a copy'], { type: 'image/png' }));
    open(make);
    await loaded();
    await waitFor(() => expect(made).toEqual([{ grid: 'grid-ground', cleared: [[7, 1]] }]), { timeout: 1000 });
  });

  it('still sends at once when more is revealed while the first copy after opening is being made', async () => {
    // Purpose (fifth review of PR 1613, finding 1; hard rule 5): players hold a copy this device didn't send, maybe with
    // a door since hidden; its own first copy goes at once, and so does a newer one that overtakes it.
    openUp('grid-ground', 'grid-cellar');
    world.tables.assets.push({ id: 'asset-view', campaign_id: campaign, kind: 'mapView', name: 'Level 1', visibility: 'users' });
    world.tables.level_grid_views.push({ id: 'view-ground-1', campaign_id: campaign, grid_id: 'grid-ground', group_number: 1, asset_id: 'asset-view', undone: false, version: 1 });
    const made: (Square[])[] = [];
    let finish = () => {};
    const make: CopyMaker = async (_grid, cleared) => {
      made.push(cleared);
      if (made.length === 1) await new Promise<void>((done) => (finish = done));
      return new Blob(['a copy'], { type: 'image/png' });
    };
    // The short wait never ends, so only a copy sent at once is made.
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => real(ms === COPY_WAIT_MS ? () => undefined : run, ms)) as typeof setTimeout);
    try {
      open(make);
      await loaded();
      await waitFor(() => expect(made).toEqual([[[7, 1]]]), { timeout: 4000 });
      const popup = await openReveal();
      await userEvent.click(within(popup).getByRole('checkbox', { name: /The whole Ground floor/ }));
      await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
      await waitFor(() => expect(liveReveals()).toHaveLength(1));
      await act(() => new Promise((done) => real(done, 300)));
      finish();
      await waitFor(() => expect(made.map((c) => c.length)).toEqual([1, ALL]), { timeout: 4000 });
    } finally {
      spy.mockRestore();
    }
  });

  it('finishes a send after the map is closed, and tells the closed map nothing', async () => {
    // Purpose (PR 1650's red run): closing the map during a send still sends the copy; the closed map sets no state,
    // which threw "window is not defined" when the send ended after the page was gone.
    let finish = () => {};
    let making = false;
    const make: CopyMaker = async () => {
      making = true;
      await new Promise<void>((done) => (finish = done));
      return new Blob(['a copy'], { type: 'image/png' });
    };
    const view = open(make);
    await loaded();
    await waitFor(() => expect(making).toBe(true), { timeout: 4000 });
    view.unmount();
    // The page is gone too: a state set now throws, and Vitest fails the run on an error nobody catches.
    vi.stubGlobal('window', undefined);
    try {
      finish();
      await new Promise((done) => setTimeout(done, 500));
    } finally {
      vi.unstubAllGlobals();
    }
    expect(tiedCopy('grid-ground')).toBeTruthy();
  });

  it('tells the copy which secret doors are not found yet, and leaves out a found one', async () => {
    // Purpose (#1593; hard rule 5): the copy paints a wall over each door named here, so a door its way was shown for
    // is not named, and a plain door never is.
    world.tables.level_grids.find((g) => g.id === 'grid-ground')!.doors = [{ line: [[2, 4], [3, 4]], squares: [[2, 3], [2, 4]], closed: true }, SECRET_DOOR];
    world.tables.library_entries.push({ id: 'entry-gt-door', pack_id: 'pack-gull', kind: 'route', pack_entry_id: 'gt-door', name: 'gt-door', removed: false, data: { id: 'gt-door', name: 'gt-door', type: 'secret', hidden: true, from: 'gt-1', to: 'gt-ground', door: { x: 5, y: 3.5 } } });
    const made: unknown[] = [];
    const make = (async (...told: unknown[]) => {
      made.push(told[4] instanceof Set ? [...told[4]] : 'not told');
      return new Blob(['a copy'], { type: 'image/png' });
    }) as unknown as CopyMaker;
    const view = open(make);
    await loaded();
    await waitFor(() => expect(made).toEqual([[1]]), { timeout: 4000 });
    view.unmount();
    world.tables.way_reveals.push({ id: 'reveal-door', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-door', shown: true, undone: false, version: 1 });
    open(make);
    await loaded();
    await waitFor(() => expect(made).toEqual([[1], []]), { timeout: 4000 });
  });

  it('makes the copy again without the wait when a found secret door is hidden again while the map is open', async () => {
    // Purpose (#1593; hard rule 5): the door's way is hidden again from another device; when the map reads again, the
    // copy with the door painted over goes at once, not after the short wait a growth gets.
    openUp('grid-cellar');
    world.tables.library_entries.push({ id: 'entry-gt-door', pack_id: 'pack-gull', kind: 'route', pack_entry_id: 'gt-door', name: 'gt-door', removed: false, data: { id: 'gt-door', name: 'gt-door', type: 'secret', hidden: true, from: 'gt-1', to: 'gt-ground', door: { x: 5, y: 3.5 } } });
    const reveal = { id: 'reveal-door', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-door', shown: true, undone: false, version: 1 };
    world.tables.way_reveals.push(reveal);
    const made: number[][] = [];
    const make: CopyMaker = async (grid, _cleared, _campaign, _db, unfound) => {
      if (grid.id === 'grid-ground') made.push([...unfound]);
      return new Blob(['a copy'], { type: 'image/png' });
    };
    open(make);
    await loaded();
    await waitFor(() => expect(made).toEqual([[]]), { timeout: 4000 });
    world.tables.way_reveals.find((r) => r.id === 'reveal-door')!.undone = true;
    // From here the short wait never ends, so only a copy sent at once is made.
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => real(ms === COPY_WAIT_MS ? () => undefined : run, ms)) as typeof setTimeout);
    try {
      // Any change makes the map read again: here the cellar is revealed.
      const popup = await openReveal();
      await userEvent.click(within(popup).getByRole('checkbox', { name: /Cellar/ }));
      await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
      await waitFor(() => expect(made).toEqual([[], [0]]), { timeout: 4000 });
    } finally {
      spy.mockRestore();
    }
  });

  it('still sends at once when more is revealed while the copy for a door hidden again is being made', async () => {
    // Purpose (fourth review of PR 1613, finding A; hard rule 5): players hold a copy with a found door; it is hidden
    // again, and while that copy is being made the whole level is revealed: the newer copy, door painted over, doesn't wait.
    world.tables.library_entries.push({ id: 'entry-gt-door', pack_id: 'pack-gull', kind: 'route', pack_entry_id: 'gt-door', name: 'gt-door', removed: false, data: { id: 'gt-door', name: 'gt-door', type: 'secret', hidden: true, from: 'gt-1', to: 'gt-ground', door: { x: 5, y: 3.5 } } });
    world.tables.way_reveals.push({ id: 'reveal-door', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-door', shown: true, undone: false, version: 1 });
    const made: { doors: number[]; squares: number }[] = [];
    let finish = () => {};
    const make: CopyMaker = async (grid, cleared, _campaign, _db, unfound) => {
      if (grid.id === 'grid-ground') {
        made.push({ doors: [...unfound], squares: cleared.length });
        if (made.length === 2) await new Promise<void>((done) => (finish = done));
      }
      return new Blob(['a copy'], { type: 'image/png' });
    };
    const revealRow = async (name: RegExp) => {
      const popup = await openReveal();
      await userEvent.click(within(popup).getByRole('checkbox', { name }));
      await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    };
    open(make);
    await loaded();
    await waitFor(() => expect(tiedCopy('grid-ground')).toBeTruthy(), { timeout: 4000 });
    world.tables.way_reveals.find((r) => r.id === 'reveal-door')!.undone = true;
    // From here the short wait never ends, so only a copy sent at once is made.
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => real(ms === COPY_WAIT_MS ? () => undefined : run, ms)) as typeof setTimeout);
    try {
      // The room revealed here makes the map read again, so it sees the door hidden. No new copy is tied after it, as a
      // tie makes the map read once more.
      await revealRow(/Gate hall/);
      await waitFor(() => expect(made.map((m) => m.doors)).toEqual([[], [0]]), { timeout: 4000 });
      await revealRow(/The whole Ground floor/);
      await waitFor(() => expect(liveReveals()).toHaveLength(2));
      await act(() => new Promise((done) => real(done, 300)));
      finish();
      await waitFor(() => expect(made).toHaveLength(3), { timeout: 4000 });
      // All of it: nothing here lies only behind the secret door (#1785).
      expect(made[2]).toEqual({ doors: [0], squares: ALL });
    } finally {
      spy.mockRestore();
    }
  }, 15_000);

  it('tries a failed copy again when the map reads again while the next group’s copy is being sent', async () => {
    // Purpose (third review of PR 1613, finding 1): two groups' copies go in one batch; the first can't be made, and the
    // map reads again during the second's send: the first is still tried again.
    openUp('grid-ground', 'grid-cellar');
    world.tables.party_groups.push({ id: 'group-2', campaign_id: campaign, number: 2 });
    world.tables.grid_moves.push({ id: 'move-two', campaign_id: campaign, group_number: 2, grid_id: 'grid-ground', kind: 'place', path: [[2, 5]], at_col: 2, at_row: 5, feet: 0, clock_seconds: 0, explored: [[2, 5]], undone: false, version: 1, created_at: '2026-12-17T10:05:00.000Z' });
    // The copies with the whole level clear: the first try fails, the second is held until `finish`.
    let tries = 0;
    let finish = () => {};
    const make: CopyMaker = async (_grid, cleared) => {
      if (cleared.length === ALL) {
        tries += 1;
        if (tries === 1) return null;
        if (tries === 2) await new Promise<void>((done) => (finish = done));
      }
      return new Blob(['a copy'], { type: 'image/png' });
    };
    const revealRow = async (name: RegExp) => {
      const popup = await openReveal();
      await userEvent.click(within(popup).getByRole('checkbox', { name }));
      await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    };
    open(make);
    await loaded();
    await waitFor(() => expect([tiedCopy('grid-ground', 1), tiedCopy('grid-ground', 2)].every(Boolean)).toBe(true), { timeout: 4000 });
    await revealRow(/The whole Ground floor/);
    await waitFor(() => expect(tries).toBe(2), { timeout: 4000 });
    // The map reads again: a room of the level is revealed too, which changes nothing in a copy that is clear already.
    await revealRow(/Gate hall/);
    await waitFor(() => expect(liveReveals()).toHaveLength(2));
    await act(() => new Promise((done) => setTimeout(done, 300)));
    finish();
    await waitFor(() => expect(tries).toBe(3), { timeout: 5000 });
  }, 15_000);

  it('never sends a first copy whose reveal was taken back while it was being made', async () => {
    // Purpose (third review of PR 1613, finding 4; hard rule 5): players have no copy of the cellar; Reveal it, and Undo
    // while its first copy is being made: that copy is not sent, and nothing is tied.
    openUp('grid-ground', 'grid-cellar');
    let finish = () => {};
    let making = false;
    const make: CopyMaker = async (grid) => {
      if (grid.id === 'grid-cellar') {
        making = true;
        await new Promise<void>((done) => (finish = done));
      }
      return new Blob(['a copy'], { type: 'image/png' });
    };
    open(make);
    await loaded();
    const popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /Cellar/ }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    await waitFor(() => expect(making).toBe(true), { timeout: 4000 });
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(liveReveals()).toEqual([]));
    await act(() => new Promise((done) => setTimeout(done, 300)));
    finish();
    await act(() => new Promise((done) => setTimeout(done, 2500)));
    expect(world.tables.level_grid_views.filter((v) => v.grid_id === 'grid-cellar')).toEqual([]);
  });

  it('sends the copy again after a reveal is taken back while its copy is being sent', async () => {
    // Purpose (review of PR 1613, finding 4; hard rule 5): players have a copy of the ground floor; Reveal it whole, and
    // Undo while the copy with all of it clear is under way: when that send ends, a copy with only the explored square
    // clear follows, though it is the same as the last one that arrived, so players don't keep the whole level.
    openUp('grid-ground', 'grid-cellar');
    const made: (Square[])[] = [];
    let finish = () => {};
    const make: CopyMaker = async (_grid, cleared) => {
      made.push(cleared);
      if (cleared.length === ALL) await new Promise<void>((done) => (finish = done));
      return new Blob(['a copy'], { type: 'image/png' });
    };
    open(make);
    await loaded();
    await waitFor(() => expect(tiedCopy('grid-ground')).toBeTruthy(), { timeout: 4000 });
    const popup = await openReveal();
    await userEvent.click(within(popup).getByRole('checkbox', { name: /The whole Ground floor/ }));
    await userEvent.click(within(popup).getByRole('button', { name: /^Reveal/ }));
    await waitFor(() => expect(made.map((c) => c.length)).toEqual([1, ALL]), { timeout: 4000 });
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(liveReveals()).toEqual([]));
    // The map reads the taken-back reveal while the send is still under way.
    await act(() => new Promise((done) => setTimeout(done, 300)));
    finish();
    await waitFor(() => expect(made.map((c) => c.length)).toEqual([1, ALL, 1]), { timeout: 4000 });
    expect(made[2]).toEqual([[7, 1]]);
  });

  it("makes one copy a group: each with its own explored squares and every revealed one, tied to that group", async () => {
    // Purpose: HO-2 (review of PR 972, finding 2; hard rule 5): a second group on the same level gets its own copy, with
    // only its own explored squares clear; a reveal is cleared in both groups' copies; each copy is tied to its group.
    world.tables.party_groups.push({ id: 'group-2', campaign_id: campaign, number: 2 });
    world.tables.grid_moves.push({ id: 'move-two', campaign_id: campaign, group_number: 2, grid_id: 'grid-ground', kind: 'place', path: [[2, 5]], at_col: 2, at_row: 5, feet: 0, clock_seconds: 0, explored: [[2, 5]], undone: false, version: 1, created_at: '2026-12-17T10:05:00.000Z' });
    world.tables.grid_reveals.push({ id: 'reveal-room', campaign_id: campaign, grid_id: 'grid-ground', label: '9. Well', squares: [[9, 5]], hidden: false, undone: false, version: 1 });
    const made: { cleared: Square[] }[] = [];
    const make: CopyMaker = async (_grid, cleared) => (made.push({ cleared }), new Blob(['a copy'], { type: 'image/png' }));
    open(make);
    await loaded();
    await waitFor(() => expect(tiedCopy('grid-ground', 2)).toBeTruthy(), { timeout: 4000 });
    await waitFor(() => expect(tiedCopy('grid-ground', 1)).toBeTruthy(), { timeout: 4000 });
    expect(tiedCopy('grid-ground', 1)).not.toBe(tiedCopy('grid-ground', 2));
    const sorted = (c: Square[]) => [...c].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(made.map((m) => sorted(m.cleared))).toEqual(expect.arrayContaining([[[7, 1], [9, 5]], [[2, 5], [9, 5]]]));
    expect(made).toHaveLength(2);
  });

  it('makes a fresh copy, tied again, when its tie was undone from another device', async () => {
    // Purpose (HO-2): the database refuses to show again a copy no live tie holds; the map forgets the copy it
    // remembered and the next try makes a new one and ties it, rather than trying the refused one for ever.
    const make: CopyMaker = async () => new Blob(['a copy'], { type: 'image/png' });
    open(make);
    const frame = await loaded();
    await waitFor(() => expect(tiedCopy('grid-ground')).toBeTruthy(), { timeout: 4000 });
    const first = tiedCopy('grid-ground');
    // Another device undoes the tie: the row is marked undone and the copy held back (as the database does).
    world.tables.level_grid_views.find((v) => v.asset_id === first)!.undone = true;
    world.tables.assets.find((a) => a.id === first)!.visibility = 'gm';
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, clientX: 750, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 850, clientY: 150 });
    await waitFor(() => expect(tiedCopy('grid-ground')).toBeTruthy(), { timeout: 9000 });
    expect(tiedCopy('grid-ground')).not.toBe(first);
  }, 15_000);

  it('tries a failed send again and tells the GM', async () => {
    // Purpose (finding 1): a copy that could not be made is not dropped: the map says so, and a later try sends it.
    const made: string[] = [];
    let tries = 0;
    const make: CopyMaker = async (grid) => {
      tries += 1;
      if (tries === 1) return null;
      made.push(grid.id);
      return new Blob(['a copy'], { type: 'image/png' });
    };
    open(make);
    await loaded();
    await screen.findByText('The players’ map didn’t send. Trying again.', undefined, { timeout: 4000 });
    await waitFor(() => expect(made).toEqual(['grid-ground']), { timeout: 6000 });
    await waitFor(() => expect(screen.queryByText('The players’ map didn’t send. Trying again.')).toBeNull());
  });
});
