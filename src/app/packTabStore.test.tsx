// @vitest-environment jsdom
// The Pack tab and the party stash on the campaign store (perf P5, #729; docs/specs/performance-store.md, The read
// functions, Moving the screens, Seam 2; rulings pa-5, pa-9; sitting B ⚑ 6, ⚑ 14, ⚑ 17). Invented names and coins only
// (hard rule 2). What it checks, in plain words:
//   1. A player's own Pack, opened from a quiet Player tab, sends none of the store's tables on its own (the lines, the
//      stash, the characters, the coin, what is new, the people, the clock, the hidden charges, the play row, the
//      alignment): they come in the store's reads, the Pack tab's own among them; and the party stash's screen, opened
//      from it, reads no people and no clock of its own (its history is the log's own read, pa-9).
//   2. Coin the GM gives reaches the Pack's coin line with the campaign's tick, and the coin line is the purse's own.
//   3. The GM's own screen never reads the Pack tab's store (⚑ 17).
//   4. A refused Pack read is the Pack's error (⚑ 6), and the next answer opens it again.
//   5. The character's portrait shows at the top of a player's own Pack, not the first letter of the name.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { addCoin, type Coins } from '../modules/inventory/purse.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { numberedTicks } from '../testing/numberedTicks.ts';
import { Root } from './App.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const tess = world.addPerson('tess@lantern.example', 'Tess');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tess, 'player', moss);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: {
      id: 'fen-rules',
      name: 'Fen rules',
      encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }, { label: 'Laden', max: 1200, movement: '60' }], overMax: 'Stuck in the mud' } },
      currency: [
        { key: 'crown', label: 'crowns', valueInBase: 100 },
        { key: 'heron', label: 'herons', valueInBase: 10 },
      ],
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  const line = (id: string, actorId: string | null, name: string, extra: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({
      id, campaign_id: campaign, actor_id: actorId, location_id: actorId ? null : `location-stash-${campaign}`, library_entry_id: null, name, category: 'gear',
      weight_coin: 50, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {},
      source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null,
      pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: `2026-10-23T10:00:0${world.tables.inventory_lines.length}Z`, ...extra,
    });
  line('line-coil', wren, 'Coil of reed rope');
  line('line-ewer', null, 'Silver ewer', { weight_coin: 30 });
  // The purse rows are made on the first read; then Wren's and Moss's hold coin.
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.tables.purses.find((p) => p.actor_id === wren)!.coins = { heron: 30 };
  world.tables.purses.find((p) => p.actor_id === moss)!.coins = { crown: 7 };
  world.signInAs(sam);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The tables the Pack and the stash's screen no longer read on their own (the setting rules, the settings and the log stay outside, pa-9). */
const STORE_TABLES = ['actors', 'locations', 'purses', 'finds_seen', 'members', 'campaign_clocks', 'inventory_lines', 'inventory_line_secrets', 'character_play', 'character_alignments'];

/**
 * Each table read and each rpc the app sends, by name, from now on. Not the stand-in database's own reads inside an rpc
 * it answers (its `pack_for_players` makes the reads the real function makes in one request).
 */
function reads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const tables: string[] = [];
  const rpcs: string[] = [];
  /** The log's reads made for what is new (`loadFindsRead`), apart from the log's other readers (the stash's toast). */
  const findsLog: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    const stack = new Error().stack ?? '';
    // Nor the GM's coin command reading the purse it answers (FX3-15, #941): that read is on the GM's own device.
    if (!stack.includes('fakeDb.ts') && !stack.includes('coinChanged')) tables.push(t);
    if (t === 'events' && stack.includes('loadFindsRead')) findsLog.push(t);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    rpcs.push(name);
    return rpc(name, args);
  }) as never);
  return { tables, rpcs, findsLog };
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));

/** Opens the campaign as Sam (on his Player tab), settled. */
async function openAsSam() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}

