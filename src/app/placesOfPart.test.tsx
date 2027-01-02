// @vitest-environment jsdom
// The places of a part the campaign has switched off (#2078; 07 "Supplements: parts, groups and pick lists"). The place
// lists follow the rule every other entry follows: what is off is not there. What it checks, in plain words:
//   * "Where are we?", Start expedition's list and a town's own places leave out a place whose part or option is off;
//   * the GM changes the rules, and the next opening of the list shows it, with no reload;
//   * a place the campaign has already stays in the lists, in its Area, when its part is switched off later;
//   * a party that stands in a dungeon switched off meanwhile still has the rooms round it;
//   * a list that can't tell what is in play says that it couldn't be read.
// Invented packs and places; the stand-in database.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { mapKeyOf } from '../modules/expedition/mapKey.ts';
import { forgetPackPlaces, loadPackPlaces, type Place } from '../modules/expedition/placePlay.ts';
import { childrenOf, countUnder, placesInTown } from '../modules/expedition/placeTree.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PlacePicker } from './PlacePicker.tsx';

let world: FakeWorld;
let campaign: string;
const db = () => world.db as unknown as Db;

/** The fen: a town with two shops, an island, and the adventure "The Sunken Chapel" in a part of its own. */
const PLACES: { id: string; name: string; type: string; parentId?: string; key?: string; [field: string]: unknown }[] = [
  { id: 'long-fen', name: 'The Long Fen', type: 'region' },
  { id: 'fen-road', name: 'The Fen Road', type: 'area', parentId: 'long-fen' },
  { id: 'heron-isle', name: 'Heron Isle', type: 'location', parentId: 'fen-road', key: '1' },
  { id: 'flooded-mill', name: 'Flooded Mill', type: 'location', parentId: 'fen-road', key: '2', option: 'floods:on' },
  { id: 'chapel', name: 'The Sunken Chapel', type: 'area', parentId: 'long-fen', part: 'chapel' },
  { id: 'nave', name: 'Drowned Nave', type: 'location', parentId: 'chapel', key: '1', part: 'chapel' },
  { id: 'crypt', name: 'Eel Crypt', type: 'location', parentId: 'chapel', key: '2', part: 'chapel', replaces: ['old-crypt'] },
  { id: 'reedmouth', name: 'Reedmouth', type: 'location', parentId: 'fen-road', key: '3', settlement: { size: 'village' } },
  { id: 'eel-shop', name: 'Eel Shop', type: 'location', parentId: 'reedmouth', key: '1' },
  { id: 'relic-stall', name: 'Relic Stall', type: 'location', parentId: 'reedmouth', key: '2', part: 'chapel' },
];

/** What the GM has chosen for the pack: the choices as the campaign keeps them. */
function choose(choices: Record<string, string>) {
  world.tables.campaign_packs.find((row) => row.pack_id === 'pack-fen')!.option_choices = choices;
}
const YES_NO = [{ id: 'off', name: 'No' }, { id: 'on', name: 'Yes' }];
const CHAPEL_ON = { '$part:chapel': 'on' };

