// @vitest-environment jsdom
// What the pages of a town have of the setting's days (#2246, #2271, #2272, #2275, #2421; docs/specs/town.md, TWN3, TWN11,
// TWN12; mockups M57, M58, M94 to M102), in the whole app on the stand-in database. Invented places, people and words only
// (hard rule 2). In plain words:
//   * the Weather tile stands on both pages where the setting has weather, and nothing stands in its place where it has none;
//   * no session runs: the tile says Weather and nobody is asked; a session starts: the GM's tile glows and a player's card
//     asks; the roll is entered from either, and both pages show it;
//   * a player whose group only stands in the town on an expedition reads the weather, and is asked nothing;
//   * Lifestyle is the last row of Services: for the GM whenever the setting has ways of living, with no eye; for a player
//     only while they pay by it. It opens its pop-up;
//   * what waits about a room or a day of living stands among the notices of the player and of the GM, and opens;
//   * a campaign with no towns makes none of the reads for it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { showInTown } from '../testing/showInTown.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, gm: { text: { blocks: [{ id: 'streets', p: 'Mud streets and reed roofs.' }] } } };
const LOFT = { id: 'net-loft', name: 'The Net Loft', key: '3', type: 'location', parentId: 'reedmouth', offers: 'service', gm: { text: { blocks: [{ id: 'nets', p: 'Nets hang from every beam.' }] } } };
const WEATHER = { weather: { tables: { any: 'fen-sky' }, tags: { wet: { name: 'Wet', note: 'Lighting a campfire is hard' } } }, exploration: { modes: [{ id: 'wade', name: 'Wading', step: { value: 1, unit: 'day' }, procedure: [], movement: { kind: 'budget', name: 'Travel points', unit: 'points' } }] } };
const LIVING = { downtime: { lifestyles: [{ name: 'Poor', rate: '–', per: 'day', option: 'living=on', note: 'Straw.' }, { name: 'Common', rate: { sp: 2 }, per: 'day', option: 'living=on', note: 'A bed.' }] } };

let world: FakeWorld;
let gmId: string;
let sam: string;
let wren: string;
let campaign: string;

const signed = () => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const tripOn = () => world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;

/** Reedmouth with these rules, one of its rows open; the expedition ended there unless `trip`. */
async function given({ rules = {}, living, trip = false, town = true, session = false }: { rules?: object; living?: 'on' | 'off'; trip?: boolean; town?: boolean; session?: boolean } = {}) {
  const entry = (kind: string, data: { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });
  for (const place of [TOWN, LOFT]) entry('location', place);
  entry('table', { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 3, result: 'Drizzle', tags: ['wet'] }, { min: 4, max: 6, result: 'Haze' }] } as { id: string; name: string });
  entry('rulesSet', { id: 'reed-rules', name: 'Reed rules', currency: [{ key: 'gp', label: 'gp', valueInBase: 100 }, { key: 'sp', label: 'sp', valueInBase: 10 }], ...rules, ...(living ? LIVING : {}) } as { id: string; name: string });
  if (living) entry('option', { id: 'living', name: 'Living costs', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], default: 'off' } as { id: string; name: string });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: living ? { living } : {}, overrides: {}, priority: 1 });
  world.signInAs(gmId);
  if (town) {
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
    const moved = await runCommand(registry, world.db, signed(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
    if (!moved.ok) throw new Error(moved.message);
    const place = world.tables.places.find((p) => p.pack_entry_id === TOWN.id && !p.undone)!;
    const shown = await runCommand(registry, world.db, signed(), showBookRow, { campaignId: campaign, placeId: String(place.id), group: 1, rowId: 'streets' });
    if (!shown.ok) throw new Error(shown.message);
    // The GM has answered the arrival (#2252), or it stands over the page.
    await world.db.rpc('scene_for_gm' as never, { campaign } as never);
    for (const { arrival_id } of world.tables.town_arrivals!) await world.db.rpc('arrival_not_now' as never, { campaign, arrival: String(arrival_id) } as never);
    if (!trip) await world.db.rpc('end_expedition' as never, { expedition: String(tripOn().id), seen_version: Number(tripOn().version) } as never);
  }
  if (session) await world.db.rpc('start_session' as never, { campaign } as never);
}

/** These answers in the place of the database's; and what was asked. */
function answering(answers: Record<string, unknown> = {}): string[] {
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  const asked: string[] = [];
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown) => {
      asked.push(name);
      return name in answers ? Promise.resolve({ data: answers[name], error: null }) : rpc(name, args);
    },
  });
  return asked;
}

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  sam = world.addPerson('sam@lantern.example', 'Sam');
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-01T00:00:00Z' });
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

