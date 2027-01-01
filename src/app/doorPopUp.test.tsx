// @vitest-environment jsdom
// A tap on a door of the GM's dungeon map (SB21 of docs/specs/scene-build.md; pts-16 to pts-19, pts-32 to pts-34; 97-G63,
// 97-G101; #1793), clicked through on the stand-in database, on the app's own map. Every place, person and rule is
// invented ("The Gull Tower"). jsdom measures nothing: the frame and the picture are both 1,000 by 600, so the map opens
// fitted at its own size and a square is 100 px. What each state may change to is doors.test.ts's, the drawing
// doorShape.test.ts's, the sights doorChange.test.ts's. In plain words:
//   * a tap opens the door's state, with its icon and no title, and only the actions that fit; focus is on the pop-up
//     itself, so a key still held presses nothing;
//   * a tap on an action makes the change and closes the pop-up at once, with no toast; the log has a line that names the
//     door by its rooms; what the party has in sight goes with it;
//   * a locked door names its key and who carries it; Lock with nobody carrying it says why, and the pop-up stays;
//   * a secret door offers Reveal alone, and is an open door once shown; one that the map's file alone calls secret says
//     why it stays so, and one that another hidden way still keeps from players names that way;
//   * a door that no way of the pack names keeps a state of its own; Unblock gives back the one under the block;
//   * two quick taps make one change; a door changed on another device says so, and closes; a change that comes in late
//     leaves the next door's pop-up open;
//   * a door takes a tap within 22 px at any zoom, and zoomed in, one further off is the square's; a tap on a marker is the door's where the door is nearer;
//   * the keyboard goes to each door by a button that names it, and comes back there; the Players' view has none;
//   * the open book is there only where a pack has a rule on doors, and opens the reader at it.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';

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

/**
 * The ground floor, 10 by 6 squares: the Gate hall (1) at the left, the Long store (2) at the right behind the store's
 * door, which has a lock; the Cell (3) under the hall behind a secret door; a door in the store's foot that no way of the
 * pack names, onto a corridor. The party stands in the hall, beside the store's door.
 */
const STORE = { line: [[5, 1], [5, 2]], squares: [[4, 1], [5, 1]], closed: true };
const CELL = { line: [[2, 4], [3, 4]], squares: [[2, 3], [2, 4]], closed: true };
const PLAIN = { line: [[7, 4], [8, 4]], squares: [[7, 3], [7, 4]], closed: true };
const WALLS = [
  ...[0, 2, 3, 4, 5].map((y) => ({ line: [[5, y], [5, y + 1]], squares: [[4, y], [5, y]] })),
  ...[0, 1, 3, 4, 5, 6, 8, 9].map((x) => ({ line: [[x, 4], [x + 1, 4]], squares: [[x, 3], [x, 4]] })),
];
const KEY = [{ number: '1', name: 'Gate hall' }, { number: '2', name: 'Long store' }, { number: '3', name: 'Cell' }];

let world: FakeWorld;
let gmId: string;
let campaign: string;
const db = () => world.db as unknown as Db;
const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });

