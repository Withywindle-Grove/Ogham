// @vitest-environment jsdom
// Depart at an Area (EB2, ticket #799; spec encounter-loop-b, "Depart at an Area" and "The method from the Area";
// page 69, frames 69-1, 69-2 C and D, 69-3, 69-9 A to C, 69-16 A to D, approved 2026-12-07). Invented packs and
// places. What it checks, in plain words:
//   * "Where?" carries Arrive on the heading of an Area that names an arrival place, folded or open, and none on an
//     Area without one; a tap picks the arrival place at once;
//   * a search for the Area's name finds one row, "Arrive at 0. Arrival", counted with the places found;
//   * the place picker that "Somewhere else…" opens carries Arrive and the search row too;
//   * messy data: a 44-letter Area name and an Area of 999 places keep their Arrive;
//   * on the Depart sheet, Arrive puts "0. Arrival" in Where? with its Area under it; the method is filled in from the
//     Area's `mode` with "Set by <the Area>." under it; the line goes once the GM picks another; the method can still
//     be changed and Start starts in the method chosen; an Area with no `mode` fills in Point to point as built.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openDepart } from '../testing/depart.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LocationsPickerBody, PlacePickerBody, type PickedPlace } from './PlacePicker.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const LONG = 'The Drowned Harbour and the Wreck of the Bar';

const place = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-isle',
  packName: 'Saltwick Isle',
  packKind: 'adventure',
  entryId,
  name,
  type,
  parentId,
  key: null,
  hex: null,
  settlement: false,
  terrain: null,
  ...extra,
});

/** Three Areas: the Mill names its arrival place, Fenwick Hole names none, a long-named Area of 999 places names one. */
const PLACES: PackPlace[] = [
  place('isle', 'Saltwick Island', 'region', null),
  place('mill', 'The Sunken Mill', 'area', 'isle', { areaMode: 'dungeon', arrivalId: 'mill-0' }),
  place('mill-0', 'Arrival', 'location', 'mill', { key: '0' }),
  place('mill-3', 'The Miller’s Rooms', 'location', 'mill', { key: '3' }),
  place('mill-5', 'The Mill Race', 'location', 'mill', { key: '5' }),
  place('fen', 'Fenwick Hole', 'area', 'isle'),
  place('ford', 'The Ford', 'location', 'fen'),
  place('long', LONG, 'area', 'isle', { arrivalId: 'long-0' }),
  ...Array.from({ length: 999 }, (_, n) => place(`long-${n}`, n === 0 ? 'Arrival' : `Berth ${n}`, 'location', 'long', { key: String(n) })),
];

function showList(initialOpen?: string[]) {
  const picked: PickedPlace[] = [];
  render(<LocationsPickerBody places={PLACES} recent={[]} picked={null} initialOpen={initialOpen} onPick={(p) => picked.push(p)} />);
  return picked;
}
const pickedWords = (picked: PickedPlace[]) => picked.map((p) => (p.kind === 'pack' ? `${p.place.key}. ${p.place.name}` : p.kind));

