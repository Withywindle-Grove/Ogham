// @vitest-environment jsdom
// Adding a level's map file (dungeon-maps DM1, DM3, user stories 1-7; frame 82-7, approved 2026-12-10; DM-D #956), on
// the GM's place page. Every map, place and file here is invented ("The Gull Tower", gull-ground.uvtt). In plain words:
//   * a level whose pack names a VTT file, and which keeps no grid yet, shows "This level's map file" and "Add the map
//     file…"; a level that keeps a grid, or a place with no file, shows no such tile;
//   * where the pack gives no size for a square, the GM types it before the map is kept, and changes it on the tile;
//   * a picked file is read and its pop-up says what it holds before anything is saved; "Use this map" keeps the
//     picture as the level's hidden map and its grid beside it (place.addGrid), with one Undo taking both back;
//   * a picture with no grid says so and "Use it as a picture" keeps it as today's map, no grid;
//   * a file that can't be read says why in plain words, and nothing is saved;
//   * a level whose map players already see: the map is hidden from them first, in the same tap, and the one Undo
//     shows it to them again (the driver's ruling on DM-C's ⚑, after the fog rule);
//   * on a level that the app draws, a file that is blurry or doesn't fit is left out, and nothing changes (#1866).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { FILE_BLURRY, FILE_NO_FIT } from '../modules/expedition/levelFile.ts';
import { levelFileShows, loadLevelFile } from '../modules/expedition/levelFileRead.ts';
import { NOT_A_MAP_FILE } from '../modules/expedition/vttReader.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
/** The invented ground floor of The Gull Tower: 24 by 16 squares, one wall, two doors. */
const gullGround = {
  format: 0.3,
  resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 24, y: 16 }, pixels_per_grid: 100 },
  line_of_sight: [[{ x: 0, y: 0 }, { x: 3, y: 0 }]],
  portals: [
    { position: { x: 4, y: 5.5 }, bounds: [{ x: 4, y: 5 }, { x: 4, y: 6 }], closed: true },
    { position: { x: 9.5, y: 8 }, bounds: [{ x: 9, y: 8 }, { x: 10, y: 8 }], closed: false },
  ],
  image: PNG,
};
const place = { id: 'p-ground', name: 'Ground floor', version: 1, pack: { packId: 'pack-gull', entryId: 'gt-ground', type: 'floor', parentId: 'gt', key: '' } };
const uvtt = (file: unknown = gullGround) => new File([JSON.stringify(file)], 'gull-ground.uvtt', { type: '' });

