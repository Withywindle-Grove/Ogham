// @vitest-environment jsdom
// The players' map of a level that the app draws (#1865; docs/specs/crosshatch-maps.md, CM5; page 98, 98-2, 98-3, 98-5), on
// the stand-in database: the GM's own screens send each group's drawing, and the player's whole Scene shows it. The level is
// the gallery's invented cellar: room 5 lies behind a secret door, and here the pack keeps a pit and a stair for the GM too.
// In plain words:
//   * the player's Scene with the hidden things in the pack is, word for word and shape for shape, the Scene of a level on
//     which they were never written: as the party walks, after "the whole level", and before the first drawing is sent;
//   * the drawing goes when the picture copy would: at once where less is shown, and never twice the same;
//   * a take-back leaves the players' frame waiting, never with the old map, also when the GM's device is gone; the GM's
//     place page, and the campaign wherever the GM is, send it again with the map closed;
//   * each group has its own; a picture that the pack has for the players wins over the drawing;
//   * a player draws a way to suggest on it; the tile and the Player tab's tile show the part round
//     their own marker.
// jsdom measures nothing: the map's frame is 1,680 by 1,120 here, so the level of 24 by 16 squares fits at 70 px a square.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { CELLAR_WRITTEN } from '../gallery/crosshatchLevels.ts';
import { loadBigMapLevels, loadGridMoves, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { gmDrawing } from '../modules/expedition/drawnViews.ts';
import { hideGridReveal, placeParty, revealGrid, type Square } from '../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../modules/expedition/dungeonTurn.ts';
import { openSquares } from '../modules/expedition/levelReach.ts';
import { loadPlayersDungeons, type PlayersDungeon } from '../modules/expedition/playersMap.ts';
import { loadTakeBacks, type TakeBacks } from '../modules/expedition/takeBacks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignDoors } from './CampaignDoors.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCopies } from './copySends.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { HeldPictures } from './HeldPictures.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayerPageMap } from './playerPage/PlayerPageMap.tsx';
import { drawGrids } from './useDrawnGrids.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const restore: (() => void)[] = [];
beforeAll(() => {
  for (const [key, map, tile] of [['clientWidth', 1680, 460], ['clientHeight', 1120, 120]] as const) {
    const before = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
    Object.defineProperty(HTMLElement.prototype, key, {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains('map-picture') ? map : this.classList.contains('map-tile__open') ? tile : 0;
      },
    });
    restore.push(() => (before ? Object.defineProperty(HTMLElement.prototype, key, before) : delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key]));
  }
});
afterAll(() => restore.forEach((undo) => undo()));

