// @vitest-environment jsdom
// The Encounter tile of the GM's page of a town (#2277; docs/specs/town.md, TWN13; mockup M76, approved 2026-12-27), in the
// whole app on the stand-in database. Invented places, tables and creatures only (hard rule 2). In plain words:
//   * the tile glows while a check is due, on an expedition and after it; a roll ends it at the tap, and Undo lights it;
//   * the pop-up lists a table for each check that has one, Start an encounter, and the switch;
//   * with no check in the setting: Start an encounter alone, and no glow; with a check of no table: a glow and no row;
//   * the table opens in the pop-up, with Back; a creature's ⓘ opens its stat block; an ended row is struck through;
//   * the switch is the town's own Encounters switch; off, nothing glows;
//   * a refused roll and a refused switch say so and change nothing.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;

const MARSH = { id: 'marsh', name: 'The Low Marsh', type: 'region' };
const OWN = { chance: { die: 'd6', on: [1] }, tableId: 'on-the-quay', atNight: { tableId: 'after-the-bell' } };
const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', parentId: 'marsh', settlement: { size: 'small town' }, gm: { text: { blocks: [{ id: 'streets', p: 'Mud streets and reed roofs.' }] } } };
const DAY = { id: 'quay', name: 'Trouble on the quay', parts: ['morning', 'afternoon'] };
const NIGHT = { id: 'bell', name: 'After the bell', parts: ['night'] };

const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind, pack_entry_id: data.id, name: data.name, data });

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
  world.signInAs(gmId);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  entry('location', MARSH);
  entry('table', { id: 'on-the-quay', name: 'On the quay', die: 'd4', rows: [{ min: 1, max: 2, result: 'A ferryman who wants his pole back' }, { min: 3, max: 4, result: '[[mark:b|Mud heron]]', count: '1d3', statBlockId: 'mud-heron' }] });
  entry('table', { id: 'after-the-bell', name: 'When the bell has rung', die: 'd4', rows: [{ min: 1, max: 4, result: 'A light on the water' }] });
  entry('statBlock', { id: 'mud-heron', name: 'Mud heron', description: 'Tall, grey and patient.' });
});
afterEach(cleanup);

type User = ReturnType<typeof userEvent.setup>;
/** The party in Reedmouth at an hour of the day, the setting with these checks, on an expedition or after it; the page open. */
async function openTown({ checks = [DAY, NIGHT], own = OWN, hour = 10, between = false, contents }: { checks?: object[]; own?: object | null; hour?: number; between?: boolean; contents?: object[] } = {}): Promise<User> {
  const town = { ...TOWN, ...(own ? { encounterCheck: own } : {}), ...(contents ? { contents } : {}) };
  entry('location', town);
  entry('rulesSet', { id: 'reed-rules', name: 'Reed rules', betweenAdventures: { checks } });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await world.db.rpc('start_session' as never, { campaign } as never);
  const gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const moved = await runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: town.id, name: town.name, data: town } });
  if (!moved.ok) throw new Error(moved.message);
  if (between) {
    const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
    await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
  }
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = hour * 3600;
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('heading', { name: 'Reedmouth', level: 2 });
  await screen.findByText('Mud streets and reed roofs.');
  return user;
}
const DUE = 'Encounter: a check is due';
const glows = () => screen.findByRole('button', { name: DUE });
const quiet = () => waitFor(() => expect(screen.getByRole('button', { name: 'Encounter' }).className).not.toContain('glowing'));
async function openPopUp(user: User) {
  await user.click(screen.getByRole('button', { name: /^Encounter(: a check is due)?$/ }));
  return within(await screen.findByRole('dialog', { name: 'Encounter' }));
}
const taps = (sheet: ReturnType<typeof within>) => sheet.getAllByRole('button').map((b: HTMLElement) => b.getAttribute('aria-label') ?? b.textContent);
const rolled = () => world.tables.check_results.filter((r) => !r.undone);

