// @vitest-environment jsdom
// Depart at an Area (EB2, ticket #799; spec encounter-loop-b, "Depart at an Area" and "The method from the Area";
// page 69, frames 69-1, 69-2 C and D, 69-3, 69-9 A to C, 69-16 A to D, approved 2026-12-07). Invented packs and
// places. What it checks, in plain words:
//   * every place picker carries Arrive on the row of an Area that names an arrival place, and beside its heading when it
//     is open (the tree of places, #2503), and none on an Area without one; a tap picks the arrival place at once;
//   * the rest of the Area's row goes into the Area;
//   * messy data: a 44-letter Area name and an Area of 999 places keep their Arrive;
//   * on Start expedition's sheet, Arrive puts "0. Arrival" in Where with its Area under it; the Area's `mode` gives the
//     way of exploring the row starts on, and the mode Start stores (SB2, #1695).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openDepart, wayOfExploring, WHERE } from '../testing/depart.ts';
import { pickInTree, pickListedPlace, rowNamed } from '../testing/pickPlace.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PlacePickerBody, type PickedPlace } from './PlacePicker.tsx';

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

const arriveAtArrival = (area: string) => `${area}: arrive at 0. Arrival`;
const level = (name: string) => within(screen.getByRole('region', { name }));

// Start expedition's Where, and the picker of the party's place ("Where now?"): one tree, so one rule.
describe.each([true, false])('Arrive in the tree of places (EB2, 69-3; #2503), start: %s', (start) => {
  async function showIsle() {
    const user = userEvent.setup();
    const picked: PickedPlace[] = [];
    render(<PlacePickerBody start={start} places={PLACES} recent={[]} current={null} onPick={(p) => picked.push(p)} />);
    await pickInTree(user, 'Saltwick Island');
    return { user, ids: () => picked.map((p) => (p.kind === 'pack' ? p.place.entryId : p.kind)) };
  }

  // Purpose: an Area that names an arrival place has Arrive on its row and beside its heading, a long name of 44 letters
  // and 999 places too; a tap picks that place at once, and the rest of the row goes into the Area.
  it('is on the Area’s row and beside its heading, and picks the arrival place', async () => {
    expect(LONG.length).toBe(44);
    const { user, ids } = await showIsle();
    await user.click(level('Saltwick Island').getByRole('button', { name: arriveAtArrival('The Sunken Mill') }));
    expect(ids()).toEqual(['mill-0']);
    expect(level('Saltwick Island').getByRole('button', { name: arriveAtArrival(LONG) }).textContent).toBe('Arrive');
    await user.click(level('Saltwick Island').getByRole('button', { name: `${LONG} Area` }));
    expect(ids()).toEqual(['mill-0']);
    await user.click(level(LONG).getByRole('button', { name: arriveAtArrival(LONG) }));
    expect(ids()).toEqual(['mill-0', 'long-0']);
  });

  // Purpose: an Area that names no arrival place has no Arrive, so the button never leads nowhere.
  it('is not on an Area with no arrival place, nor beside its heading', async () => {
    const { user } = await showIsle();
    expect(screen.queryByRole('button', { name: /^Fenwick Hole: arrive/ })).toBeNull();
    await user.click(level('Saltwick Island').getByRole('button', { name: rowNamed('Fenwick Hole') }));
    expect(level('Fenwick Hole').getByRole('button', { name: 'The Ford Location' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /arrive at/ })).toBeNull();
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
  await screen.findByText('Session 1');
  return user;
}

const chosen = async (user: ReturnType<typeof userEvent.setup>) => (await wayOfExploring(user)).getByRole('button', { pressed: true }).textContent;
const modesStarted = () => world.tables.expeditions.filter((x) => !x.undone).map((x) => x.mode);

async function arriveAt(user: ReturnType<typeof userEvent.setup>, sheet: ReturnType<typeof within>, area: string) {
  await pickListedPlace(user, ['Saltwick Island'], WHERE, sheet);
  const picker = within(screen.getByRole('dialog', { name: /Where\?$/ }));
  await user.click(picker.getByRole('button', { name: `${area}: arrive at ${area === 'The Sunken Mill' ? '0. Arrival' : 'The Quay'}` }));
}

describe('Start expedition at an Area (EB2, 69-1; SB2, #1695)', () => {
  // Purpose: Arrive puts the arrival place in Where with its Area under it; a dungeon Area starts the way on Dungeon, and
  // Start in the setting's mode marked for dungeons, before its first mode by the turn.
  it('starts a dungeon Area as a Dungeon, in the mode marked for it', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await arriveAt(user, sheet, 'The Sunken Mill');
    expect(await sheet.findByRole('button', { name: 'Where: 0. Arrival, The Sunken Mill' })).toBeTruthy();
    expect(await chosen(user)).toBe('Dungeon');
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    await screen.findByRole('heading', { name: /^0\. Arrival/ });
    expect(modesStarted()).toEqual(['vaults']);
  });

  // Purpose: a settlement Area starts on Wilderness, in the setting's town mode.
  it('starts a settlement Area in the town mode', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await arriveAt(user, sheet, 'Port Saltwick');
    expect(await sheet.findByRole('button', { name: 'Where: The Quay, Port Saltwick' })).toBeTruthy();
    expect(await chosen(user)).toBe('Wilderness');
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    // The band's heading names the mode, never the place (la-15).
    await screen.findByRole('heading', { name: /^Market town, / });
    expect(modesStarted()).toEqual(['quay']);
  });

  // Purpose: an Area with no mode starts on Wilderness, by the day; a Location of the dungeon Area picked after it starts
  // the row again.
  it('starts an Area with no mode as Wilderness, and another place starts the row again', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await pickListedPlace(user, ['Saltwick Island', 'The Sunken Mill', 'The Wheel Pit'], 'Where: Pick a Location', sheet);
    await sheet.findByRole('button', { name: 'Where: 2. The Wheel Pit, The Sunken Mill' });
    expect(await chosen(user)).toBe('Dungeon');
    await pickListedPlace(user, ['Saltwick Island', 'Fenwick Hole', 'The Ford'], WHERE, sheet);
    await sheet.findByRole('button', { name: 'Where: The Ford, Fenwick Hole' });
    expect(await chosen(user)).toBe('Wilderness');
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    await screen.findByRole('heading', { name: /^Wilderness, day 1/ });
    expect(modesStarted()).toEqual(['wild']);
  });
});