let world: FakeWorld;
beforeEach(() => {
  forgetCampaignSetting();
  forgetCopies();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const rect = (x0: number, y0: number, x1: number, y1: number): Square[] => Array.from({ length: (x1 - x0) * (y1 - y0) }, (_, i) => [x0 + (i % (x1 - x0)), y0 + Math.floor(i / (x1 - x0))]);
/** Room 1 and the corridor east of it, where the party stands. */
const WALKED: Square[] = [...rect(1, 8, 6, 13), ...rect(6, 10, 16, 11)];
const AT: Square = [12, 10];
const { vtt } = CELLAR_WRITTEN;

/**
 * The cellar with no map file, in an expedition, its grid made by the app. `secrets`: the pack also writes what only the GM
 * may know: room 5 with its corridor behind a secret door, a pit under the corridor that nobody sees, and a hidden stair
 * there. Without them the level is the one that the players must take it for. `way`: how the pack writes the secret door: as
 * one of its doors, as an opening, or with the hidden way alone.
 */
async function cellar({ secrets = true, way = 'door', more = {} }: { secrets?: boolean; way?: 'door' | 'opening' | 'unlisted'; more?: Record<string, unknown> } = {}) {
  world = createFakeDb();
  const gm = world.addPerson('priya@salt.example', 'Priya');
  const sam = world.addPerson('sam@salt.example', 'Sam');
  const campaign = world.addCampaign('The Salt Coast', gm);
  const wren = world.addCharacter(campaign, 'Wren Ashby', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-salt', owner_user_id: gm, campaign_id: null, name: 'The Salt Cellars', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-salt', campaign_id: campaign, pack_id: 'pack-salt', pack_name: 'The Salt Cellars', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-salt', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
  const isWay = (door: { x: number; y: number }) => door.x === 3.5 && door.y === 8;
  const doors = way === 'unlisted' ? vtt.doors.filter((door) => !isWay(door)) : vtt.doors.map((door) => (way === 'opening' && isWay(door) ? { ...door, opening: true } : door));
  const written = secrets
    ? { ...vtt, doors, features: [...vtt.features, { kind: 'pit', squares: [13, 10, 14, 11], seen: false }] }
    : {
        ...vtt,
        rooms: vtt.rooms.filter((room) => room.key !== '5'),
        corridors: vtt.corridors.filter(([x0, y0]) => !(x0 === 3 && y0 === 6)),
        doors: vtt.doors.filter((door) => door.x !== 3.5),
      };
  entry('location', 'sc', 'The Salt Cellars', { type: 'area' });
  entry('location', 'sc-cellar', 'Cellar', { type: 'floor', parentId: 'sc', vtt: { ...written, squareFeet: 5, ...more } });
  entry('location', 'sc-deep', 'Deep', { type: 'floor', parentId: 'sc', vtt: { columns: 5, rows: 5, rooms: [{ key: '9', squares: [[0, 0, 4, 4]] }], doors: [] } });
  for (const { key } of written.rooms) entry('location', `sc-${key}`, `Room ${key}`, { type: 'room', parentId: 'sc-cellar', key });
  entry('location', 'sc-9', 'Room 9', { type: 'room', parentId: 'sc-deep', key: '9' });
  if (secrets) {
    entry('route', 'sc-secret', 'sc-secret', { type: 'secret', hidden: true, from: 'sc-1', to: 'sc-5', door: { x: 3.5, y: 8 } });
    entry('route', 'sc-drop', 'sc-drop', { type: 'stairs', hidden: true, from: 'sc-cellar', to: 'sc-9', fromSquare: { x: 10, y: 10 }, toSquare: { x: 1, y: 1 } });
  }
  world.tables.places.push({ id: 'p-cellar', campaign_id: campaign, name: 'Cellar', description: '', pack_id: 'pack-salt', pack_entry_id: 'sc-cellar', map_asset_id: null, version: 1, undone: false });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const trip = (started.data as unknown as { id: string }).id;
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: trip, group_number: 1, place_id: 'p-cellar', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-29T09:59:00.000Z' });
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  const db = world.db as unknown as Db;
  const place = { pack: { packId: 'pack-salt', entryId: 'sc-cellar' } };
  const levels = async () => (await loadBigMapLevels(db, campaign, place)) as BigMapLevels;
  const before = await levels();
  await drawGrids(db, users.gm, campaign, 'pack-salt', before.levels, undefined);
  const gridId = (await levels()).levels[0]!.grid!.id;
  const run = async <I, T, O>(command: Command<I, T, O>, input: I): Promise<O> => {
    world.signInAs(gm);
    const done = await runCommand(registry, db, users.gm, command, input);
    if (!done.ok) throw new Error(done.message);
    return done.value;
  };
  const walk = (explored: Square[] = WALKED, at: Square = AT, group = 1) => run(placeParty, { campaignId: campaign, group, gridId, at, explored, sight: { doors: [], rooms: [] } });
  const whole = async () => {
    const now = await levels();
    return run(revealGrid, { campaignId: campaign, gridId, label: 'The whole Cellar', squares: openSquares(now, 0, (await loadGridMoves(db, campaign))!), whole: true });
  };
  return { gm, sam, wren, campaign, trip, users, db, place, levels, gridId, run, walk, whole };
}
type Cellar = Awaited<ReturnType<typeof cellar>>;

/** The group's drawing as the database holds it; undefined: no row. */
const kept = (t: Cellar, group = 1) => world.tables.level_drawings.find((d) => d.grid_id === t.gridId && Number(d.group_number) === group)?.drawing;
/** Each drawing that leaves a GM's device from now on. */
function sends(answer?: (nth: number) => { data: null; error: { message: string; code?: string } } | null) {
  const seen: { group: number; drawing: { floor: number[][]; features: unknown[] } }[] = [];
  const rpc = world.db.rpc.bind(world.db);
  (world.db as { rpc: unknown }).rpc = (name: string, args: never) => {
    if (name !== 'send_level_drawing') return rpc(name as never, args);
    const { party_group, drawing } = args as { party_group: number; drawing: { floor: number[][]; features: unknown[] } };
    seen.push({ group: party_group, drawing: structuredClone(drawing) });
    const refused = answer?.(seen.length);
    return refused ? Promise.resolve(refused) : rpc(name as never, args);
  };
  return seen;
}
const settle = (ms = 300) => act(() => new Promise((done) => setTimeout(done, ms)));

/** The GM's map, open. */
function gmMap(t: Cellar) {
  world.signInAs(t.gm);
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users.gm} campaignId={t.campaign}>
        <DungeonMap db={t.db} user={t.users.gm} campaignId={t.campaign} place={t.place} group={1} perStep={{ formula: 'speed', familiarFormula: null, unit: 'ft' }} members={[{ id: t.wren, name: 'Wren Ashby', speed: 30 }]} turnAt={0} keyOf={() => []} onNextTurn={() => true} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
}
/** The GM opens the map until the party's drawing and the doors are with the database, and closes it. */
async function gmSends(t: Cellar) {
  const view = gmMap(t);
  await waitFor(() => expect(kept(t)).toBeTruthy(), { timeout: 4000 });
  await waitFor(() => expect(world.tables.level_door_ties.some((d) => d.grid_id === t.gridId)).toBe(true));
  await settle();
  view.unmount();
}

/** The player's Scene, whole. */
function scene(t: Cellar) {
  world.signInAs(t.sam);
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users.sam} campaignId={t.campaign}>
        <PartyGroups db={world.db} user={t.users.sam} campaign={{ id: t.campaign, name: 'The Salt Coast', role: 'player', line: null }} />
      </CampaignLog>
    </ToastHost>,
  );
}
const tile = () => screen.findByRole('button', { name: 'Cellar, the map: show the map whole' });
async function openMap() {
  fireEvent.click(await tile());
  return screen.findByRole('dialog', { name: 'Dungeon map' });
}