describe('the Encounter tile of a town', () => {
  // Purpose (M76): each part of the day has its table; Start an encounter and the switch are always there with checks.
  it('lists the two tables, Start an encounter and the switch', async () => {
    const user = await openTown();
    const sheet = await openPopUp(user);
    expect(await sheet.findByRole('button', { name: 'Encounters, day' })).toBeTruthy();
    expect(taps(sheet)).toEqual(['Close', 'Encounters, day', 'Encounters, day: rolled, no encounter', 'Encounters, night', 'Encounters, night: rolled, no encounter', 'Start an encounter']);
    expect(sheet.getByRole('switch', { name: 'Encounter checks' }).getAttribute('aria-checked')).toBe('true');
  });

  // Purpose (#2446): in a town too, Location leaves out a creature that the pack marks as met only by chance.
  it('offers in Location only who is there, not who is met by chance', async () => {
    entry('statBlock', { id: 'reed-eel', name: 'Reed eel', description: 'Long and quick.' });
    const user = await openTown({ contents: [{ statBlockId: 'mud-heron', count: 4, ifMet: true }, { statBlockId: 'reed-eel', count: 2 }] });
    await user.click((await openPopUp(user)).getByRole('button', { name: 'Start an encounter' }));
    await user.click(await screen.findByRole('button', { name: 'Location' }));
    const people = within(await screen.findByRole('group', { name: 'Who they meet' }));
    expect(people.getAllByRole('checkbox').map((who) => who.textContent)).toEqual([expect.stringContaining('Reed eel')]);
  });

  // Purpose: a setting with one check lists its table alone, and glows in its part of the day only.
  it('has the night alone for a setting with a night check alone', async () => {
    const user = await openTown({ checks: [NIGHT] });
    const sheet = await openPopUp(user);
    expect(await sheet.findByRole('button', { name: 'Encounters, night' })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Encounters, day' })).toBeNull();
    await quiet();
  });

  // Purpose: with no check there is no row, no switch and no glow; an encounter can still start.
  it('has Start an encounter alone with no check in the setting', async () => {
    const user = await openTown({ checks: [] });
    const sheet = await openPopUp(user);
    expect(taps(sheet)).toEqual(['Close', 'Start an encounter']);
    expect(sheet.queryByRole('switch')).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Start an encounter' }));
    expect(await screen.findByRole('group', { name: 'Start from' })).toBeTruthy();
    await quiet();
  });

  // Purpose: a check that nobody gave a table still asks to be rolled; the pop-up has no table to show.
  it('glows for a check with no table, and lists none', async () => {
    const user = await openTown({ own: null });
    await glows();
    const sheet = await openPopUp(user);
    expect(taps(sheet)).toEqual(['Close', 'Start an encounter']);
    expect(sheet.getByRole('switch', { name: 'Encounter checks' })).toBeTruthy();
  });

  // Purpose (the last review, 26): a table that no pack here has is told by its check's name, never by the pack's id.
  it('says by the check’s name that its table is missing', async () => {
    const user = await openTown({ own: { ...OWN, tableId: 'lost-table' } });
    const sheet = await openPopUp(user);
    expect(await sheet.findByText('Trouble on the quay: its table isn’t in your setting rules.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('lost-table');
  });

  // Purpose (TWN13): the roll ends the glow, the encounter waits, and Undo takes both back.
  it('records the row that the GM taps, and Undo lights the tile again', async () => {
    const user = await openTown();
    await glows();
    const list = await openPopUp(user);
    await user.click(await list.findByRole('button', { name: 'Encounters, day' }));
    const table = within(await screen.findByRole('dialog', { name: 'Encounters, day' }));
    expect(table.getByText('On the quay')).toBeTruthy();
    expect(table.getByText('1 in 6')).toBeTruthy();
    await user.click(table.getByRole('radio', { name: /Mud heron/ }));
    await quiet();
    await waitFor(() => expect(rolled()).toMatchObject([{ outcome: 'hit', source: 'location', name: 'Trouble on the quay', table_id: 'entry-on-the-quay', roll: '3–4', revealed: false }]));
    await waitFor(() => expect(world.tables.waiting_encounters.filter((w) => !w.undone)).toHaveLength(1));
    // The encounter's own card stands over the place, and goes with its roll.
    const cardStands = () => within(document.querySelector<HTMLElement>('.town-page__area[data-area="card"]')!).queryAllByText(/Mud heron/).length > 0;
    await waitFor(() => expect(cardStands()).toBe(true));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await glows();
    expect(rolled()).toEqual([]);
    await waitFor(() => expect(cardStands()).toBe(false));
  });

  // Purpose: most rolls bring nobody: the die at the row's end answers the check in one tap.
  it('ends the glow with the die, and no encounter waits', async () => {
    const user = await openTown({ hour: 22 });
    await glows();
    const sheet = await openPopUp(user);
    await user.click(await sheet.findByRole('button', { name: 'Encounters, night: rolled, no encounter' }));
    expect(await screen.findByText('Encounters, night: no encounter')).toBeTruthy();
    await quiet();
    expect(rolled()).toMatchObject([{ outcome: 'miss', name: 'After the bell' }]);
    expect(world.tables.waiting_encounters).toEqual([]);
  });

  // Purpose (F11): Back returns to the list; the creature's words open over the table, which stays.
  it('opens a creature’s stat block from its row, and goes back to the list', async () => {
    const user = await openTown();
    const list = await openPopUp(user);
    await user.click(await list.findByRole('button', { name: 'Encounters, day' }));
    await user.click(await screen.findByRole('button', { name: 'Mud heron, 1d3: read it' }));
    expect(await screen.findByText('Tall, grey and patient.')).toBeTruthy();
    expect(rolled()).toEqual([]);
    const open = screen.getAllByRole('dialog');
    await user.click(within(open[open.length - 1]!).getByRole('button', { name: 'Close' }));
    await user.click(await screen.findByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('dialog', { name: 'Encounter' })).toBeTruthy();
  });

  // Purpose: Fight on a creature read from the table opens its encounter, and leaves no pop-up over it.
  it('closes the pop-up when a creature of its table is fought', async () => {
    const user = await openTown();
    await user.click(await (await openPopUp(user)).findByRole('button', { name: 'Encounters, day' }));
    await user.click(await screen.findByRole('button', { name: 'Mud heron, 1d3: read it' }));
    await user.click(await screen.findByRole('button', { name: 'Fight' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounters, day' })).toBeNull());
    await waitFor(() => expect(world.tables.waiting_encounters.filter((w) => !w.undone)).toHaveLength(1));
  });

  // Purpose: the switch is the Scene's own Encounters switch, kept for the town; off, the tile stays quiet.
  it('turns the town’s checks off and on', async () => {
    const user = await openTown();
    await glows();
    const sheet = await openPopUp(user);
    await user.click(await sheet.findByRole('switch', { name: 'Encounter checks' }));
    await waitFor(() => expect(world.tables.place_rule_switches).toMatchObject([{ which: 'encounters', entry_id: 'reedmouth', value: false }]));
    expect(sheet.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await quiet();
    await user.click((await openPopUp(user)).getByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await glows();
  });

  // Purpose (twn-54): between expeditions the checks go on; "rolled, no encounter" is kept with nobody asked. A row rolled
  // asks who is in it (townWho.test.tsx, #2278).
  it('glows and records after the expedition too', async () => {
    const user = await openTown({ between: true });
    await glows();
    const sheet = await openPopUp(user);
    await user.click(sheet.getByRole('button', { name: 'Encounters, day: rolled, no encounter' }));
    await quiet();
    await waitFor(() => expect(rolled()).toMatchObject([{ outcome: 'miss' }]));
    expect(world.tables.waiting_encounters).toEqual([]);
  });

  // Purpose: what isn't saved says so, and the tile and the switch stay as they were.
  it('puts the glow and the switch back when they aren’t saved', async () => {
    const user = await openTown();
    await glows();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (['record_check', 'set_place_rule_switch'].includes(name) ? Promise.resolve({ data: null, error: { message: 'Held for a backup.' } }) : rpc(name, args)) });
    const sheet = await openPopUp(user);
    await user.click(await sheet.findByRole('switch'));
    await waitFor(() => expect(sheet.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
    await user.keyboard('{Escape}');
    await user.click(within(await screen.findByRole('dialog', { name: 'Encounter' })).getByRole('button', { name: 'Encounters, day: rolled, no encounter' }));
    expect(await screen.findByText(/The check for Encounters, day wasn’t saved/)).toBeTruthy();
    await glows();
    expect(rolled()).toEqual([]);
  });
});
