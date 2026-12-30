// @vitest-environment jsdom
// The players' pictures held back, made from the GM's place page (scene-build SB21; #1910), on the stand-in database:
// the whole page, with the big map closed unless a test opens it. Every map and place is invented ("The Gull Tower").
// jsdom has no canvas: the painter (`makePlayersCopy`) is the test's, which keeps what it was told to clear and which
// doors to paint over. In plain words:
//   * a picture held back because a door proved to be hidden is made again without that door, and the player's read then
//     has a picture and no such door;
//   * so is one of a level shown whole in the old way, with the party's own squares alone;
//   * a picture that comes back by itself once the doors went, or was never held, is not made; one players can see is
//     not made again when the party explores more;
//   * nothing is made when the doors did not go;
//   * a take-back while a picture is made, or after it went, never leaves players the old one;
//   * the big map and the page never make one at once; a page that goes sends nothing more;
//   * a picture that can't be made waits for the next change, and the GM reads no word of any of it.
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { hideGridReveal, revealGrid, stepParty, type PlayersLevel, type Square } from '../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../modules/expedition/dungeonTurn.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import type * as PlayersMap from '../modules/expedition/playersMap.ts';
import { loadPlayersDungeons } from '../modules/expedition/playersMap.ts';
import { loadTakeBacks } from '../modules/expedition/takeBacks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { travelOn } from '../testing/nextStep.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCopies, gridsOnScreen, TURN_MOST_MS } from './copySends.ts';
import { GmPlacePage, type DungeonTurnParts } from './GmPlacePage.tsx';
import { HELD_RETRY_MS } from './HeldPictures.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';
import { useBigMapHere } from './useBigMapHere.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

/** What the painter was told, and what it gives back: a test may hold it up or make it fail. */
interface Made {
  cleared: Square[];
  unfound: number[];
  /** What is left out is covered with rock, not dark: the level is shown whole (#1816). */
  rock: boolean;
}
const painter = vi.hoisted((): { paint: (told: unknown) => Promise<Blob | null> } => ({ paint: () => Promise.resolve(null) }));
vi.mock('../modules/expedition/playersMap.ts', async (original) => ({
  ...(await original<typeof PlayersMap>()),
  makePlayersCopy: (_picture: Blob, _grid: unknown, cleared: Square[], _fill: string, unfound: ReadonlySet<number>, rooms: Square[] | null) =>
    painter.paint({ cleared, unfound: [...unfound], rock: rooms !== null }),
}));

const registry = createAppRegistry();
const PICTURE = () => new Blob(['a new copy'], { type: 'image/png' });
let world: FakeWorld;
let made: Made[];
/** Pictures being made at this moment, and the most there were at once. */
let now = 0;
let most = 0;
/** Makes a picture at once, unless a test gives its own. */
function paints(how: (told: Made, nth: number) => Promise<Blob | null> = async () => PICTURE()) {
  painter.paint = async (told) => {
    made.push(told as Made);
    now += 1;
    most = Math.max(most, now);
    try {
      return await how(told as Made, made.length);
    } finally {
      now -= 1;
    }
  };
}

beforeEach(() => {
  world = createFakeDb();
  made = [];
  now = 0;
  most = 0;
  paints();
  forgetCampaignSetting();
  forgetPackPlaces();
  forgetFileLinks();
  forgetCopies();
  sessionStorage.clear();
  document.documentElement.style.setProperty('--fog', '#3b332b');
  vi.stubGlobal('fetch', async () => new Response('the map'));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.style.removeProperty('--fog');
});

const DOOR = { line: [[5, 3], [5, 4]], squares: [[4, 3], [5, 3]], closed: true };
const WALLS = [0, 1, 2].map((y) => ({ line: [[5, y], [5, y + 1]], squares: [[4, y], [5, y]] }));
const EXPLORED: Square[] = [[5, 3], [6, 3], [7, 3]];

/**
 * The ground floor of the Gull Tower, 10 by 6 squares, the party east of a door that the pack hides, with the picture
 * players hold (`shown`) or one the database holds back. `marked`: the map file marks the door secret too.
 */
