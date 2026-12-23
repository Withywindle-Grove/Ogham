// @vitest-environment jsdom
// The GM's big map on a dungeon level (dungeon-maps DM4, DM5, DM9; user stories 8-18, 22-27, 33, 34, 38-39; frames
// 82-2, 82-2 W, 82-2 K, 82-12 of december/82, redrawn and approved 17 Dec 2026; #957 and #958, the screen halves), on
// the stand-in database. Every map, place and person is invented ("The Gull Tower"). jsdom measures nothing: the frame
// and the picture are both 1,000 by 600 here, so the map opens fitted at its own size and a square is 100 px.
// In plain words:
//   * the big map opens on a level that keeps a grid and on its rooms, not on a level with none; the small map only
//     opens it and moves nothing;
//   * the head names the dungeon over the level, the levels as buttons (the shown one pressed), Key at the right;
//   * a marker dragged to a square walks the shortest open path round the wall: party.step with the path, the foot line
//     counts the feet, the toast says the move with Undo;
//   * with no light the move clears only its path, and the whole room it enters (the fog, DM5); a lit light clears as
//     far as its radius reaches;
//   * a stop in a numbered room makes the room the party's place (place.set); a stop in a corridor keeps the level;
//   * Undo from the toast and from the log leave the same state: the marker back, the room's place taken back, what
//     the move cleared dim again;
//   * past the turn's distance the foot warns and never blocks;
//   * a tap moves the marker only when zoomed in; fitted, a tap does nothing;
//   * Key opens the level's key as a pop-up;
//   * an unfound secret door is named in the legend; a found one is not;
//   * a level with no grid says so, with nothing to move; the second group's marker shows its number (82-12).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { findLatestChange, undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { useBigMapHere } from './useBigMapHere.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';
import { registry } from './services.ts';
import { DOORS_FAILED_WORDS } from './useLevelDoors.ts';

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
 * The ground floor: 10 by 6 squares of 5 ft. Room 1 is the top-left 4 by 4; a wall runs down column line 5 from the
 * top to row 4, so from the corridor east of it the way to room 1 goes round its foot. A secret door on that wall.
 */
const WALLS = [0, 1, 2, 3].map((y) => ({ line: [[5, y], [5, y + 1]], squares: [[4, y], [5, y]] }));
const SECRET_DOOR = { line: [[5, 3], [5, 4]], squares: [[4, 3], [5, 3]], closed: true, secret: true };

beforeEach(async () => {
  // The setting is kept a campaign; each test's campaign is new.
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
  entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1' });
  entry('route', 'gt-store-door', 'gt-store-door', { type: 'secret', hidden: true, from: 'gt-1', to: 'gt-ground', door: { x: 5, y: 3.5 } });
  world.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: 'asset-ground', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-ground', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
  world.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: 'asset-ground', width: 10, height: 6, feet: 5, pixels: 100, walls: WALLS, doors: [SECRET_DOOR], replaced: false, undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.signInAs(gmId);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['a map']));
  // The party stands in the corridor east of the wall.
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[7, 1]], at_col: 7, at_row: 1, feet: 0, clock_seconds: 0, explored: [[7, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
});
afterEach(cleanup);

function open(props: { distance?: number } = {}) {
  return render(
    <ToastHost>
      <DungeonMap
        db={db()}
        user={gm()}
        campaignId={campaign}
        place={{ pack: { packId: 'pack-gull', entryId: 'gt-ground' } }}
        group={1}
        perStep={{ formula: 'speed', familiarFormula: null, unit: 'ft' }}
        members={[{ id: 'wenna', name: 'Wenna', speed: props.distance ?? 100 }]}
        turnAt={0}
        keyOf={(id) => (id === 'gt-ground' ? [{ number: '1', name: 'Gate hall' }] : [])}
        onClose={() => undefined}
      />
    </ToastHost>,
  );
}

/** The map once its picture has come. */
async function loaded() {
  const img = await screen.findByAltText('Ground floor, the map');
  act(() => {
    fireEvent.load(img);
  });
  return document.querySelector('.big-map__frame') as HTMLElement;
}