beforeEach(async () => {
  forgetCampaignSetting();
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  entry('location', 'gt', 'The Gull Tower', { type: 'area' });
  entry('location', 'gt-ground', 'Ground floor', {
    type: 'floor',
    parentId: 'gt',
    vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 5, 4]] }, { key: '2', squares: [[5, 0, 10, 4]] }, { key: '3', squares: [[0, 4, 5, 6]] }] },
  });
  for (const { number, name } of KEY) entry('location', `gt-${number}`, `${number}. ${name}`, { type: 'room', parentId: 'gt-ground', key: number });
  entry('item', 'gt-key', 'Brass key', { category: 'gear' });
  entry('route', 'gt-store-way', 'gt-store-way', { type: 'door', from: 'gt-1', to: 'gt-2', door: { x: 5, y: 1.5 }, locked: { keyItemId: 'gt-key' } });
  entry('route', 'gt-cell-way', 'gt-cell-way', { type: 'secret', hidden: true, from: 'gt-1', to: 'gt-3', door: { x: 2.5, y: 4 } });
  world.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: 'asset-ground', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-ground', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
  world.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: 'asset-ground', width: 10, height: 6, feet: 5, pixels: 100, walls: WALLS, doors: [STORE, CELL, PLAIN], replaced: false, undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.actors.push({ id: 'wenna', campaign_id: campaign, name: 'Wenna', kind: 'pc', owner_type: 'user', owner_user_id: gmId, approval: 'approved', status: 'active' });
  world.signInAs(gmId);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['a map']));
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
  const hall = Array.from({ length: 20 }, (_, i) => [i % 5, Math.floor(i / 5)]);
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[4, 2]], at_col: 4, at_row: 2, feet: 0, clock_seconds: 0, explored: hall, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The map, once its picture has come and its doors are drawn. */
async function theMap() {
  render(
    <ToastHost>
      <DungeonMap
        db={db()}
        user={{ id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser}
        campaignId={campaign}
        place={{ pack: { packId: 'pack-gull', entryId: 'gt-ground' } }}
        group={1}
        perStep={null}
        members={[]}
        turnAt={0}
        keyOf={() => KEY}
        onNextTurn={() => true}
        onClose={() => undefined}
        makeCopy={async () => null}
      />
    </ToastHost>,
  );
  const img = await screen.findByAltText('Ground floor, the map');
  act(() => {
    fireEvent.load(img);
  });
  await waitFor(() => expect(document.querySelectorAll('.gm-map__door')).toHaveLength(world.tables.level_grids[0]!.pixels === 100 ? 3 : 1));
  return document.querySelector('.big-map__frame') as HTMLElement;
}
/** A finger's tap on a point of the frame; on `target`, where something of the map is under it. */
function tap(frame: HTMLElement, x: number, y: number, target: Element = frame) {
  fireEvent.pointerDown(target, { pointerId: 1, button: 0, clientX: x, clientY: y });
  fireEvent.pointerUp(target, { pointerId: 1, clientX: x, clientY: y });
}
const AT = { store: [500, 150], cell: [250, 400], plain: [750, 400] } as const;
const popUp = async (state: string) => within(await screen.findByRole('dialog', { name: `Door, ${state}` }));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog', { name: /^Door, / })).toBeNull());
const acts = (door: ReturnType<typeof within>) => within(door.getByRole('group', { name: 'The door' })).getAllByRole('button').map((b) => b.textContent);
/** The words beside a refused button. */
const said = () => document.querySelector('.button-tip__words')?.textContent;
const recorded = () => world.tables.door_states.filter((d) => !d.undone).map((d) => [d.route_entry_id ?? `${d.grid_id}:${d.door_number}`, d.state]);
const looks = () => [...document.querySelectorAll('.big-map__over .door-mark')].map((el) => /door-mark--(\w+)/.exec(el.getAttribute('class') ?? '')?.[1]);
/** Leaves the store's door as the GM has it. */
const storeIs = (state: string) => world.tables.door_states.push({ id: 'state-store', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-store-way', grid_id: null, door_number: null, state, undone: false, version: 1 });

describe('a tap on a door (97-G63)', () => {
  // Purpose (pts-32, pts-33): the state, the key and the actions that fit, and nothing else: no title, no accent button;
  // the focus is on the pop-up, not on Unlock.
  it('opens the state, a locked door’s key and only the actions that fit', async () => {
    tap(await theMap(), ...AT.store);
    const door = await popUp('locked');
    expect(acts(door)).toEqual(['Unlock', 'Break', 'Block']);
    expect((await door.findByText('Brass key')).closest('p')?.textContent).toBe('Opens with the Brass key. No one in the party carries it.');
    expect(door.queryByRole('heading')).toBeNull();
    const card = screen.getByRole('dialog', { name: 'Door, locked' });
    expect(card.querySelector('.button-primary')).toBeNull();
    expect(document.activeElement).toBe(card);
    expect(document.querySelectorAll('.gm-map__door-ring')).toHaveLength(1);
  });

  // Purpose (pts-29, pts-34): one tap makes the change and the pop-up goes; no toast, for the log has the Undo; the log
  // names the door by its rooms; the party, beside it, has it in sight; the map draws it open.
  it('makes the change at once and closes', async () => {
    const frame = await theMap();
    expect(looks()).toEqual(['shut', 'secret', 'open']);
    tap(frame, ...AT.store);
    await userEvent.click((await popUp('locked')).getByRole('button', { name: 'Unlock' }));
    await closed();
    expect(recorded()).toEqual([['gt-store-way', 'open']]);
    expect(world.tables.door_states[0]!.label).toBe('the door between Gate hall and Long store');
    // The door's line and the party's sight of it are one request: one Undo.
    const lines = world.tables.events.filter((e) => e.type === 'door.setState');
    expect(lines.map((e) => e.target_table).sort()).toEqual(['door_states', 'group_sights']);
    expect(new Set(lines.map((e) => e.request_id)).size).toBe(1);
    // Nothing is said of the secret door, whose way is not shown.
    expect(world.tables.group_sights.at(-1)).toMatchObject({ group_number: 1, grid_id: 'grid-ground', looks: [{ door: 0, open: true }] });
    expect(document.querySelector('.toast')).toBeNull();
    await waitFor(() => expect(looks()).toEqual(['open', 'secret', 'open']));
  });

  // Purpose (pts-17): only a party with the key can lock it. The tap says so, and the pop-up is still there for another.
  it('refuses Lock with nobody carrying the key, and says why', async () => {
    storeIs('open');
    tap(await theMap(), ...AT.store);
    const door = await popUp('open');
    expect(acts(door)).toEqual(['Lock', 'Stuck', 'Block']);
    await userEvent.click(door.getByRole('button', { name: 'Lock' }));
    await waitFor(() => expect(said()).toBe('Nobody in the party carries the key to this door.'));
    expect(recorded()).toEqual([['gt-store-way', 'open']]);
    // The next tap closes the words beside the button, and does nothing else.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(said()).toBeUndefined());
    await userEvent.click((await popUp('open')).getByRole('button', { name: 'Stuck' }));
    await closed();
    expect(recorded()).toEqual([['gt-store-way', 'stuck']]);
  });

  // Purpose: the GM's other device changed the door while the pop-up was open. The tap changes nothing, its buttons are no
  // longer the door's, and the words must stay for the GM to read, not go with the button.
  it('says that the door has changed since, and closes', async () => {
    tap(await theMap(), ...AT.store);
    const door = await popUp('locked');
    storeIs('broken');
    await userEvent.click(door.getByRole('button', { name: 'Unlock' }));
    await screen.findByRole('dialog', { name: 'That door has changed since. Tap it again.' });
    await closed();
    await waitFor(() => expect(looks()[0]).toBe('broken'));
    expect(screen.getByRole('dialog', { name: 'That door has changed since. Tap it again.' })).toBeTruthy();
    expect(recorded()).toEqual([['gt-store-way', 'broken']]);
  });

  // Purpose: on a slow line the GM closes the pop-up and taps the next door. The first change, once kept, must not close
  // the second door's pop-up; a tap there meanwhile says why nothing happens.
  it('leaves another door’s pop-up open when an earlier change comes in', async () => {
    const frame = await theMap();
    const rpc = world.db.rpc.bind(world.db);
    let letGo = () => undefined as void;
    const wait = new Promise<void>((done) => (letGo = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: never, args: never) => (name === 'set_door_state' ? wait.then(() => rpc(name, args)) : rpc(name, args))) as never);
    tap(frame, ...AT.store);
    const store = await popUp('locked');
    fireEvent.click(store.getByRole('button', { name: 'Break' }));
    await userEvent.click(store.getByRole('button', { name: 'Close' }));
    await closed();
    tap(frame, ...AT.plain);
    await userEvent.click((await popUp('open')).getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(said()).toMatch(/^The last door is still being saved/));
    fireEvent.keyDown(document, { key: 'Escape' });
    letGo();
    await waitFor(() => expect(looks()[0]).toBe('broken'));
    await popUp('open');
    expect(recorded()).toEqual([['gt-store-way', 'broken']]);
  });

  // Purpose: a slow line and an impatient finger must not break a door twice, or block what was just broken.
  it('makes one change of two quick taps', async () => {
    tap(await theMap(), ...AT.store);
    const door = await popUp('locked');
    fireEvent.click(door.getByRole('button', { name: 'Break' }));
    fireEvent.click(door.getByRole('button', { name: 'Block' }));
    await closed();
    expect(recorded()).toEqual([['gt-store-way', 'broken']]);
    await waitFor(() => expect(looks()[0]).toBe('broken'));
  });

  // Purpose: most doors of a map file are no way of the pack. Each keeps its own state, by its number, and Unblock gives
  // back what was under the block.
  it('keeps the state of a door that no way of the pack names', async () => {
    const frame = await theMap();
    const step = async (state: string, act: string) => {
      tap(frame, ...AT.plain);
      await userEvent.click((await popUp(state)).getByRole('button', { name: act }));
      await closed();
    };
    await step('open', 'Stuck');
    expect(world.tables.door_states[0]!.label).toBe('the door of Long store');
    await waitFor(() => expect(looks()[2]).toBe('shut'));
    await step('stuck', 'Block');
    await waitFor(() => expect(recorded()).toEqual([['grid-ground:2', 'blocked']]));
    await step('blocked', 'Unblock');
    expect(recorded()).toEqual([['grid-ground:2', 'stuck']]);
  });
});

describe('a secret door', () => {
  // Purpose (pts-19, pts-22): Reveal is all it offers; it shows the way under the name of the room beyond, and the door
  // is an ordinary open one from then on.
  it('offers Reveal alone, and is an open door once shown', async () => {
    const frame = await theMap();
    tap(frame, ...AT.cell);
    const door = await popUp('secret');
    expect(acts(door)).toEqual(['Reveal']);
    await userEvent.click(door.getByRole('button', { name: 'Reveal' }));
    await closed();
    expect(world.tables.way_reveals.map((r) => [r.route_entry_id, r.shown, r.label])).toEqual([['gt-cell-way', true, 'Cell']]);
    // The party stands in the hall and sees it.
    expect(world.tables.group_sights.at(-1)!.looks).toContainEqual({ door: 1, open: true });
    await waitFor(() => expect(looks()).toEqual(['shut', 'open', 'open']));
    tap(frame, ...AT.cell);
    // No lock in the pack: no Lock.
    expect(acts(await popUp('open'))).toEqual(['Stuck', 'Block']);
  });

  // Purpose (hard rule 10): the map file calls this door secret and the pack has no way for it, so nothing can be shown.
  // The button is not dead: it says so, and how to go through. Another hidden way with no point on the map changes nothing:
  // to show it would not find this door, so the words never send the GM to it.
  it.each([false, true])('says why one that the map’s file alone calls secret stays so (another way with no point: %s)', async (another) => {
    if (another) entry('route', 'gt-old-way', 'gt-old-way', { type: 'secret', hidden: true, from: 'gt-2', to: 'gt-3' });
    world.tables.level_grids[0]!.doors = [STORE, CELL, { ...PLAIN, secret: true }];
    tap(await theMap(), ...AT.plain);
    await userEvent.click((await popUp('secret')).getByRole('button', { name: 'Reveal' }));
    await waitFor(() => expect(said()).toMatch(/The adventure doesn’t say which way it is/));
    expect(world.tables.way_reveals).toEqual([]);
  });

  // Purpose (hard rule 5; final review of the Scene): the pack's point only comes near this door and the file marks it
  // secret, so the way may be another door's: Reveal shows neither, and says why. Nothing goes to players.
  it('reveals no way whose point only comes near a door that the file marks secret', async () => {
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-cell-way')!.data as object, { door: { x: 2.5, y: 4.9 } });
    world.tables.level_grids[0]!.doors = [STORE, { ...CELL, secret: true }, PLAIN];
    tap(await theMap(), ...AT.cell);
    await userEvent.click((await popUp('secret')).getByRole('button', { name: 'Reveal' }));
    await waitFor(() => expect(said()).toMatch(/The adventure doesn’t say which way it is/));
    expect(world.tables.way_reveals).toEqual([]);
  });

  // Purpose: the same mark on a door that the pack has as an open way. "The adventure doesn't say which way it is" would
  // be false there.
  it('says that there is nothing to reveal where the pack has the way as an open one', async () => {
    world.tables.level_grids[0]!.doors = [{ ...STORE, secret: true }, CELL, PLAIN];
    tap(await theMap(), ...AT.store);
    await userEvent.click((await popUp('secret')).getByRole('button', { name: 'Reveal' }));
    await waitFor(() => expect(said()).toMatch(/the adventure has it as an open way/));
    expect(world.tables.way_reveals).toEqual([]);
  });

  // Purpose: the pack hides another way and gives it no point on the map. This door has its own way, by its point, so the
  // other never keeps it from players: once shown it is an ordinary open door.
  it('is an open door once shown, though another hidden way gives no point on the map', async () => {
    entry('route', 'gt-old-way', 'gt-old-way', { type: 'secret', hidden: true, from: 'gt-2', to: 'gt-3' });
    tap(await theMap(), ...AT.cell);
    await userEvent.click((await popUp('secret')).getByRole('button', { name: 'Reveal' }));
    await closed();
    expect(world.tables.way_reveals.map((r) => r.route_entry_id)).toEqual(['gt-cell-way']);
    expect(world.tables.group_sights.at(-1)!.looks).toContainEqual({ door: 1, open: true });
    await waitFor(() => expect(looks()[1]).toBe('open'));
    expect(screen.queryByRole('dialog', { name: 'Players still can’t see this door' })).toBeNull();
  });

  // Purpose: this door's way has a point that only comes near it, so the way with no point may be its own too, and players
  // are told of none. A Reveal that closed without a word would leave the GM believing that players see this one.
  it('says which other hidden way still keeps a revealed door from players', async () => {
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-cell-way')!.data as object, { door: { x: 2.5, y: 4.9 } });
    entry('route', 'gt-old-way', 'gt-old-way', { type: 'secret', hidden: true, from: 'gt-2', to: 'gt-3' });
    tap(await theMap(), ...AT.cell);
    await userEvent.click((await popUp('secret')).getByRole('button', { name: 'Reveal' }));
    const still = await screen.findByRole('dialog', { name: 'Players still can’t see this door' });
    expect(still.textContent).toContain('The adventure also hides a way between 2. Long store and 3. Cell, and doesn’t say which door is its own.');
    // No screen shows that way (#2364): the words send the GM to none.
    expect(still.textContent).toContain('It may be this one, so the app can’t show this door to the players: only you tell them.');
    // Its own way is shown, and the door's pop-up is gone.
    expect(world.tables.way_reveals.map((r) => r.route_entry_id)).toEqual(['gt-cell-way']);
    await closed();
    expect(world.tables.group_sights.at(-1)?.looks ?? []).not.toContainEqual({ door: 1, open: true });
  });

  // Purpose (BT7, #2437): the same door, where the pack names the lines of the book that describe the other way: the words
  // send the GM to the eye of each, by its line and its place.
  it('names the line whose eye shows the way that keeps a door from players', async () => {
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-cell-way')!.data as object, { door: { x: 2.5, y: 4.9 } });
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-2')!.data as object, { gm: { text: { blocks: [{ id: 'loose', p: 'A shelf swings on a hinge.' }] } } });
    entry('route', 'gt-old-way', 'gt-old-way', { type: 'secret', hidden: true, from: 'gt-2', to: 'gt-3', rows: { from: 'loose', to: 'not-in-the-cell' } });
    tap(await theMap(), ...AT.cell);
    await userEvent.click((await popUp('secret')).getByRole('button', { name: 'Reveal' }));
    const still = await screen.findByRole('dialog', { name: 'Players still can’t see this door' });
    expect(still.textContent).toContain('It may be this one, so players can’t see this door until they have that way. To show it, tap the eye of its line in the book: “A shelf swings on a hinge.” at 2. Long store.');
    expect(still.textContent).not.toContain('only you tell them');
    expect(world.tables.way_reveals.map((r) => r.route_entry_id)).toEqual(['gt-cell-way']);
  });
});

describe('which door a tap means', () => {
  // Purpose: zoomed in, a tap on the map plans a way to its square; a door takes only the ground close to it. Fitted, a
  // tap means nothing else, so a finger's width beside the door will do.
  it('leaves the square beside a door to the plan, zoomed in', async () => {
    const frame = await theMap();
    tap(frame, 480, 150);
    await userEvent.click((await popUp('locked')).getByRole('button', { name: 'Close' }));
    await closed();
    tap(frame, 470, 150);
    expect(screen.queryByRole('dialog', { name: /^Door, / })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    // 1.5 times about the frame's middle: the door stands at x = 500, and 45 px beside it is the hall's square [4, 1].
    tap(frame, 455, 75);
    expect(screen.queryByRole('dialog', { name: /^Door, / })).toBeNull();
    await waitFor(async () => {
      const { data } = await world.db.rpc('group_plans_now', { campaign } as never);
      expect((data as unknown as { path: number[][] }[])[0]?.path).toEqual([[4, 1]]);
    });
    tap(frame, 490, 75);
    await popUp('locked');
  });

  // Purpose (SB20): a door's tap area is 44 px on a small map too, where that is more than the square beside it; past it
  // the square is the tap's. With no marker of the group here, a tap on a square means that square at Fit.
  it('keeps the door’s 44 px where the squares are smaller than a finger', async () => {
    Object.assign(world.tables.level_grids[0]!, { pixels: 40, doors: [STORE] });
    world.tables.grid_moves.splice(0);
    const frame = await theMap();
    tap(frame, 224, 60);
    expect(screen.queryByRole('dialog', { name: /^Door, / })).toBeNull();
    tap(frame, 221, 60);
    await popUp('locked');
  });

  // Purpose: on a small map a marker beside a door covers it. A tap on it would do nothing, so it is the door's when the
  // door is the nearer of the two; nearer the marker, it stays the marker's.
  it('gives a tap on a marker to a nearer door', async () => {
    Object.assign(world.tables.level_grids[0]!, { pixels: 40, doors: [STORE] });
    Object.assign(world.tables.grid_moves[0]!, { path: [[4, 1]], at_row: 1 });
    const frame = await theMap();
    const marker = await screen.findByRole('img', { name: /^The party’s marker/ });
    // The marker's middle is at 180, the door at 200.
    tap(frame, 184, 60, marker);
    expect(screen.queryByRole('dialog', { name: /^Door, / })).toBeNull();
    tap(frame, 194, 60, marker);
    await popUp('locked');
  });
});

describe('without a finger', () => {
  // Purpose: the keyboard and a screen reader have each door by name and state; Escape brings the focus back to it.
  it('has a button for each door, and gives the focus back to it', async () => {
    await theMap();
    const user = userEvent.setup();
    expect([...document.querySelectorAll('.gm-map__door')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'The door between Gate hall and Long store, locked',
      'The door between Gate hall and Cell, secret',
      'The door of Long store, open',
    ]);
    const button = screen.getByRole('button', { name: 'The door between Gate hall and Long store, locked' });
    button.focus();
    await user.keyboard('{Enter}');
    await popUp('locked');
    await user.keyboard('{Escape}');
    await closed();
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  // Purpose (hard rule 5's look): the Players' view is what players see, so its doors say nothing and take no tap.
  it('has none in the Players’ view', async () => {
    const frame = await theMap();
    await userEvent.click(screen.getByRole('switch', { name: 'Players’ view' }));
    await screen.findByText('Players’ view: switch it off to move the party.');
    expect(document.querySelector('.gm-map__door')).toBeNull();
    tap(frame, ...AT.store);
    expect(screen.queryByRole('dialog', { name: /^Door, / })).toBeNull();
  });
});

describe('the open book (reading 17)', () => {
  const panel = (id: string, title: string) => entry('gmReferencePanel', id, title, { title, rulesFor: 'adventuring', entries: [{ heading: `On ${title}`, text: `The words on ${title}.` }] });

  // Purpose: one tap to the rule on doors, not to the reader's first page, nor to a rule that only names one.
  it('opens the reader at the pack’s rule on doors', async () => {
    panel('dark', 'In the dark');
    panel('listen', 'Listening at a door');
    panel('doors', 'Doors');
    tap(await theMap(), ...AT.store);
    await userEvent.click(await (await popUp('locked')).findByRole('button', { name: 'Doors rule' }));
    expect(await screen.findByText('The words on Doors.')).toBeTruthy();
  });

  // Purpose: with no such rule there is nothing to open, and so no icon.
  it('is not there where no pack has a rule on doors', async () => {
    panel('dark', 'In the dark');
    tap(await theMap(), ...AT.store);
    const door = await popUp('locked');
    await door.findByText('Brass key');
    expect(door.queryByRole('button', { name: 'Doors rule' })).toBeNull();
  });
});