async function table({ marked = false, shown = true, hides = true } = {}) {
  const gm = world.addPerson('priya@gull.example', 'Priya');
  const player = world.addPerson('wenna@gull.example', 'Wenna');
  const campaign = world.addCampaign('The Gull Coast', gm);
  world.addMember(campaign, player, 'player');
  world.tables.actors.push({ id: 'wenna', campaign_id: campaign, kind: 'pc', owner_type: 'user', owner_user_id: player, name: 'Wenna', approval: 'approved', status: 'active' });
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gm, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => {
    const whole = { id, name, ...data };
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: whole });
    return whole;
  };
  entry('rulesSet', 'gull-rules', 'Gull rules', {
    exploration: { modes: [{ id: 'delve', name: 'Dungeon', forArea: 'dungeon', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: { kind: 'perStep', formula: 'speed', unit: 'ft' } }] },
  });
  entry('location', 'gt', 'The Gull Tower', { type: 'area' });
  const ground = entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', exploration: 'dungeon', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: [] } });
  if (hides) entry('route', 'gt-store-door', 'gt-store-door', { type: 'secret', hidden: true, from: 'gt-ground', to: 'gt-ground', door: { x: 5, y: 3.5 } });
  world.signInAs(gm);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const db = world.db as unknown as Db;
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  const trip = (started.data as { id: string }).id;
  const moved = await runCommand(registry, db, user, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-gull', packEntryId: 'gt-ground', name: 'Ground floor', data: ground } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  const place = world.tables.places.find((p) => p.campaign_id === campaign)!;
  place.map_asset_id = 'asset-ground';
  world.tables.assets.push(
    { id: 'asset-ground', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' },
    { id: 'copy', campaign_id: campaign, kind: 'mapView', name: 'The players’ map', visibility: shown ? 'users' : 'gm' },
  );
  world.tables.level_grids.push({ id: 'grid', campaign_id: campaign, place_id: place.id, asset_id: 'asset-ground', width: 10, height: 6, feet: 5, pixels: 100, walls: WALLS, doors: [marked ? { ...DOOR, secret: true } : DOOR], view_asset_id: null, replaced: false, undone: false, version: 1 });
  world.tables.level_grid_views.push({ id: 'view', campaign_id: campaign, grid_id: 'grid', group_number: 1, asset_id: 'copy', undone: false, version: 1 });
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid', kind: 'place', path: [[7, 3]], at_col: 7, at_row: 3, feet: 0, clock_seconds: 0, explored: EXPLORED, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-ground`, new Blob(['the map']));
  // Put there straight: storage writes no file of a copy that is tied (#1925).
  world.files.set(`${campaign}/copy`, new Blob(['the old copy']));
  return { gm, player, campaign, user, db, trip, row };
}
type Table = Awaited<ReturnType<typeof table>>;

const DUNGEON: DungeonTurnParts = {
  modeName: 'Dungeon',
  step: 'turn 14',
  turnAt: 600 * 13,
  perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' },
  members: [{ id: 'wenna', name: 'Wenna', speed: 120 }],
};

/** Every file sent since the page opened. */
let sentFiles: { path: string; size: number }[] = [];

/** The GM's place page, open; the big map closed. */
function page(t: Table) {
  sentFiles = [];
  const keep = world.files.set.bind(world.files);
  world.files.set = (path, blob) => {
    sentFiles.push({ path, size: blob.size });
    return keep(path, blob);
  };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
        <SceneWaitingProvider>
          <GmPlacePage
            db={world.db}
            user={t.user}
            campaign={{ id: t.campaign, name: 'The Gull Coast', role: 'gm', line: null }}
            expeditionId={t.trip}
            units={TEST_UNITS}
            group={1}
            groupLabel={null}
            row={t.row}
            recent={[]}
            mode={{ id: 'delve', name: 'Dungeon', pace: 'turn' } as Mode}
            dungeon={DUNGEON}
            callerNow={noCaller}
            onChanged={() => undefined}
          />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
}

/** The copy tied to the group now: each send makes one of its own (#1925), so 'copy' only until the first is shown. */
const copy = () => world.tables.assets.find((a) => a.id === world.tables.level_grid_views.find((v) => v.id === 'view')!.asset_id)!;
/** The size of the picture players hold: which one it is, as each here has a size of its own. */
const sizeSent = (t: Table) => world.files.get(`${t.campaign}/${String(copy().id)}`)?.size;
/** The sizes of the pictures sent up since the page opened, in order, shown or not. */
const uploads = (t: Table) => sentFiles.filter((f) => f.path.startsWith(`${t.campaign}/`)).map((f) => f.size);
/** Runs `what` in the middle of the page's next send: its file is up, and players are not shown it yet. Gives back what
 *  the database answered it, and the copy tied then. */
function duringSend(what: () => Promise<unknown>) {
  const rpc = world.db.rpc.bind(world.db);
  let first = true;
  let answer: { code: string | undefined; tied: unknown; shown: unknown } | null = null;
  vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: never) => {
    if (name !== 'send_level_view' || !first) return rpc(name as never, args);
    first = false;
    await what();
    const done = await rpc(name as never, args);
    answer = { code: (done.error as { code?: string } | null)?.code, tied: copy().id, shown: copy().visibility };
    return done;
  }) as never);
  return () => answer;
}
/** The database refused it: painted before a take-back (#1925). Players' old copy is held back, still tied. */
const REFUSED = { code: 'GR409', tied: 'copy', shown: 'gm' };
const doorsWent = () => waitFor(() => expect(world.tables.level_door_ties).toHaveLength(1));
const sorted = (squares: readonly Square[]) => [...squares].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
/** Long enough for the page's reads and a picture, were one to come. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 300)));
/** A command from the GM's other device: the page hears of it through the log. */
const elsewhere = (run: () => Promise<CommandResult<unknown>>) =>
  act(async () => {
    const done = await run();
    if (!done.ok) throw new Error(done.message);
  });