/** A square's middle in the frame (100 px a square, fitted at its own size). */
const at = (x: number, y: number) => ({ clientX: x * 100 + 50, clientY: y * 100 + 50 });

/** Drags group 1's marker to a square. */
async function drag(frame: HTMLElement, x: number, y: number) {
  const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
  fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...at(7, 1) });
  fireEvent.pointerMove(frame, { pointerId: 1, ...at(x, y) });
  fireEvent.pointerUp(frame, { pointerId: 1, ...at(x, y) });
}

const liveSteps = () => world.tables.grid_moves.filter((m) => m.kind === 'step' && !m.undone);
const key = (s: readonly number[]) => `${s[0]},${s[1]}`;

describe('what opens the big map (DM4, stories 8 and 9)', () => {
  /** Whether the big map opens at a place, as the place page asks. */
  function Here({ entryId }: { entryId: string }) {
    const { opens: here } = useBigMapHere(db(), gm(), campaign, { pack: { packId: 'pack-gull', entryId } }, true);
    return <p>{here ? 'big map' : 'as built'}</p>;
  }

  // Purpose: on a level that keeps a grid (or a room on it) the big map opens; on a level with none, the map and Move
  // on stay as built.
  it('opens on a level with a grid and its rooms, not on a level without one', async () => {
    render(<Here entryId="gt-ground" />);
    expect(await screen.findByText('big map')).toBeTruthy();
    cleanup();
    render(<Here entryId="gt-1" />);
    expect(await screen.findByText('big map')).toBeTruthy();
    cleanup();
    render(<Here entryId="gt-cellar" />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText('as built')).toBeTruthy();
  });

  // Purpose (#1791, #1802): the GM standing on a level, with its map closed, is enough for the database to know which
  // door is which way; until it does, players are sent no door there.
  it('sends the level’s doors by themselves while the GM stands on the level', async () => {
    render(<Here entryId="gt-1" />);
    await waitFor(() => expect(world.tables.level_door_ties).toHaveLength(1));
    expect(world.tables.level_door_ties[0]).toMatchObject({ grid_id: 'grid-ground', ties: [{ door: 0, route: 'gt-store-door' }] });
  });

  // Purpose (#1791): opening the big map sends the doors too; when they don't go, the GM is told on the map that players
  // may not see them, and the next open that sends them says nothing.
  it('sends the doors when the map opens, and says on the map when they did not go', async () => {
    const rpc = world.db.rpc.bind(world.db);
    const refuse = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'send_door_ties' ? Promise.resolve({ data: null, error: { message: 'No connection.' } }) : rpc(name as never, args)) as never);
    open();
    await loaded();
    expect(await screen.findByText(DOORS_FAILED_WORDS)).toBeTruthy();
    expect(world.tables.level_door_ties).toHaveLength(0);
    refuse.mockRestore();
    cleanup();
    open();
    await loaded();
    await waitFor(() => expect(world.tables.level_door_ties).toHaveLength(1));
    expect(screen.queryByText(DOORS_FAILED_WORDS)).toBeNull();
  });

  // Purpose (story 9): the small map only opens the big one; a tap on it moves nothing.
  it('opens the big map from the small map, and moves nothing', async () => {
    const user = userEvent.setup();
    const opened = vi.fn();
    render(
      <ToastHost>
        <PlaceMapPart db={db()} user={gm()} campaignId={campaign} place={{ id: 'p-ground', name: 'Ground floor', version: 1, pack: { packId: 'pack-gull', entryId: 'gt-ground', type: 'floor', parentId: 'gt', key: '' } }} onOpen={opened} />
      </ToastHost>,
    );
    const card = await screen.findByRole('button', { name: /show the map whole$/ });
    // The picture comes after its link is read: wait for it, then let it load.
    const img = await waitFor(() => {
      const found = card.querySelector('img');
      if (!found) throw new Error('no picture yet');
      return found;
    });
    fireEvent.load(img);
    await user.click(card);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.grid_moves.filter((m) => m.kind === 'step')).toHaveLength(0);
  });
});