/** Ids and times that differ from one made world to the next, by the order in which they come. */
function plain(text: string): string {
  const names = new Map<string, string>();
  return text
    .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (id) => names.get(id) ?? (names.set(id, `id-${names.size + 1}`), names.get(id)!))
    .replace(/\d{4}-\d\d-\d\dT[\d:.]+(Z|\+00:00)/g, 'a time')
    .replace(/(:r\w+:|«r\w+»|_r_\w+_)/g, 'an id');
}
/** The player's Scene with its map open: what it draws, and everything that its requests brought. */
async function playersEvening(t: Cellar, shown = true) {
  const answers = new Set<string>();
  const keep = (what: string, result: unknown) => void answers.add(plain(`${what} ${JSON.stringify((result as { data: unknown }).data)}`));
  const rpc = world.db.rpc.bind(world.db);
  const from = world.db.from.bind(world.db);
  const heard = <Q extends object>(what: string, query: Q): Q => {
    const then = (query as unknown as PromiseLike<unknown>).then.bind(query);
    (query as { then: unknown }).then = (done: (r: unknown) => unknown, fail: never) => then((r: unknown) => (keep(what, r), done ? done(r) : r), fail);
    return query;
  };
  (world.db as { rpc: unknown }).rpc = (name: string, args: never) => heard(name, rpc(name as never, args));
  (world.db as { from: unknown }).from = (table: string) => heard(table, from(table as never));
  const view = scene(t);
  await openMap();
  if (shown) await waitFor(() => expect(document.querySelectorAll('.crosshatch--players')).toHaveLength(2));
  await settle();
  const drawn = plain(document.body.innerHTML);
  view.unmount();
  return { drawn, answers: [...answers].sort() };
}

