// @vitest-environment jsdom
// The readers every tab of a player mounts, on the campaign store (perf P3b, #727; docs/specs/performance-store.md,
// The store (the five shared readers), Seam 2; rulings pa-5, pa-9; sitting B ⚑ 17, ⚑ 18). Invented names only (hard
// rule 2). What it checks, in plain words:
//   1. On a player's own screen, Messaging, the Player screen's own reads and the store half of what is new on the pack
//      read their tables only inside the store's one read (public.scene_for_players), on every tab.
//   2. The player's messages and their unread count come from the store, and a message the GM sends reaches the count
//      with the campaign's tick.
//   3. The top row's heading comes from the store: a rename reaches it with the tick, and the heading is never read on
//      its own.
//   4. The GM's own screen keeps its own reads and never reads the store (⚑ 17).
//   5. A refused read empties the heading (⚑ 18).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { TopRow } from './TopRow.tsx';

const headings = vi.hoisted(() => ({ read: 0 }));
vi.mock('../core/myCampaigns.ts', async () => {
  const actual = await vi.importActual<typeof import('../core/myCampaigns.ts')>('../core/myCampaigns.ts');
  return {
    ...actual,
    // The top row's own read only (the character list's heading is another reader's).
    loadCampaignHeading: async (...args: Parameters<typeof actual.loadCampaignHeading>) => {
      if (new Error().stack?.includes('TopRow')) headings.read += 1;
      return actual.loadCampaignHeading(...args);
    },
  };
});
vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  headings.read = 0;
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A table of two: the GM Priya and Sam, whose Wren carries a lantern and has one message from the GM, unread. */
function table() {
  gm = world.addPerson('priya@weirs.example', 'Priya');
  sam = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Eel Weirs', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.inventory_lines.push({
    id: 'line-lantern', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Eel-skin lantern', category: 'gear', weight_coin: 10, slots: 1, stack: 1, qty: 1,
    container_line_id: null, equipped: false, how_got: 'bought', item_data: {}, version: 1, created_at: '2026-12-01T10:00:00Z',
  });
  message('The weir gate sticks at the third turn.', '2026-12-01T11:00:00Z');
}

/** A message from the GM to Wren, unread. */
function message(body: string, at: string) {
  world.tables.messages.push({
    id: crypto.randomUUID(), campaign_id: campaign, actor_id: wren, player_user_id: sam, from_gm: true, sender_user_id: gm, body, attachment_name: null,
    attachment_type: null, attachment_size: null, disappears: false, read_at: null, undone: false, created_at: at, updated_at: at,
  });
}

/**
 * The files of the shared readers and the hooks they moved, which a read sent on their own path starts in. Not
 * EquipWarning.tsx: the hosted sheet's worn gear (CharacterSheet.tsx, P4's) reads its own lines through the same hook,
 * and a hook's read cannot be told apart by its caller.
 */
const READER_FILES = ['/Messages.tsx', '/TopRow.tsx', '/PlayerScreen.tsx', '/packFinds.ts', '/LightSection.tsx', '/Darkness.tsx'];

/**
 * Every table read and rpc the screen sends, by name, from now on; and (`own`) each read of a table the shared readers
 * moved that one of their files sent on its own path, outside the store's one read.
 */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  const own: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    names.push(`from:${t}`);
    const stack = new Error().stack ?? '';
    const reader = READER_FILES.find((file) => stack.includes(file));
    if (reader && !stack.includes('sceneForPlayers') && STORE_TABLES.includes(t)) own.push(`${t} from ${reader}`);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return { names, own, from: (t: string) => names.filter((n) => n === `from:${t}`).length, rpc: (name: string) => names.filter((n) => n === `rpc:${name}`).length };
}

/** Opens the campaign as `who`, on the Player screen. */
async function open(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Eel Weirs/ }));
  return user;
}

/** Opens ≡, which holds the Player tab's Messages row with its count (#1844); the count stays live while it is open. */
async function openMessagesRow(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('region', { name: 'Vitals' });
  await user.click(await screen.findByRole('button', { name: 'Menu' }));
  await screen.findByRole('navigation', { name: 'Menu' });
}
const unread = (count: number) => screen.findByRole('button', { name: 'Messages', description: `${count} unread` });

/**
 * The tables the shared readers read that the store now holds. (Not the character's sheet in `actors`, which the
 * casting status still reads, P4's Player tab part; nor the log, the settings or the setting rules, outside, pa-9.)
 */
const STORE_TABLES = [
  'messages',
  'character_play',
  'inventory_lines',
  'locations',
  'finds_seen',
  'purses',
  'members',
  'character_lights',
  'campaign_clocks',
  'party_group_members',
  'character_statuses',
  'sessions',
  'expeditions',
];