describe("the GM's big map (82-2)", () => {
  // Purpose (stories 38, 34): the head names the dungeon and the level, every level is a button in the pack's order
  // with the shown one pressed, and Key stands at the right.
  it('shows the dungeon over the level, the levels as buttons, and Key', async () => {
    open();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('The Gull Tower')).toBeTruthy();
    const levels = within(within(dialog).getByRole('group', { name: 'Levels' })).getAllByRole('button');
    expect(levels.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Cellar', 'false'],
      ['Ground floor', 'true'],
    ]);
    expect(within(dialog).getByRole('button', { name: 'Key' })).toBeTruthy();
  });

  // Purpose (stories 10, 12, 16, 24, 25): a drag walks the shortest open path round the wall into room 1; with no
  // light it clears only the path and the room it enters; the room becomes the party's place; the foot counts the feet.
  it('walks a dragged marker round the wall into the room, clears its path and the room, and sets the place', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 2, 1);
    await screen.findByText('Moved 35 ft to 1. Gate hall');
    const [step] = liveSteps();
    expect(step).toBeTruthy();
    // Round the wall's foot, never through it: seven squares (a slanted step counts one), 35 ft. The path crosses
    // column line 5 only below the wall, between rows 4 and 5.
    const path = [[7, 1], ...(step!.path as number[][])];
    expect(path).toHaveLength(8);
    expect(path.every((s, i) => i === 0 || !((path[i - 1]![0]! >= 5) !== (s[0]! >= 5) && s[1]! < 4))).toBe(true);
    expect(step!.feet).toBe(35);
    expect(step!.at_col).toBe(2);
    // No light: the path and room 1 whole (16 squares), nothing beside the path in the corridor.
    const cleared = new Set((step!.explored as number[][]).map(key));
    for (let x = 0; x < 4; x += 1) for (let y = 0; y < 4; y += 1) expect(cleared.has(`${x},${y}`)).toBe(true);
    expect(cleared.has('9,5')).toBe(false);
    // The room is the party's place now.
    const place = world.tables.places.find((p) => p.pack_entry_id === 'gt-1');
    expect(world.tables.group_places.some((g) => g.place_id === place?.id && !g.moved_on && !g.undone)).toBe(true);
    await waitFor(() => expect(screen.getByText('Moved 35 ft, 65 of 100 ft left this turn')).toBeTruthy());
    expect(screen.getByText('No light: the party sees only its own squares')).toBeTruthy();
  });

  // Purpose (story 17): a stop in a corridor moves the marker and keeps the level as the place (no place.set).
  it('keeps the level as the place on a stop in the corridor', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 9, 1);
    await screen.findByText('Moved 10 ft');
    expect(liveSteps()).toHaveLength(1);
    expect(world.tables.events.some((e) => e.type === 'place.set')).toBe(false);
  });

  // Purpose (review of PR 972, finding 6; P-3): a stop in a corridor after a room makes the level the place again,
  // and the toast's one Undo takes back both the move and the place.
  it('makes the level the place again on a stop in the corridor after a room', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    await drag(frame, 2, 1);
    await screen.findByText('Moved 35 ft to 1. Gate hall');
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    fireEvent.pointerDown(marker, { pointerId: 2, button: 0, ...at(2, 1) });
    fireEvent.pointerMove(frame, { pointerId: 2, ...at(2, 5) });
    fireEvent.pointerUp(frame, { pointerId: 2, ...at(2, 5) });
    await screen.findByText(/^Moved 20 ft/);
    const placeOf = () => world.tables.places.find((p) => p.id === world.tables.group_places.filter((g) => !g.moved_on && !g.undone).at(-1)?.place_id)?.pack_entry_id;
    await waitFor(() => expect(placeOf()).toBe('gt-ground'));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(placeOf()).toBe('gt-1'));
    expect(liveSteps()).toHaveLength(1);
  });

  // Purpose (review of PR 972, nit 3): a long press let go on the marker's own square places nothing and logs nothing.
  it('does nothing when a held marker is let go on its own square', async () => {
    open();
    const frame = await loaded();
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
    const before = [world.tables.grid_moves.length, world.tables.events.length];
    fireEvent.pointerDown(marker, { pointerId: 3, button: 0, ...at(7, 1) });
    await act(() => new Promise((done) => setTimeout(done, 700)));
    fireEvent.pointerMove(frame, { pointerId: 3, ...at(7, 1) });
    fireEvent.pointerUp(frame, { pointerId: 3, ...at(7, 1) });
    await act(() => new Promise((done) => setTimeout(done, 300)));
    expect([world.tables.grid_moves.length, world.tables.events.length]).toEqual(before);
  });

  // Purpose (story 23): a lit light clears the squares in sight within its radius, the wall blocking.
  it('clears as far as a lit light reaches, the wall blocking', async () => {
    world.tables.actors.push({ id: 'wenna', campaign_id: campaign, name: 'Wenna', kind: 'pc', owner_type: 'user', owner_user_id: gmId, approval: 'approved', status: 'active' });
    world.tables.library_entries.push({ id: 'entry-lantern', pack_id: 'pack-gull', kind: 'lightType', pack_entry_id: 'lantern', name: 'Lantern', removed: false, data: { id: 'lantern', name: 'Lantern', radius: '10 ft' } });
    world.tables.character_lights.push({ id: 'light-1', campaign_id: campaign, actor_id: 'wenna', name: 'Lantern', type_id: 'lantern', lit_at: 0, burn_seconds: 3600, warn_seconds: 600, version: 1 });
    open();
    const frame = await loaded();
    await drag(frame, 8, 1);
    await screen.findByText('Moved 5 ft');
    const cleared = new Set((liveSteps()[0]!.explored as number[][]).map(key));
    // Two squares each way from where it stands: east to the edge, not west through the wall.
    expect(cleared.has('9,1')).toBe(true);
    expect(cleared.has('8,3')).toBe(true);
    expect(cleared.has('4,1')).toBe(false);
  });

  // Purpose (story 14; the builder brief): Undo from the toast and from the log leave the same state: the marker back
  // at its start, the room's place taken back, what the move cleared not explored any more.
  it('Undo from the toast and from the log leave the same state', async () => {
    const user = userEvent.setup();
    open();
    let frame = await loaded();
    await drag(frame, 2, 1);
    await screen.findByText('Moved 35 ft to 1. Gate hall');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(liveSteps()).toHaveLength(0));
    const afterToast = { moves: liveSteps().length, places: world.tables.group_places.filter((g) => !g.undone && !g.moved_on).length };
    expect(afterToast.places).toBe(0);
    cleanup();

    // The same move again, undone from the log: each line's Undo, newest first.
    open();
    frame = await loaded();
    await drag(frame, 2, 1);
    await screen.findByText('Moved 35 ft to 1. Gate hall');
    for (const type of ['place.set', 'party.step']) {
      const found = await findLatestChange(db(), campaign, type, gmId, null);
      expect(found.kind).toBe('found');
      if (found.kind !== 'found') return;
      const undone = await runCommand(registry, db(), gm(), undoChange, { campaignId: campaign, eventId: found.eventId, authorUserId: gmId });
      expect(undone.ok).toBe(true);
    }
    expect({ moves: liveSteps().length, places: world.tables.group_places.filter((g) => !g.undone && !g.moved_on).length }).toEqual(afterToast);
    // The marker stands where it started.
    const last = world.tables.grid_moves.filter((m) => !m.undone).at(-1);
    expect([last?.at_col, last?.at_row]).toEqual([7, 1]);
  });

  // Purpose (story 13): past the turn's distance the foot warns, with the way on, and the move still goes.
  it('warns past the turn’s distance and never blocks', async () => {
    open({ distance: 20 });
    const frame = await loaded();
    await drag(frame, 2, 1);
    await screen.findByText('Moved 35 ft to 1. Gate hall');
    expect(liveSteps()).toHaveLength(1);
    await waitFor(() => expect(screen.getByText('Moved 35 ft, 15 ft past this turn. Tap Next turn when the party stops.')).toBeTruthy());
  });

  // Purpose (story 11): fitted, a tap moves nothing; zoomed in, a tap on a square walks the party's marker there.
  it('walks to a tapped square only when zoomed in', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    fireEvent.pointerDown(frame, { pointerId: 2, button: 0, ...at(9, 1) });
    fireEvent.pointerUp(frame, { pointerId: 2, ...at(9, 1) });
    await new Promise((r) => setTimeout(r, 20));
    expect(liveSteps()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    // Zoomed 1.5 times about the frame's middle (500, 300): the square under (950, 75) is now column 8, row 1.
    fireEvent.pointerDown(frame, { pointerId: 3, button: 0, clientX: 950, clientY: 75 });
    fireEvent.pointerUp(frame, { pointerId: 3, clientX: 950, clientY: 75 });
    await screen.findByText('Moved 5 ft');
    expect([liveSteps()[0]?.at_col, liveSteps()[0]?.at_row]).toEqual([8, 1]);
  });

  // Purpose (fix line 1 of the PR 972 review): on a PC, + zooms in, an arrow moves the picture, − zooms out and 0 is
  // Fit, as on the map pop-up (M5).
  it('answers the map keys', async () => {
    open();
    await loaded();
    const fit = () => screen.getByRole('button', { name: 'Fit' });
    const placed = () => (document.querySelector('.big-map__placed') as HTMLElement).style.transform;
    expect(fit().getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(window, { key: '+' });
    expect(fit().getAttribute('aria-pressed')).toBe('false');
    const before = placed();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(placed()).not.toBe(before);
    fireEvent.keyDown(window, { key: '0' });
    expect(fit().getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(window, { key: '+' });
    fireEvent.keyDown(window, { key: '-' });
    expect(fit().getAttribute('aria-pressed')).toBe('true');
  });

  // Purpose (story 34; 82-2 K): Key opens the level's key as a pop-up of its own.
  it('opens the key as a pop-up', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Key' }));
    const key = await screen.findByRole('dialog', { name: 'Ground floor: Key' });
    expect(within(key).getByText('Gate hall')).toBeTruthy();
  });

  // Purpose (DM9): an unfound secret door is named in the legend; once its way is shown (found), it is an ordinary door.
  it('names an unfound secret door in the legend, and not a found one', async () => {
    open();
    await loaded();
    expect(await screen.findByText('Secret, not found')).toBeTruthy();
    expect(document.querySelectorAll('.big-map__door--secret')).toHaveLength(1);
    cleanup();
    world.tables.way_reveals.push({ id: 'reveal-1', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-store-door', shown: true, undone: false, version: 1 });
    open();
    await loaded();
    await screen.findByText('Players don’t see');
    expect(screen.queryByText('Secret, not found')).toBeNull();
    expect(document.querySelectorAll('.big-map__door--secret')).toHaveLength(0);
  });

  // Purpose (DM5, story 33): the GM sees the squares players don't, dimmed; the explored ones are clear.
  it('dims what players don’t see', async () => {
    open();
    await loaded();
    await screen.findByText('Players don’t see');
    const dim = document.querySelector('.big-map__dim')?.getAttribute('d') ?? '';
    // Row 1: columns 0 to 6 dim, 7 clear (explored), 8 and 9 dim.
    expect(dim).toContain('M0 100h700');
    expect(dim).toContain('M800 100h200');
  });

  // Purpose (82-12): a level with no grid says so in the map's place; the second group's marker shows its number.
  it('says a level has no map file, and numbers a second group', async () => {
    const user = userEvent.setup();
    world.tables.grid_moves.push({ id: 'move-two', campaign_id: campaign, group_number: 2, grid_id: 'grid-ground', kind: 'place', path: [[1, 1]], at_col: 1, at_row: 1, feet: 0, clock_seconds: 0, explored: [[1, 1]], undone: false, version: 1, created_at: '2026-12-17T10:01:00.000Z' });
    open();
    await loaded();
    const two = await screen.findByRole('img', { name: 'Group 2’s marker: drag it to move' });
    expect(two.textContent).toContain('2');
    await user.click(screen.getByRole('button', { name: 'Cellar' }));
    expect(await screen.findByText('This level has no map file yet. Add it on the level’s place page.')).toBeTruthy();
  });
});
