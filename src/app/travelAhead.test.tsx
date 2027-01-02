// @vitest-environment jsdom
// Travel's list read ahead of its tap (#2314), on the stand-in database, with invented places only:
//   * once the page is quiet the list is at hand: a tap shows it with every read held back;
//   * a change of what it is worked out from, on this device or another, drops it before a tap can use it; a change of
//     anything else does not;
//   * a read ahead that failed is read again at the tap;
//   * the chains of places come from the entries at hand, with the same answer as the database's.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetOwnRequest, noteOwnRequest, ownWriteDone } from '../core/ownWrites.ts';
import { setDoorState } from '../modules/expedition/dungeonTurn.ts';
import { loadPlaceChain } from '../modules/expedition/placeRules.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { travelProps, travelRow } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { lineHeard } from './heardLines.ts';
import { changesTravel } from './logTableCounts.ts';
import { MoveOnWiring } from './MoveOn.tsx';
import { locationsAtHand, TRAVEL_QUIET, useTravelAhead } from './travelAhead.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const PACK = 'pack-mere';
const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
/** Every request to the database since the last count, by table or function. */
let sent: string[];
/** While set, no request is answered. */
let held: boolean;

const gm = () => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: PACK, kind, pack_entry_id: id, name, data: { id, name, ...data } });

