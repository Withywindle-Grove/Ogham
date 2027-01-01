// @vitest-environment jsdom
// The GM's map of a dungeon level (spec scene-build, SB20 and SB22; pts-7 to pts-14, pts-31; frames 97-G60 to G62, G100;
// #1792), on the stand-in database. Every map, place and person is invented ("The Gull Tower"). jsdom measures nothing:
// the frame and the picture are both 1,000 by 600 here, so the map opens fitted at its own size and a square is 100 px.
// What a turn does with a plan is src/modules/expedition/turnPlans.test.ts's; the line's own rules, planLine.test.ts's.
// In plain words:
//   * the map opens on a level that keeps a grid and on its rooms, not on a level with none; the small map only opens it
//     and moves nothing;
//   * the sheet draws no title, Key, Reveal or legend: the levels, the level's eye, the key, the two switches, the feet;
//   * a drag of the marker draws the group's plan: the marker stays, nothing is walked, and the foot tells the feet left
//     (mapFeet.test.tsx checks the foot in each state);
//   * the line ends at a wall and at a door that is not open; past the turn's feet it is the grey part;
//   * a tap draws the shortest way only when zoomed in; a square with no way there says why;
//   * with no plan the foot says all the turn's feet are left, and there is no Clear; Clear takes the plan and the player's
//     line away;
//   * Next turn waits for the plan just drawn, the map closes once the clock has moved, and stays open where it has not;
//   * a plan the database refuses goes back to the one before, with its words;
//   * the S of a secret door shows only while it is not found; what players don't see is dim;
//   * a door held from players only because the app can't tell which is a hidden way's own lets the plan through, with no S;
//   * a level with no grid says so, with nothing to move; the second group's marker shows its number.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';
import { useBigMapHere } from './useBigMapHere.tsx';
import { DOORS_FAILED_WORDS, useSentDoors } from './useLevelDoors.ts';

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
let oonaId: string;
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
  oonaId = world.addPerson('oona@gull.example', 'Oona');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.addMember(campaign, oonaId, 'player');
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
  // The party, Wenna in it, stands in the corridor east of the wall.
  world.tables.actors.push({ id: 'wenna', campaign_id: campaign, name: 'Wenna', kind: 'pc', owner_type: 'user', owner_user_id: oonaId, approval: 'approved', status: 'active' });
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[7, 1]], at_col: 7, at_row: 1, feet: 0, clock_seconds: 0, explored: [[7, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

interface Opened {
  distance?: number;
  turnAt?: number;
  nextHeld?: string;
  onNextTurn?: () => boolean;
  onClose?: () => void;
  onKey?: (entryId: string) => void;
}
const theMap = ({ distance = 100, turnAt = 0, nextHeld, onNextTurn = () => true, onClose = () => undefined, onKey }: Opened) => (
  <ToastHost>
    <DungeonMap
      db={db()}
      user={gm()}
      campaignId={campaign}
      place={{ pack: { packId: 'pack-gull', entryId: 'gt-ground' } }}
      group={1}
      perStep={{ formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' }}
      members={[{ id: 'wenna', name: 'Wenna', speed: distance }]}
      turnAt={turnAt}
      keyOf={(id) => (id === 'gt-ground' ? [{ entryId: 'gt-1', number: '1', name: 'Gate hall' }] : [])}
      {...(onKey ? { onKey } : {})}
      nextHeld={nextHeld}
      onNextTurn={onNextTurn}
      onClose={onClose}
      makeCopy={async () => null}
    />
  </ToastHost>
);
const open = (props: Opened = {}) => render(theMap(props));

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

const MARKER = { name: 'The party’s marker: drag it to draw a plan' };
/** Drags group 1's marker from [7, 1] through these squares, and lets go on the last. */
async function drag(frame: HTMLElement, ...through: [number, number][]) {
  const marker = await screen.findByRole('img', MARKER);
  fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...at(7, 1) });
  for (const [x, y] of through) fireEvent.pointerMove(frame, { pointerId: 1, ...at(x, y) });
  fireEvent.pointerUp(frame, { pointerId: 1, ...at(...through.at(-1)!) });
}

/** The plan the database holds of the party's; null: none stands. */
async function plan() {
  const { data } = await world.db.rpc('group_plans_now', { campaign } as never);
  return (data as unknown as { path: number[][] }[])[0]?.path ?? null;
}
const foot = () => document.querySelector('.gm-map__feet')?.textContent;
const nextTurn = () => screen.getByRole('button', { name: 'Next turn' });
const clear = () => screen.queryByRole('button', { name: 'Clear' });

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

  // Purpose (#1955): after a pack update players are sent no door here until the doors are sent again, so a map that stays
  // open sends them again, also when the update changed nothing of this dungeon's own doors.
  it('sends the doors again after a pack update that leaves them as they were', async () => {
    const read = async () => (await loadBigMapLevels(db(), campaign, { pack: { packId: 'pack-gull', entryId: 'gt-ground' } })) as BigMapLevels;
    const { result, rerender } = renderHook(({ dungeon }) => useSentDoors(db(), gm(), campaign, dungeon), { initialProps: { dungeon: await read() } });
    await waitFor(() => expect(result.current.sent).toBe(true));
    const { shape, ties } = structuredClone(world.tables.level_door_ties[0]!);
    world.tables.library_entries.push({ id: 'entry-mill', pack_id: 'pack-gull', kind: 'location', pack_entry_id: 'mill', name: 'The mill', removed: false, data: { id: 'mill', name: 'The mill', type: 'area' } });
    rerender({ dungeon: await read() });
    await waitFor(() => expect(world.tables.level_door_ties[0]!.shape).not.toBe(shape));
    expect(world.tables.level_door_ties[0]!.ties).toEqual(ties);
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
    expect(world.tables.grid_moves).toHaveLength(1);
  });
});

