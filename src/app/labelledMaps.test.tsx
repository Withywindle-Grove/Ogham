// @vitest-environment jsdom
// A labelled map for the GM and a blank one for the players (#2044; spec scene-build, SB5, SB20 and SB23; sfm-2, sfm-3;
// frames 102-G3 and 102-P1; hard rule 5), on the stand-in database. Every map, place and person is invented ("The Gull
// Tower"). jsdom paints nothing, so a cut or a copy here is its picture's words with "cut" or "copy" before them. In plain
// words:
//   * no road that sends players a map uses the labelled picture: not the copy of a level, not that copy made again, not
//     the Players' view, not the eye of a place's own map;
//   * with no blank picture players get none, one they had is taken off (again after an Undo), and the GM's map says so;
//   * the GM's map and tile show the labelled picture, with no circled numbers over it, and the kept one where the pack's
//     files don't hold it;
//   * a map that players see already keeps its eye until the GM has hidden it.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { BIG_MAP_WORDS } from '../modules/expedition/bigMapWords.ts';
import { loadBigMapLevels } from '../modules/expedition/bigMap.ts';
import type { LevelGridRow } from '../modules/expedition/levelGrids.ts';
import { loadTakeBacks } from '../modules/expedition/takeBacks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetCopies } from './copySends.ts';
import { DungeonMap } from './DungeonMap.tsx';
import { HeldPictures } from './HeldPictures.tsx';
import { MAP_EYE_LABEL, PlaceMapPart } from './PlaceMap.tsx';
import { makeCopyOnDevice } from './usePlayersCopies.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
vi.mock('./cutPicture.ts', () => ({ cutPicture: async (picture: Blob) => ({ image: new Blob([`cut ${await picture.text()}`]), pixels: 80 }) }));
vi.mock('../modules/expedition/playersMap.ts', async (original) => ({
  ...(await original<typeof import('../modules/expedition/playersMap.ts')>()),
  makePlayersCopy: async (picture: Blob) => new Blob([`copy of ${await picture.text()}`]),
}));

const GRID = [0, 0, 100, 100];
const LABELS = { image: 'gt-labels', grid: [4, 3, 96, 97] };
const BLANK = { image: 'gt-blank', grid: GRID };

let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const db = () => world.db as unknown as Db;
const file = (path: string, words: string) => world.files.set(path, new Blob([words]));