/** The level as the player's own device is sent it. */
async function playersLevel(t: Table): Promise<PlayersLevel> {
  world.signInAs(t.player);
  const dungeon = (await loadPlayersDungeons(t.db, t.campaign))!.get(1)!;
  world.signInAs(t.gm);
  return dungeon.levels[dungeon.at]!.level;
}

describe('a picture held back is made from the place page (#1910)', () => {
  it('makes it without the door that proved to be hidden, and the player has a picture again', async () => {
    // Purpose (case b; hard rule 5): the map file does not mark the door, so the old picture may show it. The page sends
    // the doors, the database holds the picture back, and the page makes a new one with that door painted over and only
    // the party's squares clear. The player is then sent the picture, and no door at all.
    const t = await table();
    expect((await playersLevel(t)).viewAssetId).toBeNull();
    page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    expect(world.tables.level_door_ties[0]).toMatchObject({ ties: [{ door: 0, route: 'gt-store-door' }] });
    expect(made[0]!.unfound).toEqual([0]);
    expect(sorted(made[0]!.cleared)).toEqual(EXPLORED);
    await waitFor(() => expect(copy().visibility).toBe('users'));
    const level = await playersLevel(t);
    // A copy of its own, never the old one under its old name (#1925).
    expect(copy().id).not.toBe('copy');
    expect(level).toMatchObject({ viewAssetId: copy().id, held: false, doors: [], looks: [] });
    expect(sorted(level.squares)).toEqual(EXPLORED);
    // Once, and the GM reads no word of it: one of the big map's lines here would tell nobody anything to do.
    await settle();
    expect(made).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/players’ map/i);
  });

  it('makes it for a level shown whole in the old way, with the party’s own squares alone', async () => {
    // Purpose: the migration hid that reveal and held the picture back; the new one clears none of the reveal's squares.
    const t = await table({ marked: true, shown: false });
    world.tables.grid_reveals.push({ id: 'whole', campaign_id: t.campaign, grid_id: 'grid', label: 'The whole Ground floor', squares: Array.from({ length: 60 }, (_, i) => [i % 10, Math.floor(i / 10)]), hidden: true, undone: false, version: 1 });
    page(t);
    await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
    expect(made).toHaveLength(1);
    expect(sorted(made[0]!.cleared)).toEqual(EXPLORED);
    expect(made[0]!.unfound).toEqual([0]);
    expect(made[0]!.rock).toBe(false);
  });

  it('covers what is left out with rock on a level shown whole, as the big map does', async () => {
    // Purpose (#1816; hard rule 5): the players' read says a found map, so their device draws no dark of its own; a copy
    // made from the place page with a dark box in it would give the hidden room away.
    const t = await table({ marked: true, shown: false });
    const shown = await runCommand(registry, t.db, t.user, revealGrid, { campaignId: t.campaign, gridId: 'grid', label: 'The whole Ground floor', squares: [[6, 0], [7, 0]], whole: true });
    if (!shown.ok) throw new Error(shown.message);
    page(t);
    await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
    expect(made.map((m) => m.rock)).toEqual([true]);
  });

  it('makes an all-dark one for a level the party has no square of', async () => {
    // Purpose: a level shown whole in the old way and never walked keeps its button on the player's card, waiting; as
    // the big map does, the page ends that wait with a picture that clears nothing.
    const t = await table({ marked: true, shown: false });
    world.tables.grid_moves[0]!.undone = true;
    page(t);
    await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
    expect(made).toEqual([{ cleared: [], unfound: [0], rock: false }]);
  });
});