describe('the sheet (97-G60)', () => {
  // Purpose (pts-7, pts-25, pts-27, pts-28): the levels in the pack's order with the shown one pressed, the level's eye and
  // a room's, the two switches; a spoken name only, and none of the old Key, Reveal, Move on or legend.
  it('shows the levels, the key with its eyes and the switches, and no title, Key, Reveal or legend', async () => {
    open();
    const sheet = await screen.findByRole('dialog', { name: 'Dungeon map' });
    await loaded();
    const levels = within(within(sheet).getByRole('group', { name: 'Levels' })).getAllByRole('button');
    expect(levels.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Cellar', 'false'],
      ['Ground floor', 'true'],
    ]);
    await waitFor(() => expect(within(sheet).getAllByRole('switch').map((s) => s.getAttribute('aria-label') ?? s.textContent)).toHaveLength(4));
    expect(within(sheet).getByRole('switch', { name: 'This level shown to the players' })).toBeTruthy();
    expect(within(within(sheet).getByRole('region', { name: 'Key' })).getByRole('switch', { name: 'Gate hall shown to the players' })).toBeTruthy();
    expect(within(sheet).getByRole('switch', { name: 'Players’ view' })).toBeTruthy();
    expect(within(sheet).getByRole('switch', { name: 'Familiar ground' })).toBeTruthy();
    expect(within(sheet).queryAllByRole('heading')).toEqual([]);
    expect(within(sheet).queryByText('The Gull Tower')).toBeNull();
    for (const name of ['Key', 'Reveal', 'Move on', 'Leave the dungeon']) expect(within(sheet).queryByRole('button', { name })).toBeNull();
    expect(within(sheet).queryByText('Players don’t see')).toBeNull();
  });

  // Purpose (#2387; mbm-1): a row of the key is a tap that says its place; the room's eye beside it is its own, and says no place.
  it('a row of the key says its place, and its eye does not', async () => {
    const onKey = vi.fn();
    const user = userEvent.setup();
    open({ onKey });
    await loaded();
    const key = within(screen.getByRole('region', { name: 'Key' }));
    await user.click(await key.findByRole('switch', { name: 'Gate hall shown to the players' }));
    expect(onKey).not.toHaveBeenCalled();
    await user.click(key.getByRole('button', { name: '1 Gate hall' }));
    expect(onKey.mock.calls).toEqual([['gt-1']]);
  });

  // Purpose: Familiar ground gives the turn its other distance, and the foot follows it.
  it('gives the feet of familiar ground', async () => {
    open();
    await loaded();
    await userEvent.click(await screen.findByRole('switch', { name: 'Familiar ground' }));
    await waitFor(() => expect(foot()).toBe('200 of 200 ft left'));
    await waitFor(() => expect(world.tables.turn_states.some((s) => s.familiar === true)).toBe(true));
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

  // Purpose (DM9): a secret door not found has its S on the map; once its way is shown (found), it is an ordinary door.
  it('marks a secret door with an S only while it is not found', async () => {
    open();
    await loaded();
    await waitFor(() => expect(document.querySelectorAll('.gm-map__secret')).toHaveLength(1));
    expect(document.querySelectorAll('.door-mark--secret')).toHaveLength(1);
    cleanup();
    world.tables.way_reveals.push({ id: 'reveal-1', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-store-door', shown: true, undone: false, version: 1 });
    open();
    await loaded();
    await screen.findByRole('img', MARKER);
    expect(document.querySelectorAll('.gm-map__secret, .door-mark--secret')).toHaveLength(0);
  });

  // Purpose (#1961, B1): the pack says there is a hidden door and gives no point, so the app can't tell which door it is.
  // Players are told of none of them. The GM's marker goes through, and the map marks none as secret: before this, one
  // such way shut the party in. A door tied by the way's point, or marked secret in the map's file, stops the marker.
  it.each([
    { name: 'draws the plan through a door the app can’t tell from a hidden one', point: false, secret: false, ends: [2, 3], marked: 0 },
    { name: 'ends the plan at a door that a hidden way names by its point', point: true, secret: false, ends: [5, 3], marked: 1 },
    { name: 'ends the plan at a door that the file marks secret', point: false, secret: true, ends: [5, 3], marked: 1 },
  ])('$name', async ({ point, secret, ends, marked }) => {
    const grid = world.tables.level_grids[0]!;
    grid.walls = WALLS.slice(0, 3);
    grid.doors = [{ line: SECRET_DOOR.line, squares: SECRET_DOOR.squares, closed: true, ...(secret ? { secret: true } : {}) }];
    if (!point) delete (world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-store-door')!.data as Record<string, unknown>).door;
    open();
    const frame = await loaded();
    await waitFor(() => expect(world.tables.level_door_ties[0]?.ties).toEqual([{ door: 0, route: 'gt-store-door', hidden: true, ...(point ? {} : { guess: true }) }]));
    expect(document.querySelectorAll('.door-mark--secret')).toHaveLength(marked);
    expect(document.querySelectorAll('.gm-map__secret')).toHaveLength(marked);
    await drag(frame, [7, 3], [2, 3]);
    await waitFor(async () => expect((await plan())?.at(-1)).toEqual(ends));
  });

  // Purpose (DM5, story 33): the GM sees the squares players don't, dimmed; the explored ones are clear.
  it('dims what players don’t see', async () => {
    open();
    await loaded();
    await screen.findByRole('img', MARKER);
    const dim = document.querySelector('.big-map__dim')?.getAttribute('d') ?? '';
    // Row 1: columns 0 to 6 dim, 7 clear (explored), 8 and 9 dim.
    expect(dim).toContain('M0 100h700');
    expect(dim).toContain('M800 100h200');
  });

  // Purpose: a level with no grid says so in the map's place; the second group's marker shows its number.
  it('says a level has no map file, and numbers a second group', async () => {
    world.tables.grid_moves.push({ id: 'move-two', campaign_id: campaign, group_number: 2, grid_id: 'grid-ground', kind: 'place', path: [[1, 1]], at_col: 1, at_row: 1, feet: 0, clock_seconds: 0, explored: [[1, 1]], undone: false, version: 1, created_at: '2026-12-17T10:01:00.000Z' });
    open();
    await loaded();
    const two = await screen.findByRole('img', { name: 'Group 2’s marker: drag it to draw a plan' });
    expect(two.textContent).toContain('2');
    await userEvent.click(screen.getByRole('button', { name: 'Cellar' }));
    expect(await screen.findByText('This level has no map file yet. Add it on the level’s place page.')).toBeTruthy();
    expect(foot()).toBeUndefined();
  });
});

describe('a drag draws the plan (pts-9 to pts-12)', () => {
  // Purpose: the line is the finger's own way; the marker stands where it stood, nothing is walked and no time passes; the
  // plan is kept as it was drawn, and a new one replaces it.
  it('keeps the finger’s line as the plan, and moves nobody', async () => {
    open();
    const frame = await loaded();
    await drag(frame, [7, 3], [9, 3]);
    await waitFor(async () => expect(await plan()).toEqual([[7, 2], [7, 3], [8, 3], [9, 3]]));
    expect(foot()).toBe('80 of 100 ft left');
    expect(world.tables.grid_moves).toHaveLength(1);
    expect(world.tables.events.some((e) => e.type === 'place.set' || e.type === 'time.advance')).toBe(false);
    expect((screen.getByRole('img', MARKER) as HTMLElement).style.insetInlineStart).toBe('750px');
    expect(document.querySelectorAll('.gm-map__line--now')).toHaveLength(1);
    await drag(frame, [8, 1]);
    await waitFor(async () => expect(await plan()).toEqual([[8, 1]]));
    expect(foot()).toBe('95 of 100 ft left');
  });

  // Purpose (pts-11): the wall ends the line and the foot says so beside the feet left; no way round is looked for.
  it('ends at a wall, and says so beside the feet left', async () => {
    open();
    await drag(await loaded(), [2, 1]);
    await waitFor(async () => expect(await plan()).toEqual([[6, 1], [5, 1]]));
    expect(foot()).toBe('90 of 100 ft left Stops at a wall');
  });

  // Purpose (reading 4): a door the GM has as locked ends the line; the same door open lets it through.
  it('ends at a door that is not open', async () => {
    world.tables.way_reveals.push({ id: 'found', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-store-door', shown: true, undone: false, version: 1 });
    Object.assign(world.tables.level_grids[0]!, { walls: WALLS.slice(0, 3) });
    const state = { id: 'state', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-store-door', grid_id: null, door_number: null, state: 'locked', undone: false, version: 1 };
    world.tables.door_states.push(state);
    open();
    await drag(await loaded(), [7, 3], [3, 3]);
    await waitFor(() => expect(foot()).toBe('80 of 100 ft left Stops at a door'));
    cleanup();
    world.tables.door_states[0]!.state = 'open';
    open();
    await drag(await loaded(), [7, 3], [3, 3]);
    await waitFor(async () => expect((await plan())?.at(-1)).toEqual([3, 3]));
    expect(foot()).toBe('70 of 100 ft left');
  });

  // Purpose (pts-10): the marker will stop at the turn's feet: none are left, the foot says what the next turn takes, and
  // the part past them is grey.
  it('greys the part past the turn’s feet', async () => {
    open({ distance: 10 });
    await drag(await loaded(), [7, 5]);
    await waitFor(() => expect(foot()).toBe('0 of 10 ft left 10 ft next turn'));
    expect(document.querySelectorAll('.gm-map__line--rest')).toHaveLength(1);
    expect(document.querySelectorAll('.gm-map__ring--rest')).toHaveLength(1);
  });

  // Purpose (reading 17): fitted, a tap draws nothing; zoomed in, it draws the shortest open way, round the wall; where no
  // way is open it says why and the plan stays.
  it('draws the shortest way to a tapped square, only when zoomed in', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    const tap = (point: { clientX: number; clientY: number }) => {
      fireEvent.pointerDown(frame, { pointerId: 3, button: 0, ...point });
      fireEvent.pointerUp(frame, { pointerId: 3, ...point });
    };
    tap(at(9, 1));
    await new Promise((r) => setTimeout(r, 20));
    expect(await plan()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    // Zoomed 1.5 times about the frame's middle (500, 300): the square under (125, 225) is column 2, row 2.
    tap({ clientX: 125, clientY: 225 });
    await waitFor(async () => expect((await plan())?.at(-1)).toEqual([2, 2]));
    const path = [[7, 1], ...(await plan())!];
    expect(path.every((s, i) => i === 0 || !(path[i - 1]![0]! >= 5 !== s[0]! >= 5 && s[1]! < 4))).toBe(true);
    // The whole height walled: no way there.
    cleanup();
    Object.assign(world.tables.level_grids[0]!, { walls: [0, 1, 2, 3, 4, 5].map((y) => ({ line: [[5, y], [5, y + 1]], squares: [[4, y], [5, y]] })) });
    const before = await plan();
    open();
    const walled = await loaded();
    await screen.findByRole('img', MARKER);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.pointerDown(walled, { pointerId: 4, button: 0, clientX: 125, clientY: 225 });
    fireEvent.pointerUp(walled, { pointerId: 4, clientX: 125, clientY: 225 });
    expect(await screen.findByText('No open way there on this map.')).toBeTruthy();
    expect(await plan()).toEqual(before);
  });

  // Purpose: a plan the database refuses is not left drawn: the one before is back, and its words are said.
  it('goes back to the plan before when the new one is refused', async () => {
    open();
    const frame = await loaded();
    await drag(frame, [8, 1]);
    await waitFor(async () => expect(await plan()).toEqual([[8, 1]]));
    await waitFor(() => expect(foot()).toBe('95 of 100 ft left'));
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'set_group_plan' ? Promise.resolve({ data: null, error: { message: 'That path isn’t on this map.', code: 'P0001' } }) : rpc(name as never, args)) as never);
    await drag(frame, [7, 4]);
    expect(await screen.findByText('That path isn’t on this map.')).toBeTruthy();
    await waitFor(() => expect(foot()).toBe('95 of 100 ft left'));
  });
});

describe('Clear and the player’s line (pts-31; reading 12)', () => {
  // Purpose: with no plan all the turn's feet are left, and there is no Clear, for there is nothing to clear; Clear brings
  // that back, on the screen and in the database.
  it('shows Clear only with something to clear', async () => {
    open();
    const frame = await loaded();
    await waitFor(() => expect(foot()).toBe('100 of 100 ft left'));
    expect(clear()).toBeNull();
    await drag(frame, [8, 1]);
    await waitFor(async () => expect(await plan()).toEqual([[8, 1]]));
    await userEvent.click(clear()!);
    await waitFor(async () => expect(await plan()).toBeNull());
    expect(foot()).toBe('100 of 100 ft left');
    expect(clear()).toBeNull();
    expect(document.querySelector('.gm-map__line')).toBeNull();
  });

  // Purpose (pts-12): a line a player sent shows as a guide with its writer's letter, never as the plan and with no button
  // to take it; Clear puts it away, and then no guide is left.
  it('shows a player’s line as a guide, and Clear puts it away', async () => {
    world.tables.scene_suggestions.push({ id: 'line', campaign_id: campaign, player_user_id: oonaId, actor_id: 'wenna', group_number: 1, kind: 'travel', rest_length: null, wait_for: null, route_id: null, way_by: null, grid_id: 'grid-ground', path: [[8, 1], [8, 2]], doors: [], feet: 10, to_gm: true, passed_by: null, passed_at: null, ended_at: null, ended_by: null, undone: false, version: 1, created_at: '2026-12-17T10:02:00.000Z' });
    open();
    await loaded();
    await waitFor(() => expect(document.querySelector('.gm-map__caller')?.textContent).toBe('W'));
    expect(document.querySelectorAll('.gm-map__line--guide')).toHaveLength(1);
    expect(foot()).toBe('100 of 100 ft left');
    expect(await plan()).toBeNull();
    expect(screen.queryByRole('button', { name: /accept|use/i })).toBeNull();
    await userEvent.click(clear()!);
    await waitFor(() => expect(document.querySelector('.gm-map__caller')).toBeNull());
    expect(world.tables.scene_suggestions_put_away.map((p) => [p.suggestion_id, p.by_user_id])).toEqual([['line', gmId]]);
    // The player's own map keeps the line.
    expect(world.tables.scene_suggestions[0]!.ended_at).toBeNull();
    expect(clear()).toBeNull();
  });
});

describe('Next turn (pts-13)', () => {
  // Purpose (#2424): while the group sleeps the button looks inactive and gives a screen reader the reason; it still takes
  // the focus and the tap, which goes to the strip (that says why), and the map stays open.
  it('looks inactive while the group sleeps, and a tap still asks', async () => {
    const [onNextTurn, onClose] = [vi.fn(() => false), vi.fn()];
    open({ nextHeld: 'End the night first.', onNextTurn, onClose });
    await loaded();
    const button = nextTurn();
    expect([button.getAttribute('aria-disabled'), button.hasAttribute('disabled')]).toEqual(['true', false]);
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('End the night first.');
    expect(button.className).not.toContain('button-primary');
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    await waitFor(() => expect(onNextTurn).toHaveBeenCalledOnce());
    expect(onClose).not.toHaveBeenCalled();
    cleanup();
    open();
    await loaded();
    expect(nextTurn().hasAttribute('aria-disabled')).toBe(false);
  });

  // Purpose: the turn is the strip's own; it goes only when the plan just drawn is kept, and the map closes when the clock
  // has moved, not at the tap.
  it('waits for the plan, then closes the map once the clock has moved', async () => {
    const [onNextTurn, onClose] = [vi.fn(() => true), vi.fn()];
    const view = open({ onNextTurn, onClose });
    const frame = await loaded();
    const rpc = world.db.rpc.bind(world.db);
    let keep = () => {};
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'set_group_plan' ? new Promise<void>((done) => (keep = done)).then(() => rpc(name as never, args)) : rpc(name as never, args)) as never);
    await drag(frame, [8, 1]);
    fireEvent.click(nextTurn());
    await act(() => new Promise((done) => setTimeout(done, 30)));
    expect(onNextTurn).not.toHaveBeenCalled();
    await act(async () => keep());
    await waitFor(() => expect(onNextTurn).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
    view.rerender(theMap({ onNextTurn, onClose, turnAt: 600 }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  // Purpose (review of #2043): the map stays up while it reads what the turn explored. A second tap in that moment must
  // not make a second turn.
  it('makes one turn, though it is tapped again before the map closes', async () => {
    const [onNextTurn, onClose] = [vi.fn(() => true), vi.fn()];
    const view = open({ onNextTurn, onClose });
    await loaded();
    fireEvent.click(nextTurn());
    await waitFor(() => expect(onNextTurn).toHaveBeenCalledTimes(1));
    view.rerender(theMap({ onNextTurn, onClose, turnAt: 600 }));
    fireEvent.click(nextTurn());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onNextTurn).toHaveBeenCalledTimes(1);
  });

  // Purpose: with no plan it works too (time passes, nobody moves); and a clock that another tap moved does not close a map
  // whose Next turn was refused or never tapped.
  it('works with no plan, and leaves the map open when the turn was refused', async () => {
    const [onNextTurn, onClose] = [vi.fn(() => false), vi.fn()];
    const view = open({ onNextTurn, onClose });
    await loaded();
    fireEvent.click(nextTurn());
    await waitFor(() => expect(onNextTurn).toHaveBeenCalledTimes(1));
    view.rerender(theMap({ onNextTurn, onClose, turnAt: 600 }));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(onClose).not.toHaveBeenCalled();
  });

  // Purpose: a plan that was not kept holds the turn: time must not pass with the marker left behind.
  it('does not go when the plan just drawn was refused', async () => {
    const onNextTurn = vi.fn(() => true);
    open({ onNextTurn });
    const frame = await loaded();
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'set_group_plan' ? new Promise((done) => setTimeout(() => done({ data: null, error: { message: 'No connection.' } }), 30)) : rpc(name as never, args)) as never);
    await drag(frame, [8, 1]);
    fireEvent.click(nextTurn());
    await act(() => new Promise((done) => setTimeout(done, 80)));
    expect(onNextTurn).not.toHaveBeenCalled();
    fireEvent.click(nextTurn());
    await waitFor(() => expect(onNextTurn).toHaveBeenCalledTimes(1));
  });

  // Purpose (final review of the Scene, C1 nit 11): a plan refused before the tap has been said, and its line is gone; the
  // first tap on Next turn after that makes the turn, never nothing.
  it('goes at the first tap after a refusal already said', async () => {
    const onNextTurn = vi.fn(() => true);
    open({ onNextTurn });
    const frame = await loaded();
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'set_group_plan' ? Promise.resolve({ data: null, error: { message: 'No connection.' } }) : rpc(name as never, args)) as never);
    await drag(frame, [8, 1]);
    expect(await screen.findByText('No connection.')).toBeTruthy();
    fireEvent.click(nextTurn());
    await waitFor(() => expect(onNextTurn).toHaveBeenCalledTimes(1));
  });
});
