// @vitest-environment jsdom
// End expedition's pop-up (#2251, #2496; docs/specs/town.md, TWN6; the drawing `near-and-tree`). On the stand-in
// database; invented names and rules only.
//   Away from a town, ⋯'s End expedition opens the pop-up "Where does the party end up?": the places to pick, New place,
//   Transit time in whole days, Cancel · End expedition. With no place it ends nothing and says why. Ending puts who went
//   at the place and moves the clock by the days, in one line with one Undo (the toast's, the end card's and the log's
//   leave the same state). In a town it ends there at once, with no pop-up. This campaign has no pack with places: the
//   nearest place and the path have their own tests (`endExpeditionPlaces.test.tsx`).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { openDepart, startExpedition, timeOption } from '../testing/depart.ts';
import { endAtSettlement, endButton, endSheet, openEndCard, typeEndPlace } from '../testing/endExpedition.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PICK_WHERE_FIRST } from './EndExpedition.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const DAY = 24 * 3600;

/** A GM and one player's character (Wren), at 06:00. */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  const row = () => world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  row().seconds = 6 * 3600;
  const placeNow = () => {
    const visit = world.tables.group_places.filter((g) => g.campaign_id === campaign && !g.undone && !g.left_by).at(-1);
    return world.tables.places.find((p) => p.id === visit?.place_id)?.name;
  };
  return { gm, campaign, clock: () => Number(row().seconds), trip: () => world.tables.expeditions.at(-1)!, placeNow };
}

type User = ReturnType<typeof userEvent.setup>;

/** The GM's Scene, on an expedition at a place typed into Where?. */
async function setOut(gm: string, where: string): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1');
  await typePlace(user, where, /^Where: /, await openDepart(user));
  await startExpedition(user);
  await screen.findByRole('heading', { name: where });
  return user;
}

async function openEnd(user: User) {
  await timeOption(user, 'End expedition');
  return endSheet();
}

const endEvents = (type: string) => world.tables.events.filter((e) => e.type === type && e.target_table === 'expeditions');