/** A place the campaign has: the GM picked it from the pack, so it has a row of its own. */
function made(entryId: string, name: string): Place {
  world.tables.places.push({ id: `place-${entryId}`, campaign_id: campaign, name, description: '', version: 1, undone: false, pack_id: 'pack-fen', pack_entry_id: entryId, pack_type: 'location', pack_parent_id: 'chapel', pack_key: '2' });
  return { id: `place-${entryId}`, campaignId: campaign, name, description: '', notes: null, version: 1, notesVersion: 1, pack: { packId: 'pack-fen', entryId, type: 'location', parentId: 'chapel', key: '2' }, playersName: '', regionId: '', terrainId: '' };
}

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'Fen Marches', kind: 'supplement', version: '1', format_version: 4, source: '', notes: '', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] } });
  world.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-floods', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'floods', name: 'The floods', data: { id: 'floods', name: 'The floods', default: 'off', choices: YES_NO }, removed: false });
  for (const p of PLACES) world.tables.library_entries.push({ id: `entry-${p.id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: p.id, name: p.name, data: p, removed: false });
});
afterEach(cleanup);

/** Opens "Where are we?", or Start expedition's Where (`start`), and waits for the packs' places. */
async function openList({ start = false, recent = [], current = null }: { start?: boolean; recent?: Place[]; current?: Place | null } = {}) {
  cleanup();
  render(<PlacePicker db={db()} campaignId={campaign} title="Where are we?" recent={recent} current={current} start={start} onPick={() => {}} onClose={() => {}} />);
  const sheet = within(await screen.findByRole('dialog'));
  await waitFor(() => expect(sheet.queryByRole('region', { name: 'World' }) ?? sheet.queryByRole('navigation')).toBeTruthy());
  return sheet;
}
/** Goes through the whole tree, level by level, and stops at the first level with a place whose name has these words. */
const lookFor = async (sheet: Awaited<ReturnType<typeof openList>>, words: string) => {
  const walk = async (level: string): Promise<boolean> => {
    const rows = () => within(sheet.getByRole('region', { name: level })).getAllByRole('button');
    const names = rows().map((one) => one.querySelector('.place-row__name')!.textContent!);
    if (names.some((name) => name.toLowerCase().includes(words))) return true;
    for (const [n, name] of names.entries()) {
      if (name === level) continue;
      await userEvent.click(rows()[n]!);
      // A row that holds no place is picked, and the level stays.
      if (sheet.queryByRole('region', { name: level })) continue;
      if (await walk(name)) return true;
      await userEvent.click(sheet.getByRole('button', { name: level }));
    }
    return false;
  };
  if (!sheet.queryByRole('region', { name: 'World' })) await userEvent.click(sheet.getByRole('button', { name: 'World' }));
  await walk('World');
};

describe('the places of a switched-off part', () => {
  // Purpose: the fault itself. An adventure part starts off, so "Where are we?" neither lists its places nor finds them.
  it('are not in "Where are we?"', async () => {
    const sheet = await openList();
    await userEvent.click(sheet.getByRole('button', { name: /^The Long Fen/ }));
    expect(sheet.getByRole('button', { name: /^The Fen Road/ })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /^The Sunken Chapel/ })).toBeNull();
    await lookFor(sheet, 'nave');
    expect(sheet.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
    await lookFor(sheet, 'heron');
    expect(sheet.getByRole('button', { name: /Heron Isle/ })).toBeTruthy();
  });

  // Purpose: Start expedition's Where has no row for the Area that is off, nor for its Locations.
  it('are not in Start expedition’s list', async () => {
    const sheet = await openList({ start: true });
    await userEvent.click(sheet.getByRole('button', { name: /^The Long Fen/ }));
    expect(sheet.queryByRole('button', { name: /^The Sunken Chapel/ })).toBeNull();
    await lookFor(sheet, 'nave');
    expect(sheet.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
  });

  // Purpose: the same gate reads an entry's option, so a place under a choice that is not made is off too.
  it('and those under an option that is not chosen are left out the same way', async () => {
    const sheet = await openList();
    await lookFor(sheet, 'mill');
    expect(sheet.queryByRole('button', { name: /Flooded Mill/ })).toBeNull();
  });

  // Purpose (the review of #2503): Arrive never leads to a place that is off; with its choice made, the Area has Arrive again.
  it('and an Area whose arrival place is off has no Arrive', async () => {
    const road = world.tables.library_entries.find((row) => row.pack_entry_id === 'fen-road')!;
    road.data = { ...(road.data as object), arrivalId: 'flooded-mill' };
    const sheet = await openList();
    await userEvent.click(sheet.getByRole('button', { name: /^The Long Fen/ }));
    expect(sheet.getByRole('button', { name: 'The Fen Road Area' })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /arrive at/ })).toBeNull();
    choose({ floods: 'on' });
    forgetCampaignSetting();
    forgetPackPlaces();
    const again = await openList();
    await userEvent.click(again.getByRole('button', { name: /^The Long Fen/ }));
    expect(again.getByRole('button', { name: 'The Fen Road: arrive at 2. Flooded Mill' })).toBeTruthy();
  });

  // Purpose: a place the pack's newest version left out (#316) is kept for who has it, and is in no list to pick from.
  it('and one the newest version of the pack left out is not offered', async () => {
    world.tables.library_entries.find((row) => row.pack_entry_id === 'heron-isle')!.removed = true;
    const sheet = await openList();
    await lookFor(sheet, 'heron');
    expect(sheet.queryByRole('button', { name: /Heron Isle/ })).toBeNull();
  });

  // Purpose: the kept list is forgotten with the kept rules: a part switched on, then off, shows at the next opening.
  it('come and go with the rules, with no reload', async () => {
    await lookFor(await openList(), 'nave');
    expect(screen.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
    choose(CHAPEL_ON);
    forgetCampaignSetting(campaign);
    await lookFor(await openList(), 'nave');
    expect(screen.getByRole('button', { name: /Drowned Nave/ })).toBeTruthy();
    choose({ '$part:chapel': 'off' });
    forgetCampaignSetting(campaign);
    await lookFor(await openList(), 'nave');
    expect(screen.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
  });

  // Purpose: the option that switches a place may stand in another attached pack that has no places of its own, by its bare id or with the pack's id in front.
  it('are listed when an option of a pack without places switches them on', async () => {
    world.tables.packs.push({ ...world.tables.packs.find((row) => row.id === 'pack-fen')!, id: 'pack-rules', name: 'Fen Rules', extra_meta: { id: 'fen-rules' } });
    world.tables.campaign_packs.push({ id: 'cp-rules', campaign_id: campaign, pack_id: 'pack-rules', pack_name: 'Fen Rules', option_choices: { ferries: 'on' }, overrides: {}, priority: 2 });
    world.tables.library_entries.push({ id: 'entry-ferries', pack_id: 'pack-rules', kind: 'option', pack_entry_id: 'ferries', name: 'Ferries', data: { id: 'ferries', name: 'Ferries', default: 'off', choices: YES_NO }, removed: false });
    for (const [id, name, option] of [['bare', 'East Ferry', 'ferries:on'], ['cross', 'West Ferry', 'fen-rules:ferries=on'], ['against', 'Ferry Ruin', 'ferries:off']] as const) {
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name, data: { id, name, type: 'location', parentId: 'fen-road', option }, removed: false });
    }
    const sheet = await openList();
    await lookFor(sheet, 'ferry');
    expect(sheet.getByRole('button', { name: /East Ferry/ })).toBeTruthy();
    expect(sheet.getByRole('button', { name: /West Ferry/ })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /Ferry Ruin/ })).toBeNull();
  });

  // Purpose: a patch that takes a category of places out of the campaign takes them out of the lists.
  it('and those a patch takes out by their category are left out too', async () => {
    world.tables.library_entries.find((row) => row.pack_entry_id === 'heron-isle')!.data = { ...PLACES[2], category: 'wet' };
    world.tables.library_entries.push({ id: 'entry-dry', pack_id: 'pack-fen', kind: 'patch', pack_entry_id: 'dry', name: 'Dry land', data: { id: 'dry', byOption: 'floods=off', match: { kind: 'location', category: 'wet' }, option: null }, removed: false });
    const sheet = await openList();
    await lookFor(sheet, 'heron');
    expect(sheet.queryByRole('button', { name: /Heron Isle/ })).toBeNull();
  });

  // Purpose: a change of the rules that lands while the list is being read is not lost: the next opening reads again.
  it('are right at the next opening when the rules changed during the read', async () => {
    choose(CHAPEL_ON);
    const reading = loadPackPlaces(db(), campaign);
    choose({});
    forgetCampaignSetting(campaign);
    await reading;
    const sheet = await openList();
    await lookFor(sheet, 'nave');
    expect(sheet.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
  });

  // Purpose: the device comes back with no connection, so the rules are checked with no answer: the list read before still shows.
  it('and the list read before stays while there is no connection', async () => {
    expect((await loadPackPlaces(db(), campaign))!.some((p) => p.entryId === 'nave' && !('off' in p))).toBe(false);
    forgetCampaignSetting(campaign);
    world.failTable('campaign_packs', 'Failed to fetch');
    const sheet = await openList();
    await lookFor(sheet, 'heron');
    expect(sheet.getByRole('button', { name: /Heron Isle/ })).toBeTruthy();
  });

  // Purpose: a pack attached while the app is open is in the list at the next opening too.
  it('a pack attached meanwhile is listed with no reload', async () => {
    await openList();
    world.tables.packs.push({ ...world.tables.packs.find((row) => row.id === 'pack-fen')!, id: 'pack-hill', name: 'Hill Holds', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'cp-hill', campaign_id: campaign, pack_id: 'pack-hill', pack_name: 'Hill Holds', option_choices: {}, overrides: {}, priority: 2 });
    world.tables.library_entries.push({ id: 'entry-cairn', pack_id: 'pack-hill', kind: 'location', pack_entry_id: 'cairn', name: 'Low Cairn', data: { id: 'cairn', name: 'Low Cairn', type: 'location' }, removed: false });
    forgetCampaignSetting(campaign);
    const sheet = await openList();
    expect(sheet.getByRole('button', { name: /^Low Cairn/ })).toBeTruthy();
  });
});

describe('a place the campaign has already, its part switched off later', () => {
  // Purpose: the party goes on inside the dungeon after the switch: the room it enters then is one the campaign has, at the next opening.
  it('is listed when the party enters it after the switch', async () => {
    made('crypt', 'Eel Crypt');
    const first = await openList();
    await lookFor(first, 'nave');
    expect(first.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
    made('nave', 'Drowned Nave');
    const next = await openList();
    await lookFor(next, 'nave');
    expect(next.getByRole('button', { name: /Drowned Nave/ })).toBeTruthy();
    // Its move undone, it goes again.
    world.tables.places[1]!.undone = true;
    const last = await openList();
    await lookFor(last, 'nave');
    expect(last.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
  });

  // Purpose: a visited place does not disappear. It is found, and stands in its Area; the rooms never visited are gone.
  it('stays in "Where are we?", in its Area, without the rooms never visited', async () => {
    const crypt = made('crypt', 'Eel Crypt');
    const sheet = await openList({ recent: [crypt] });
    expect(within(sheet.getByRole('region', { name: 'Recently visited' })).getByRole('button', { name: /Eel Crypt/ })).toBeTruthy();
    await lookFor(sheet, 'crypt');
    const chapel = within(sheet.getByRole('region', { name: 'The Sunken Chapel' }));
    expect(chapel.getByRole('button', { name: /Eel Crypt/ })).toBeTruthy();
    expect(chapel.queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
  });

  // Purpose: Start expedition's list keeps it, alone in its Area, also when the campaign holds it under the id an older version gave.
  it('stays in Start expedition’s list, also under an older id', async () => {
    const crypt = made('old-crypt', 'Eel Crypt');
    const sheet = await openList({ start: true, recent: [crypt] });
    // Its Area is the one last visited, so its level is open.
    const rows = within(sheet.getByRole('region', { name: 'The Sunken Chapel' })).getAllByRole('button');
    expect(rows.map((one) => one.textContent?.trim())).toEqual(['2 Eel Crypt Location']);
  });

  // Purpose: a party that stands in the dungeon goes on: the rooms round it are under Near here, though the tree has only what is listed.
  it('still has the rooms round the party that stands in it', async () => {
    const crypt = made('crypt', 'Eel Crypt');
    const sheet = await openList({ recent: [crypt], current: crypt });
    expect(within(sheet.getByRole('region', { name: 'Near here' })).getByRole('button', { name: /Drowned Nave/ })).toBeTruthy();
    await lookFor(sheet, 'crypt');
    expect(within(sheet.getByRole('region', { name: 'The Sunken Chapel' })).queryByRole('button', { name: /Drowned Nave/ })).toBeNull();
  });

  // Purpose: a place that was made and then undone is not one the campaign has: it goes with its part.
  it('but one that was undone does not stay', async () => {
    made('crypt', 'Eel Crypt');
    world.tables.places[0]!.undone = true;
    const sheet = await openList();
    await lookFor(sheet, 'crypt');
    expect(sheet.queryByRole('button', { name: /Eel Crypt/ })).toBeNull();
  });

  // Purpose: the database sends at most 1,000 rows at a time: a place made after the first thousand is one the campaign has too.
  it('stays past the first 1,000 places the campaign has', async () => {
    for (let n = 0; n < 1000; n += 1) world.tables.places.push({ id: `place-${String(n).padStart(4, '0')}`, campaign_id: campaign, name: 'Heron Isle', description: '', version: 1, undone: false, pack_id: 'pack-fen', pack_entry_id: 'heron-isle', pack_type: 'location', pack_parent_id: 'fen-road', pack_key: '1' });
    made('crypt', 'Eel Crypt');
    const sheet = await openList();
    await lookFor(sheet, 'crypt');
    expect(sheet.getByRole('button', { name: /Eel Crypt/ })).toBeTruthy();
  });
});

describe('a place’s own places', () => {
  // Purpose: a town shows the shops in play; the dungeon that is off keeps all its rooms on its own page, and counts them.
  it('leave out what is off, but not inside a place that is off itself', async () => {
    const places = (await loadPackPlaces(db(), campaign))!;
    const place = (id: string) => places.find((p) => p.entryId === id)!;
    expect(placesInTown(places, 'pack-fen', 'reedmouth').map((p) => p.name)).toEqual(['Eel Shop']);
    expect(childrenOf(places, place('fen-road')).map((p) => p.name)).toEqual(['Heron Isle', 'Reedmouth']);
    expect(countUnder(places, place('fen-road'))).toBe(2);
    expect(childrenOf(places, place('chapel')).map((p) => p.name)).toEqual(['Drowned Nave', 'Eel Crypt']);
    expect(countUnder(places, place('chapel'))).toBe(2);
    // A map's key names the same places.
    expect(mapKeyOf(places, 'pack-fen', 'reedmouth').map((row) => row.name)).toEqual(['Eel Shop']);
    expect(mapKeyOf(places, 'pack-fen', 'chapel').map((row) => row.name)).toEqual(['Drowned Nave', 'Eel Crypt']);
  });
});

describe('a list that cannot tell what is in play', () => {
  // Purpose: when the read of the campaign's own places fails, the list says so; it never drops a visited place in silence, nor keeps the half list.
  it('says that the places could not be read, and reads them again at the next opening', async () => {
    world.failTable('places', 'Failed to fetch');
    render(<PlacePicker db={db()} campaignId={campaign} title="Where are we?" recent={[]} current={null} onPick={() => {}} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText(/Your packs' places couldn't be read/)).toBeTruthy());
    world.failTable('places', null);
    const sheet = await openList();
    expect(sheet.queryByText(/couldn't be read/)).toBeNull();
  });
});