type User = ReturnType<typeof userEvent.setup>;
async function open(as: 'gm' | 'player'): Promise<User> {
  world.signInAs(as === 'gm' ? gmId : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'player') await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.town-page [data-area="top"] button')).toBeTruthy());
  return user;
}
const top = () => [...document.querySelectorAll('.town-page [data-area="top"] .raised-tile')].map((tile) => tile.getAttribute('aria-label') ?? tile.textContent);
const topTile = (name: RegExp) => within(document.querySelector<HTMLElement>('.town-page [data-area="top"]')!).findByRole('button', { name });
const card = () => screen.queryByRole('region', { name: 'Weather' });
const rolls = () => world.tables.weather_rolls.filter((roll) => !roll.undone);
/** The rows of Services, opened. */
async function services(user: User): Promise<(string | null)[]> {
  const tile = await within(document.querySelector<HTMLElement>('.town-page [data-area="actions"]')!).findByRole('button', { name: 'Services' });
  await waitFor(() => expect(tile.getAttribute('aria-disabled')).toBeNull());
  await user.click(tile);
  await screen.findByRole('dialog', { name: 'Services' });
  return [...document.querySelectorAll('.town-list .place-row__name')].map((el) => el.textContent);
}

describe('the Weather tile of a town', () => {
  // Purpose (M58; #2416): the first tile of the GM's row. Between sessions it only says Weather; the start of a session makes
  // it ask, glowing; a tap on the table's row enters the day's weather, and the tile is that weather.
  it('asks the GM once a session starts, and shows what was rolled', async () => {
    await given({ rules: WEATHER });
    const user = await open('gm');
    await waitFor(() => expect(top()).toEqual(['Weather', 'Encounter', 'Places']));
    expect((await topTile(/^Weather$/)).className).not.toContain('glowing');
    await world.db.rpc('start_session' as never, { campaign } as never);
    cleanup();
    await open('gm');
    const due = await topTile(/^Roll for weather$/);
    expect(due.className).toContain('raised-tile--glowing');
    await user.click(due);
    await user.click(within(await screen.findByRole('dialog', { name: /Weather$/ })).getByRole('radio', { name: /Drizzle/ }));
    expect(await topTile(/^Weather: Drizzle/)).toBeTruthy();
    expect(rolls()).toMatchObject([{ expedition_id: null, result: 'Drizzle' }]);
  });

  // Purpose (M57; #2416): the player's row is Weather, then Places twice as wide. Their card asks only while a session runs,
  // and their roll is the day's weather.
  it('asks a player whose character is in the town, only while a session runs', async () => {
    await given({ rules: WEATHER });
    await open('player');
    await waitFor(() => expect(top()).toHaveLength(2));
    expect(top()[0]).toBe('Weather');
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
    expect(document.querySelector('.town-page [data-area="top"] .raised-tile--wide')).toBeTruthy();
    expect(card()).toBeNull();
    cleanup();
    world.signInAs(gmId);
    await world.db.rpc('start_session' as never, { campaign } as never);
    const user = await open('player');
    const asks = within(await screen.findByRole('region', { name: 'Weather' }));
    await user.clear(asks.getByLabelText(/^Roll 1d6 for the weather/));
    await user.type(asks.getByLabelText(/^Roll 1d6 for the weather/), '5');
    await user.click(asks.getByRole('button', { name: 'Enter roll' }));
    expect(await topTile(/^Weather: Haze/)).toBeTruthy();
    expect(rolls()).toMatchObject([{ expedition_id: null, result: 'Haze', entered_by: sam }]);
  });

  // Purpose (the database refuses such a roll): on an expedition whose place in the town is indoors, the expedition has no
  // weather. The player reads the day's weather in the town, and is not asked for it.
  it('asks nothing of a player whose group only stands in the town', async () => {
    await given({ rules: WEATHER, trip: true, session: true });
    // The first place shown opens the town to the group (#2098).
    await showInTown(world, gmId, campaign, [{ key: 'place:net-loft', name: LOFT.name, group: 'other' }]);
    const at = '2026-12-01T18:00:00Z';
    world.tables.exploration_choices.push({ id: 'choice-indoors', campaign_id: campaign, place_id: world.tables.places.find((p) => p.pack_entry_id === TOWN.id)!.id, way: 'dungeon', outdoors: false, over_mark: false, undone: false, created_at: at, updated_at: at });
    const user = await open('player');
    const tile = await topTile(/^Weather$/);
    expect(card()).toBeNull();
    await user.click(tile);
    const sheet = within(await screen.findByRole('dialog', { name: /Weather$/ }));
    expect(await sheet.findByText('Today’s weather is not rolled yet.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Enter roll' })).toBeNull();
    cleanup();
    // Once it is in, they read it.
    const now = Number(world.tables.campaign_clocks.find((clock) => clock.campaign_id === campaign)!.seconds);
    world.tables.weather_rolls.push({ id: 'weather-reed', campaign_id: campaign, expedition_id: null, period: 0, starts_at: now, table_id: 'fen-sky', roll: '1', result: 'Drizzle', tags: ['wet'], entered_by: gmId, entered_at: at, corrected_by: null, undone: false, version: 1 });
    await open('player');
    expect(await topTile(/^Weather: Drizzle/)).toBeTruthy();
  });

  // Purpose (#2246, the review's second point): the question is the page's that has the weather. With Wren in the town and
  // Pip elsewhere, the player who plays Pip now is not asked for the town's weather, on the Scene or behind the "!"; once
  // they play Wren they are.
  it('asks nothing of a player who plays a character elsewhere, while another of theirs is in the town', async () => {
    await given({ rules: WEATHER, session: true });
    const pip = world.addCharacter(campaign, 'Pip', { ownerId: sam, approval: 'approved' });
    const member = world.tables.members.find((one) => one.user_id === sam)!;
    member.active_actor_id = pip;
    // Pip goes into a dungeon, which has no weather; Wren stays in the town.
    const started = await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon', place_name: 'The Low Vault', who: [pip] } as never);
    expect(started.error).toBeNull();
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await waitFor(() => expect(document.querySelector('.groups-layout .players-page, .groups-layout .town-page')).toBeTruthy());
    expect(document.querySelector('.town-page')).toBeNull();
    expect(card()).toBeNull();
    // Behind the "!" stands the dark alone.
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    const urgent = await screen.findByRole('dialog');
    expect(urgent.textContent).toMatch(/no light/i);
    expect(urgent.textContent).not.toContain('Roll for weather');
    cleanup();
    member.active_actor_id = wren;
    await open('player');
    expect(await screen.findByRole('region', { name: 'Weather' })).toBeTruthy();
    // The dark, and the weather.
    expect(await screen.findByRole('button', { name: 'Urgent, 2 waiting' })).toBeTruthy();
  });

  // Purpose (C15f): the GM's view as the player has the player's row and card. Only the page says there that it is a town's.
  it('is in the GM’s view as the player', async () => {
    await given({ rules: WEATHER, session: true });
    world.signInAs(gmId);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'View Wren’s sheet' }));
    await openTab(user, 'Scene');
    await waitFor(() => expect(document.querySelector('.town-page--player')).toBeTruthy());
    expect(await topTile(/^Weather: Roll for weather/)).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Weather' })).toBeTruthy();
  });

  // Purpose (twn-59): a setting with no weather has no tile, nothing in its place, and no question.
  it('is not there in a setting with no weather', async () => {
    await given({ session: true });
    await open('gm');
    await waitFor(() => expect(top()).toEqual(['Encounter', 'Places']));
    cleanup();
    await open('player');
    await waitFor(() => expect(top()).toHaveLength(1));
    expect(card()).toBeNull();
  });
});