/** The GM gives Wren coin, through the command (its rpc is tagged with it), on his own device; then Sam's again. */
async function gmGives(coins: Coins) {
  world.signInAs(gm);
  await act(async () => {
    const to = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
    const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, addCoin, { to, coins });
    expect(done.ok).toBe(true);
  });
  world.signInAs(sam);
}

describe('the Pack tab and the stash on the campaign store (P5)', () => {
  // Purpose 1.
  it("reads the Pack's and the stash's tables only inside the store's reads", async () => {
    // SB-4 (#882): the Pack tab's read is made at the campaign's open, beside the Scene's, so its first visit reads none.
    const sent = reads();
    const user = await openAsSam();
    expect(sent.rpcs.filter((name) => name === 'pack_for_players')).toHaveLength(1);
    const openedWith = sent.rpcs.length;
    const openTables = sent.tables.length;
    await openTab(user, /^Pack\b/);
    expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: /^Coil of reed rope/ })).toBeTruthy();
    expect(await screen.findByText('30 herons')).toBeTruthy();
    await settle();
    expect(sent.rpcs.slice(openedWith)).not.toContain('pack_for_players');
    expect(sent.tables.slice(openTables).filter((t) => STORE_TABLES.includes(t))).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Party Stash/ }));
    const stash = within(await screen.findByRole('dialog', { name: 'Party Stash' }));
    expect(stash.getByRole('button', { name: 'Take Silver ewer' })).toBeTruthy();
    await settle();
    expect(sent.tables.slice(openTables).filter((t) => STORE_TABLES.includes(t))).toEqual([]);
  });

  // Purpose 5.
  it("shows the character's portrait at the top of a player's own Pack", async () => {
    world.tables.assets.push({ id: 'asset-wren', campaign_id: campaign, kind: 'portrait', uploaded_by: sam, visibility: 'all' });
    world.files.set(`${campaign}/asset-wren`, new Blob(['wren']));
    world.tables.actors.find((a) => a.id === wren)!.portrait_asset_id = 'asset-wren';
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    const portrait = await screen.findByRole('button', { name: 'Wren, open the Player tab' });
    await waitFor(() => expect(portrait.querySelector('img')?.getAttribute('src')).toBe(`https://files.example/${campaign}/asset-wren?signed`));
  });

  // Purpose 2.
  it('brings coin the GM gives to the coin line with the tick', async () => {
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    expect(await screen.findByText('30 herons')).toBeTruthy();
    const sent = reads();
    await gmGives({ crown: 2 });
    expect(await screen.findByRole('button', { name: 'Purse: 2 crowns, 30 herons' })).toBeTruthy();
    expect(sent.rpcs).toContain('pack_for_players');
    expect(sent.tables.filter((t) => STORE_TABLES.includes(t))).toEqual([]);
    // Moss's coin, which Sam may not read, is on no line.
    expect(document.body.textContent).not.toMatch(/7 crowns/);
  });

  // Purpose 3.
  it("keeps the GM's own screen off the Pack tab's store", async () => {
    world.signInAs(gm);
    const sent = reads();
    render(<Root db={world.db} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    expect(sent.rpcs).not.toContain('pack_for_players');
  });

  // Purpose 4.
  it('empties the screen on a refused read (pst-5, P8), and opens the Pack with the next answer', async () => {
    // The Pack's read is made at the open (SB-4, #882): it is refused there, and the Pack shows it when tapped.
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let refusing = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'pack_for_players' && refusing ? Promise.resolve({ data: { refused: true }, error: null }) : rpc(name, args)) as never);
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    expect(await screen.findByText('You can no longer see this.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'See your campaigns' })).toBeTruthy();
    refusing = false;
    // A change ticks the campaign: the store reads again, and the Pack opens.
    await gmGives({ crown: 1 });
    expect(await screen.findByRole('button', { name: /^Coil of reed rope/ })).toBeTruthy();
    // The coin the GM gave may carry its "new" tag (K20b).
    expect(await screen.findByRole('button', { name: /^Purse: 1 crowns?, 30 herons(, new)?$/ })).toBeTruthy();
  });
});

