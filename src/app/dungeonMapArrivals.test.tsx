// @vitest-environment jsdom
// The big map's own arrivals and the levels' order (#1417, follow-ups of PR 972: items 1 and 6), on the stand-in
// database. Every map, place and person is invented ("The Gull Tower"). jsdom measures nothing: the frame and the
// picture are both 1,000 by 600 here, so the map opens fitted at its own size and a square is 100 px.
// In plain words:
//   * a walk that stops in a room, a marker the GM puts down in a room, and a way to another level each count the
//     group's treasure at the place they make the party's (LU3, lu-3), as Move on and Where now? do;
//   * the levels keep the pack's order, lowest first (dmr-r1), when the database reads them back in another order, as
//     after a pack Update: the head's level buttons and the way's "Down to" follow the importer's `order`.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { HOLD_MS } from '../ui/DungeonMapParts.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { countTreasureOnArrival } from './partyXpFeed.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
// The arrival's treasure count, watched: it runs as it does, and each test sees its calls.
vi.mock('./partyXpFeed.ts', async (original) => {
  const real = await original<typeof import('./partyXpFeed.ts')>();
  return { countTreasureOnArrival: vi.fn(real.countTreasureOnArrival) };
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
 * The tower, levels in the pack's order, lowest first: Cellar, Ground floor, Roof, each with the importer's `order`.
 * The cellar and the ground floor keep a 10 by 6 grid of 5 ft squares; the roof has no map file. Room 1 is the ground
 * floor's top-left 4 by 4. Stairs join the ground floor's [9, 1] and the cellar's [2, 2].
 */
beforeEach(async () => {
  forgetCampaignSetting();
  vi.mocked(countTreasureOnArrival).mockClear();
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
  entry('location', 'gt', 'The Gull Tower', { type: 'area' });
  entry('location', 'gt-cellar', 'Cellar', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' }, order: 1 });
  entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }] }, order: 2 });
  entry('location', 'gt-roof', 'Roof', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-roof.uvtt' }, order: 3 });
  entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1' });
  entry('route', 'gt-stairs', 'gt-stairs', { type: 'stairs', from: 'gt-ground', to: 'gt-cellar', fromSquare: { x: 9, y: 1 }, toSquare: { x: 2, y: 2 }, travel: { value: 1, unit: 'turn' } });
  for (const [level, name] of [['ground', 'Ground floor'], ['cellar', 'Cellar']] as const) {
    world.tables.places.push({ id: `p-${level}`, campaign_id: campaign, name, description: '', pack_id: 'pack-gull', pack_entry_id: `gt-${level}`, map_asset_id: `asset-${level}`, version: 1, undone: false });
    world.tables.assets.push({ id: `asset-${level}`, campaign_id: campaign, kind: 'map', name, visibility: 'gm' });
    world.tables.level_grids.push({ id: `grid-${level}`, campaign_id: campaign, place_id: `p-${level}`, asset_id: `asset-${level}`, width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], replaced: false, undone: false, version: 1 });
  }
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.signInAs(gmId);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['a map']));
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-cellar`, new Blob(['a map']));
  // The party stands in the ground floor's corridor.
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[7, 1]], at_col: 7, at_row: 1, feet: 0, clock_seconds: 0, explored: [[7, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function open() {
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

/** Drags the party's marker from [7, 1] to a square; `hold`: held still past HOLD_MS first (82-9). */
async function drag(frame: HTMLElement, x: number, y: number, hold = false) {
  const marker = await screen.findByRole('img', { name: 'The party’s marker: drag it to move' });
  const at = (col: number, row: number) => ({ clientX: col * 100 + 50, clientY: row * 100 + 50 });
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...at(7, 1) });
  if (hold) now += HOLD_MS + 100;
  fireEvent.pointerMove(frame, { pointerId: 1, ...at(x, y) });
  fireEvent.pointerUp(frame, { pointerId: 1, ...at(x, y) });
}

const STAIRS = { name: /Take the stairs\?$/ };
const placeOf = (entryId: string) => world.tables.places.find((p) => p.pack_entry_id === entryId && !p.undone);
const counted = () => vi.mocked(countTreasureOnArrival).mock.calls.map(([, , , input]) => input);

describe('the big map’s arrivals count the treasure (#1417 item 1; LU3, lu-3)', () => {
  // Purpose: a walk that stops in a room makes it the party's place and counts the treasure there, as Move on does.
  it('counts the treasure when a walk stops in a room', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 2, 1);
    await waitFor(() => expect(placeOf('gt-1')).toBeTruthy());
    await waitFor(() => expect(counted()).toEqual([{ campaignId: campaign, placeId: placeOf('gt-1')?.id, group: 1 }]));
  });

  // Purpose: a slow count never holds the map (#1638): while it is still running, a walk ends with its own toast, and so
  // does a marker put down.
  it.each([
    ['a walk', false, /1\. Gate hall/],
    ['a marker put down', true, /^The party is in 1\. Gate hall$/],
  ])('does not hold %s for a slow count', async (_what, hold, toast) => {
    vi.mocked(countTreasureOnArrival).mockImplementationOnce(() => new Promise(() => undefined));
    open();
    const frame = await loaded();
    await drag(frame, 2, 1, hold);
    await screen.findByText(toast);
    expect(counted()).toHaveLength(1);
  });

  // Purpose: a marker the GM puts down in a room counts the treasure there, as Move on does.
  it('counts the treasure when the GM puts the party down in a room', async () => {
    open();
    const frame = await loaded();
    await drag(frame, 2, 1, true);
    await screen.findByText('The party is in 1. Gate hall');
    await waitFor(() => expect(counted()).toEqual([{ campaignId: campaign, placeId: placeOf('gt-1')?.id, group: 1 }]));
  });

  // Purpose: a way to another level makes that level the party's place and counts the treasure there.
  it('counts the treasure when the party takes the stairs', async () => {
    const user = userEvent.setup();
    open();
    const frame = await loaded();
    await drag(frame, 9, 1);
    await user.click(within(await screen.findByRole('dialog', STAIRS)).getByRole('button', { name: 'Down to Cellar' }));
    await screen.findByText('The party went down to Cellar');
    await waitFor(() => expect(counted()).toEqual([{ campaignId: campaign, placeId: placeOf('gt-cellar')?.id, group: 1 }]));
  });
});

describe('the levels’ order is the app’s own (#1417 item 6; dmr-r1)', () => {
  // Purpose: the levels keep the pack's order, lowest first, when the database reads them back highest first (as after
  // a pack Update): the head's level buttons and the way's direction follow the importer's `order`.
  it('names the levels and the way down by the pack’s order, whatever order they are read in', async () => {
    const levels = world.tables.library_entries.filter((e) => ['gt-cellar', 'gt-ground', 'gt-roof'].includes(String(e.pack_entry_id)));
    const rest = world.tables.library_entries.filter((e) => !levels.includes(e));
    world.tables.library_entries.splice(0, world.tables.library_entries.length, ...rest, ...[...levels].reverse());
    open();
    const frame = await loaded();
    const heads = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    expect(heads.filter((t) => ['Cellar', 'Ground floor', 'Roof'].includes(t))).toEqual(['Cellar', 'Ground floor', 'Roof']);
    await drag(frame, 9, 1);
    const stairs = await screen.findByRole('dialog', STAIRS);
    expect(within(stairs).getAllByRole('button').map((b) => b.textContent).filter((t) => t?.includes(' to '))).toEqual(['Down to Cellar']);
  });

  // Purpose (rules tried in order): a level with no `order` (a pack imported before it was kept) comes after the levels
  // with one, though it is read first, and the levels with one keep their `order` against the order read.
  it('puts a level with no `order` after those with one', async () => {
    const levels = world.tables.library_entries.filter((e) => ['gt-cellar', 'gt-ground', 'gt-roof'].includes(String(e.pack_entry_id)));
    const roof = levels.find((e) => e.pack_entry_id === 'gt-roof')!;
    const unordered = { ...(roof.data as Record<string, unknown>) };
    delete unordered.order;
    roof.data = unordered;
    const rest = world.tables.library_entries.filter((e) => !levels.includes(e));
    world.tables.library_entries.splice(0, world.tables.library_entries.length, ...rest, ...[...levels].reverse());
    open();
    await loaded();
    const heads = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    expect(heads.filter((t) => ['Cellar', 'Ground floor', 'Roof'].includes(t))).toEqual(['Cellar', 'Ground floor', 'Roof']);
  });
});