describe('the shared readers on the campaign store (P3b)', () => {
  // Purpose 1: on a player's own Player tab the shared readers read their tables only inside the store's one read.
  it("reads the shared readers' tables only inside the store's one read", async () => {
    table();
    const reads = countReads();
    await open(sam);
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    await waitFor(() => expect(reads.rpc('scene_for_players')).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(reads.own).toEqual([]);
    // The store's one read carries the messages: they are read once per answer, nowhere else.
    expect(reads.from('messages')).toBe(reads.rpc('scene_for_players'));
  });

  // Purpose 1b: what stays outside the store beside a moved reader (the campaign's settings the dark reads) is read again
  // with each answer of the store, not also at each log version: a change the player sees reads it once.
  it('reads the settings beside the dark once per answer of the store, not again with the log', async () => {
    table();
    const settingsReads: string[] = [];
    const from = world.db.from.bind(world.db) as (t: string) => unknown;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let answers = 0;
    vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
      if (t === 'campaigns' && new Error().stack?.includes('/Darkness.tsx')) settingsReads.push(t);
      return from(t);
    }) as never);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name === 'scene_for_players') answers += 1;
      return rpc(name, args);
    }) as never);
    await openMessagesRow(await open(sam));
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    // A logged change the player may read: the log's version moves and the campaign ticks.
    world.signInAs(gm);
    await act(async () => {
      await world.db.rpc('send_messages', { campaign, to_characters: [wren], body: 'Mind the eel-wife.', disappears: false, attachment: null });
    });
    world.signInAs(sam);
    expect(await unread(2)).toBeTruthy();
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(answers).toBeGreaterThan(1);
    expect(settingsReads.length).toBeLessThanOrEqual(answers);
  });

  // Purpose 2: the player's messages and unread count come from the store; a message the GM sends reaches the count
  // with the campaign's tick.
  it('counts the unread messages from the store, and a new one with the tick', async () => {
    table();
    await openMessagesRow(await open(sam));
    expect(await unread(1)).toBeTruthy();
    world.signInAs(gm);
    await act(async () => {
      await world.db.rpc('send_messages', { campaign, to_characters: [wren], body: 'Mind the eel-wife.', disappears: false, attachment: null });
    });
    world.signInAs(sam);
    expect(await unread(2)).toBeTruthy();
  });

  // Purpose 3: the top row's heading comes from the store: never read on its own on a player's screen, and a rename
  // reaches it with the tick.
  it('shows the heading from the store, renamed with the tick', async () => {
    table();
    await open(sam);
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    // From the Player screen on (the character list before it has its own heading, read on its own path).
    headings.read = 0;
    world.tables.campaigns.find((c) => c.id === campaign)!.name = 'The Drowned Weirs';
    // A change that ticks the campaign (any logged command).
    world.signInAs(gm);
    await act(async () => {
      await world.db.rpc('send_messages', { campaign, to_characters: [wren], body: 'Renamed.', disappears: false, attachment: null });
    });
    world.signInAs(sam);
    // On a tablet's Menu bar the campaign's name heads ≡'s drawer (mpd-1); the drawer, open, follows the rename.
    await userEvent.setup().click(screen.getByRole('button', { name: 'Menu' }));
    expect(await screen.findByRole('dialog', { name: 'The Drowned Weirs' })).toBeTruthy();
    expect(headings.read).toBe(0);
  });

  // Purpose 4 (⚑ 17): the GM's own screen keeps its own reads (the messages) and never reads the store.
  it("keeps the GM's own reads off the store", async () => {
    table();
    const reads = countReads();
    await open(gm);
    await waitFor(() => expect(reads.from('messages')).toBeGreaterThan(0));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(reads.rpc('scene_for_players')).toBe(0);
  });

  // Purpose 5 (⚑ 18): a refused read empties the heading; until the first read the name as opened shows, read nowhere.
  it('empties the heading on a refused read, and shows the opened name before the first', () => {
    table();
    const opened = { id: campaign, name: 'The Eel Weirs', role: 'player' as const, line: null };
    const { rerender } = render(<TopRow campaign={{ db: world.db, campaign: opened, heading: null }} onBack={() => undefined} />);
    expect(screen.getByText(/The Eel Weirs/)).toBeTruthy();
    rerender(<TopRow campaign={{ db: world.db, campaign: opened, heading: { name: '', sigilAssetId: null } }} onBack={() => undefined} />);
    expect(screen.queryByText(/The Eel Weirs/)).toBeNull();
    expect(headings.read).toBe(0);
  });
});
