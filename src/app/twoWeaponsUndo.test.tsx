// @vitest-environment jsdom
// Two weapons in hand (FX3-12, #822, ruling fx3-11; docs/specs/fixes-loop-3.md), the rest of its screen tests beside
// twoWeapons.test.tsx (the fault's first test, kept as committed on the fix branch). On the Player tab of the shared P1
// character (Brannoch, the reed spear in hand, the eel knife pinned to the tab), against the stand-in database.
// Invented names only (hard rule 2). What it checks, in plain words:
//   1. Wield on the knife beside the spear, neither saying how many hands it takes, keeps both in hand, and the weapon
//      in hand's blocks show each (the #819 report's "neither": both had gone to the blocks above the pinned rows, as pib-2 has it).
//   2. The log's Undo of a Wield that put the spear away (the log's one line, its request) leaves the same state as the
//      toast's Undo: the spear in hand and the knife not; the log's line names the Wield and the spear put away (sc-4).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../core/events.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registry() };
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
  expect(await screen.findByRole('region', { name: 'Pinned' })).toBeTruthy();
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
  await user.click(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: 'Wield Eel knife' }));
  await waitFor(() => expect(world.tables.events.some((e) => e.type === 'inventory.equip')).toBe(true));
  await settle();
}

describe('two weapons in hand (FX3-12), more', () => {
  // Purpose 1.
  it('keeps both one-handed weapons in hand, and shows each', async () => {
    const user = await opened();
    await wieldKnife(user);
    expect(inHandNow()).toEqual({ spear: true, knife: true });
    await waitFor(() => expect(blocks()).toEqual(['Reed spear', 'Eel knife']));
  });

  // Purpose 2.
  it('undoes the Wield and its put-away from the log as the toast does', async () => {
    knifeHands(2);
    const user = await opened();
    await wieldKnife(user);
    expect(inHandNow()).toEqual({ spear: false, knife: true });
    const campaignId = String(world.tables.actors.find((a) => a.id === lineOf('line-p1-knife').actor_id)!.campaign_id);
    const me: CurrentUser = { id: sam, roles: { [campaignId]: 'player' } };
    world.signInAs(sam);
    const log = await loadLog(world.db, campaignId);
    const entry = groupEntries(log!.events).find((e) => e.main.type === 'inventory.equip')!;
    expect(entry.events).toHaveLength(2);
    expect(describeEntry(entry, await loadLogNames(world.db, campaignId, sam), createAppRegistry())).toBe('You equipped Eel knife; Reed spear put away.');
    const undone = await runCommand(createAppRegistry(), world.db, me, undoChange, { campaignId, eventId: entry.main.id, authorUserId: sam });
    expect(undone.ok).toBe(true);
    // The toast's Undo leaves this (twoWeapons.test.tsx, purpose 1).
    expect(inHandNow()).toEqual({ spear: true, knife: false });
  });
});