describe('nothing tells that something is left to find (98-3; hard rule 5)', () => {
  /** The same evening at both tables. */
  async function both(play: (t: Cellar) => Promise<void>, { shown = true, way = 'door' as 'door' | 'opening' | 'unlisted' } = {}) {
    const evenings = [];
    for (const secrets of [true, false]) {
      forgetCopies();
      forgetCampaignSetting();
      const t = await cellar({ secrets, way });
      await play(t);
      evenings.push(await playersEvening(t, shown));
      cleanup();
    }
    return evenings as [Awaited<ReturnType<typeof playersEvening>>, Awaited<ReturnType<typeof playersEvening>>];
  }

  // Purpose: the party walked past the secret door, over the pit and beside the hidden stair. The player's Scene, its map and
  // every answer their device got are those of a level where none of it was written.
  it('draws and reads the same Scene while the party walks', async () => {
    const [withSecrets, without] = await both(async (t) => {
      await t.walk();
      await gmSends(t);
    });
    expect(withSecrets.drawn).toBe(without.drawn);
    expect(withSecrets.answers).toEqual(without.answers);
    expect(withSecrets.answers.some((a) => a.startsWith('level_for_players') && a.includes('"floor"'))).toBe(true);
  }, 20_000);

  // Purpose (98-3): "the whole level" leaves room 5 out, and nothing says that it did: no field, no count, no gap in a wall;
  // also where the pack writes the hidden way as an opening, or its door in no list of doors.
  it.each(['door', 'opening', 'unlisted'] as const)('draws and reads the same Scene after “the whole level”, the hidden way written as: %s', async (way) => {
    const [withSecrets, without] = await both(async (t) => {
      await t.walk();
      await t.whole();
      await gmSends(t);
    }, { way });
    expect(withSecrets.drawn).toBe(without.drawn);
    expect(withSecrets.answers).toEqual(without.answers);
    expect(withSecrets.answers.join()).not.toMatch(/"(found|whole)":true/);
  }, 20_000);

  // Purpose: until a GM's device has sent the first drawing the frame waits, and the wait is the same at both tables.
  it('waits alike before the first drawing is sent', async () => {
    const [withSecrets, without] = await both(async (t) => {
      await t.walk();
      await t.whole();
      // The doors are with the database, the drawing is not: a device that stopped between the two.
      const view = gmMap(t);
      sends(() => ({ data: null, error: { message: 'offline' } }));
      await waitFor(() => expect(world.tables.level_door_ties.some((d) => d.grid_id === t.gridId)).toBe(true));
      view.unmount();
      await settle();
      expect(kept(t)).toBeUndefined();
    }, { shown: false });
    expect(withSecrets.drawn).toBe(without.drawn);
    expect(withSecrets.drawn).not.toContain('crosshatch');
    expect(withSecrets.answers).toEqual(without.answers);
  }, 20_000);

  // Purpose: the proof that the comparison sees a leak: with the GM's own drawing in the players' place, it fails.
  it('would see a leak', async () => {
    const t = await cellar();
    await t.walk();
    await gmSends(t);
    const clean = await playersEvening(t);
    // All that the twins above hide is in the GM's drawing: room 5, the pit under the corridor and the hidden stair.
    world.signInAs(t.gm);
    const { levels, shownWays } = await t.levels();
    const gms = gmDrawing({ ...levels[0]!, squares: levels[0]!.squares! }, shownWays)!;
    expect(gms.floor).toContainEqual([1, 3, 4]);
    expect(gms.features).toContainEqual({ kind: 'pit', squares: { x0: 13, y0: 10, x1: 14, y1: 11 } });
    expect(gms.stairs.some(({ squares }) => squares.x0 === 10 && squares.y0 === 10)).toBe(true);
    world.tables.level_drawings[0]!.drawing = gms as never;
    const leaked = await playersEvening(t);
    expect(leaked.drawn).not.toBe(clean.drawn);
    expect(leaked.answers).not.toEqual(clean.answers);
  }, 20_000);
});