// SB-4 (#882; docs/specs/speed-batch.md, SB-4 and Seam 2): the three player slices read together at the open.
describe("a player's open reads the three slices together (SB-4)", () => {
  // Purpose: the Player tab's and the Pack tab's reads start while the Scene's has not answered, so none waits for another.
  it("sends the Player tab's and the Pack's reads before the Scene's answers", async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown> & { setHeader: (k: string, v: string) => unknown; abortSignal?: (s: AbortSignal) => unknown };
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    const sent: string[] = [];
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      sent.push(name);
      const real = rpc(name, args);
      if (name !== 'scene_for_players') return real;
      const builder = {
        setHeader: (key: string, value: string) => (real.setHeader(key, value), builder),
        abortSignal: (signal: AbortSignal) => (real.abortSignal?.(signal), builder),
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real).then(done, fail),
      };
      return builder;
    }) as never);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await waitFor(() => expect(sent).toContain('scene_for_players'));
    await waitFor(() => expect(sent).toEqual(expect.arrayContaining(['player_tab_for_players', 'pack_for_players'])));
    // The Player tab keeps its one "Opening…" until the Scene's read is in (C11).
    expect(screen.getByText('Opening…')).toBeTruthy();
    release();
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    await settle();
    // Each read once: the Player tab, shown, took the answer read ahead.
    expect(sent.filter((name) => name === 'player_tab_for_players')).toHaveLength(1);
    expect(sent.filter((name) => name === 'pack_for_players')).toHaveLength(1);
  });

  // Purpose: after the open a change reads the shown slices only; the Pack, not shown, shows its last coin at once when
  // tapped and reads then (so a tap sends no more reads than before).
  it('reads the Pack, not shown, only when it is shown after a change', async () => {
    const sent = reads();
    const user = await openAsSam();
    const before = sent.rpcs.length;
    await gmGives({ crown: 2 });
    await settle();
    expect(sent.rpcs.slice(before)).toContain('scene_for_players');
    expect(sent.rpcs.slice(before)).not.toContain('pack_for_players');
    const shownAt = sent.rpcs.length;
    await openTab(user, /^Pack\b/);
    // The coin the GM gave may carry its "new" tag (K20b).
    expect(await screen.findByRole('button', { name: /^Purse: 2 crowns, 30 herons(, new)?$/ })).toBeTruthy();
    expect(sent.rpcs.slice(shownAt).filter((name) => name === 'pack_for_players')).toHaveLength(1);
  });
});

