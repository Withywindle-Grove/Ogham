// @vitest-environment jsdom
// A new campaign's first Scene (#2381; first-scene-standard-look-2.png, approved by Francis 2026-12-28), clicked through
// like a person would, against the stand-in database. Invented names only. What it checks, in plain words:
//   * before the party has set out once, it asks where and when, and no mentors, steps of play or table library show;
//   * When? sets the date and the time of day in one sheet, and is the only way on the page to do it;
//   * Start puts the party at the place picked; with none picked it starts the session alone, and Where then sets out;
//   * the place picked is still there after a look at another tab, and it is forgotten once the party is there;
//   * a campaign that has set out before keeps its page between expeditions;
//   * Players leads to the Scene while nobody has joined, and the empty marching order leads to the invite form;
//   * a player with no approved character sees no Scene.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addPastExpedition } from '../testing/pastExpedition.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { firstPlaceOf, keepFirstPlacesOf } from './firstPlace.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const ASKS = 'Where does the campaign start?';
let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  keepFirstPlacesOf(null);
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

function campaign() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  return { gm, id: world.addCampaign('The Ash Barrows', gm) };
}

async function open(person: string, db: Db = world.db) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

async function openScene(gm: string, db: Db = world.db) {
  const user = await open(gm, db);
  await openTab(user, 'Scene');
  return user;
}

const trips = (id: string) => world.tables.expeditions.filter((e) => e.campaign_id === id && !e.undone);

