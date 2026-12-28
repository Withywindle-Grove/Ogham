// @vitest-environment jsdom
// A new campaign's first Scene (#2381; first-scene-drawing.png, approved by Francis 2026-12-28), clicked through like a
// person would, against the stand-in database. Invented names only. What it checks, in plain words:
//   * before the party has set out once, one card asks where and when, and no mentors, steps of play or table library show;
//   * Start puts the party at the place picked; with none picked it starts the session alone, and Where then sets out;
//   * the place picked is still there after a look at another tab, and it is forgotten once the party is there;
//   * a campaign that has set out before keeps its page between expeditions;
//   * Players leads to the Scene while nobody has joined, and the empty marching order leads to the invite form;
//   * a player with no approved character sees no Scene.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addPastExpedition } from '../testing/pastExpedition.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

function campaign() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  return { gm, id: world.addCampaign('The Ash Barrows', gm) };
}

async function open(person: string) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

async function openScene(gm: string) {
  const user = await open(gm);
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
    expect(localStorage.getItem('grimoire.firstPlace') ?? '{}').toBe('{}');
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
    await user.click(await screen.findByRole('button', { name: 'Set the date' }));
    expect(await screen.findByRole('button', { name: 'When: Day 1. Starts at 06:00' })).toBeTruthy();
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