describe('the GM’s device sends each group’s drawing', () => {
  // Purpose: the first one goes by itself as the map is open; more ground goes after the short wait; the same is not sent again.
  it('sends it once, and again only when it changes', async () => {
    const t = await cellar();
    await t.walk();
    const sent = sends();
    gmMap(t);
    await waitFor(() => expect(sent).toHaveLength(1), { timeout: 4000 });
    await settle(600);
    // A change of the log that leaves the map as it was.
    await act(() => t.run(revealGrid, { campaignId: t.campaign, gridId: t.gridId, label: 'Room 1', squares: rect(1, 8, 6, 13) }));
    await settle(2200);
    expect(sent).toHaveLength(1);
    await act(() => t.run(revealGrid, { campaignId: t.campaign, gridId: t.gridId, label: 'Room 2', squares: rect(9, 1, 15, 6) }));
    await settle(300);
    expect(sent).toHaveLength(1);
    await waitFor(() => expect(sent).toHaveLength(2), { timeout: 4000 });
    expect(kept(t)).toEqual(sent[1]!.drawing);
  }, 15_000);

  // Purpose (hard rule 5): Hide again sends the smaller drawing at once, not after the wait.
  it('sends less at once', async () => {
    const t = await cellar();
    await t.walk();
    const shown = await t.run(revealGrid, { campaignId: t.campaign, gridId: t.gridId, label: 'Room 2', squares: rect(9, 1, 15, 6) });
    const sent = sends();
    gmMap(t);
    await waitFor(() => expect(sent).toHaveLength(1), { timeout: 4000 });
    await settle();
    const began = performance.now();
    await act(() => t.run(hideGridReveal, { campaignId: t.campaign, revealId: (shown as { id: string }).id } as never));
    await waitFor(() => expect(sent).toHaveLength(2), { timeout: 1400 });
    expect(performance.now() - began).toBeLessThan(1400);
    expect(sent[1]!.drawing.floor.some(([x, y]) => x === 9 && y === 1)).toBe(false);
  }, 15_000);

  // Purpose (#1925): one made before a take-back is refused, and the next is made from a fresh read; one that fails is tried again.
  it.each([
    ['refused as old', { message: 'That map has changed since.', code: 'GR409' }],
    ['lost on the way', { message: 'offline' }],
  ])('sends it again when it was %s', async (_, error) => {
    const t = await cellar();
    await t.walk();
    const sent = sends((nth) => (nth === 1 ? { data: null, error } : null));
    gmMap(t);
    await waitFor(() => expect(sent.length).toBeGreaterThan(1), { timeout: 8000 });
    await waitFor(() => expect(kept(t)).toBeTruthy());
  }, 15_000);

  // Purpose (HO-2): a split group is sent what it explored itself and what was revealed, and its players read that alone.
  it('sends each group its own', async () => {
    const t = await cellar();
    await t.walk();
    world.tables.party_groups.push({ campaign_id: t.campaign, number: 2, name: null });
    await t.walk(rect(18, 1, 22, 5), [19, 2], 2);
    gmMap(t);
    await waitFor(() => expect([kept(t, 1), kept(t, 2)].every(Boolean)).toBe(true), { timeout: 4000 });
    const floors = [1, 2].map((g) => (kept(t, g) as { floor: number[][] }).floor);
    expect(floors[0]!.some(([x]) => x! >= 18)).toBe(false);
    expect(floors[1]!.every(([x]) => x! >= 18)).toBe(true);
  }, 10_000);

  // Purpose (the ticket's comment): a picture that the pack has for the players is theirs, and no drawing goes beside it.
  it('sends no drawing where the pack has a picture for the players', async () => {
    const t = await cellar({ more: { playersPicture: { image: 'sc-blank', grid: [0, 0, 100, 100] } } });
    await t.walk();
    expect((await t.levels()).levels[0]!.pictures.players.from).toBe('pack');
    const sent = sends();
    gmMap(t);
    await settle(2500);
    expect(sent).toEqual([]);
  }, 10_000);

  // Purpose (#1866; hard rule 5): a pack that has a clean picture of a level for the GM only, because the printed map shows
  // a secret, gives the players the drawing: no copy of the picture is made, and all that the player's Scene shows and its
  // requests bring is, word for word, that of a level with no picture at all.
  it('gives the players the drawing, and no trace of a picture that the pack has for the GM alone', async () => {
    const evenings = [];
    for (const more of [{ gmPicture: { image: 'sc-printed', grid: [0, 0, 100, 100] } }, {}]) {
      forgetCopies();
      forgetCampaignSetting();
      const t = await cellar({ more });
      world.tables.library_entries.push({ id: 'entry-printed', pack_id: 'pack-salt', kind: 'map', pack_entry_id: 'sc-printed', name: 'Cellar, as printed', removed: false, data: { id: 'sc-printed', name: 'Cellar, as printed', file: 'maps/printed.png', alt: 'The printed cellar', locationIds: [] } });
      world.files.set('pack-files/pack-salt/sc-printed', new Blob(['the printed picture']));
      await t.walk();
      const { gm, players } = (await t.levels()).levels[0]!.pictures;
      expect([gm.from, players.from]).toEqual(['gmPicture' in more ? 'pack' : 'drawing', 'drawing']);
      await gmSends(t);
      expect(world.tables.assets.filter((a) => a.kind === 'mapView')).toEqual([]);
      const evening = await playersEvening(t);
      expect(JSON.stringify(evening)).not.toMatch(/printed/);
      evenings.push(evening);
      cleanup();
    }
    expect(evenings[0]!.drawn).toBe(evenings[1]!.drawn);
    expect(evenings[0]!.answers).toEqual(evenings[1]!.answers);
  }, 20_000);

  // Purpose: the line "Players have no picture of this level." was true of a drawn level only until now.
  it('no longer tells the GM that the players have no picture', async () => {
    const t = await cellar();
    await t.walk();
    gmMap(t);
    await waitFor(() => expect(kept(t)).toBeTruthy(), { timeout: 4000 });
    expect(screen.queryByText('Players have no picture of this level.')).toBeNull();
  }, 10_000);
});