describe('Arrive on an Area heading in "Where?" (EB2, 69-3 A)', () => {
  // Purpose: an Area that names an arrival place has Arrive on its heading, open or folded, and a tap picks that place at once.
  it('is on an open and a folded heading, and picks the arrival place', async () => {
    const user = userEvent.setup();
    const picked = showList(['area:pack-isle:mill']);
    const mill = within(screen.getByRole('region', { name: 'The Sunken Mill' }));
    expect(mill.getByRole('button', { name: 'Fold The Sunken Mill' })).toBeTruthy();
    await user.click(mill.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' }));
    const long = within(screen.getByRole('region', { name: LONG }));
    expect(long.getByRole('button', { name: `Show ${LONG}` })).toBeTruthy();
    await user.click(long.getByRole('button', { name: `${LONG}: arrive at 0. Arrival` }));
    expect(pickedWords(picked)).toEqual(['0. Arrival', '0. Arrival']);
    expect(picked.map((p) => (p.kind === 'pack' ? p.place.entryId : ''))).toEqual(['mill-0', 'long-0']);
  });

  // Purpose: an Area that names no arrival place has no Arrive, so the button never leads nowhere.
  it('is not on an Area with no arrival place, folded or open', async () => {
    const user = userEvent.setup();
    showList();
    const fen = within(screen.getByRole('region', { name: 'Fenwick Hole' }));
    expect(fen.queryByRole('button', { name: /arrive/i })).toBeNull();
    await user.click(fen.getByRole('button', { name: 'Show Fenwick Hole' }));
    expect(fen.getByRole('button', { name: 'The Ford' })).toBeTruthy();
    expect(fen.queryByRole('button', { name: /arrive/i })).toBeNull();
  });

  // Purpose: a long Area name keeps its count, Arrive and fold mark on its heading (messy data: 44 letters, 999 places).
  it('keeps the count, Arrive and the fold on a long-named Area of 999 places', () => {
    showList();
    const head = screen.getByRole('region', { name: LONG }).querySelector('.depart-pick__head')!;
    expect(LONG.length).toBe(44);
    expect(head.classList.contains('depart-pick__head--arrive')).toBe(true);
    expect([...head.children].map((c) => c.getAttribute('aria-label') ?? c.textContent)).toEqual([LONG, '999 places', `${LONG}: arrive at 0. Arrival`, `Show ${LONG}`]);
    expect(within(head as HTMLElement).getByRole('button', { name: `${LONG}: arrive at 0. Arrival` }).textContent).toBe('Arrive');
  });
});

describe("a search for an Area's name (EB2, 69-3 B)", () => {
  // Purpose: typing an Area's name finds one row, "Arrive at 0. Arrival", first and counted, which picks the arrival place.
  it('finds the Area as one Arrive row, counted with the places', async () => {
    const user = userEvent.setup();
    const picked = showList();
    await user.type(screen.getByRole('textbox', { name: 'Search places by name or map number' }), 'mill');
    const found = within(screen.getByRole('region', { name: 'Places found' }));
    expect(found.getByText('3 places.')).toBeTruthy();
    const rows = found.getAllByRole('button');
    expect(rows.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['The Sunken Mill: arrive at 0. Arrival', '3. The Miller’s RoomsThe Sunken Mill', '5. The Mill RaceThe Sunken Mill']);
    expect(rows[0]!.textContent).toBe('The Sunken MillArrive at 0. ArrivalArea');
    await user.click(rows[0]!);
    expect(pickedWords(picked)).toEqual(['0. Arrival']);
  });

  // Purpose: an Area that names no arrival place is never a search row, and nothing found still says so.
  it('finds no row for an Area with no arrival place', async () => {
    const user = userEvent.setup();
    showList();
    await user.type(screen.getByRole('textbox', { name: 'Search places by name or map number' }), 'fenwick');
    expect(screen.getByText('No place matches “fenwick”.')).toBeTruthy();
  });
});

describe('the list "Somewhere else…" opens (EB2, 69-3)', () => {
  // Purpose: the place picker Move on's "Somewhere else…" opens carries Arrive on the Area's row and the search's Arrive row.
  it('carries Arrive and the search row', async () => {
    const user = userEvent.setup();
    const picked: PickedPlace[] = [];
    render(<PlacePickerBody places={PLACES} recent={[]} current={null} allowUnnamed initialOpen={['pack:pack-isle', 'pack-isle:isle']} onPick={(p) => picked.push(p)} />);
    expect(screen.queryByRole('button', { name: /^Fenwick Hole: arrive/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' }));
    await user.type(screen.getByRole('textbox', { name: 'Search places by name or map number' }), 'sunken');
    expect(screen.getByText('1 place')).toBeTruthy();
    const row = screen.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' });
    expect(row.textContent).toBe('Arrive at 0. Arrival');
    await user.click(row);
    expect(pickedWords(picked)).toEqual(['0. Arrival', '0. Arrival']);
  });
});

/** A GM, one player, invented rules: a town by parts of the day, Wilderness by the day, and two ways by the turn. */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const mode = (id: string, name: string, unit: string, extra: Record<string, unknown> = {}) => ({ id, name, step: { value: 1, unit }, procedure: [], checks: [], ...extra });
  world.tables.library_entries.push({
    id: 'entry-quay-rules',
    pack_id: 'pack-quay',
    kind: 'rulesSet',
    pack_entry_id: 'quay-rules',
    name: 'Quay rules',
    data: { id: 'quay-rules', name: 'Quay rules', exploration: { modes: [mode('quay', 'Market town', 'partOfDay'), mode('wild', 'Wilderness', 'day'), mode('cellars', 'Cellars', 'turn'), mode('vaults', 'Dungeon', 'turn', { forArea: 'dungeon' })] } },
  });
  world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 6 * 3600;
  world.tables.campaigns.find((c) => c.id === campaign)!.mode = 'adventure';
  world.tables.packs.push({ id: 'pack-isle', owner_user_id: gm, campaign_id: null, name: 'Saltwick Isle', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-isle', campaign_id: campaign, pack_id: 'pack-isle', pack_name: 'Saltwick Isle', option_choices: {}, overrides: {}, priority: 2 });
  const places = [
    { id: 'a1-isle', name: 'Saltwick Island', type: 'region', parentId: null },
    { id: 'a2-mill', name: 'The Sunken Mill', type: 'area', parentId: 'a1-isle', mode: 'dungeon', arrivalId: 'a3-arrival' },
    { id: 'a3-arrival', name: 'Arrival', type: 'location', parentId: 'a2-mill', key: '0' },
    { id: 'a4-pit', name: 'The Wheel Pit', type: 'location', parentId: 'a2-mill', key: '2' },
    { id: 'a5-fen', name: 'Fenwick Hole', type: 'area', parentId: 'a1-isle' },
    { id: 'a6-ford', name: 'The Ford', type: 'location', parentId: 'a5-fen' },
    { id: 'a7-town', name: 'Port Saltwick', type: 'area', parentId: 'a1-isle', mode: 'settlement', arrivalId: 'a8-quay' },
    { id: 'a8-quay', name: 'The Quay', type: 'location', parentId: 'a7-town' },
  ];
  for (const data of places) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-isle', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  return { gm, campaign };
}

async function openGm(gm: string) {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1.');
  return user;
}

const chosen = (sheet: ReturnType<typeof within>) =>
  within(sheet.getByRole('group', { name: 'Exploration method' }))
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.textContent);
const line = () => document.querySelector('.depart-sheet__source')?.textContent ?? null;

async function arriveAt(user: ReturnType<typeof userEvent.setup>, sheet: ReturnType<typeof within>, area: string) {
  await user.click(sheet.getByRole('button', { name: /^Where\?:/ }));
  const picker = within(await screen.findByRole('dialog', { name: /Where\?$/ }));
  await user.click(await picker.findByRole('button', { name: `${area}: arrive at ${area === 'The Sunken Mill' ? '0. Arrival' : 'The Quay'}` }));
}

describe('Depart fills in the method from the Area (EB2, 69-1, 69-16)', () => {
  // Purpose: Arrive puts the arrival place in Where? with its Area under it, fills in the dungeon Area's marked way with
  // "Set by The Sunken Mill." under it, and the line goes once the GM picks another way; Start starts in the way chosen.
  it('fills in a dungeon Area’s way, says so, and lets the GM change it', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await arriveAt(user, sheet, 'The Sunken Mill');
    expect(await sheet.findByRole('button', { name: 'Where?: 0. Arrival, The Sunken Mill' })).toBeTruthy();
    expect(chosen(sheet)).toEqual(['Dungeon']);
    expect(line()).toBe('Set by The Sunken Mill.');
    await user.click(within(sheet.getByRole('group', { name: 'Exploration method' })).getByRole('button', { name: 'Cellars' }));
    expect(chosen(sheet)).toEqual(['Cellars']);
    expect(line()).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    await screen.findByRole('heading', { name: /^0\. Arrival/ });
    expect(world.tables.expeditions.filter((x) => !x.undone).map((x) => x.mode)).toEqual(['cellars']);
  });

  // Purpose: a settlement Area fills in Point to point and says so; Start starts point to point.
  it('fills in Point to point for a settlement Area, and says so', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await arriveAt(user, sheet, 'Port Saltwick');
    expect(await sheet.findByRole('button', { name: 'Where?: The Quay, Port Saltwick' })).toBeTruthy();
    expect(chosen(sheet)).toEqual(['Point to point']);
    expect(line()).toBe('Set by Port Saltwick.');
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    // The band's heading (the place page's own "The Quay" can draw first now the GM's clock is on the store).
    await screen.findByRole('heading', { name: /^The Quay, / });
    expect(world.tables.expeditions.filter((x) => !x.undone).map((x) => x.mode)).toEqual(['app:point-to-point']);
  });

  // Purpose: a Location in an Area with no mode fills in Point to point as built, with the built line and no "Set by".
  it('fills in Point to point as built for an Area with no mode', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await user.click(sheet.getByRole('button', { name: 'Where?: Pick a Location' }));
    const picker = within(await screen.findByRole('dialog', { name: /Where\?$/ }));
    await user.click(picker.getByRole('button', { name: 'Show Fenwick Hole' }));
    await user.click(picker.getByRole('button', { name: 'The Ford' }));
    await sheet.findByRole('button', { name: 'Where?: The Ford, Fenwick Hole' });
    expect(chosen(sheet)).toEqual(['Point to point']);
    expect(line()).toBe('Point to point is The Ford’s own way in, from the adventure.');
    // A Location of the dungeon Area picked after fills in the Area's way again (the latest choice wins).
    await user.click(sheet.getByRole('button', { name: /^Where\?:/ }));
    const again = within(await screen.findByRole('dialog', { name: /Where\?$/ }));
    await user.click(again.getByRole('button', { name: 'Show The Sunken Mill' }));
    await user.click(again.getByRole('button', { name: '2. The Wheel Pit' }));
    await sheet.findByRole('button', { name: 'Where?: 2. The Wheel Pit, The Sunken Mill' });
    expect(chosen(sheet)).toEqual(['Dungeon']);
    expect(line()).toBe('Set by The Sunken Mill.');
  });
});