describe("End expedition's pop-up", () => {
  // Purpose: with no place to pick from, the pop-up holds New place's field, Transit time at "No time", and Cancel · End
  // expedition in one row, End expedition in the main colour, each with an icon. The older second pop-up "Where?" is gone,
  // and there is no Asynchronous switch (MT4).
  it('draws New place, Transit time, and Cancel · End expedition, with no second pop-up and no Asynchronous', async () => {
    const { gm } = table();
    const user = await setOut(gm, 'The Old Mill');
    const sheet = await openEnd(user);
    expect(await sheet.findByRole('textbox', { name: 'New place' })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /^Where: / })).toBeNull();
    expect(sheet.getByRole('group', { name: 'Transit time' }).textContent).toContain('No time');
    expect(sheet.queryByRole('switch')).toBeNull();
    const cancel = sheet.getByRole('button', { name: 'Cancel' });
    const end = sheet.getByRole('button', { name: 'End expedition' });
    expect(cancel.nextElementSibling).toBe(end);
    expect(end.className).toContain('button-primary');
    expect(end.querySelector('svg')).toBeTruthy();
    expect(cancel.querySelector('svg')).toBeTruthy();
  });

  // Purpose: with no place picked, End expedition stays tappable, ends nothing and says why (hard rule 10); Cancel ends
  // nothing either.
  it('with no place, End expedition says why and ends nothing; Cancel ends nothing', async () => {
    const { gm, trip } = table();
    const user = await setOut(gm, 'The Old Mill');
    const end = (await openEnd(user)).getByRole('button', { name: 'End expedition' });
    expect(end.hasAttribute('disabled')).toBe(false);
    await user.click(end);
    const why = (await screen.findByText(PICK_WHERE_FIRST.title)).closest('[role="status"]')!;
    expect(why.textContent).toContain(PICK_WHERE_FIRST.words);
    // The next tap anywhere only closes what it says.
    await user.click(end);
    await waitFor(() => expect(screen.queryByText(PICK_WHERE_FIRST.title)).toBeNull());
    await user.click((await endSheet()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Where does the party end up?' })).toBeNull());
    expect(trip().ended_at).toBeNull();
    expect(endEvents('expedition.endAt')).toHaveLength(0);
  });

  // Purpose: New place makes a settlement of the typed name, and the main button names it; the days move the clock; the
  // party stands there; one command.
  it('ends at a typed settlement, two days later, in one line', async () => {
    const { gm, clock, trip, placeNow } = table();
    const user = await setOut(gm, 'The Old Mill');
    const before = clock();
    const sheet = await openEnd(user);
    await user.click(sheet.getByRole('button', { name: 'More Transit time' }));
    await user.click(sheet.getByRole('button', { name: 'More Transit time' }));
    expect(sheet.getByRole('group', { name: 'Transit time' }).textContent).toContain('2 days');
    await typeEndPlace(user, 'Fenwick');
    expect(endButton(sheet).textContent).toBe('End at Fenwick');
    await endAtSettlement(user);
    expect(await openEndCard(user)).toBeTruthy();
    expect(clock()).toBe(before + 2 * DAY);
    expect(trip().ended_at).toBe(clock());
    expect(placeNow()).toBe('Fenwick');
    expect(world.tables.places.find((p) => p.name === 'Fenwick')!.settlement).toBeTruthy();
    expect(endEvents('expedition.endAt')).toHaveLength(1);
    expect(endEvents('expedition.end')).toHaveLength(0);
  });

  // Purpose: in a town End expedition ends at once, there, with the old command: no pop-up, no time passes.
  it('in a town ends at once, with no pop-up', async () => {
    const { gm, clock, trip, placeNow } = table();
    const user = await setOut(gm, 'The Old Mill');
    await user.click((await openEnd(user)).getByRole('button', { name: 'Cancel' }));
    const mill = world.tables.places.find((p) => p.name === 'The Old Mill')!;
    await world.db.from('places').update({ safety: 'safe', version: Number(mill.version) }).eq('id', String(mill.id));
    // Marked Safe, it is a town. The stand-in looks at the first start only now, so the arrival (#2844) lies over the page.
    await user.click(within(await screen.findByRole('dialog', { name: 'The Old Mill' }, { timeout: 3000 })).getByRole('button', { name: 'Not now' }));
    // The town's own page (#2246), its card named by the place.
    await screen.findByRole('region', { name: 'The Old Mill' }, { timeout: 3000 });
    const before = clock();
    await timeOption(user, 'End expedition');
    await waitFor(() => expect(trip().ended_at).toBe(before));
    expect(screen.queryByRole('dialog', { name: 'Where does the party end up?' })).toBeNull();
    expect(placeNow()).toBe('The Old Mill');
    expect(endEvents('expedition.end')).toHaveLength(1);
    expect(endEvents('expedition.endAt')).toHaveLength(0);
  });

  // Purpose: each door to Undo (the toast, the end card, the log) leaves the same state: the expedition under way, the
  // clock back, the party where it was.
  it.each(['toast', 'card', 'log'] as const)("the %s's Undo puts back the expedition, the clock and the place", async (door) => {
    const { gm, campaign, clock, trip, placeNow } = table();
    const user = await setOut(gm, 'The Old Mill');
    const before = clock();
    await user.click((await openEnd(user)).getByRole('button', { name: 'More Transit time' }));
    await endAtSettlement(user);
    await waitFor(() => expect(trip().ended_at).toBe(before + DAY));
    if (door === 'toast') {
      const toast = (await screen.findByText(/^Expedition ended\./, { selector: '.toast__text' })).closest('.toast') as HTMLElement;
      await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    } else if (door === 'card') {
      await user.click(within(await openEndCard(user)).getByRole('button', { name: 'Undo ending the expedition' }));
    } else {
      const done = await undoNewestFromLog(world, { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, campaign, 'expedition.endAt');
      expect(done.ok).toBe(true);
    }
    await waitFor(() => expect(trip().ended_at).toBeNull());
    expect(clock()).toBe(before);
    expect(placeNow()).toBe('The Old Mill');
  });
});