describe("a new campaign's first Scene (#2381)", () => {
  // Purpose: the card stands alone, and Start puts the party at the place picked, in one tap.
  it('asks where and when, with no mentors, steps of play or table library, and Start puts the party there', async () => {
    const { gm, id } = campaign();
    const user = await openScene(gm);
    expect(await screen.findByRole('heading', { name: ASKS })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'When?' })).toBeTruthy();
    expect(screen.queryByText('Mentors')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Table library ›' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Sequence of play' })).toBeNull();

    await typePlace(user, 'Heron Landing', /^Where: /);
    expect(await screen.findByRole('button', { name: 'Where: Heron Landing' })).toBeTruthy();
    expect(trips(id)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await waitFor(() => expect(trips(id)).toHaveLength(1));
    expect(world.tables.sessions).toHaveLength(1);
    expect(await screen.findByRole('heading', { name: 'Heron Landing' })).toBeTruthy();
    expect(screen.queryByText(ASKS)).toBeNull();
  });

  // Purpose (the review of PR 2451, finding 1; hard rule 5): players may not know the place yet, so it is never written on
  // the device, and it goes when the GM signs out.
  it('keeps the place picked off the device, and forgets it when another person signs in', async () => {
    const { gm, id } = campaign();
    const user = await openScene(gm);
    await screen.findByText(ASKS);
    await typePlace(user, 'Heron Landing', /^Where: /);
    await screen.findByRole('button', { name: 'Where: Heron Landing' });
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Heron Landing');
    expect(firstPlaceOf(id)).toMatchObject({ kind: 'other', name: 'Heron Landing' });
    keepFirstPlacesOf(gm);
    expect(firstPlaceOf(id)).not.toBeNull();
    keepFirstPlacesOf('somebody-else');
    expect(firstPlaceOf(id)).toBeNull();
  });

  // Purpose (the review, finding 6): when the session starts and the expedition does not, the place is not lost: Where
  // opens Start expedition with it already picked, and Start there sets out and forgets it.
  it('keeps the place when only the session could start, and Where hands it to Start expedition', async () => {
    const { gm, id } = campaign();
    let failing = true;
    const refuses = (name: string, args: unknown) => (failing && name === 'start_expedition' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : world.db.rpc(name as never, args as never));
    const user = await openScene(gm, new Proxy(world.db, { get: (of, key) => (key === 'rpc' ? refuses : Reflect.get(of, key)) }) as Db);
    await screen.findByText(ASKS);
    await typePlace(user, 'Heron Landing', /^Where: /);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1');
    expect(trips(id)).toHaveLength(0);
    failing = false;
    await user.click(await screen.findByRole('button', { name: 'Where: Heron Landing' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Start expedition' }));
    expect(sheet.getByRole('button', { name: 'Where: Heron Landing' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(trips(id)).toHaveLength(1));
    expect(firstPlaceOf(id)).toBeNull();
  });

  // Purpose (the review, finding 2): End downtime is the GM's word that the party is in town, so the town's page comes.
  it('gives way to the town when the GM ends downtime', async () => {
    const { gm, id } = campaign();
    Object.assign(world.tables.campaigns.find((c) => c.id === id)!, { mode: 'adventure' });
    await openScene(gm);
    expect(await screen.findByRole('button', { name: 'Table library ›' })).toBeTruthy();
    expect(screen.queryByText(ASKS)).toBeNull();
  });

  // Purpose: a place is not needed to start. The card stays, and Where then opens the sheet that sets out.
  it('starts the session alone with no place picked; Where then opens Start expedition', async () => {
    const { gm, id } = campaign();
    const user = await openScene(gm);
    await screen.findByText(ASKS);
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1');
    expect(trips(id)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Where: Pick a Location' }));
    expect(await screen.findByRole('dialog', { name: 'Start expedition' })).toBeTruthy();
  });

  // Purpose: the hour play starts is set from When, and the row then says it.
  it('When sets the hour play starts, and says it', async () => {
    const { gm } = campaign();
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: /^When: Day 1\. / }));
    await user.click(await screen.findByRole('button', { name: 'Set the time' }));
    expect(await screen.findByRole('button', { name: 'When: Day 1. Starts at 06:00' })).toBeTruthy();
  });

  // Purpose (Francis, 2026-12-28, 22:12 UTC): with a calendar, When sets the date and the time in one sheet, and both can
  // be changed there again before Start; the header's day is words only, so there is one way to do it.
  it('When sets the date and the time together, and changes them again; the header has no second way', async () => {
    const { gm, id } = campaign();
    world.tables.packs.push({ id: 'pack-ash', owner_user_id: gm, campaign_id: null, name: 'Ash rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({
      id: 'e-ash', pack_id: 'pack-ash', kind: 'calendar', pack_entry_id: 'ash-reckoning', name: 'Ash reckoning',
      data: { id: 'ash-reckoning', name: 'Ash reckoning', months: [{ name: 'Frostwane', days: 30, season: 'winter' }, { name: 'Reedmonth', days: 30, season: 'spring' }] },
    });
    world.tables.campaign_packs.push({ id: 'link-ash', campaign_id: id, pack_id: 'pack-ash', option_choices: {}, overrides: {}, priority: 1 });
    const user = await openScene(gm);
    const set = async (row: string, day: string) => {
      await user.click(await screen.findByRole('button', { name: row }));
      const sheet = within(await screen.findByRole('dialog', { name: /Set the date$/ }));
      await user.clear(sheet.getByLabelText('Day'));
      await user.type(sheet.getByLabelText('Day'), day);
      await user.click(sheet.getByRole('button', { name: 'Set the date' }));
    };
    await set('When: Day 1. Set the date and the time of day', '14');
    expect(await screen.findByRole('button', { name: 'When: Day 1, 14 Frostwane. Starts at 06:00' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Day 1/ })).toBeNull();
    await set('When: Day 1, 14 Frostwane. Starts at 06:00', '20');
    expect(await screen.findByRole('button', { name: 'When: Day 1, 20 Frostwane. Starts at 06:00' })).toBeTruthy();
    expect(world.tables.campaigns.find((c) => c.id === id)!.settings).toMatchObject({ calendarStart: { month: 1, day: 20 }, startTime: { hour: 6, minute: 0 } });
    // Once the clock has moved the start is no longer asked (the review, finding 10): the row moves the time on instead.
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Next day' }));
    await user.click(await screen.findByRole('button', { name: 'When: Day 2, 21 Frostwane. Move the time on' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /Set the date$/ })).toBeNull();
  });

  // Purpose (the review of PR 2451, finding 8): a pack's own start date shows at once; a change of the time alone saves
  // the time alone, so the campaign still follows its pack's date.
  it("shows the pack's own date, and a change of the time saves no date", async () => {
    const { gm, id } = campaign();
    world.tables.packs.push({ id: 'pack-ash', owner_user_id: gm, campaign_id: null, name: 'Ash rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({
      id: 'e-ash', pack_id: 'pack-ash', kind: 'calendar', pack_entry_id: 'ash-reckoning', name: 'Ash reckoning',
      data: { id: 'ash-reckoning', name: 'Ash reckoning', months: [{ name: 'Frostwane', days: 30, season: 'winter' }, { name: 'Reedmonth', days: 30, season: 'spring' }], defaultStart: { month: 2, day: 3 } },
    });
    world.tables.campaign_packs.push({ id: 'link-ash', campaign_id: id, pack_id: 'pack-ash', option_choices: {}, overrides: {}, priority: 1 });
    const user = await openScene(gm);
    await user.click(await screen.findByRole('button', { name: /^When: Day 1, 3 Reedmonth/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Set the date' }));
    await user.click(sheet.getByRole('button', { name: 'Raise Hour' }));
    await user.click(sheet.getByRole('button', { name: 'Set the date' }));
    expect(await screen.findByRole('button', { name: 'When: Day 1, 3 Reedmonth. Starts at 07:00' })).toBeTruthy();
    const settings = world.tables.campaigns.find((c) => c.id === id)!.settings as Record<string, unknown>;
    expect(settings.startTime).toEqual({ hour: 7, minute: 0 });
    expect(settings.calendarStart).toBeUndefined();
  });

  // Purpose: a GM who picks a place and goes to invite players finds the place still picked.
  it('keeps the place picked after a look at Players', async () => {
    const { gm } = campaign();
    const user = await openScene(gm);
    await screen.findByText(ASKS);
    await typePlace(user, 'Heron Landing', /^Where: /);
    await user.click(await screen.findByRole('button', { name: 'Invite a player ›' }));
    expect(await screen.findByRole('button', { name: 'Make invite link' })).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Go to the Scene ›' }));
    expect(await screen.findByRole('button', { name: 'Where: Heron Landing' })).toBeTruthy();
  });

  // Purpose: only a campaign that never set out has the card; between expeditions the page is as it was.
  it('is not shown to a campaign that has set out before', async () => {
    const { gm, id } = campaign();
    addPastExpedition(world, id);
    await openScene(gm);
    expect(await screen.findByRole('button', { name: 'Table library ›' })).toBeTruthy();
    expect(await screen.findByText('Mentors')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Sequence of play' })).toBeTruthy();
    expect(screen.queryByText(ASKS)).toBeNull();
  });
});

describe('a player who joined (#2381)', () => {
  // Purpose: with no approved character there is no Scene to open: the player is offered to make one, or told it waits.
  it.each([['none'], ['pending']] as const)('sees no Scene with their character: %s', async (approval) => {
    const { id } = campaign();
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    world.addMember(id, sam, 'player');
    if (approval === 'pending') world.addCharacter(id, 'Wren', { ownerId: sam, approval: 'pending' });
    await open(sam);
    expect(await screen.findByRole('button', { name: /character/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Scene' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Scene' })).toBeNull();
  });

  // Purpose: once the character is approved the player lands on the Player tab, not on the Scene.
  it('lands on the Player tab with an approved character', async () => {
    const { id } = campaign();
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    world.addMember(id, sam, 'player', world.addCharacter(id, 'Wren', { ownerId: sam }));
    await open(sam);
    await waitFor(() => expect(document.querySelector('.player__tab--page')).toBeTruthy());
  });
});