describe('the big map’s key, on the page that opens it (#2387; mbm-1)', () => {
  it('a tap on a room’s row closes the big map and opens the room read ahead', async () => {
    // Purpose: the whole way, as the GM taps it: the page's tile opens the big map, the row closes it, and the card is the
    // room's, with nobody moved.
    const t = await table({ hides: false });
    const room = { id: 'gt-store', name: 'Store', key: '1', type: 'room', parentId: 'gt-ground' };
    world.tables.library_entries.push({ id: 'entry-gt-store', pack_id: 'pack-gull', kind: 'location', pack_entry_id: room.id, name: room.name, removed: false, data: room });
    page(t);
    await doorsWent();
    await travelOn();
    await userEvent.click(await screen.findByRole('button', { name: '1 Store' }));
    expect(await screen.findByRole('region', { name: 'Reading ahead: 1. Store' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.group_places.filter((p) => !p.undone)).toHaveLength(1);
  });
});

describe('a picture players can see is not made again', () => {
  it('lets the old one come back by itself once the doors went', async () => {
    // Purpose (case a): the file marks the door, so the old picture never showed it: sending the doors is enough.
    const t = await table({ marked: true });
    expect((await playersLevel(t)).viewAssetId).toBeNull();
    page(t);
    await doorsWent();
    await settle();
    expect((await playersLevel(t)).viewAssetId).toBe('copy');
    expect(made).toEqual([]);
  });

  it('makes and sends nothing where nothing is held, though the party explores more', async () => {
    // Purpose: the big map keeps pictures up to date; the page only ends a wait.
    const t = await table({ hides: false });
    const sends = vi.spyOn(world.db, 'rpc');
    page(t);
    await doorsWent();
    await elsewhere(() => runCommand(registry, t.db, t.user, stepParty, { campaignId: t.campaign, group: 1, gridId: 'grid', path: [[8, 3]], explored: [] }));
    await settle();
    expect(made).toEqual([]);
    expect(sends.mock.calls.map(([name]) => name as string).filter((name) => /send_level_view|set_level_group_view/.test(name))).toEqual([]);
  });

  it('nor after the page itself sent one', async () => {
    // Purpose: the page looks again after each change; a growth of what players see is still the big map's.
    const t = await table();
    page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await waitFor(() => expect(copy().visibility).toBe('users'));
    await elsewhere(() => runCommand(registry, t.db, t.user, stepParty, { campaignId: t.campaign, group: 1, gridId: 'grid', path: [[8, 3]], explored: [] }));
    await settle();
    expect(made).toHaveLength(1);
  });
});

describe('the page and the rest of the campaign (#1961)', () => {
  it('says that its dungeon is open on this device, until it goes', async () => {
    // Purpose: the campaign's own maker (CampaignDoors) leaves this dungeon's pictures to the page: two would each send.
    const t = await table();
    const { unmount } = page(t);
    await waitFor(() => expect([...gridsOnScreen()]).toEqual(['grid']), { timeout: 4000 });
    unmount();
    expect([...gridsOnScreen()]).toEqual([]);
  });

  it('says so no more once the party stands in a place of no pack, on the same page', async () => {
    // Purpose: nobody would make the pictures of the dungeon the party left. While a place of the pack is read, the
    // dungeon before it still counts as open: most often it is the same one.
    const t = await table();
    const here = (packEntryId: string) => ({ pack: { packId: 'pack-gull', entryId: packEntryId } });
    const { rerender } = renderHook(({ place }: { place: { pack: { packId: string; entryId: string } | null } }) => useBigMapHere(t.db, t.user, t.campaign, place, true), { initialProps: { place: here('gt-ground') as { pack: { packId: string; entryId: string } | null } } });
    await waitFor(() => expect([...gridsOnScreen()]).toEqual(['grid']), { timeout: 4000 });
    rerender({ place: here('gt') });
    expect([...gridsOnScreen()]).toEqual(['grid']);
    rerender({ place: { pack: null } });
    expect([...gridsOnScreen()]).toEqual([]);
  });
});

describe('what it never does', () => {
  it('makes nothing when the doors did not go', async () => {
    // Purpose (hard rule 5): the picture waits for the doors, though this one is held back already.
    const t = await table({ shown: false });
    const rpc = world.db.rpc.bind(world.db);
    let tried = 0;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      if (name !== 'send_door_ties') return rpc(name as never, args);
      tried += 1;
      return Promise.resolve({ data: null, error: { message: 'No connection.' } });
    }) as never);
    page(t);
    await waitFor(() => expect(tried).toBeGreaterThan(0));
    await settle();
    expect(made).toEqual([]);
    expect(copy().visibility).toBe('gm');
  });

  it('leaves players no square taken back while the picture is made', async () => {
    // Purpose (hard rule 5): a room shown is hidden again from another device while its picture is being made: that one
    // is never sent, and the next has the party's squares alone.
    const t = await table();
    const shown = await runCommand(registry, t.db, t.user, revealGrid, { campaignId: t.campaign, gridId: 'grid', label: '1', squares: [[0, 0], [1, 0]] });
    if (!shown.ok) throw new Error(shown.message);
    let finish = () => {};
    paints((_told, nth) => (nth === 1 ? new Promise((done) => (finish = () => done(new Blob(['too much'])))) : Promise.resolve(PICTURE())));
    page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    expect(made[0]!.cleared).toHaveLength(EXPLORED.length + 2);
    await elsewhere(() => runCommand(registry, t.db, t.user, hideGridReveal, { campaignId: t.campaign, revealId: String(world.tables.grid_reveals[0]!.id) }));
    await settle();
    expect(made).toHaveLength(1);
    await act(async () => finish());
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(sorted(made[1]!.cleared)).toEqual(EXPLORED);
    await waitFor(() => expect(copy().visibility).toBe('users'));
    // Only the second was ever sent, not the first and then the second over it.
    expect(uploads(t)).toEqual([PICTURE().size]);
  });

  /** Shows square 0,0 to players before the page opens; gives back its hiding, as the GM's other device does it. */
  async function shownRoom(t: Table) {
    const shown = await runCommand(registry, t.db, t.user, revealGrid, { campaignId: t.campaign, gridId: 'grid', label: '1', squares: [[0, 0]] });
    if (!shown.ok) throw new Error(shown.message);
    return () => runCommand(registry, t.db, t.user, hideGridReveal, { campaignId: t.campaign, revealId: String(world.tables.grid_reveals[0]!.id) });
  }

  it('makes one again that is held back after it went', async () => {
    // Purpose: a room hidden again after the send holds the picture back; the page ends that wait too.
    const t = await table();
    const hide = await shownRoom(t);
    page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await waitFor(() => expect(copy().visibility).toBe('users'));
    await elsewhere(hide);
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(sorted(made[1]!.cleared)).toEqual(EXPLORED);
    await waitFor(() => expect(copy().visibility).toBe('users'));
  });

  it('makes one again that a take-back overtook', async () => {
    // Purpose (hard rule 5): the room is hidden between the picture's file and its showing, so the database refuses the
    // picture (#1925). The page reads again, its dungeon and the count too, and makes another.
    const t = await table();
    const hide = await shownRoom(t);
    const answered = duringSend(hide);
    page(t);
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(answered()).toEqual(REFUSED);
    expect(made[0]!.cleared).toHaveLength(EXPLORED.length + 1);
    expect(sorted(made[1]!.cleared)).toEqual(EXPLORED);
    await settle();
    expect(copy().visibility).toBe('users');
    expect(made).toHaveLength(2);
  });

  it('makes one again that a way hidden again overtook', async () => {
    // Purpose (hard rule 5): the same for a found door hidden again: the next picture has it painted over.
    const t = await table({ shown: false });
    const way = (shown: boolean) => runCommand(registry, t.db, t.user, revealWay, { campaignId: t.campaign, packId: 'pack-gull', route: 'gt-store-door', label: 'The store', shown });
    const found = await way(true);
    if (!found.ok) throw new Error(found.message);
    const answered = duringSend(() => way(false));
    page(t);
    await waitFor(() => expect(made.map((m) => m.unfound)).toEqual([[], [0]]), { timeout: 4000 });
    expect(answered()).toEqual(REFUSED);
    await settle();
    expect(copy().visibility).toBe('users');
    expect(made).toHaveLength(2);
  });

  it('makes one again that a take-back overtook after its page had gone', async () => {
    // Purpose (hard rule 5): the page goes while its picture is being shown, too late to stop it, and the room is hidden
    // before it lands: the database refuses it (#1925), and players wait. The next page on the level makes another.
    const t = await table();
    const hide = await shownRoom(t);
    let landed = false;
    duringSend(async () => {
      view.unmount();
      await hide();
      landed = true;
    });
    const view = page(t);
    await waitFor(() => expect(landed).toBe(true), { timeout: 4000 });
    await settle();
    expect(copy()).toMatchObject({ id: 'copy', visibility: 'gm' });
    page(t);
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(sorted(made[1]!.cleared)).toEqual(EXPLORED);
    await waitFor(() => expect(copy().visibility).toBe('users'));
  });

  it('tries the dungeon again after a while when its second read fails', async () => {
    // Purpose (review of the Scene's merge of #1925, finding 1): the doors the page sends take something back, so it
    // reads the dungeon again. When that read fails, nothing in the log would ever bring the next one.
    const t = await table();
    const from = world.db.from.bind(world.db);
    let fails = false;
    let failed = 0;
    const none: Record<string, unknown> = { then: (done: (answer: unknown) => void) => done({ data: null, error: { message: 'No connection.' } }) };
    for (const step of ['select', 'in', 'eq']) none[step] = () => none;
    vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
      if (name !== 'level_grids' || !fails) return from(name as never);
      failed += 1;
      return none;
    }) as never);
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: never) => {
      if (name === 'send_door_ties') fails = true;
      return rpc(name as never, args);
    }) as never);
    const real = globalThis.setTimeout;
    let wake = () => {};
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => {
      if (ms === HELD_RETRY_MS) wake = run;
      return real(run, ms);
    }) as typeof setTimeout);
    try {
      page(t);
      await waitFor(() => expect(failed).toBeGreaterThan(0), { timeout: 4000 });
      await settle();
      expect(made).toEqual([]);
      expect(copy().visibility).toBe('gm');
      fails = false;
      await act(async () => wake());
      await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
      expect(made.map((m) => m.unfound)).toEqual([[0]]);
    } finally {
      spy.mockRestore();
    }
  });

  it('counts a door that proves to be hidden, and a way hidden again whose door only the sent doors know', async () => {
    // Purpose (#1791, #1925), on the stand-in as the database: both hold pictures back, so both must be counted, or a
    // picture painted before one of them would be shown after it. The map file marks no secret door here.
    const t = await table();
    const count = async () => (await loadTakeBacks(t.db, t.campaign))!.get('grid') ?? 0;
    expect(await count()).toBe(0);
    page(t);
    await doorsWent();
    expect(await count()).toBe(1);
    const way = (shown: boolean) => runCommand(registry, t.db, t.user, revealWay, { campaignId: t.campaign, packId: 'pack-gull', route: 'gt-store-door', label: 'The store', shown });
    await elsewhere(() => way(true));
    expect(await count()).toBe(1);
    await elsewhere(() => way(false));
    expect(await count()).toBe(2);
  });

  it('sends nothing while the take-backs can’t be counted, and tries again after a while from a fresh count', async () => {
    // Purpose (#1925; hard rule 5): a picture that can't say what it was painted from is never sent, and a page that
    // kept the missing count would never send one: after the wait it counts and reads the dungeon again.
    const t = await table();
    const rpc = world.db.rpc.bind(world.db);
    let fails = true;
    let counts = 0;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      if (name !== 'level_take_backs') return rpc(name as never, args);
      counts += 1;
      return fails ? Promise.resolve({ data: null, error: { message: 'No connection.' } }) : rpc(name as never, args);
    }) as never);
    const real = globalThis.setTimeout;
    let wake = () => {};
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => {
      if (ms === HELD_RETRY_MS) wake = run;
      return real(run, ms);
    }) as typeof setTimeout);
    try {
      page(t);
      await doorsWent();
      await settle();
      expect(counts).toBeGreaterThan(0);
      expect(made).toEqual([]);
      expect(uploads(t)).toEqual([]);
      expect(copy().visibility).toBe('gm');
      fails = false;
      await act(async () => wake());
      await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
      expect(made).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('paints over a door hidden again that the page has not heard of', async () => {
    // Purpose (hard rule 5): a found door is hidden again just after the picture went, and the page reads what is held
    // before it hears of it: its own dungeon still says "found", so the ways must be read with the rest.
    const t = await table({ shown: false });
    const found = await runCommand(registry, t.db, t.user, revealWay, { campaignId: t.campaign, packId: 'pack-gull', route: 'gt-store-door', label: 'The store', shown: true });
    if (!found.ok) throw new Error(found.message);
    const rpc = world.db.rpc.bind(world.db);
    let first = true;
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: never) => {
      const done = await rpc(name as never, args);
      if (name === 'send_level_view' && first) {
        first = false;
        // As the database has it after the hide, with no word of it to this device.
        world.tables.way_reveals[0]!.shown = false;
        copy().visibility = 'gm';
      }
      return done;
    }) as never);
    page(t);
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(made.map((m) => m.unfound)).toEqual([[], [0]]);
  });

  it('looks again when the closed big map sends once more while the page reads', async () => {
    // Purpose (hard rule 5): the big map closes with one picture under way and a walk waiting; the walk is undone, and
    // the closed map then sends it from its old read. The page, which reads between the two, must read once more.
    const t = await table({ hides: false });
    page(t);
    await doorsWent();
    const finish: (() => void)[] = [];
    paints((_told, nth) => (nth <= 2 ? new Promise((done) => finish.push(() => done(PICTURE()))) : Promise.resolve(PICTURE())));
    await travelOn();
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await elsewhere(() => runCommand(registry, t.db, t.user, stepParty, { campaignId: t.campaign, group: 1, gridId: 'grid', path: [[8, 3]], explored: [] }));
    await settle();
    await userEvent.click(screen.getByRole('button', { name: /^Close/ }));
    await act(async () => finish[0]!());
    await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
    expect(made[1]!.cleared).toHaveLength(EXPLORED.length + 1);
    await settle();
    // The walk undone in the database, with no word of it to this device: only the page's own second look can tell.
    world.tables.grid_moves.find((m) => m.kind === 'step')!.undone = true;
    await act(async () => finish[1]!());
    await waitFor(() => expect(made).toHaveLength(3), { timeout: 4000 });
    expect(sorted(made[2]!.cleared)).toEqual(EXPLORED);
  });

  it('makes a group’s first one that the closed big map could not send', async () => {
    // Purpose: no picture is tied to the group yet, so the database holds none back; the players' card waits all the same.
    const t = await table({ hides: false });
    world.tables.level_grid_views.length = 0;
    page(t);
    await doorsWent();
    await settle();
    expect(made).toEqual([]);
    let fail = () => {};
    paints((_told, nth) => (nth === 1 ? new Promise((done) => (fail = () => done(null))) : Promise.resolve(PICTURE())));
    await travelOn();
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await userEvent.click(screen.getByRole('button', { name: /^Close/ }));
    await act(async () => fail());
    await waitFor(() => expect(world.tables.level_grid_views.filter((v) => !v.undone && v.asset_id)).toHaveLength(1), { timeout: 4000 });
    await settle();
    expect(made).toHaveLength(2);
  });

  it('makes one the closed big map could not send, from a fresh read', async () => {
    // Purpose (hard rule 5): the big map closes while its picture is made, and that fails; a room is hidden meanwhile.
    // The closed map does not try again from what it read before: the page makes it, without the room.
    const t = await table({ marked: true });
    const hide = await shownRoom(t);
    page(t);
    await doorsWent();
    await settle();
    expect(made).toEqual([]);
    let fail = () => {};
    paints((_told, nth) => (nth === 1 ? new Promise((done) => (fail = () => done(null))) : Promise.resolve(PICTURE())));
    await travelOn();
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await userEvent.click(screen.getByRole('button', { name: /^Close/ }));
    await elsewhere(hide);
    await act(async () => fail());
    await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
    // Past the two seconds after which the closed map tried again.
    await act(() => new Promise((done) => setTimeout(done, 2300)));
    expect(made.slice(1).map((m) => sorted(m.cleared))).toEqual([EXPLORED]);
  });

  it.each(['after', 'during'])('makes one though the closed big map’s send hangs, and again when that lands %s its own', async (lands) => {
    // Purpose: the big map closes while its request hangs, and a room is hidden, so the picture is held back. The page
    // waits its minute for the map, and then makes the picture: players must not wait for ever. The map's own may still
    // land (hard rule 5), after the page's or while that goes: the page can't tell which one players hold, so it makes
    // one more, without the room.
    const t = await table({ hides: false });
    const hide = await shownRoom(t);
    page(t);
    await doorsWent();
    await settle();
    expect(made).toEqual([]);
    // The first two sends (the map's, then the page's) each wait for their word; later ones go at once.
    const land: (() => void)[] = [];
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: never) => {
      if (name === 'send_level_view' && land.length < 2) await new Promise<void>((done) => land.push(done));
      return rpc(name as never, args);
    }) as never);
    // Each minute's wait passes in a moment, and the clock moves on by that minute.
    const real = globalThis.setTimeout;
    const clock = performance.now.bind(performance);
    let minutes = 0;
    const time = vi.spyOn(performance, 'now').mockImplementation(() => clock() + minutes * TURN_MOST_MS);
    const timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => {
      if (ms !== TURN_MOST_MS) return real(run, ms);
      return real(() => {
        minutes += 1;
        run();
      }, 500);
    }) as typeof setTimeout);
    try {
      await travelOn();
      await waitFor(() => expect(land).toHaveLength(1), { timeout: 4000 });
      await userEvent.click(screen.getByRole('button', { name: /^Close/ }));
      await elsewhere(hide);
      expect(made).toHaveLength(1);
      await waitFor(() => expect(land).toHaveLength(2), { timeout: 4000 });
      expect(sorted(made[1]!.cleared)).toEqual(EXPLORED);
      for (const nth of lands === 'after' ? [1, 0] : [0, 1]) {
        await act(async () => land[nth]!());
        await settle();
        if (nth === 1) expect(copy().visibility).toBe('users');
      }
      await waitFor(() => expect(made).toHaveLength(3), { timeout: 4000 });
      expect(sorted(made[2]!.cleared)).toEqual(EXPLORED);
      // Then it is at rest.
      await settle();
      expect(made).toHaveLength(3);
    } finally {
      timers.mockRestore();
      time.mockRestore();
    }
  });

  it('never makes one beside the big map, and a page behind it sends nothing', async () => {
    // Purpose: the GM opens the big map while the page makes a picture: the map waits for it to end, the page's is not
    // sent, and the map makes its own.
    const t = await table();
    let finish = () => {};
    paints((_told, nth) => (nth === 1 ? new Promise((done) => (finish = () => done(new Blob(['the page’s'])))) : Promise.resolve(PICTURE())));
    page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await travelOn();
    await screen.findByAltText('Ground floor, the map');
    await settle();
    expect(made).toHaveLength(1);
    expect(copy().visibility).toBe('gm');
    await act(async () => finish());
    await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
    expect(made).toHaveLength(2);
    expect(most).toBe(1);
    expect(sizeSent(t)).toBe(PICTURE().size);
    // Closed again, the page finds nothing held.
    await userEvent.click(screen.getByRole('button', { name: /^Close/ }));
    await settle();
    expect(made).toHaveLength(2);
  });

  it('sends nothing once the page has gone', async () => {
    // Purpose (hard rule 5): nothing tells a page that has gone of a take-back, so its picture must not be sent.
    const t = await table();
    let finish = () => {};
    paints(() => new Promise((done) => (finish = () => done(PICTURE()))));
    const view = page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    view.unmount();
    await act(async () => finish());
    await settle();
    expect(copy().visibility).toBe('gm');
    expect(uploads(t)).toEqual([]);
  });

  it('does not show one whose page went while its file was sent', async () => {
    // Purpose (hard rule 5): the same one step later: the file is up, but players are not shown it.
    const t = await table();
    const view = page(t);
    const keep = world.files.set.bind(world.files);
    world.files.set = (path, blob) => {
      view.unmount();
      return keep(path, blob);
    };
    await waitFor(() => expect(uploads(t)).toHaveLength(1), { timeout: 4000 });
    await settle();
    expect(copy().visibility).toBe('gm');
  });

  it('waits for the next change when a picture can’t be made, and says nothing', async () => {
    // Purpose: a map that can't be read is not fetched again every two seconds under the GM's page, and the next change
    // tries again.
    const t = await table();
    paints(async (_told, nth) => (nth === 1 ? null : PICTURE()));
    page(t);
    await waitFor(() => expect(made).toHaveLength(1), { timeout: 4000 });
    await act(() => new Promise((done) => setTimeout(done, 2300)));
    expect(made).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/didn’t send/);
    await elsewhere(() => runCommand(registry, t.db, t.user, stepParty, { campaignId: t.campaign, group: 1, gridId: 'grid', path: [[8, 3]], explored: [] }));
    await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
    expect(made).toHaveLength(2);
  });

  it('tries a failed one again by itself after a while, from a fresh read', async () => {
    // Purpose: with nothing else changing, players must not wait for ever; and (hard rule 5) the second try must not use
    // what the first was made from: here a room's reveal went in between, unheard.
    const t = await table();
    const shown = await runCommand(registry, t.db, t.user, revealGrid, { campaignId: t.campaign, gridId: 'grid', label: '1', squares: [[0, 0]] });
    if (!shown.ok) throw new Error(shown.message);
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => real(run, ms === HELD_RETRY_MS ? 200 : ms)) as typeof setTimeout);
    try {
      paints(async (_told, nth) => {
        if (nth > 1) return PICTURE();
        world.tables.grid_reveals[0]!.hidden = true;
        return null;
      });
      page(t);
      await waitFor(() => expect(copy().visibility).toBe('users'), { timeout: 4000 });
      await waitFor(() => expect(made).toHaveLength(2), { timeout: 4000 });
      expect(made[0]!.cleared).toHaveLength(EXPLORED.length + 1);
      expect(sorted(made[1]!.cleared)).toEqual(EXPLORED);
    } finally {
      spy.mockRestore();
    }
  });
});