beforeEach(async () => {
  forgetCampaignSetting();
  forgetCopies();
  localStorage.clear();
  document.documentElement.style.setProperty('--fog', 'black');
  let made = 0;
  URL.createObjectURL = () => `blob:cut-${(made += 1)}`;
  URL.revokeObjectURL = () => undefined;
  // The kept picture is fetched by its link.
  vi.stubGlobal('fetch', async () => new Response('the kept picture'));
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  entry('location', 'gt', 'The Gull Tower', { type: 'area' });
  entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', vtt: {} });
  entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1' });
  entry('map', 'gt-labels', 'Ground floor, with names', { file: 'maps/labels.png', alt: 'The ground floor with the names of its rooms', locationIds: [] });
  entry('map', 'gt-blank', 'Ground floor', { file: 'maps/blank.png', alt: 'The ground floor', locationIds: [] });
  world.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: 'asset-kept', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-kept', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
  world.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: 'asset-kept', width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], view_asset_id: null, replaced: false, undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.actors.push({ id: 'wenna', campaign_id: campaign, name: 'Wenna', kind: 'pc', owner_type: 'user', owner_user_id: gmId, approval: 'approved', status: 'active' });
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[7, 1]], at_col: 7, at_row: 1, feet: 0, clock_seconds: 0, explored: [[7, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
  world.signInAs(gmId);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-kept`, new Blob(['the kept picture']));
  file('pack-files/pack-gull/gt-labels', 'the labelled picture');
  file('pack-files/pack-gull/gt-blank', 'the blank picture');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function entry(kind: string, id: string, name: string, data: Record<string, unknown>) {
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
}
/** The level's own block: a map file, one room, and what the test gives. */
const written = (more: Record<string, unknown>) =>
  Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-ground')!.data as object, { vtt: { file: 'maps/ground.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }], ...more } });
/** The players' copy a group has of the level, as an older version of the app sent it: made from the labelled picture. */
async function oldCopy(visibility = 'users') {
  world.tables.assets.push({ id: 'asset-old', campaign_id: campaign, kind: 'mapView', name: 'The players’ map', visibility });
  world.tables.level_grid_views.push({ id: 'view-1', campaign_id: campaign, grid_id: 'grid-ground', group_number: 1, asset_id: 'asset-old', undone: false, version: 1 });
  file(`${campaign}/asset-old`, 'copy of the labelled picture');
}

const place = { pack: { packId: 'pack-gull', entryId: 'gt-ground' } };
const openMap = () =>
  render(
    <ToastHost>
      <DungeonMap
        db={db()}
        user={gm()}
        campaignId={campaign}
        place={place}
        group={1}
        perStep={{ formula: 'speed', familiarFormula: null, unit: 'ft' }}
        members={[{ id: 'wenna', name: 'Wenna', speed: 100 }]}
        turnAt={0}
        keyOf={() => [{ number: '1', name: 'Gate hall' }]}
        onNextTurn={() => true}
        onClose={() => undefined}
      />
    </ToastHost>,
  );
/** The asset the group's players read now, and its picture's words. */
const tiedCopy = () => world.tables.level_grid_views.find((v) => !v.undone && v.group_number === 1)?.asset_id ?? null;
const copyWords = async () => (tiedCopy() ? await world.files.get(`${campaign}/${String(tiedCopy())}`)?.text() : null);
/** Every picture players could be sent: all the files of players' copies. */
const everyCopy = () => Promise.all(world.tables.assets.filter((a) => a.kind === 'mapView').map((a) => world.files.get(`${campaign}/${String(a.id)}`)?.text()));
const mapPicture = () => document.querySelector('.big-map__img')?.getAttribute('src') ?? null;

describe('what players are sent of a level (hard rule 5)', () => {
  // Purpose (the ticket's first test): the copy that the GM's open map sends is made from the blank picture, and nothing
  // sent to players holds the labelled one or the map file's.
  it('sends the copy of the blank picture, in place of a labelled one they had', async () => {
    written({ gmPicture: LABELS, playersPicture: BLANK });
    await oldCopy();
    openMap();
    await waitFor(async () => expect(await copyWords()).toBe('copy of cut the blank picture'), { timeout: 4000 });
    expect(tiedCopy()).not.toBe('asset-old');
    expect((await everyCopy()).filter((words) => words && /labelled|kept/.test(words))).toEqual([]);
  });

  // Purpose: the place page makes a copy again where the database holds one back: from the blank picture too, and with no
  // blank picture the copy is taken off, never made from another.
  it.each([
    ['the blank picture', { gmPicture: LABELS, playersPicture: BLANK }, 'copy of cut the blank picture'],
    ['none', { gmPicture: LABELS }, null],
  ])('makes a held copy again from %s', async (_, vtt, wanted) => {
    written(vtt);
    await oldCopy('gm');
    const [asOf, dungeon] = [await loadTakeBacks(db(), campaign), await loadBigMapLevels(db(), campaign, place)];
    if (!dungeon || dungeon === 'none') throw new Error('no dungeon');
    render(<HeldPictures db={db()} user={gm()} campaignId={campaign} dungeon={dungeon} asOf={asOf} readAt={performance.now()} onReadAgain={() => undefined} />);
    await waitFor(() => expect(tiedCopy()).not.toBe('asset-old'), { timeout: 4000 });
    expect(await copyWords()).toBe(wanted);
  });

  // Purpose: a level with a labelled picture and no blank one, one drawn by the app, and one whose blank picture isn't in
  // the pack's files give players no picture: the maker never takes the kept one in its place. A failed read is tried again.
  it('never makes a copy from another picture where the blank one is not there', async () => {
    const make = async () => {
      const dungeon = await loadBigMapLevels(db(), campaign, place);
      if (!dungeon || dungeon === 'none') throw new Error('no dungeon');
      const level = dungeon.levels[0]!;
      return makeCopyOnDevice(level.grid as LevelGridRow, [[7, 1]], campaign, db(), new Set(), null, level.pictures.players);
    };
    written({ gmPicture: LABELS });
    expect(await make()).toBe('none');
    written({ draw: true });
    expect(await make()).toBe('none');
    written({ gmPicture: LABELS, playersPicture: BLANK });
    world.files.delete('pack-files/pack-gull/gt-blank');
    expect(await make()).toBe('none');
    const from = world.db.storage.from.bind(world.db.storage);
    const spy = vi.spyOn(world.db.storage, 'from').mockImplementation(((bucket: string) => (bucket === 'pack-files' ? { list: async () => ({ data: null, error: { message: 'offline' } }) } : from(bucket as never))) as never);
    expect(await make()).toBeNull();
    spy.mockRestore();
    // A level whose pack names no picture is as before: the kept one, its map file's.
    written({});
    expect(await ((await make()) as Blob).text()).toBe('copy of the kept picture');
  });

  // Purpose: with no blank picture the copy players had is taken off at once, the GM's map says that they have none, and an
  // Undo that puts the old one back is taken off again by the open map.
  it('takes a labelled copy off when there is no blank picture, and again after an Undo', async () => {
    written({ gmPicture: LABELS });
    await oldCopy();
    const view = openMap();
    await waitFor(() => expect(tiedCopy()).toBeNull(), { timeout: 4000 });
    expect(await screen.findByText(BIG_MAP_WORDS.noPlayersPicture)).toBeTruthy();
    expect(screen.queryByText(/didn’t send/)).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'map.setView')).toHaveLength(1);
    // As an Undo leaves it. The map reads again after the GM taps an eye.
    act(() => void Object.assign(world.tables.level_grid_views[0]!, { asset_id: 'asset-old' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Gate hall shown to the players' }));
    await waitFor(() => expect(tiedCopy()).toBeNull(), { timeout: 4000 });
    view.unmount();
  });
});

describe("the GM's own map of a level (sfm-2)", () => {
  const rooms = () => document.querySelectorAll('.gm-map__room').length;
  async function drawn(src: RegExp) {
    await waitFor(() => expect(mapPicture()).toMatch(src));
    const img = document.querySelector('.big-map__img') as HTMLImageElement;
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 800 });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 480 });
    act(() => void fireEvent.load(img));
  }

  // Purpose: the labelled picture has the rooms' names, so no circled number stands over it; the key keeps them.
  it('shows the labelled picture with no circled numbers, and the key beside it', async () => {
    written({ gmPicture: LABELS, playersPicture: BLANK });
    openMap();
    await drawn(/^blob:/);
    await waitFor(() => expect(document.querySelector('.gm-map__marks')).toBeTruthy());
    expect(rooms()).toBe(0);
    expect(screen.getByRole('region', { name: 'Key' }).textContent).toContain('Gate hall');
    expect(screen.queryByText(BIG_MAP_WORDS.noPlayersPicture)).toBeNull();
  });

  // Purpose: where the pack's files don't hold the labelled picture, the kept one stands in, with its numbers.
  it('falls back to the kept picture, with its numbers, where the labelled one is missing', async () => {
    written({ gmPicture: LABELS });
    world.files.delete('pack-files/pack-gull/gt-labels');
    openMap();
    await drawn(/asset-kept/);
    await waitFor(() => expect(rooms()).toBe(1));
  });

  // Purpose (hard rule 5): the Players' view is what players have, so it says that there is no picture, and never darkens
  // the GM's own in its place.
  it('says in the Players’ view that players have no picture', async () => {
    written({ gmPicture: LABELS });
    openMap();
    await drawn(/^blob:/);
    await userEvent.click(screen.getByRole('switch', { name: 'Players’ view' }));
    await waitFor(() => expect(mapPicture()).toBeNull());
    expect(document.querySelector('.gm-map__empty')?.textContent).toBe(BIG_MAP_WORDS.noPlayersPicture);
  });
});

describe("a place's own map (SB5, reading 5)", () => {
  const open = (entryId = 'gt-ground', id = 'p-ground') =>
    render(
      <ToastHost>
        <PlaceMapPart
          db={db()}
          user={gm()}
          campaignId={campaign}
          place={{ id, name: 'Ground floor', version: 1, pack: { packId: 'pack-gull', entryId, type: 'floor', parentId: 'gt', key: '' } }}
          upTrail={(e) => (e === 'gt-1' ? ['gt-1', 'gt-ground', 'gt'] : [e, 'gt'])}
          keyOf={() => [{ number: '1', name: 'Gate hall' }]}
        />
      </ToastHost>,
    );
  const tap = async (name: RegExp) => userEvent.click(await screen.findByRole('button', { name }));
  const eye = () => screen.queryByRole('switch', { name: MAP_EYE_LABEL });
  const named = (id: string, places: string[]) => Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === id)!.data as object, { locationIds: places });
  /** The pop-up, once the eye's own read has come. */
  const settled = async () => {
    await screen.findByRole('dialog');
    await act(async () => void (await new Promise((done) => setTimeout(done, 50))));
  };

  // Purpose: the tile and its pop-up show the labelled picture, with the key; the kept picture under it has no eye, because
  // the pack says that players get another.
  it('shows the labelled picture in the tile, with the key and no eye', async () => {
    written({ gmPicture: LABELS, playersPicture: BLANK });
    open();
    await tap(/^The ground floor with the names of its rooms/);
    await settled();
    expect(screen.getByRole('region', { name: 'Key' }).textContent).toContain('Gate hall');
    expect([...document.querySelectorAll('img')].map((img) => img.getAttribute('src')).every((src) => src?.startsWith('blob:'))).toBe(true);
    expect(eye()).toBeNull();
  });

  // Purpose: a room with no map of its own shows its level's; and a level with no map of the campaign at all still has one.
  it('shows it for a room on the level, and where the campaign holds no map', async () => {
    written({ file: undefined, columns: 10, rows: 6, gmPicture: LABELS });
    world.tables.level_grids.length = 0;
    Object.assign(world.tables.places[0]!, { map_asset_id: null });
    world.tables.places.push({ id: 'p-1', campaign_id: campaign, name: 'Gate hall', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-1', map_asset_id: null, version: 1, undone: false });
    open('gt-1', 'p-1');
    expect(await screen.findByRole('button', { name: /^The ground floor with the names of its rooms/ })).toBeTruthy();
  });

  // Purpose: a copy of a map that is a level's labelled picture, by its id or by its file, has no eye, also where the pack
  // names another map for the place now. A copy of the blank one has it; a copy that doesn't keep which map it is has none,
  // because it may be the map file's picture, whatever map the pack names.
  it.each([
    ['the labelled picture', 'gt-labels', {}, { file: undefined }, 'gt-labels', false],
    ['another map with the labelled one’s file', 'gt-blank', { file: '.\\Maps\\Labels.PNG' }, { file: undefined }, 'gt-blank', false],
    ['the labelled picture, where the pack names the blank one now', 'gt-blank', {}, { playersPicture: BLANK }, 'gt-labels', false],
    ['the blank picture', 'gt-blank', {}, { file: undefined, playersPicture: BLANK }, 'gt-blank', true],
    ['the blank picture, beside a map file', 'gt-blank', {}, { playersPicture: BLANK }, 'gt-blank', true],
    ['a copy that keeps no map', 'gt-blank', {}, { file: undefined, playersPicture: BLANK }, null, false],
    ['a map that is no picture of the level', 'gt-blank', {}, {}, 'gt-blank', false],
  ])('%s: whether the eye is there', async (_, id, more, vtt, copyOf, wanted) => {
    written({ gmPicture: LABELS, ...vtt });
    Object.assign(world.tables.assets[0]!, { map_entry_id: copyOf && `entry-${copyOf}` });
    named(id, ['gt-ground']);
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === id)!.data as object, more);
    open();
    await tap(/^The ground floor/);
    await settled();
    expect(!!eye()).toBe(wanted);
  });

  // Purpose (hard rule 5): the dungeon's own map is named for the level too, and the copy tied there may be the level's map
  // file's all the same: no eye. The eye goes by where the copy is tied, so on the dungeon's page that copy has none either,
  // and one tied to the dungeon has its eye on both.
  it.each([
    ['the level', 'p-ground', false],
    ['the dungeon', 'p-gt', true],
  ])('a dungeon’s map, its copy tied to %s: whether the eye is there', async (_, tiedTo, wanted) => {
    written({ gmPicture: LABELS });
    named('gt-blank', ['gt']);
    world.tables.places.push({ id: 'p-gt', campaign_id: campaign, name: 'The Gull Tower', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt', map_asset_id: null, version: 1, undone: false });
    for (const p of world.tables.places) Object.assign(p, { map_asset_id: p.id === tiedTo ? 'asset-kept' : null });
    for (const [entryId, id] of [['gt-ground', 'p-ground'], ['gt', 'p-gt']] as const) {
      const view = open(entryId, id);
      await tap(/^The ground floor/);
      await settled();
      expect(!!eye(), entryId).toBe(wanted);
      view.unmount();
    }
  });

  // Purpose: the copy that the page makes of the pack's blank picture says which map it is, so its eye is there at once.
  it('gives the blank picture that the page ties by itself its eye', async () => {
    written({ gmPicture: LABELS, playersPicture: BLANK });
    named('gt-blank', ['gt-ground']);
    Object.assign(world.tables.places[0]!, { map_asset_id: null });
    open();
    await waitFor(() => expect(world.tables.places[0]!.map_asset_id).toBeTruthy());
    expect(world.tables.assets.find((a) => a.id === world.tables.places[0]!.map_asset_id)?.map_entry_id).toBe('entry-gt-blank');
    await tap(/^The ground floor/);
    await waitFor(() => expect(eye()?.getAttribute('aria-checked')).toBe('false'));
  });

  // Purpose: a room's own map is the room's, whatever its level's pictures are, once the copy says that it is that map.
  it.each([
    ['keeps the eye of a room’s own map on a level with labels', 'entry-gt-blank', 'false'],
    ['gives no eye there to a copy that doesn’t say which map it is', null, undefined],
    ['gives no eye there to the copy of another map', 'entry-gt-other', undefined],
  ])('%s', async (_, map_entry_id, checked) => {
    written({ gmPicture: LABELS });
    entry('map', 'gt-other', 'The moor', { file: 'maps/moor.png', alt: 'The moor', locationIds: [] });
    named('gt-blank', ['gt-1']);
    world.tables.places.push({ id: 'p-1', campaign_id: campaign, name: 'Gate hall', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-1', map_asset_id: 'asset-room', version: 1, undone: false });
    world.tables.assets.push({ id: 'asset-room', campaign_id: campaign, kind: 'map', name: 'Gate hall', visibility: 'gm', map_entry_id });
    await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-room`, new Blob(['the room']));
    open('gt-1', 'p-1');
    await tap(/^The ground floor/);
    await settled();
    expect(eye()?.getAttribute('aria-checked')).toBe(checked);
  });

  // Purpose: a labelled copy players were shown before keeps its eye, so the GM can take it back; then the eye goes.
  it('keeps the eye of a labelled map players see, until the GM hides it', async () => {
    written({ gmPicture: LABELS });
    Object.assign(world.tables.assets[0]!, { visibility: 'all' });
    open();
    await tap(/^The ground floor/);
    await waitFor(() => expect(eye()?.getAttribute('aria-checked')).toBe('true'));
    await userEvent.click(eye()!);
    await waitFor(() => expect(world.tables.assets[0]!.visibility).toBe('gm'));
    await waitFor(() => expect(eye()).toBeNull());
  });

  // Purpose: an old pack reads as before: the campaign's own copy in the tile, with its eye.
  it('leaves a level whose pack names no picture as it was', async () => {
    written({});
    open();
    await tap(/show the map whole/);
    await waitFor(() => expect(eye()?.getAttribute('aria-checked')).toBe('false'));
    expect(document.querySelector('img')?.getAttribute('src')).toMatch(/asset-kept/);
  });
});