describe('a take-back with the GM’s map closed', () => {
  /** The GM's place page's own sender, as GmPlacePage mounts it. */
  async function placePage(t: Cellar) {
    world.signInAs(t.gm);
    const readAt = performance.now();
    const asOf = (await loadTakeBacks(t.db, t.campaign)) as TakeBacks;
    const dungeon = await t.levels();
    return render(<HeldPictures db={t.db} user={t.users.gm} campaignId={t.campaign} dungeon={dungeon} asOf={asOf} readAt={readAt} onReadAgain={() => undefined} />);
  }
  /** Room 2 shown, sent, and hidden again with no map open. */
  async function hidden() {
    const t = await cellar();
    await t.walk();
    const shown = (await t.run(revealGrid, { campaignId: t.campaign, gridId: t.gridId, label: 'Room 2', squares: rect(9, 1, 15, 6) })) as { id: string };
    await gmSends(t);
    expect((kept(t) as { floor: number[][] }).floor.some(([x, y]) => x === 9 && y === 1)).toBe(true);
    await t.run(hideGridReveal, { campaignId: t.campaign, revealId: shown.id } as never);
    // As on another device, or after a reload: what this one sent is not remembered, so only the emptied drawing tells.
    forgetCopies();
    return t;
  }

  // Purpose (hard rule 5): the GM hid the room and lost the connection: the players' tile and map wait, with nothing of the
  // old drawing, for as long as no GM's device sends the new one.
  it('leaves the players’ frame waiting, never with the old map', async () => {
    const t = await hidden();
    expect(kept(t)).toBeNull();
    scene(t);
    const map = await openMap();
    await settle();
    expect(document.querySelector('.crosshatch')).toBeNull();
    expect(within(map).queryByRole('img', { name: 'The party’s marker' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Try again/);
  }, 10_000);

  // Purpose: a map that was open when the take-back came does not keep the old drawing either.
  it('takes the drawing off an open map', async () => {
    const t = await cellar();
    await t.walk();
    await gmSends(t);
    scene(t);
    await openMap();
    await waitFor(() => expect(document.querySelectorAll('.crosshatch--players')).toHaveLength(2));
    await act(async () => {
      await t.run(revealWay, { campaignId: t.campaign, packId: 'pack-salt', route: 'sc-drop', label: 'The drop', shown: true });
      await t.run(revealWay, { campaignId: t.campaign, packId: 'pack-salt', route: 'sc-drop', label: 'The drop', shown: false });
      world.signInAs(t.sam);
    });
    expect(kept(t)).toBeNull();
    await waitFor(() => expect(document.querySelector('.crosshatch')).toBeNull(), { timeout: 4000 });
  }, 10_000);

  // Purpose (the ticket's comment): the emptied drawing has no asset; the place page finds it by its level and group.
  it('is sent again from the GM’s place page', async () => {
    const t = await hidden();
    await placePage(t);
    await waitFor(() => expect(kept(t)).toBeTruthy(), { timeout: 4000 });
    expect((kept(t) as { floor: number[][] }).floor.some(([x, y]) => x === 9 && y === 1)).toBe(false);
  }, 10_000);

  // Purpose: so is it from anywhere else in the campaign (#1961).
  it('is sent again wherever the GM is', async () => {
    const t = await hidden();
    world.signInAs(t.gm);
    render(
      <CampaignLog db={world.db} user={t.users.gm} campaignId={t.campaign}>
        <CampaignDoors db={t.db} user={t.users.gm} campaignId={t.campaign} />
      </CampaignLog>,
    );
    await waitFor(() => expect(kept(t)).toBeTruthy(), { timeout: 4000 });
  }, 10_000);

  // Purpose: players who come to a level wait for its first drawing, so the place page sends that too; once it is there, nothing more.
  it('sends the first one from the place page, and then nothing more', async () => {
    const t = await cellar();
    await t.walk();
    const sent = sends();
    await placePage(t);
    await waitFor(() => expect(kept(t)).toBeTruthy(), { timeout: 4000 });
    await settle(600);
    expect(sent.map((s) => s.group)).toEqual([1]);
  }, 10_000);

  // Purpose: a level that nobody has been to or been shown is not sent, so players are told of no such level.
  it('sends nothing of a level the party doesn’t know', async () => {
    const t = await cellar();
    const sent = sends();
    await placePage(t);
    await settle(600);
    expect(sent).toEqual([]);
  });
});

describe('what the player has of it', () => {
  async function walked() {
    const t = await cellar();
    await t.walk();
    await gmSends(t);
    return t;
  }

  // Purpose (98-2, 98-5; sfm-3): the map and the tile are the drawing, with the marker, no dark over squares, no number and no
  // picture asked for.
  it('draws the map and its tile, with no dark laid over them', async () => {
    const t = await walked();
    scene(t);
    const open = await tile();
    await waitFor(() => expect(open.querySelector('.crosshatch--players')).toBeTruthy());
    expect(open.classList.contains('drawn-tile--players')).toBe(true);
    const map = await openMap();
    expect(map.querySelector('.crosshatch--players')).toBeTruthy();
    expect(map.querySelector('.gm-map__frame--players')).toBeTruthy();
    expect(document.querySelector('.big-map__dim, .big-map__img, .map-tile__picture, .gm-map__room, .door-mark--secret')).toBeNull();
    expect(await within(map).findByRole('img', { name: /^The party’s marker/ })).toBeTruthy();
  }, 10_000);

  // Purpose (SB23): a player draws a way to suggest on the drawing as on a picture, and the foot counts its feet. What stops
  // the line there is playersLine.test.ts's.
  it('takes a player’s line', async () => {
    const t = await walked();
    scene(t);
    const map = await openMap();
    const marker = await within(map).findByRole('img', { name: /drag it to draw a way to suggest/ });
    const frame = map.querySelector('.big-map__frame')!;
    const on = (x: number, y: number) => ({ clientX: x * 70 + 35, clientY: y * 70 + 35 });
    fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...on(...(AT as [number, number])) });
    for (const x of [11, 10, 9, 8, 7]) fireEvent.pointerMove(frame, { pointerId: 1, ...on(x, 10) });
    fireEvent.pointerUp(frame, { pointerId: 1, ...on(7, 10) });
    await waitFor(() => expect(document.querySelector('.gm-map__feet')?.textContent).toContain('25'));
  }, 10_000);

  // Purpose (99-P1): the Player tab's tile is the same drawing, and its tap opens the Scene.
  it('shows on the Player tab too', async () => {
    const t = await walked();
    world.signInAs(t.sam);
    const dungeon = (await loadPlayersDungeons(t.db, t.campaign))!.get(1) as PlayersDungeon;
    const opened = vi.fn();
    render(<PlayerPageMap db={t.db} campaignId={t.campaign} shown={{ group: 1, kind: 'dungeon', dungeon }} onOpenScene={opened} />);
    const button = screen.getByRole('button', { name: 'Cellar, the map: open the Scene' });
    expect(button.querySelector('.crosshatch--players')).toBeTruthy();
    fireEvent.click(button);
    expect(opened).toHaveBeenCalledTimes(1);
  }, 10_000);
});
