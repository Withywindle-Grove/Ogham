// @vitest-environment jsdom
// A level that the app draws, on the GM's place page and on the dungeon map (#1864; docs/specs/crosshatch-maps.md, CM4; page
// 98, 98-1 to 98-4), on the stand-in database. Every map, place and person is invented ("The Salt Cellars"). In plain words:
//   * a dungeon with no map file opens with every level drawn on the first visit, also a level nobody has been to; not in
//     a retired campaign, not after a map file was taken back, and a pack's Update changes no level that has its grid;
//   * the party has its marker on arrival; the plan, the turn's feet, the eyes and the doors work as on a picture;
//   * Players' view shows the part the players know, and nothing of a door or a room still to be found;
//   * the tile shows the level, and nothing asks for a map file that the pack doesn't name;
//   * a pack that gives no size: 5 ft, which the GM changes, and which stays.
// jsdom measures nothing: the map's frame is 1,000 by 600 here, and a square of a drawn level is 70 px, so the level of 10
// by 6 squares opens at its own size in the frame's middle.
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { markAtRoom } from './DungeonMapWays.tsx';
import { HELD_RETRY_MS } from './HeldPictures.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';
import { useBigMapHere } from './useBigMapHere.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const restore: (() => void)[] = [];
function fake(key: 'clientWidth' | 'clientHeight', get: (el: HTMLElement) => number) {
  const before = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
  Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get(this: HTMLElement) { return get(this); } });
  restore.push(() => (before ? Object.defineProperty(HTMLElement.prototype, key, before) : delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key]));
}
beforeAll(() => {
  fake('clientWidth', (el) => (el.classList.contains('map-picture') ? 1000 : el.classList.contains('map-tile__open') ? 460 : 0));
  fake('clientHeight', (el) => (el.classList.contains('map-picture') ? 600 : el.classList.contains('map-tile__open') ? 120 : 0));
});
afterAll(() => restore.forEach((undo) => undo()));

let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const db = () => world.db as unknown as Db;
const at = (entryId: string) => ({ pack: { packId: 'pack-salt', entryId } });

/** The cellar, 10 by 6 squares: the lamp room, the store and, behind a secret door between them, the cell; under them a
 *  corridor, with a stair up at its east end. */
const CELLAR = {
  columns: 10,
  rows: 6,
  squareFeet: 5,
  rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }, { key: '2', squares: [[6, 0, 10, 4]] }, { key: '3', squares: [[4, 0, 6, 3]] }],
  corridors: [[0, 4, 10, 5]],
  doors: [{ x: 1.5, y: 4 }, { x: 7.5, y: 4 }, { x: 4, y: 1.5 }],
};
/** A level nobody has been to, whose pack gives no size. */
const LOFT = { columns: 5, rows: 5, rooms: [{ key: '9', squares: [[0, 0, 4, 4]] }], doors: [] };

const vttOf = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!.data as { vtt: Record<string, unknown> };
const grids = () => world.tables.level_grids.filter((g) => !g.replaced && !g.undone);
const gridOf = (entryId: string) => grids().find((g) => g.place_id === world.tables.places.find((p) => p.pack_entry_id === entryId)?.id);
const read = async (entryId = 'sc-cellar') => (await loadBigMapLevels(db(), campaign, at(entryId))) as BigMapLevels;

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  gmId = world.addPerson('priya@salt.example', 'Priya');
  const player = world.addPerson('oona@salt.example', 'Oona');
  campaign = world.addCampaign('The Salt Coast', gmId);
  world.addMember(campaign, player, 'player');
  world.tables.packs.push({ id: 'pack-salt', owner_user_id: gmId, campaign_id: null, name: 'The Salt Cellars', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-salt', campaign_id: campaign, pack_id: 'pack-salt', pack_name: 'The Salt Cellars', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-salt', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
  entry('location', 'sc', 'The Salt Cellars', { type: 'area' });
  entry('location', 'sc-cellar', 'Cellar', { type: 'floor', parentId: 'sc', vtt: { ...CELLAR } });
  entry('location', 'sc-loft', 'Loft', { type: 'floor', parentId: 'sc', vtt: { ...LOFT } });
  for (const [key, name, level] of [['1', 'Lamp room', 'sc-cellar'], ['2', 'Store', 'sc-cellar'], ['3', 'Cell', 'sc-cellar'], ['9', 'Hay loft', 'sc-loft']]) entry('location', `sc-${key}`, name!, { type: 'room', parentId: level, key });
  entry('route', 'sc-secret', 'sc-secret', { type: 'secret', hidden: true, from: 'sc-1', to: 'sc-3', door: { x: 4, y: 1.5 } });
  entry('route', 'sc-stair', 'sc-stair', { type: 'stairs', from: 'sc-2', to: 'sc-9', fromSquare: { x: 9, y: 4 }, toSquare: { x: 1, y: 1 }, travel: { value: 1, unit: 'turn' } });
  world.tables.places.push({ id: 'p-cellar', campaign_id: campaign, name: 'Cellar', description: '', pack_id: 'pack-salt', pack_entry_id: 'sc-cellar', map_asset_id: null, version: 1, undone: false });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.actors.push({ id: 'wenna', campaign_id: campaign, name: 'Wenna', kind: 'pc', owner_type: 'user', owner_user_id: player, approval: 'approved', status: 'active' });
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-cellar', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-29T09:59:00.000Z' });
  world.signInAs(gmId);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const visit = (entryId = 'sc-cellar', mayDraw = true) => renderHook(() => useBigMapHere(db(), gm(), campaign, at(entryId), true, { mayDraw }));