describe("adding a level's map file (82-7)", () => {
  let world: FakeWorld;
  let gm: CurrentUser;
  let campaign: string;

  beforeEach(() => {
    world = createFakeDb();
    const gmId = world.addPerson('wenna@gull.example', 'Wenna');
    campaign = world.addCampaign('The Gull Coast', gmId);
    world.tables.places.push({ id: place.id, campaign_id: campaign, name: place.name, description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: null, version: 1, undone: false });
    world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' });
    world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
    const entry = (kind: string, id: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name: id, removed: false, data: { id, ...data } });
    entry('location', 'gt', { name: 'The Gull Tower' });
    entry('location', 'gt-ground', { name: 'Ground floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }] } });
    entry('location', 'gt-2', { name: 'Guard room', parentId: 'gt-ground', key: '2' });
    entry('location', 'gt-closet', { name: 'Closet', parentId: 'gt-ground', key: '3' });
    entry('route', 'gt-closet-door', { from: 'gt-2', to: 'gt-closet', type: 'secret', hidden: true, door: { x: 4, y: 5.5 } });
    world.signInAs(gmId);
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1, height: 1, close: () => undefined })));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const show = () =>
    render(
      <ToastHost>
        <PlaceMapPart db={world.db} user={gm} campaignId={campaign} place={place} />
      </ToastHost>,
    );
  const picker = () => screen.getByLabelText("Choose the level's map file: gull-ground.uvtt");

  // Purpose: the tile offers "Add the map file" and names the pack's file behind its ⓘ (82-7, redrawn 17 Dec).
  it('shows the tile with the pack’s file named behind ⓘ', async () => {
    const user = userEvent.setup();
    show();
    expect(await screen.findByText('This level’s map file')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add the map file' })).toBeTruthy();
    expect(screen.queryByText(/The pack names gull-ground\.uvtt/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About this level’s map file' }));
    expect(await screen.findByText('The pack names gull-ground.uvtt. Add it once from this device; it stays with the campaign.')).toBeTruthy();
  });

  // Purpose: the pop-up says what the file holds in 82-7's lines before anything is saved; "Use this map" keeps the
  // hidden copy, its tie and its grid; the toast's one Undo takes the grid and the tie back.
  it('says what the file holds, keeps the map and its grid on Use this map, and Undo takes both back', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText('This level’s map file');
    await user.upload(picker(), uvtt());
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('gull-ground.uvtt')).toBeTruthy();
    expect(within(dialog).getByText('What the file holds')).toBeTruthy();
    const lines = within(dialog).getAllByRole('listitem').map((li) => li.textContent);
    expect(lines).toEqual(['A grid of 24 by 16 squares, 5 ft each', 'Walls that block sight: 1', 'Doors: 2, of them 1 secret (the pack’s list)', 'A picture, 1 by 1']);
    // The note stands behind ⓘ (82-7, redrawn 17 Dec).
    expect(within(dialog).queryByText(/The pack’s room numbers sit on the map’s squares\./)).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'About what happens next' }));
    expect(await screen.findByText(/The pack’s room numbers sit on the map’s squares\./)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText(/The pack’s room numbers sit on the map’s squares\./)).toBeNull());
    // The pack gives the size: no question (#2429).
    expect(within(dialog).queryByText('Feet in one square')).toBeNull();
    expect(world.tables.assets.some((a) => a.kind === 'map')).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Use this map' }));
    await screen.findByText('Map added (hidden): Ground floor');
    const copy = world.tables.assets.find((a) => a.kind === 'map')!;
    // It is the file's picture, no map of the pack (hard rule 5: the eye of a level's map goes by this).
    expect(copy).toMatchObject({ visibility: 'gm', map_entry_id: null });
    expect(world.tables.places[0]?.map_asset_id).toBe(copy.id);
    const grid = world.tables.level_grids[0]!;
    expect(grid).toMatchObject({ place_id: place.id, asset_id: copy.id, width: 24, height: 16, feet: 5, pixels: 100, undone: false });
    expect(grid.walls).toHaveLength(3);
    expect((grid.doors as { secret?: boolean }[]).map((d) => d.secret === true)).toEqual([true, false]);
    expect(world.tables.events.some((e) => e.type === 'place.addGrid')).toBe(true);
    // The level keeps a grid: the tile goes.
    await waitFor(() => expect(screen.queryByText('This level’s map file')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.level_grids[0]?.undone).toBe(true));
    await waitFor(() => expect(world.tables.places[0]?.map_asset_id).toBeNull());
  });

  // Purpose: a picture with no grid says so (82-7's second pop-up) and "Use it as a picture" keeps it as today's map,
  // with no grid. #1133 C-58 (Francis, 2026-12-19): the "picture only" line is off the pop-up's face, behind an ⓘ that
  // opens it.
  it('keeps a picture with no grid as today’s map; its line opens from an ⓘ', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText('This level’s map file');
    await user.upload(picker(), new File(['a cellar'], 'gull-cellar.png', { type: 'image/png' }));
    const dialog = await screen.findByRole('dialog');
    const line = 'It is a picture only. It shows as today’s map, with no squares, walls or marker.';
    expect(within(dialog).getByText('gull-cellar.png')).toBeTruthy();
    expect(within(dialog).getByText('This file has no grid')).toBeTruthy();
    expect(within(dialog).queryByText(line)).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: line }));
    const info = await screen.findByRole('dialog', { name: 'Use it as a picture' });
    expect(within(info).getByText(line)).toBeTruthy();
    await user.click(within(info).getByRole('button', { name: 'Close' }));
    await user.click(within(dialog).getByRole('button', { name: 'Use it as a picture' }));
    await screen.findByText('Map added (hidden): Ground floor');
    expect(world.tables.places[0]?.map_asset_id).toBeTruthy();
    expect(world.tables.level_grids).toHaveLength(0);
  });

  // Purpose (user story 7): a file that can't be read says why in plain words, and nothing is saved.
  it('says why a broken file can’t be used, and saves nothing', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText('This level’s map file');
    await user.upload(picker(), new File(['not a map'], 'gull-ground.uvtt', { type: '' }));
    await screen.findByText(NOT_A_MAP_FILE);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.assets).toHaveLength(0);
    expect(world.tables.level_grids).toHaveLength(0);
  });

  // Purpose (the driver's ruling on DM-C's ⚑): a level whose map players see has that map hidden from them first, in
  // the same tap; the new map keeps its grid; the one Undo ties the old map back and shows it to them again.
  it('hides a map players see first, and the one Undo shows it again', async () => {
    world.tables.assets.push({ id: 'asset-old', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'all' });
    world.tables.places[0]!.map_asset_id = 'asset-old';
    const user = userEvent.setup();
    show();
    await screen.findByText('This level’s map file');
    await user.upload(picker(), uvtt());
    await user.click(await screen.findByRole('button', { name: 'Use this map' }));
    await screen.findByText('Map added (hidden): Ground floor');
    expect(world.tables.assets.find((a) => a.id === 'asset-old')?.visibility).toBe('gm');
    expect(world.tables.level_grids).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.assets.find((a) => a.id === 'asset-old')?.visibility).toBe('all'));
    expect(world.tables.places[0]?.map_asset_id).toBe('asset-old');
    expect(world.tables.level_grids[0]?.undone).toBe(true);
  });

  // Purpose: a level that keeps a grid already, its size the pack's, shows no tile.
  it('shows no tile on a level with a grid whose size the pack gives', async () => {
    world.tables.assets.push({ id: 'asset-kept', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
    world.tables.places[0]!.map_asset_id = 'asset-kept';
    world.tables.level_grids.push({ id: 'grid-kept', campaign_id: campaign, place_id: place.id, asset_id: 'asset-kept', width: 24, height: 16, feet: 5, pixels: 100, walls: [], doors: [], replaced: false, undone: false, version: 1 });
    show();
    // The card stands (its picture's file isn't in this stand-in, so it says so), and the level's read has come.
    await screen.findByText('The map’s picture couldn’t load.');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('This level’s map file')).toBeNull();
  });

  describe('a pack that gives no size for a square (tsr-34, #2429)', () => {
    const box = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Feet in one square' });
    const keepsMap = (feet = 5) => {
      world.tables.assets.push({ id: 'asset-kept', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
      world.tables.places[0]!.map_asset_id = 'asset-kept';
      world.tables.level_grids.push({ id: 'grid-kept', campaign_id: campaign, place_id: place.id, asset_id: 'asset-kept', width: 24, height: 16, feet, pixels: 100, walls: [], doors: [], replaced: false, undone: false, version: 1 });
    };
    beforeEach(() => {
      const level = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-ground')!;
      (level.data as Record<string, unknown>).vtt = { file: 'maps/gull-ground.uvtt' };
    });

    // Purpose: the map waits for the number: an empty box, then 0, says why and adds nothing; 10 is kept as the grid's
    // feet. The old line that counts a square as 5 ft is gone.
    it('asks for the feet, says why without a number, and keeps the number typed', async () => {
      const user = userEvent.setup();
      show();
      await screen.findByText('This level’s map file');
      await user.upload(picker(), uvtt());
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['A grid of 24 by 16 squares', 'Walls that block sight: 1', 'Doors: 2, of them 1 secret (the pack’s list)', 'A picture, 1 by 1']);
      const typed = await box();
      expect(typed.value).toBe('');
      const useMap = within(dialog).getByRole('button', { name: 'Use this map' });
      await user.click(useMap);
      expect(await screen.findByText('Type the feet in one square first.')).toBeTruthy();
      await user.keyboard('{Escape}');
      await user.type(typed, '0');
      await user.click(useMap);
      expect(await screen.findByText('Type a whole number from 1 to 1000.')).toBeTruthy();
      await user.keyboard('{Escape}');
      expect(world.tables.assets).toHaveLength(0);
      expect(world.tables.level_grids).toHaveLength(0);
      await user.clear(typed);
      await user.type(typed, '10');
      await user.click(useMap);
      await screen.findByText('Map added (hidden): Ground floor');
      expect(world.tables.level_grids).toMatchObject([{ feet: 10 }]);
      // The size can be changed later, on the level's page.
      await waitFor(async () => expect((await box()).value).toBe('10'));
    });

    // Purpose: a map from before shows its 5 ft on the level's page; three quick taps are one change of the same grid and one log line.
    it('shows the size of a map from before, and saves some taps as one change', async () => {
      keepsMap();
      const user = userEvent.setup();
      show();
      expect((await box()).value).toBe('5');
      for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole('button', { name: 'Raise Feet in one square' }));
      await waitFor(() => expect(world.tables.level_grids).toMatchObject([{ id: 'grid-kept', feet: 8, replaced: false }]), { timeout: 3000 });
      expect(world.tables.events.filter((e) => e.type === 'place.setGridFeet')).toHaveLength(1);
      expect((await box()).value).toBe('8');
    });

    // Purpose: a number that is no size is never saved: leaving the box says why, and the size it has comes back.
    it('puts the size back when what is typed is no size', async () => {
      keepsMap();
      const user = userEvent.setup();
      show();
      await user.clear(await box());
      await user.type(await box(), '0');
      await user.tab({ shift: true });
      await user.tab({ shift: true });
      expect(await screen.findByText('It stays 5 ft.')).toBeTruthy();
      expect((await box()).value).toBe('5');
      expect(world.tables.level_grids).toMatchObject([{ feet: 5 }]);
    });

    // Purpose: a size typed just before the GM leaves the page is saved.
    it('saves what was typed when the page is left', async () => {
      keepsMap();
      const user = userEvent.setup();
      const page = show();
      await user.clear(await box());
      await user.type(await box(), '20');
      page.unmount();
      await waitFor(() => expect(world.tables.level_grids).toMatchObject([{ feet: 20 }]));
    });
  });

  describe('a level that the app draws (crosshatch-maps CM6, #1866; 146-1, 146-2)', () => {
    const SQUARES = { file: 'maps/gull-ground.uvtt', squareFeet: 5, columns: 24, rows: 16, rooms: [{ key: '2', squares: [[0, 4, 4, 8]] }, { key: '3', squares: [[4, 4, 8, 8]] }], doors: [{ x: 4, y: 5.5 }] };
    const sized = (pixels: number, size = { x: 24, y: 16 }, origin = { x: 0, y: 0 }) => ({ ...gullGround, resolution: { map_origin: origin, map_size: size, pixels_per_grid: pixels } });
    const writes = (vtt: Record<string, unknown>) => void ((world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-ground')!.data as Record<string, unknown>).vtt = vtt);
    beforeEach(() => {
      writes({ ...SQUARES });
      world.tables.level_grids.push({ id: 'grid-drawn', campaign_id: campaign, place_id: place.id, asset_id: null, width: 24, height: 16, feet: 5, pixels: null, walls: [], doors: [], replaced: false, undone: false, version: 1 });
      world.tables.grid_moves.push({ id: 'move-1', campaign_id: campaign, group_number: 1, grid_id: 'grid-drawn', kind: 'place', path: [[1, 5]], at_col: 1, at_row: 5, feet: 0, clock_seconds: 0, explored: [[1, 5]], undone: false, version: 1, created_at: '2027-01-02T10:00:00.000Z' });
    });
    /** All that the campaign keeps of the level: its map, its squares, what is explored, and the log. */
    const keeps = () => JSON.stringify([world.tables.places, world.tables.assets, world.tables.level_grids, world.tables.grid_moves, world.tables.events, [...world.files.keys()]]);

    // Purpose: a file that would be a worse map than the app's drawing is left out: the pop-up says why over what the file
    // holds and offers another file alone, and the drawn level, with what the party explored, stays as it was.
    it.each([
      ['a blurry picture', sized(29), FILE_BLURRY],
      ['a grid of another size', sized(100, { x: 20, y: 16 }), FILE_NO_FIT],
      ['a grid away from the picture’s corner', sized(100, { x: 24, y: 16 }, { x: 1, y: 0 }), FILE_NO_FIT],
    ])('leaves out %s, and changes nothing', async (_, file, why) => {
      const user = userEvent.setup();
      const before = keeps();
      show();
      await screen.findByText('This level’s map file');
      await user.upload(picker(), uvtt(file));
      const dialog = await screen.findByRole('dialog', { name: 'gull-ground.uvtt: What the file holds' });
      expect(within(dialog).getByText(why)).toBeTruthy();
      expect(within(dialog).getAllByRole('listitem')).toHaveLength(4);
      expect(within(dialog).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Pick another file']);
      await user.click(within(dialog).getByRole('button', { name: 'Pick another file' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.getByText('This level’s map file')).toBeTruthy();
      expect(keeps()).toBe(before);
    });

    // Purpose: 30 points a square is enough, and such a file takes the drawing's place as before.
    it('takes a sharp file that fits', async () => {
      const user = userEvent.setup();
      show();
      await screen.findByText('This level’s map file');
      await user.upload(picker(), uvtt(sized(30)));
      await user.click(await screen.findByRole('button', { name: 'Use this map' }));
      await screen.findByText('Map added (hidden): Ground floor');
      expect(world.tables.level_grids.find((g) => !g.replaced && !g.undone)).toMatchObject({ width: 24, height: 16, pixels: 30 });
    });

    // Purpose: with squares that are not complete the app has no better map, so the same blurry file is taken as before.
    it('takes a blurry file on a level that the app can’t draw', async () => {
      writes({ ...SQUARES, doors: undefined });
      world.tables.level_grids.length = 0;
      world.tables.grid_moves.length = 0;
      const user = userEvent.setup();
      show();
      await screen.findByText('This level’s map file');
      await user.upload(picker(), uvtt(sized(29)));
      expect(await screen.findByRole('button', { name: 'Use this map' })).toBeTruthy();
      expect(screen.queryByText(FILE_BLURRY)).toBeNull();
    });

    // Purpose: a pack that asks for the drawing (`draw: true`) asks the GM for no file, unless its squares are not complete.
    it('asks for no file where the pack asks for the drawing', async () => {
      writes({ ...SQUARES, draw: true });
      const drawn = await loadLevelFile(world.db, place);
      expect(drawn && drawn !== 'none' && levelFileShows(drawn)).toBe(false);
      // Before the first visit the level keeps no grid yet.
      world.tables.level_grids.length = 0;
      expect(await loadLevelFile(world.db, place)).toBe('none');
      writes({ ...SQUARES, draw: true, doors: undefined });
      const undrawn = await loadLevelFile(world.db, place);
      expect(undrawn).toMatchObject({ file: 'gull-ground.uvtt', drawnSize: null });
      expect(undrawn && undrawn !== 'none' && levelFileShows(undrawn)).toBe(true);
    });

    // Purpose: where the pack has a picture for the GM's map the app draws nothing for the GM, so no file is judged.
    it('judges no file on a level whose GM’s map is a picture of the pack', async () => {
      expect(await loadLevelFile(world.db, place)).toMatchObject({ drawnSize: { columns: 24, rows: 16 } });
      writes({ ...SQUARES, gmPicture: { image: 'gt-labels', grid: [0, 0, 100, 100] } });
      expect(await loadLevelFile(world.db, place)).toMatchObject({ drawnSize: null });
    });
  });

  // Purpose: a level that names no map file (the app is to draw it; crosshatch-maps CM1) has no file to add; the same
  // level with a file has.
  it('finds no map file on a level that names none', async () => {
    const level = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-ground')!;
    const squares = { squareFeet: 5, columns: 24, rows: 16, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }] };
    (level.data as Record<string, unknown>).vtt = { ...squares, file: 'maps/gull-ground.uvtt' };
    expect(await loadLevelFile(world.db, place)).toMatchObject({ file: 'gull-ground.uvtt' });
    (level.data as Record<string, unknown>).vtt = squares;
    expect(await loadLevelFile(world.db, place)).toBe('none');
  });
});
