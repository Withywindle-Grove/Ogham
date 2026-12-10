// @vitest-environment jsdom
// Two weapons in hand (FX3-12, #822, ruling fx3-11; docs/specs/fixes-loop-3.md). On the Player tab of the shared P1
// character (Brannoch, the reed spear in hand, the eel knife pinned to At hand), against the stand-in database.
// Invented names only (hard rule 2). What it checks, in plain words:
//   1. Wield on a two-handed knife puts the spear away: the weapon in hand's blocks show the knife alone, and the
//      toast's Undo brings back what was in hand before (the spear in hand, the knife not).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let sam = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
/** Gives the knife's own copy `hands` (the pack's word for how many hands it takes). */
function knifeHands(hands: number) {
  const knife = lineOf('line-p1-knife');
  knife.item_data = { ...(knife.item_data as Record<string, unknown>), hands };
}
/** What is in hand now, as stored: the spear's and the knife's `equipped`. */
const inHandNow = () => ({ spear: lineOf('line-p1-spear').equipped, knife: lineOf('line-p1-knife').equipped });
const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));

/** Opens Brannoch's Player tab as Sam, settled. */
async function opened() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  expect(await screen.findByRole('region', { name: 'At hand' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}
/** The weapons the weapon in hand's blocks show, by name. */
function blocks(): string[] {
  const region = screen.queryByRole('region', { name: 'Weapon in hand' });
  if (!region) return [];
  return ['Reed spear', 'Eel knife'].filter((name) => within(region).queryAllByRole('button', { name: new RegExp(`^${name}`) }).length > 0);
}
async function wieldKnife(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(screen.getByRole('region', { name: 'At hand' })).getByRole('button', { name: 'Wield Eel knife' }));
  await waitFor(() => expect(world.tables.events.some((e) => e.type === 'inventory.equip')).toBe(true));
  await settle();
}

describe('two weapons in hand (FX3-12)', () => {
  // Purpose 1.
  it.fails('puts the spear away when the knife takes two hands, and Undo brings it back', async () => {
    knifeHands(2);
    const user = await opened();
    expect(blocks()).toEqual(['Reed spear']);
    await wieldKnife(user);
    expect(inHandNow()).toEqual({ spear: false, knife: true });
    await waitFor(() => expect(blocks()).toEqual(['Eel knife']));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(inHandNow()).toEqual({ spear: true, knife: false }));
    await settle();
    expect(blocks()).toEqual(['Reed spear']);
  });
});