/** The first visit, over: every level has its grid. */
async function visited(entryId = 'sc-cellar') {
  const hook = visit(entryId);
  await waitFor(() => expect(hook.result.current.opens).toBe(true));
  return hook;
}

describe('the first visit', () => {
  // Purpose: the map opens with no step by the GM, and the other levels are ready for its buttons: one grid each, from the
  // pack's squares, also for a level that had no place in the campaign.
  it('draws every level of the dungeon, also one nobody has been to', async () => {
    await visited();
    expect(gridOf('sc-cellar')).toMatchObject({ asset_id: null, width: 10, height: 6, feet: 5 });
    expect(gridOf('sc-loft')).toMatchObject({ asset_id: null, width: 5, height: 5, feet: 5 });
    expect(grids()).toHaveLength(2);
    const { levels } = await read();
    expect(levels.map(({ name, pictures }) => [name, pictures.gm.from, pictures.players.from])).toEqual([['Cellar', 'drawing', 'drawing'], ['Loft', 'drawing', 'drawing']]);
  });

  // Purpose: players are told of no place that the app made for its grid alone: nobody has visited it, and it is not shown.
  it('shows the players nothing of the level it made', async () => {
    await visited();
    const loft = world.tables.places.find((p) => p.pack_entry_id === 'sc-loft')!;
    expect(world.tables.group_places.filter((p) => p.place_id === loft.id)).toEqual([]);
    expect(world.tables.grid_moves).toEqual([]);
  });

  // Purpose: a retired campaign is read only, so nothing is sent for it.
  it('draws nothing in a retired campaign', async () => {
    const { result } = visit('sc-cellar', false);
    await waitFor(() => expect(result.current.tile).toBeNull());
    expect(result.current.opens).toBe(false);
    expect(world.tables.level_grids).toEqual([]);
  });

  // Purpose: squares that are not complete are no map: the level keeps none, and the rest of the dungeon still gets its own.
  it('draws no level whose squares are not complete', async () => {
    delete vttOf('sc-cellar').vtt.doors;
    const { result } = visit();
    await waitFor(() => expect(gridOf('sc-loft')).toBeTruthy());
    await waitFor(() => expect(result.current.tile).toBeNull());
    expect(gridOf('sc-cellar')).toBeUndefined();
    expect(result.current.opens).toBe(false);
  });

  // Purpose: a level whose squares could not be kept, for a moment offline, is tried again by itself.
  it('tries again after a while where the squares were not kept', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const rpc = world.db.rpc.bind(world.db);
      let offline = true;
      (world.db as { rpc: unknown }).rpc = (name: string, args: never) => (offline && name === 'draw_level_grid' ? Promise.resolve({ data: null, error: { message: 'offline' } }) : rpc(name as never, args));
      const { result } = visit();
      await waitFor(() => expect(result.current.tile).toBeNull());
      expect(grids()).toEqual([]);
      offline = false;
      await vi.advanceTimersByTimeAsync(HELD_RETRY_MS);
      await waitFor(() => expect(result.current.opens).toBe(true));
    } finally {
      vi.useRealTimers();
    }
  });

  // Purpose: a map file that the GM added and took back could not come back beside a drawn grid (the Undo of that Undo), so
  // the level waits for its file; a level whose file was never added is drawn until it is.
  it('draws a level that names a file, but not after that file was taken back', async () => {
    vttOf('sc-cellar').vtt.file = 'maps/cellar.uvtt';
    vttOf('sc-loft').vtt.file = 'maps/loft.uvtt';
    world.tables.level_grids.push({ id: 'grid-back', campaign_id: campaign, place_id: 'p-cellar', asset_id: 'asset-back', width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], replaced: false, undone: true, version: 1 });
    visit();
    await waitFor(() => expect(gridOf('sc-loft')).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(gridOf('sc-cellar')).toBeUndefined();
  });

  // Purpose: what the party explored belongs to the grid it has, so new squares in the pack change nothing on it.
  it('leaves a level as it is when the pack’s squares change', async () => {
    (await visited()).unmount();
    const before = structuredClone(grids());
    Object.assign(vttOf('sc-cellar').vtt, { columns: 12, squareFeet: 10 });
    await visited();
    expect(grids()).toEqual(before);
  });

  // Purpose: a room picked in the place picker or from Move on gives the party its marker there at once, though nobody has
  // opened this level: its grid is made first.
  it('puts the party’s marker down in the room it comes to', async () => {
    const marked = await markAtRoom(db(), gm(), campaign, 1, { packId: 'pack-salt', entryId: 'sc-2' });
    expect(marked?.name).toBe('party.place');
    expect(world.tables.grid_moves).toMatchObject([{ grid_id: gridOf('sc-cellar')!.id, kind: 'place', at_col: 8, at_row: 2 }]);
  });
});