/** A query that never answers while the reads are held back. */
function holding(query: object): object {
  return new Proxy(query, {
    get(target, name) {
      const value: unknown = Reflect.get(target, name);
      if (typeof value !== 'function') return value;
      if (name === 'then' && held) return () => new Promise(() => undefined);
      return (...args: unknown[]) => {
        const next: unknown = Reflect.apply(value, target, args);
        return next && typeof next === 'object' && name !== 'then' ? holding(next) : next;
      };
    },
  });
}

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.signInAs(gmId);
  world.tables.packs.push({ id: PACK, owner_user_id: gmId, campaign_id: null, name: 'Mere Tower', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-mere', campaign_id: campaign, pack_id: PACK, pack_name: 'Mere Tower', option_choices: {}, priority: 1 });
  entry('location', 'mere', 'The Mere', { type: 'area' });
  entry('location', 'jetty', 'The Jetty', { key: '1', type: 'location', parentId: 'mere' });
  entry('location', 'islet', 'The Islet', { key: '2', type: 'location', parentId: 'mere' });
  entry('route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: { value: 1, unit: 'turn' }, locked: { note: 'An iron gate.' } });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.places.push({ id: 'p-jetty', campaign_id: campaign, name: 'The Jetty', description: '', pack_id: PACK, pack_entry_id: 'jetty', version: 1, undone: false });
  world.tables.group_places.push({ id: 'v-jetty', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-jetty', shown: true, created_at: '2026-12-27T00:00:00Z', undone: false, moved_on: false });
  sent = [];
  held = false;
  const watched = world.db as unknown as { from: (table: string) => object; rpc: (name: string, args: unknown) => object };
  const from = watched.from.bind(watched);
  const rpc = watched.rpc.bind(watched);
  vi.spyOn(watched, 'from').mockImplementation((table) => {
    sent.push(table);
    return holding(from(table));
  });
  vi.spyOn(watched, 'rpc').mockImplementation((name, args) => {
    sent.push(name);
    return holding(rpc(name, args));
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The part of the GM's page that holds the list and opens Travel. */
function Page() {
  const travel = useTravelAhead({ db: world.db, userId: gmId, campaignId: campaign, expeditionId: 'trip', group: 1, placeId: 'p-jetty', entries: null });
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Travel now</button>
      {open && <MoveOnWiring db={world.db} user={gm()} campaignId={campaign} expeditionId="trip" {...travelProps} version={travel.version} readWays={travel.read} onClose={() => setOpen(false)} onBlocked={() => undefined} />}
    </>
  );
}
const page = () =>
  render(
    <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
      <ToastHost>
        <Page />
      </ToastHost>
    </CampaignLog>,
  );
const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
/** The page has been quiet for long enough, and its read ahead has ended. */
const quiet = () => wait(TRAVEL_QUIET + 200);
const routeReads = () => sent.filter((table) => table === 'way_reveals').length;
const tap = () => userEvent.setup().click(screen.getByRole('button', { name: 'Travel now' }));
const theIslet = () => screen.findByRole('button', { name: travelRow('2. The Islet') });
const lockNow = () => runCommand(registry, world.db, gm(), setDoorState, { campaignId: campaign, packId: PACK, route: 'jetty-islet', state: 'open', seen: 'locked', label: 'The gate' });

describe('Travel’s list at the tap', () => {
  // Purpose: the ways are there at the tap, with no answer from the database after it.
  it('shows the list with every read held back, once the page was quiet', async () => {
    page();
    await quiet();
    held = true;
    await tap();
    expect(await theIslet()).toBeTruthy();
  });

  // Purpose: the read ahead does not slow the page's own reads: it starts only when nothing has happened for a moment.
  it('starts only once the page is quiet', async () => {
    page();
    await wait(TRAVEL_QUIET / 2);
    act(() => lineHeard(campaign, { targetTable: 'notes', type: 'note.add' }));
    await wait(TRAVEL_QUIET / 2 + 100);
    expect(routeReads()).toBe(0);
    await wait(TRAVEL_QUIET / 2 + 100);
    expect(routeReads()).toBe(1);
  });

  // Purpose: a tap before the read ahead began or ended reads at once, and the list is read one time for both.
  it('reads at the tap when the page was not quiet yet, and once', async () => {
    page();
    await tap();
    expect(await theIslet()).toBeTruthy();
    // Two: the list from the database and, with no slice read yet, no second check of it.
    const reads = routeReads();
    await quiet();
    expect(routeReads()).toBe(reads);
  });

  // Purpose: a way is never offered as it was before a change that this device has heard of: the list is dropped the
  // moment the line comes, before the page's own reads settle.
  it('is dropped the moment a line about a door is heard, and read again', async () => {
    page();
    await quiet();
    const reads = routeReads();
    act(() => lineHeard(campaign, { targetTable: 'door_states', type: 'door.setState', requestId: 'another-device' }));
    await tap();
    expect(await theIslet()).toBeTruthy();
    expect(routeReads()).toBe(reads + 1);
  });

  // Purpose: this device's own change is on the list although its lines have not come back yet.
  it('is not used after a command of this device until its lines are in', async () => {
    page();
    await quiet();
    const reads = routeReads();
    await act(async () => {
      expect(await lockNow()).toMatchObject({ ok: true });
    });
    await tap();
    await theIslet();
    expect(routeReads()).toBeGreaterThan(reads);
  });

  // Purpose: a command of this device that had no answer may still have shut a door: its late line drops the list, though
  // the list was read after the command gave up.
  it('is dropped by the late line of this device’s own command that had no answer', async () => {
    page();
    await quiet();
    noteOwnRequest('lost');
    forgetOwnRequest('lost');
    act(() => ownWriteDone('lost'));
    await tap();
    await theIslet();
    const reads = routeReads();
    act(() => lineHeard(campaign, { targetTable: 'door_states', type: 'door.setState', requestId: 'lost' }));
    await waitFor(() => expect(routeReads()).toBeGreaterThan(reads));
  });

  // Purpose: a line about something else costs no read of the ways, so the GM's other taps stay cheap.
  it('stays at hand after a line about something else', async () => {
    page();
    await quiet();
    const reads = routeReads();
    act(() => lineHeard(campaign, { targetTable: 'actors', type: 'character.setHp', before: { hp_current: 4 }, after: { hp_current: 3 } }));
    await quiet();
    held = true;
    await tap();
    expect(await theIslet()).toBeTruthy();
    expect(routeReads()).toBe(reads);
  });

  // Purpose: a read ahead that failed is no list: the tap tries again and shows it.
  it('reads again at the tap after a read ahead that failed', async () => {
    world.failTable('door_states', 'offline');
    page();
    await quiet();
    world.failTable('door_states', null);
    await tap();
    expect(await theIslet()).toBeTruthy();
  });
});

describe('what changes the list', () => {
  // Purpose: each thing the ways are worked out from counts, and hit points, the clock and a thing that changes hands do not.
  it('counts the lines about places, doors, groups and packs, and an item only where a key is named', () => {
    const line = (targetTable: string, after: Record<string, unknown> = {}) => ({ targetTable, before: {}, after });
    for (const table of ['group_places', 'way_states', 'way_reveals', 'door_states', 'place_rule_switches', 'party_group_members', 'campaign_packs', 'library_entries']) expect(changesTravel(line(table), false)).toBe(true);
    expect(changesTravel(null, false)).toBe(true);
    expect(changesTravel(line('campaign_clocks'), true)).toBe(false);
    expect(changesTravel(line('actors', { hp_current: 3 }), true)).toBe(false);
    expect(changesTravel(line('actors', { status: 'dead' }), true)).toBe(true);
    expect(changesTravel(line('inventory_lines'), false)).toBe(false);
    expect(changesTravel(line('inventory_lines'), true)).toBe(true);
  });
});

describe('a chain of places from the entries at hand', () => {
  // Purpose: the entries the device holds give the same chain as the database, and no entry is read one by one.
  it('is the database’s, with no read of an entry', async () => {
    const fromDb = await loadPlaceChain(world.db, PACK, 'jetty');
    expect(fromDb?.map((place) => place.entryId)).toEqual(['jetty', 'mere']);
    const rows = await loadCampaignPacksAndEntries(world.db, gmId, campaign);
    const atHand = locationsAtHand(rows, PACK);
    expect(atHand).not.toBeNull();
    sent = [];
    expect(await loadPlaceChain(world.db, PACK, 'jetty', new Map(), atHand)).toEqual(fromDb);
    expect(sent).toEqual([]);
    await waitFor(() => expect(locationsAtHand(rows, 'pack-unknown')).toBeNull());
  });
});