describe('a move shown at once on the store (perf P7b, #730; page 71, A3, B1)', () => {
  /** Holds the database's answer to the next move until the test lets it go. */
  function holdMove() {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown> & { setHeader: (k: string, v: string) => unknown; abortSignal?: (s: AbortSignal) => unknown };
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      const real = rpc(name, args);
      if (name !== 'move_line') return real;
      const builder = {
        setHeader: (key: string, value: string) => (real.setHeader(key, value), builder),
        abortSignal: (signal: AbortSignal) => (real.abortSignal?.(signal), builder),
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real).then(done, fail),
      };
      return builder;
    }) as never);
    return { release };
  }
  /** The Party Stash, opened from its tile (#1881). */
  const openStash = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Party Stash' }));
    return within(await screen.findByRole('dialog', { name: 'Party Stash' }));
  };

  // Purpose (#736, ruling C): a move on the player's own Pack reads the Pack's slice and the Scene's slice once each.
  // The Pack reads both again after its change, and the screen that hosts it (the character list) read the Scene's
  // again on top, so each move asked for the Scene's slice twice (and for what is new and the settings again with it).
  it('reads each of the store’s slices once after a move', async () => {
    numberedTicks(world, campaign);
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    await user.click(await screen.findByRole('button', { name: /^Coil of reed rope/ }));
    await settle();
    const sent = reads();
    await user.click(await screen.findByRole('button', { name: 'Give Coil of reed rope' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Give the Coil of reed rope' })).getByRole('button', { name: 'Send to party stash' }));
    expect(await screen.findByText('Gave Coil of reed rope to Party Stash')).toBeTruthy();
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.id === 'line-coil')?.location_id).toBeTruthy());
    await settle();
    await settle();
    expect(sent.rpcs.filter((name) => name === 'scene_for_players')).toHaveLength(1);
    expect(sent.rpcs.filter((name) => name === 'pack_for_players')).toHaveLength(1);
    // What the player sees is kept: the rope is in the stash, not in the pack.
    expect(screen.queryByRole('button', { name: /^Coil of reed rope/ })).toBeNull();
    expect((await openStash(user)).getByRole('button', { name: /^Coil of reed rope/ })).toBeTruthy();
  });

  // Purpose (#809): what is new reads the log again only when the store's answer comes, never on a tap's prediction.
  // The prediction alone used to start one more round of the log's two reads and the settings' read.
  it('reads what is new once after a move, with the answer, not with the prediction', async () => {
    numberedTicks(world, campaign);
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    await user.click(await screen.findByRole('button', { name: /^Coil of reed rope/ }));
    await settle();
    const sent = reads();
    await user.click(await screen.findByRole('button', { name: 'Give Coil of reed rope' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Give the Coil of reed rope' })).getByRole('button', { name: 'Send to party stash' }));
    expect(await screen.findByText('Gave Coil of reed rope to Party Stash')).toBeTruthy();
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.id === 'line-coil')?.location_id).toBeTruthy());
    await settle();
    await settle();
    // One answer of the Scene's slice: what is new reads the log's two reads (the lines, the purse's lines) once.
    expect(sent.rpcs.filter((name) => name === 'scene_for_players')).toHaveLength(1);
    expect(sent.findsLog).toHaveLength(2);
  });

  // Purpose (B1, P2; pst-2): Give to the Party Stash shows at once, before the database answers: the sheet shuts, the rope
  // leaves the pack, the toast shows and the rope is in the stash. (The Stash tile has no count since #1874, so it has no
  // "waiting" tag either.)
  it('puts a thing in the stash at once, before the database answers', async () => {
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    await user.click(await screen.findByRole('button', { name: /^Coil of reed rope/ }));
    const held = holdMove();
    await user.click(await screen.findByRole('button', { name: 'Give Coil of reed rope' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Give the Coil of reed rope' })).getByRole('button', { name: 'Send to party stash' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Gave Coil of reed rope to Party Stash')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Coil of reed rope/ })).toBeNull();
    const stash = await openStash(user);
    expect(stash.getByRole('button', { name: /^Coil of reed rope/ })).toBeTruthy();
    held.release();
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.id === 'line-coil')?.location_id).toBeTruthy());
    await settle();
    expect(stash.getByRole('button', { name: /^Coil of reed rope/ })).toBeTruthy();
  });

  // Purpose (A3; pst-1, pst-8): a Take refused because someone moved the thing first: the thing comes back to the
  // stash at once, and the Take's toast turns into the error toast "Someone changed this first.", with no Undo.
  it('turns a refused Take’s toast into the error toast and brings the thing back', async () => {
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
    const stash = within(await screen.findByRole('dialog', { name: 'Party Stash' }));
    // Changed elsewhere meanwhile: the screen's copy is older than the database's.
    world.tables.inventory_lines.find((l) => l.id === 'line-ewer')!.version = 2;
    await user.click(stash.getByRole('button', { name: 'Take Silver ewer' }));
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toBe('Problem: Someone changed this first.');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(await stash.findByRole('button', { name: 'Take Silver ewer' })).toBeTruthy();
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-ewer')?.actor_id).toBeNull();
  });
});