/** Opens the GM's map with the party's marker in the corridor, the lamp room explored. */
async function openMap(speed = 30) {
  (await visited()).unmount();
  const gridId = String(gridOf('sc-cellar')!.id);
  const explored = [...Array.from({ length: 16 }, (_, i) => [i % 4, Math.floor(i / 4)]), [0, 4], [1, 4], [2, 4]];
  world.tables.grid_moves.push({ id: 'stands', campaign_id: campaign, group_number: 1, grid_id: gridId, kind: 'place', path: [[2, 4]], at_col: 2, at_row: 4, feet: 0, clock_seconds: 0, explored, undone: false, version: 1, created_at: '2026-12-29T10:00:00.000Z' });
  render(
    <ToastHost>
      <DungeonMap
        db={db()}
        user={gm()}
        campaignId={campaign}
        place={at('sc-cellar')}
        group={1}
        perStep={{ formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' }}
        members={[{ id: 'wenna', name: 'Wenna', speed }]}
        turnAt={0}
        keyOf={(id) => (id === 'sc-cellar' ? [['1', 'Lamp room'], ['2', 'Store'], ['3', 'Cell']].map(([number, name]) => ({ entryId: `sc-${number}`, number: number!, name: name! })) : [])}
        onNextTurn={() => true}
        onClose={() => undefined}
      />
    </ToastHost>,
  );
  await screen.findByRole('img', { name: 'Cellar, the map' });
  return { gridId, frame: document.querySelector('.big-map__frame') as HTMLElement };
}
/** A square's middle in the frame. */
const on = (x: number, y: number) => ({ clientX: 150 + x * 70 + 35, clientY: 90 + y * 70 + 35 });
const secretS = () => document.querySelectorAll('.gm-map__secret').length;
const ground = () => document.querySelector('.crosshatch')!;

describe('the GM’s map of a drawn level (98-1)', () => {
  // Purpose: the level is the app's own drawing, light in its theme's ground, with no picture asked for and none of the
  // words about a missing map file; the floor the party explored is a shape of its own.
  it('draws the level in the picture’s place', async () => {
    await openMap();
    expect(ground().classList.contains('crosshatch--gm')).toBe(true);
    expect(document.querySelector('.big-map__img')).toBeNull();
    expect(document.querySelector('.big-map__dim')).toBeNull();
    expect([...document.querySelectorAll('.gm-map__room text')].map((t) => t.textContent)).toEqual(['1', '2', '3']);
    expect(secretS()).toBe(1);
    expect(screen.queryByText(/map file/)).toBeNull();
  });

  // Purpose (SB20): a drag from the marker draws the plan over the squares and is kept; the foot counts the level's feet.
  it('keeps the finger’s line as the plan', async () => {
    const { gridId, frame } = await openMap();
    const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to draw a plan' });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...on(2, 4) });
    for (const x of [3, 4, 5]) fireEvent.pointerMove(frame, { pointerId: 1, ...on(x, 4) });
    fireEvent.pointerUp(frame, { pointerId: 1, ...on(5, 4) });
    await waitFor(async () => {
      const { data } = await world.db.rpc('group_plans_now', { campaign } as never);
      expect(data).toMatchObject([{ grid_id: gridId, path: [[3, 4], [4, 4], [5, 4]] }]);
    });
    expect(document.querySelector('.gm-map__feet')?.textContent).toContain('15 of 30 ft left');
  });

  // Purpose (SB21): a door of the drawing takes a tap as one of a map file does, and its state is kept.
  it('changes a door', async () => {
    const user = userEvent.setup();
    await openMap();
    await user.click(await screen.findByRole('button', { name: /^The door of Store, open$/ }));
    await user.click(await screen.findByRole('button', { name: 'Stuck' }));
    expect(await screen.findByRole('button', { name: /^The door of Store, stuck$/ })).toBeTruthy();
  });

  // Purpose (SB21, hard rule 5): Reveal finds the secret door: the S goes, and the players' drawing has the door from then on.
  it('reveals the secret door', async () => {
    const user = userEvent.setup();
    await openMap();
    await user.click(await screen.findByRole('button', { name: /secret$/ }));
    await user.click(await screen.findByRole('button', { name: 'Reveal' }));
    await waitFor(() => expect(secretS()).toBe(0));
  });

  // Purpose (SB22): a room's eye shows it to the players, and the GM's map then draws its floor as known.
  it('shows a room by its eye', async () => {
    const user = userEvent.setup();
    const { gridId } = await openMap();
    await user.click(await screen.findByRole('switch', { name: 'Store shown to the players' }));
    await waitFor(() => expect(world.tables.grid_reveals).toMatchObject([{ grid_id: gridId, hidden: false }]));
    expect(await screen.findByRole('switch', { name: 'Store shown to the players', checked: true })).toBeTruthy();
  });

  // Purpose (CM4, hard rule 5): Players' view is the players' drawing, on their ground: no S, no number, and no mark of the
  // room behind the secret door: the whole picture is the one of a level on which that room was never written.
  it('shows in Players’ view only what the players know', async () => {
    const user = userEvent.setup();
    await openMap();
    await user.click(screen.getByRole('switch', { name: 'Players’ view' }));
    await waitFor(() => expect(ground().classList.contains('crosshatch--players')).toBe(true));
    expect(secretS()).toBe(0);
    expect(document.querySelector('.gm-map__room')).toBeNull();
    expect(document.querySelector('.door-mark--secret')).toBeNull();
    const shapes = () => [...ground().querySelectorAll('path, circle, rect')].map((el) => `${el.tagName} ${el.getAttribute('d') ?? ''}`);
    const withCell = shapes();
    cleanup();
    world.tables.library_entries.splice(world.tables.library_entries.findIndex((e) => e.pack_entry_id === 'sc-secret'), 1);
    world.tables.library_entries.splice(world.tables.library_entries.findIndex((e) => e.pack_entry_id === 'sc-3'), 1);
    Object.assign(vttOf('sc-cellar').vtt, { rooms: CELLAR.rooms.slice(0, 2), doors: CELLAR.doors.slice(0, 2) });
    world.tables.level_grids.splice(0);
    world.tables.grid_moves.splice(0);
    await openMap();
    await user.click(screen.getByRole('switch', { name: 'Players’ view' }));
    await waitFor(() => expect(ground().classList.contains('crosshatch--players')).toBe(true));
    expect(shapes()).toEqual(withCell);
  });

  // Purpose: an Update of the pack that leaves the squares incomplete takes no map from a level that is drawn already: the
  // party's marker and its explored part are on that grid.
  it('still draws a level whose squares an Update left incomplete', async () => {
    (await visited()).unmount();
    delete vttOf('sc-cellar').vtt.doors;
    await openMap();
    expect(ground().classList.contains('crosshatch--gm')).toBe(true);
  });

  // Purpose: a level that could be drawn, but whose squares were not kept, is not called a level with no map.
  it('says that a level isn’t drawn yet where the app could not keep its squares', async () => {
    const user = userEvent.setup();
    const rpc = world.db.rpc.bind(world.db);
    await openMap();
    (world.db as { rpc: unknown }).rpc = (name: string, args: never) => (name === 'draw_level_grid' ? Promise.resolve({ data: null, error: { message: 'offline' } }) : rpc(name as never, args));
    world.tables.level_grids = world.tables.level_grids.filter((g) => g !== gridOf('sc-loft'));
    cleanup();
    await openMap();
    await user.click(screen.getByRole('button', { name: 'Loft' }));
    expect(await screen.findByText('This level isn’t drawn yet. Check your connection: the app tries again.')).toBeTruthy();
  });

  // Purpose: a level with neither squares nor a file says that it has no map, and never to add one.
  it('says that a level has no map, where there is nothing to add', async () => {
    const user = userEvent.setup();
    vttOf('sc-loft').vtt = { columns: 5, rows: 5, rooms: LOFT.rooms };
    await openMap();
    await user.click(screen.getByRole('button', { name: 'Loft' }));
    expect(await screen.findByText('This level has no map.')).toBeTruthy();
    expect(screen.queryByText(/Add it on/)).toBeNull();
  });
});

describe('the level’s page', () => {
  const place = { id: 'p-cellar', name: 'Cellar', version: 1, pack: { packId: 'pack-salt', entryId: 'sc-cellar', type: 'floor', parentId: 'sc', key: '' } };
  function Page({ onOpen = () => undefined }: { onOpen?: () => void }) {
    const { opens, tile } = useBigMapHere(db(), gm(), campaign, place, true);
    return (
      <ToastHost>
        <PlaceMapPart db={db()} user={gm()} campaignId={campaign} place={place} drawn={tile} {...(opens ? { onOpen } : {})} />
      </ToastHost>
    );
  }

  // Purpose (98-4): the tile is the level's drawing, a tap opens the map, and no tile asks for a file the pack doesn't name.
  it('shows the drawing on the tile, and asks for no map file', async () => {
    const user = userEvent.setup();
    const opened = vi.fn();
    render(<Page onOpen={opened} />);
    const tile = await screen.findByRole('button', { name: 'Cellar, the map: show the map whole' });
    expect(tile.querySelector('.crosshatch--gm')).toBeTruthy();
    await user.click(tile);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('This level’s map file')).toBeNull();
    expect(screen.queryByText('Feet in one square')).toBeNull();
  });

  // Purpose (#2345): while the party moves on, the last place's map row keeps its room, also where it has no drawing to wait for.
  it('keeps the room of a held map that is not drawn', async () => {
    vttOf('sc-cellar').vtt = { file: 'maps/cellar.uvtt' };
    const part = (held: boolean) => (
      <ToastHost>
        <PlaceMapPart db={db()} user={gm()} campaignId={campaign} place={place} held={held} drawn={held ? 'wait' : null} />
      </ToastHost>
    );
    const view = render(part(false));
    await screen.findByText('Add the map file');
    view.rerender(part(true));
    expect(screen.getByText('Add the map file')).toBeTruthy();
  });

  // Purpose: the drawing stands in only until the GM adds the pack's own file, so the page keeps asking for it.
  it('still offers to add the map file where the pack names one', async () => {
    vttOf('sc-cellar').vtt.file = 'maps/cellar.uvtt';
    render(<Page />);
    expect(await screen.findByRole('button', { name: 'Cellar, the map: show the map whole' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add the map file' })).toBeTruthy();
  });

  // Purpose (tsr-34): a pack with no size gives 5 ft, which stands on the level's page; the GM's own number is the level's from
  // then on, also when the pack's squares are read again, and the light and the feet count by it.
  it('asks nothing for a size the pack leaves out: 5 ft, which the GM changes', async () => {
    delete vttOf('sc-cellar').vtt.squareFeet;
    const user = userEvent.setup();
    render(<Page />);
    const box = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Feet in one square' });
    expect(box.value).toBe('5');
    expect(screen.queryByText('This level’s map file')).toBeNull();
    await user.clear(box);
    await user.type(box, '10');
    cleanup();
    await waitFor(() => expect(gridOf('sc-cellar')).toMatchObject({ feet: 10 }));
    render(<Page />);
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'Feet in one square' })).value).toBe('10');
    expect((await read()).levels[0]!.grid).toMatchObject({ feet: 10 });
  });
});
