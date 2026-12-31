// @vitest-environment jsdom
// The eye of a line that describes a hidden way (BT7, #2437), on the GM's place card and the stand-in database. Invented
// places and words only (hard rule 2). In plain words:
//   * one tap shows the line and then its way; a second hides both; the trap's pop-up has the same eye;
//   * a way with a line at each end stays while a group reads either, and goes with the last;
//   * the way fails: the line stays shown, the pop-up says so, and the next tap tries the way alone, once;
//   * a refused line sends no way; a line with no way asks for nothing more; a table's row, a way that is not in play and
//     a place read ahead show no way (its arrival does: src/testing/scenarios/rowsAhead.scenario.ts);
//   * a way with a door on a drawn level goes with what the party has in sight.
// That no player's read tells of a way before its eye: src/testing/scenarios/lineWays.scenario.ts.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { loadCampaignEntries } from '../modules/library/campaignPacks.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { WAY_LEFT } from './bookRowEyes.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { settleLineWays } from './lineWays.ts';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const PACK = 'pack-reed';
let world: FakeWorld;
let gmId: string;
let campaign: string;
let trip: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${id}`, pack_id: PACK, kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });

const SHED = {
  id: 'eel-shed',
  name: 'The Eel Shed',
  type: 'location',
  hazards: [{ name: 'Loose planks', row: 'planks', kind: 'room' }],
  gm: {
    text: {
      blocks: [
        { id: 'keeper', p: 'The keeper counts eels.' },
        { id: 'gap', p: 'Cold air comes from a gap.' },
        { id: 'planks', lead: 'Loose planks', text: 'Steps go down below them.' },
        { id: 'drift', table: { title: 'What drifts by', die: 'd2', columns: ['', 'Find'], rows: [['1', 'Rope'], ['2', 'A drowned bell']] } },
        { id: 'far', p: 'A path leads to [[place:eel-cellar|the cellar]].' },
      ],
    },
  },
};
const CELLAR = { id: 'eel-cellar', name: 'The Eel Cellar', key: '5', type: 'location', gm: { text: { blocks: [{ id: 'steps', p: 'Wet steps go up.' }] } } };
const GAP_WAY = { from: 'eel-shed', to: 'eel-cellar', type: 'secret', hidden: true, rows: { from: 'gap', to: 'steps' } };

/** The party at the shed; `routes`: the pack's ways, by id; `more`: other entries. */
async function atShed(routes: Record<string, Record<string, unknown>> = { 'gap-way': GAP_WAY }, more: () => void = () => undefined) {
  entry('location', SHED.id, SHED.name, SHED);
  entry('location', CELLAR.id, CELLAR.name, CELLAR);
  for (const [id, data] of Object.entries(routes)) entry('route', id, id, data);
  more();
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: SHED.id, name: SHED.name, data: SHED } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={trip} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
/** The cellar in the campaign, a line of it shown to a group (or hidden again). */
async function cellarLine(shown: boolean, group: number) {
  const made = await runCommand(registry, world.db, gm(), placeFromPack, { campaignId: campaign, entry: entryByRef(await loadCampaignEntries(world.db, campaign), 'location', CELLAR.id)! });
  if (!made.ok) throw new Error(made.message);
  // The group was there once.
  if (!world.tables.group_places.some((v) => v.place_id === made.value.id)) world.tables.group_places.push({ id: 'visit-cellar', campaign_id: campaign, expedition_id: trip, group_number: group, place_id: made.value.id, shown: true, moved_on: true, undone: false, version: 1, created_at: '2026-10-18T12:00:00Z' } as never);
  expect(await runCommand(registry, world.db, gm(), shown ? showBookRow : hideBookRow, { campaignId: campaign, placeId: made.value.id, group, rowId: 'steps' })).toMatchObject({ ok: true });
}

const eye = (name: string | RegExp) => screen.findByRole('switch', { name: typeof name === 'string' ? `Show players: ${name}` : name });
const gap = () => eye('Cold air comes from a gap.');
const isOpen = (el: HTMLElement) => el.getAttribute('aria-checked') === 'true';
const linesShown = () => world.tables.place_row_shows.filter((s) => s.shown === true && !s.undone).map((s) => s.row_id);
const waysShown = () => world.tables.way_reveals.filter((r) => r.shown === true && !r.undone).map((r) => r.route_entry_id);
const both = (lines: string[], ways: string[]) => waitFor(() => expect([linesShown(), waysShown()]).toEqual([lines, ways]));
/** Every tap's work is done: nothing is sent for a while. */
const settled = () => new Promise((go) => setTimeout(go, 50));

/** The next `count` tries to show or hide a way are refused; gives back every database command sent. */
function refuseWays(count: number) {
  const rpc = world.db.rpc.bind(world.db);
  const sent: string[] = [];
  let left = count;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
    if (/^(show|hide)_book_row$|^reveal_way$|^(show|hide)_place_row$/.test(name)) sent.push(name);
    if (name === 'reveal_way' && left-- > 0) return Promise.resolve({ data: null, error: { code: '57014', message: 'The connection dropped.' } });
    return rpc(name as never, args);
  }) as never);
  return sent;
}

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
  world.tables.packs.push({ id: PACK, owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] }, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: PACK, pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the eye of a line that describes a hidden way', () => {
  // Purpose: one tap, two effects, and the second tap takes both back; no toast and no pop-up. The log says where the way
  // goes, as Reveal on the map does.
  it('shows the line and its way, and hides both', async () => {
    const user = await atShed();
    await user.click(await gap());
    await both(['gap'], ['gap-way']);
    expect(world.tables.way_reveals[0]!.label).toBe('5. The Eel Cellar');
    await user.click(await gap());
    await both([], []);
    expect(isOpen(await gap())).toBe(false);
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: a line of two ways shows both, and one that is shown already (Reveal on the map) is not asked for again.
  it('shows each way of the line that is not shown yet', async () => {
    const user = await atShed({ 'gap-way': GAP_WAY, 'gap-crack': { ...GAP_WAY, rows: { from: 'gap' } } });
    world.tables.way_reveals.push({ id: 'by-the-map', campaign_id: campaign, pack_id: PACK, route_entry_id: 'gap-way', label: null, shown: true, undone: false, version: 1 } as never);
    const sent = refuseWays(0);
    await user.click(await gap());
    await both(['gap'], ['gap-way', 'gap-crack']);
    expect(sent.filter((name) => name === 'reveal_way')).toHaveLength(1);
  });

  // Purpose: the trap's pop-up has the row's own eye, so a trap that hides a way shows it from there too.
  it('does the same from the trap’s pop-up', async () => {
    const user = await atShed({ 'gap-way': { ...GAP_WAY, rows: { from: 'planks' } } });
    await user.click(await screen.findByRole('link', { name: 'Open the trap: Loose planks' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Room trap: Loose planks' }));
    await user.click(await popUp.findByRole('switch', { name: 'Show players: Loose planks' }));
    await both(['planks'], ['gap-way']);
  });
});

describe('a way with a line at each end', () => {
  // Purpose: a way is shown to the campaign and a line to a group, so the way stays while any group reads a line of it,
  // at its other end or in a split party, and goes with the last line.
  it.each([1, 2])('stays while group %i still reads the line at the other end', async (group) => {
    const user = await atShed();
    await cellarLine(true, group);
    await user.click(await gap());
    await both(['steps', 'gap'], ['gap-way']);
    await user.click(await gap());
    await waitFor(() => expect(linesShown()).toEqual(['steps']));
    await settled();
    expect(waysShown()).toEqual(['gap-way']);
    await cellarLine(false, group);
    // The shed's line again: with the other end's hidden, the way goes.
    await user.click(await gap());
    await both(['gap'], ['gap-way']);
    await user.click(await gap());
    await both([], []);
  });
});

describe('when the way does not follow', () => {
  // Purpose (point 3 of #2437): the line stays shown, the words say that the way is not, and the next tap sends the way
  // alone: it neither hides the line nor shows it a second time.
  it('leaves the line shown, says so, and tries the way again on the next tap', async () => {
    const user = await atShed();
    const sent = refuseWays(1);
    await user.click(await gap());
    expect(await screen.findByText(WAY_LEFT.shown.title)).toBeTruthy();
    expect(screen.getByText(WAY_LEFT.shown.why)).toBeTruthy();
    expect([isOpen(await gap()), linesShown(), waysShown()]).toEqual([true, ['gap'], []]);
    const before = sent.length;
    await user.keyboard('{Escape}');
    await user.click(await gap());
    await both(['gap'], ['gap-way']);
    expect(sent.slice(before)).toEqual(['reveal_way']);
    expect(isOpen(await gap())).toBe(true);
    // The next tap hides again, as ever.
    await user.click(await gap());
    await both([], []);
  });

  // Purpose: a way that always fails must not hold its line open: after the second try the eye turns again.
  it('hides the line on the tap after a second failure', async () => {
    const user = await atShed();
    refuseWays(2);
    await user.click(await gap());
    await screen.findByText(WAY_LEFT.shown.title);
    await user.keyboard('{Escape}');
    await user.click(await gap());
    await settled();
    expect(await screen.findByText(WAY_LEFT.shown.title)).toBeTruthy();
    expect(isOpen(await gap())).toBe(true);
    await user.keyboard('{Escape}');
    await user.click(await gap());
    await both([], []);
    expect(isOpen(await gap())).toBe(false);
  });

  // Purpose (hard rule 5): the line is hidden and the way is not: players still have it, so the GM is told, and the next
  // tap hides it without showing the line again.
  it('says that players still have the way when it could not be hidden', async () => {
    const user = await atShed();
    await user.click(await gap());
    await both(['gap'], ['gap-way']);
    const sent = refuseWays(1);
    await user.click(await gap());
    expect(await screen.findByText(WAY_LEFT.hidden.title)).toBeTruthy();
    expect([isOpen(await gap()), linesShown(), waysShown()]).toEqual([false, [], ['gap-way']]);
    const before = sent.length;
    await user.keyboard('{Escape}');
    await user.click(await gap());
    await both([], []);
    expect(sent.slice(before)).toEqual(['reveal_way']);
  });

  // Purpose: the line comes first: when it is refused, players are told of no way.
  it('sends no way when the line itself is refused', async () => {
    const user = await atShed();
    const line = await gap();
    vi.spyOn(world.db, 'rpc').mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'That row isn’t in the book’s text any more.' } } as never);
    await user.click(line);
    expect(await screen.findByText('That row isn’t in the book’s text any more.')).toBeTruthy();
    await settled();
    expect([linesShown(), waysShown()]).toEqual([[], []]);
  });
});

describe('what stays as before', () => {
  // Purpose: the page asks for no more than it did: a line that no way names sends its own show and reads nothing for a
  // way, in a pack whose ways have no `rows` as in one where another line has a way.
  it.each([
    ['a pack with no `rows`', { ...GAP_WAY, rows: undefined }],
    ['another line’s way', GAP_WAY],
  ])('%s: a line with no way asks for nothing more', async (_what, route) => {
    const user = await atShed({ 'gap-way': route });
    const line = await eye('The keeper counts eels.');
    await settled();
    const tables: string[] = [];
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (tables.push(table), from(table as never))) as never);
    await user.click(line);
    await waitFor(() => expect(linesShown()).toEqual(['keeper']));
    await settled();
    expect(tables.filter((table) => ['way_reveals', 'places', 'library_entries', 'level_grids'].includes(table))).toEqual([]);
    expect(waysShown()).toEqual([]);
  });

  // Purpose: a table shows a row at a time, so none of its rows is the line of a way, even when the pack names the table.
  it('shows no way from a table’s row', async () => {
    const user = await atShed({ 'gap-way': { ...GAP_WAY, rows: { from: 'drift' } } });
    await user.click(await eye(/A drowned bell$/));
    await waitFor(() => expect(linesShown()).toEqual(['drift']));
    await settled();
    expect(waysShown()).toEqual([]);
  });

  // Purpose: Move on offers no way to a part that the campaign has switched off, so the eye tells players of none.
  it('shows no way to a part that is switched off', async () => {
    const user = await atShed({ 'gap-way': { ...GAP_WAY, to: 'porch', rows: { from: 'gap' } } }, () => entry('location', 'porch', 'The Porch', { part: 'chapel' }));
    await user.click(await gap());
    await waitFor(() => expect(linesShown()).toEqual(['gap']));
    await settled();
    expect(waysShown()).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (hard rule 5; #2388): the GM reads the far end ahead of the party and taps the eye of its line: the line waits
  // and no way is shown, so players learn of the way no sooner than of the line.
  it('shows no way from a place read ahead of the party; the line waits', async () => {
    const user = await atShed();
    await user.click(await screen.findByRole('link', { name: 'the cellar' }));
    const ahead = within(await screen.findByRole('region', { name: /^Reading ahead: / }));
    await user.click(await ahead.findByRole('switch', { name: 'Show players: Wet steps go up.' }));
    await settled();
    expect([linesShown(), world.tables.way_reveals]).toEqual([[], []]);
    expect(world.tables.place_rows_ahead.map((r) => [r.row_id, r.waiting])).toEqual([['steps', true]]);
  });

  // Purpose (#2388): read ahead, a shut eye of a line that players read already hides its way too, as at the party's
  // place; the shut eye of a line that only waited leaves a way that Reveal on the map showed.
  it.each([
    ['takes the way along when players read the line already', true, []],
    ['leaves the way when the line only waited', false, ['gap-way']],
  ])('read ahead, a shut eye %s', async (_what, readBefore, ways) => {
    const user = await atShed();
    if (readBefore) await cellarLine(true, 1);
    world.tables.way_reveals.push({ id: 'by-the-map', campaign_id: campaign, pack_id: PACK, route_entry_id: 'gap-way', label: null, shown: true, undone: false, version: 1 } as never);
    await user.click(await screen.findByRole('link', { name: 'the cellar' }));
    const ahead = within(await screen.findByRole('region', { name: /^Reading ahead: / }));
    const steps = () => ahead.findByRole('switch', { name: 'Show players: Wet steps go up.' });
    if (!readBefore) await user.click(await steps());
    await waitFor(async () => expect(isOpen(await steps())).toBe(true));
    await settled();
    await user.click(await steps());
    await both([], ways);
    await settled();
    expect(waysShown()).toEqual(ways);
    expect(isOpen(await steps())).toBe(false);
  });
});

describe('a way with a door on a drawn level', () => {
  // Purpose: as Reveal on the map does, the party that stands beside the door has it in sight at once; a party that does
  // not is sent none.
  it.each([
    ['beside the door', [2, 3], [{ group: 1, grid: 'grid-ground', doors: [0] }]],
    ['with no marker on the map', null, []],
  ])('takes along what the party has in sight, %s', async (_what, at, sights) => {
    const [HALL, CELL] = [Array.from({ length: 20 }, (_, i) => [i % 5, Math.floor(i / 5)]), { line: [[2, 4], [3, 4]], squares: [[2, 3], [2, 4]], closed: true }];
    entry('location', 'gt', 'The Gull Tower', { type: 'area' });
    entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: [{ key: '1', squares: [[0, 0, 5, 4]] }, { key: '3', squares: [[0, 4, 5, 6]] }] } });
    entry('location', 'gt-1', 'Gate hall', { type: 'room', parentId: 'gt-ground', key: '1', gm: { text: { blocks: [{ id: 'draught', p: 'A draught by the south wall.' }] } } });
    entry('location', 'gt-3', 'Cell', { type: 'room', parentId: 'gt-ground', key: '3' });
    entry('route', 'gt-cell-way', 'gt-cell-way', { type: 'secret', hidden: true, from: 'gt-1', to: 'gt-3', door: { x: 2.5, y: 4 }, rows: { from: 'draught' } });
    world.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: PACK, pack_entry_id: 'gt-ground', map_asset_id: 'asset-ground', version: 1, undone: false } as never);
    const walls = [0, 1, 3, 4].map((x) => ({ line: [[x, 4], [x + 1, 4]], squares: [[x, 3], [x, 4]] }));
    world.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: 'asset-ground', width: 5, height: 6, feet: 5, pixels: 100, walls, doors: [CELL], replaced: false, undone: false, version: 1 } as never);
    if (at) world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [at], at_col: at[0], at_row: at[1], feet: 0, clock_seconds: 0, explored: HALL, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' } as never);
    const sent = vi.spyOn(world.db, 'rpc');
    expect(await settleLineWays(world.db, gm(), { campaignId: campaign, packId: PACK, entryId: 'gt-1', rowId: 'draught' }, true)).toBe(true);
    expect(waysShown()).toEqual(['gt-cell-way']);
    expect((sent.mock.calls.find(([name]) => (name as string) === 'reveal_way')![1] as { sights?: unknown }).sights ?? []).toEqual(sights);
  });
});