describe('Lifestyle in Services', () => {
  // Purpose (M102): the GM has the row whether players pay by it or not, last and with no eye; it opens the GM's pop-up.
  it('is the last row of the GM’s, with no eye', async () => {
    await given({ living: 'off' });
    const user = await open('gm');
    expect(await services(user)).toEqual(['The Net Loft', 'Lifestyle']);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Show players: The Net Loft' })).toBeTruthy());
    expect(screen.queryByRole('switch', { name: 'Show players: Lifestyle' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Lifestyle' }));
    expect(await screen.findByRole('switch', { name: 'Players pay by lifestyle' })).toBeTruthy();
  });

  // Purpose (M98, M99): a player has it only while they pay by it.
  it('is a player’s only while they pay by it', async () => {
    await given({ living: 'on' });
    const user = await open('player');
    expect(await services(user)).toEqual(['Lifestyle']);
    await user.click(screen.getByRole('button', { name: 'Lifestyle' }));
    expect(await screen.findByRole('radio', { name: /^Common/ })).toBeTruthy();
    cleanup();
    forgetCampaignSetting();
    world.tables.campaign_packs[0]!.option_choices = { living: 'off' };
    await open('player');
    const tile = await screen.findByRole('button', { name: 'Services' });
    await waitFor(() => expect(tile.getAttribute('aria-disabled')).toBe('true'));
  });
});

const INN_READS = ['town_rooms_left', 'town_nights_due', 'lifestyle_days_due'];

describe('what waits about a room or a day of living', () => {
  const waiting = () => ({
    town_rooms_left: [],
    town_nights_due: [],
    lifestyle_days_due: [{ actor_id: wren, day_id: 'day-1', name: 'Common', price: { sp: 2 }, dusk: 64800, room: null }],
  });

  // Purpose (TWN12; M144): the notice stands among the player's, over the card, and its tap opens the pop-up.
  it('stands on the player’s page of a town and opens', async () => {
    await given();
    answering(waiting());
    const user = await open('player');
    await user.click(await screen.findByRole('button', { name: 'Wren’s lifestyle is not paid.' }));
    expect(await screen.findByRole('dialog', { name: 'Wren’s lifestyle' })).toBeTruthy();
  });

  // Purpose (TWN12): the GM's stands among the GM's notices.
  it('stands on the GM’s page and opens', async () => {
    await given();
    answering(waiting());
    const user = await open('gm');
    await user.click(await screen.findByRole('button', { name: 'Wren’s lifestyle is not paid.' }));
    expect(await screen.findByRole('dialog', { name: 'Wren’s lifestyle' })).toBeTruthy();
  });

  // Purpose (TWN11): a room left behind waits while its guest is away, so a setting with rules of towns has the notices
  // with nobody in a town.
  it('is read with nobody in a town, where the setting has rules of towns', async () => {
    await given({ town: false, rules: { settlement: { services: [{ id: 'nets', name: 'Net mender', kind: 'other' }] } } });
    answering(waiting());
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    expect(await screen.findByRole('button', { name: 'Wren’s lifestyle is not paid.' })).toBeTruthy();
  });

  // Purpose (the count of requests, perf:count): a campaign whose setting says nothing of towns, with nobody in one, reads
  // nothing for it.
  it('is not read in a campaign with no towns', async () => {
    await given({ town: false });
    const asked = answering();
    for (const as of ['gm', 'player'] as const) {
      world.signInAs(as === 'gm' ? gmId : sam);
      const user = userEvent.setup();
      render(<Root db={world.db} />);
      await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
      if (as === 'player') await openTab(user, 'Scene');
      await screen.findByRole('button', { name: /^Caller/ });
      cleanup();
    }
    expect(asked.filter((name) => INN_READS.includes(name))).toEqual([]);
  });
});
