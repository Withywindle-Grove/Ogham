// @vitest-environment jsdom
// Time on the GM's page of a town (#2276; docs/specs/town.md, TWN13; mockup M75, approved 2026-12-27), in the whole app on
// the stand-in database. Invented places and rules only (hard rule 2). In plain words:
//   * ⋯ Advance time goes to dusk with one tap, on an expedition and between them, by the GM's own hours; its Undo puts the
//     clock back, and so does a roll back;
//   * the menu has no Start downtime, End downtime, +1 week or To day; a campaign in Downtime leaves it by Start expedition;
//   * the header names the session and no turn;
//   * away from a town the pop-up has no times of day.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { openTimeOptions, startExpedition, timeOption } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { advanceTimeAt } from '../testing/stepScene.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const HOUR = 3600;
const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, gm: { text: { blocks: [{ id: 'streets', p: 'Mud streets and reed roofs.' }] } } };
const HUT = { id: 'heron-hut', name: 'Heron Hut', type: 'location', gm: { text: { blocks: [{ id: 'door', p: 'The door is tied with reed.' }] } } };

let world: FakeWorld;
let gmId: string;
let campaign: string;
const clock = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
const row = () => world.tables.campaigns.find((c) => c.id === campaign)!;
const trips = () => world.tables.expeditions.filter((e) => e.ended_at === null && !e.undone);

beforeEach(() => {
  world = createFakeDb();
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
  for (const place of [TOWN, HUT]) world.tables.library_entries.push({ id: `entry-${place.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: place.id, name: place.name, data: place });
});
afterEach(cleanup);

/** The party at a place at 10:00, a session running: on an expedition, or after it `ended`. */
async function openAt(place: typeof TOWN | typeof HUT, { ended = false, downtime = false } = {}) {
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const gm = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const moved = await runCommand(createAppRegistry(), world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: place.id, name: place.name, data: place } });
  if (!moved.ok) throw new Error(moved.message);
  await world.db.rpc('start_session' as never, { campaign } as never);
  if (ended) {
    const trip = trips()[0]!;
    await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
  }
  if (downtime) Object.assign(row(), { mode: 'downtime' });
  clock().seconds = 10 * HOUR;
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('heading', { name: place.name, level: 2 });
  return user;
}
const sheet = async () => within(await screen.findByRole('dialog', { name: 'Advance time' }));
const times = (at: Awaited<ReturnType<typeof sheet>>) => within(at.getByRole('group', { name: 'Time of day' })).getAllByRole('button').map((b) => b.textContent);

describe('time on the GM’s page of a town', () => {
  // Purpose: one tap to dusk, by 18:00 where nobody set an hour; the row starts with what comes next; the toast's Undo puts it back.
  it.each([
    ['on an expedition', false, 'time.advanceBy'],
    ['between expeditions', true, 'time.advanceBy'],
  ])('goes to dusk %s, and Undo puts the clock back', async (_, ended, command) => {
    const user = await openAt(TOWN, { ended });
    await timeOption(user, 'Advance time');
    const pop = await sheet();
    expect(times(pop)).toEqual(['Midday', 'Dusk', 'Midnight', 'Dawn']);
    await user.click(pop.getByRole('button', { name: 'Dusk' }));
    await user.click(pop.getByRole('button', { name: 'Advance to dusk' }));
    await waitFor(() => expect(clock().seconds).toBe(18 * HOUR));
    expect(screen.queryByRole('dialog', { name: 'Advance time' })).toBeNull();
    expect(new Set(world.tables.events.filter((e) => e.target_table === 'campaign_clocks' && String(e.type).startsWith('time.')).map((e) => e.type))).toEqual(new Set([command]));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(clock().seconds).toBe(10 * HOUR));
  });

  // Purpose (twn-53): the GM's own hours are the pop-up's too; and the Scene's own roll back takes the whole move back.
  it("goes by the GM's own hours, and rolls back", async () => {
    row().settings = { ...(row().settings as object), dawnAndDusk: { dawn: 7 * HOUR, dusk: 11 * HOUR } };
    const user = await openAt(TOWN, { ended: true });
    await timeOption(user, 'Advance time');
    const pop = await sheet();
    expect(times(pop)).toEqual(['Dusk', 'Midday', 'Midnight', 'Dawn']);
    await user.click(pop.getByRole('button', { name: 'Dusk' }));
    await user.click(pop.getByRole('button', { name: 'Advance to dusk' }));
    await waitFor(() => expect(clock().seconds).toBe(11 * HOUR));
    await user.click(await advanceTimeAt(user, -1, 'hour'));
    await waitFor(() => expect(clock().seconds).toBe(10 * HOUR));
  });

  // Purpose (r72, twn-8): the town's menu has no downtime, and the header no turn, though an expedition counts turns.
  it('has no downtime in the menu and no turn in the header', async () => {
    const user = await openAt(TOWN);
    expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 1');
    await openTimeOptions(user);
    expect(screen.queryByRole('button', { name: /downtime/ })).toBeNull();
    cleanup();
    await openAt(HUT);
    await waitFor(() => expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 1, turn 61'));
  });

  // Purpose: a campaign that is in Downtime when these rows go still leaves it: Start expedition ends Downtime.
  it('in Downtime has no End downtime, +1 week or To day, and Start expedition ends it', async () => {
    const user = await openAt(TOWN, { ended: true, downtime: true });
    await openTimeOptions(user);
    for (const name of ['End downtime', '+1 week', 'To day']) expect(screen.queryByRole('button', { name })).toBeNull();
    await user.keyboard('{Escape}');
    await startExpedition(user);
    await waitFor(() => expect(row().mode).toBe('adventure'));
    expect(trips()).toHaveLength(1);
  });

  // Purpose: out of a town the pop-up stays as it was: no times of day, and it opens at 1.
  it('has no times of day away from a town', async () => {
    const user = await openAt(HUT);
    await timeOption(user, 'Advance time');
    const pop = await sheet();
    expect(pop.queryByRole('group', { name: 'Time of day' })).toBeNull();
    expect(pop.getByRole('button', { name: 'Advance 1 turn' })).toBeTruthy();
  });
});
