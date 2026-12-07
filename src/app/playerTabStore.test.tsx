// @vitest-environment jsdom
// The Player tab on the campaign store (perf P4, #728; docs/specs/performance-store.md, The read functions, Moving the
// screens, Seam 2; rulings pa-5, pa-9; sitting B ⚑ 6, ⚑ 17). Against the shared P1-like character (Brannoch). Invented
// names only (hard rule 2). What it checks, in plain words:
//   1. On a player's own Player tab, the hosted sheet, At hand and the casting status read their tables only inside the
//      store's two reads (the Scene's and the Player tab's); the tab's read is made, and the Scene's tables are not read
//      twice inside it.
//   2. A change the GM makes to the character's sheet reaches the tab with the campaign's tick: the GM approves a
//      waiting Max HP change, and the player gets the answer's toast and the new Max HP.
//   3. The GM's own screen never reads the Player tab's store (⚑ 17).
//   4. A refused Player tab read is the screen's one error with Try again (C11, ⚑ 6), and Try again opens it.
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
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The Player tab's own files and the hooks they read through: a read sent from one of them is on its own path. */
const TAB_FILES = ['/CharacterSheet.tsx', '/PackScreen.tsx', '/useCarriedLoad.ts', '/EquipWarning.tsx', '/PlayerAtHand.tsx', '/PlayerSheetParts.tsx'];
/** The tables those parts read that the store now holds (the setting rules, the campaign's settings and the log stay outside, pa-9). */
const STORE_TABLES = ['actors', 'character_alignments', 'field_definitions', 'companies', 'sheet_changes', 'inventory_lines', 'locations', 'character_play'];

/** Every rpc by name, every table read by name, and each read of a store table one of the tab's files sent on its own path. */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  const own: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    names.push(`from:${t}`);
    const stack = new Error().stack ?? '';
    const file = TAB_FILES.find((f) => stack.includes(f));
    if (file && !stack.includes('playerTabForPlayers') && !stack.includes('sceneForPlayers') && STORE_TABLES.includes(t)) own.push(`${t} from ${file}`);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return { own, rpc: (name: string) => names.filter((n) => n === `rpc:${name}`).length };
}

/** Opens Brannoch's campaign as `who`. */
async function open(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  return user;
}

/** The Player tab, opened and settled. */
async function opened() {
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  expect(await screen.findByRole('region', { name: 'At hand' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await act(async () => new Promise((done) => setTimeout(done, 300)));
}

describe('the Player tab on the campaign store (P4)', () => {
  // Purpose 1.
  it("reads the sheet's, At hand's and the casting status's tables only inside the store's reads", async () => {
    const reads = countReads();
    await open(sam);
    await opened();
    expect(reads.rpc('player_tab_for_players')).toBeGreaterThan(0);
    expect(reads.own).toEqual([]);
    // The weapon in hand and the pinned knife still come (from the store's lines).
    expect(within(screen.getByRole('region', { name: 'At hand' })).getByRole('button', { name: /^Eel knife/ })).toBeTruthy();
  });

  // Purpose 2.
  it("brings the GM's answer to a sheet change with the tick", async () => {
    const campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
    const hpMax = Number(world.tables.actors.find((a) => a.id === brannoch)!.hp_max);
    world.tables.sheet_changes.push({
      id: 'change-hp', campaign_id: campaign, actor_id: brannoch, requester_id: sam, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 4,
      status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
    });
    await open(sam);
    await opened();
    const reads = countReads();
    world.signInAs(gm);
    await act(async () => {
      await world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 });
    });
    world.signInAs(sam);
    expect(await screen.findByText(`Your GM approved Max HP ${hpMax + 4}.`)).toBeTruthy();
    expect(reads.rpc('player_tab_for_players')).toBeGreaterThan(0);
    expect(reads.own).toEqual([]);
  });

  // Purpose 3.
  it("keeps the GM's own screen off the Player tab's store", async () => {
    const reads = countReads();
    await open(gm);
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    expect(reads.rpc('player_tab_for_players')).toBe(0);
  });

  // Purpose 4.
  it('shows the one error with Try again on a refused read, and Try again opens the tab', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let refusing = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'player_tab_for_players' && refusing ? Promise.resolve({ data: { refused: true }, error: null }) : rpc(name, args)) as never);
    const user = await open(sam);
    const said = 'Couldn’t open this character. Check your connection and try again.';
    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
    refusing = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(said)).toBeNull());
  });
});
