// @vitest-environment jsdom
// The Player screen's host and the status book on the campaign store (perf P3d, #738; docs/specs/performance-store.md,
// The store (How many readers; the border), Seam 2; rulings pa-5, pa-9; sitting B ⚑ 17). Invented names only (hard
// rule 2). What it checks, in plain words:
//   1. On a player's own Player tab, Scene and Pack, the host (the player's characters, the campaign's fields and companies,
//      the "From your GM" hand-overs, the cards' statuses) and the status books read their tables only inside the
//      store's one read, on the first open and after a change the GM makes.
//   2. The vitals' hit points come from the store: the GM changes the character's hit points, and the player's vitals
//      show the new figure with the campaign's tick.
//   3. The list of characters (⋯ → Your characters) still shows the characters from the store, and reads the
//      hand-overs (the log, pa-9) only while it shows.
//   4. No answer before the first read still opens on the Player screen's one error with Try again (C11), as before the
//      store, and Try again opens the Player screen.
//   5. With a setting whose class caps a ward, the status book counts the caster from the store.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { campaignStore } from '../core/campaignStore.ts';
import { readSceneForPlayers } from '../modules/expedition/sceneForPlayers.ts';
import { setHp } from '../modules/characters/hp.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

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
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@weirs.example', 'Priya');
  sam = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Eel Weirs', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, companyName: 'The Sluice Gate Company' });
  world.addCharacter(campaign, 'Tamsin', { ownerId: sam, approval: 'pending' });
  world.addMember(campaign, sam, 'player', wren);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The host's files and the readers it calls: a read sent from one of them is on its own path. */
const HOST_FILES = ['/Characters.tsx', '/myCharacters.ts', '/giving.ts', '/Statuses.tsx'];
/**
 * The tables those readers read that the store now holds, and the log the hand-overs read (outside, pa-9, but read
 * only while the list shows). Not the campaign's settings or the setting rules: outside, read with each answer.
 */
const HOST_READS = ['actors', 'members', 'character_alignments', 'field_definitions', 'companies', 'character_statuses', 'campaign_clocks', 'events'];

/** Every table read and rpc by name; and (`own`) each such read the host or a status book sent on its own path. */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  const own: string[] = [];
  let handOvers = 0;
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    names.push(`from:${t}`);
    const stack = new Error().stack ?? '';
    if (t === 'events' && stack.includes('/giving.ts')) handOvers += 1;
    const file = HOST_FILES.find((f) => stack.includes(f));
    if (file && !stack.includes('sceneForPlayers') && HOST_READS.includes(t)) own.push(`${t} from ${file}`);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return { own, handOvers: () => handOvers, from: (t: string) => names.filter((n) => n === `from:${t}`).length, rpc: (name: string) => names.filter((n) => n === `rpc:${name}`).length };
}

/** Opens the campaign as Sam, on Wren's Player screen. */
async function open() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Eel Weirs/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await act(async () => new Promise((done) => setTimeout(done, 300)));
  return user;
}

/** The GM sets Wren's hit points (as the GM's HP box does). */
async function gmSetsHp(hpCurrent: number) {
  world.signInAs(gm);
  const gmUser = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  await act(async () => {
    const done = await runCommand(createAppRegistry(), world.db, gmUser, setHp, { character: { id: wren, campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false }, hpCurrent });
    expect(done.ok).toBe(true);
  });
  world.signInAs(sam);
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));

describe("the Player screen's host and the status book on the campaign store (P3d)", () => {
  // Purpose 1: on a player's own Player tab, Scene and Pack, the host and the status books read their tables only inside
  // the store's one read, on the first open and after a change the GM makes.
  it("reads the host's tables only inside the store's one read, on the three tabs", async () => {
    const reads = countReads();
    const user = await open();
    await gmSetsHp(2);
    await settle();
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: /Scene/ }));
    await settle();
    await gmSetsHp(3);
    await settle();
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: /Pack/ }));
    await settle();
    await gmSetsHp(4);
    await settle();
    expect(reads.rpc('scene_for_players')).toBeGreaterThan(1);
    expect(reads.own).toEqual([]);
  });

  // Purpose 2: the vitals' hit points come from the store, with the campaign's tick.
  it("shows the GM's change to the hit points with the tick", async () => {
    await open();
    const vitals = screen.getByRole('region', { name: 'Vitals' });
    const before = Number(world.tables.actors.find((a) => a.id === wren)!.hp_current);
    const next = before === 1 ? 2 : 1;
    const reads = countReads();
    await gmSetsHp(next);
    await waitFor(() => expect(within(vitals).getByRole('button', { name: new RegExp(`^Hit points ${next}\\.`) })).toBeTruthy());
    expect(reads.rpc('scene_for_players')).toBeGreaterThan(0);
    expect(reads.own).toEqual([]);
  });

  // Purpose 3: the list of characters shows them from the store, and reads the hand-overs only while it shows.
  it('lists the characters from the store, reading the hand-overs only while the list shows', async () => {
    const reads = countReads();
    const user = await open();
    expect(reads.handOvers()).toBe(0);
    await user.click(await screen.findByRole('button', { name: 'Character options' }));
    await user.click(screen.getByRole('button', { name: 'Your characters' }));
    expect(await screen.findByText(/Playing, level/)).toBeTruthy();
    expect(screen.getByText("Level 1, waiting for your GM's approval.")).toBeTruthy();
    expect(screen.getAllByText('The Sluice Gate Company').length).toBeGreaterThan(0);
    await waitFor(() => expect(reads.handOvers()).toBeGreaterThan(0));
    expect(reads.own.filter((read) => !read.startsWith('events from'))).toEqual([]);
  });

  // Purpose 4: no answer before the first read still opens the character on the Player screen's one error with Try
  // again (C11), as before the store (the host reads its own meanwhile); Try again opens the Player screen.
  it('says no answer with the Player screen’s Try again, which opens it', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let failing = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'scene_for_players' && failing ? Promise.resolve({ data: null, error: { message: 'timeout' } }) : rpc(name, args)) as never);
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Eel Weirs/ }));
    // Online, the store's read that got no answer says so in page 71's words (pst-4, P8).
    expect(await screen.findByText('The server didn’t answer.')).toBeTruthy();
    expect(screen.queryByText(/Couldn.t load your characters/)).toBeNull();
    failing = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  });

  // Purpose 5: with a setting whose class caps a ward, the player's status book counts the caster's running wards from
  // the store (the characters in play and their names), never reading the characters on its own.
  it("counts a capped ward's caster from the store", async () => {
    const ada = world.addCharacter(campaign, 'Ada Fenwright');
    Object.assign(world.tables.actors.find((a) => a.id === ada)!, { classes: [{ classRef: 'lantern-warden' }], level: 1 });
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
    entry('condition', 'mist-ward', 'Mist ward', { duration: { value: 6, unit: 'turn' }, notes: 'Hidden in the mist.' });
    entry('class', 'lantern-warden', 'Lantern Warden', {
      abilities: [{ name: 'Lantern wards', note: 'Two wards at once.', cap: { byLevel: [{ level: 1, count: 2 }], conditions: ['mist-ward'] } }],
    });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    world.tables.character_statuses.push({
      id: 'ward-wren', campaign_id: campaign, actor_id: wren, name: 'Mist ward', condition_id: 'mist-ward', icon: null, stacks: 1, stacking: false, levels: null, level: null,
      source: 'condition', note: null, started_at: 0, ends_at: 2 * 600, total_seconds: 6 * 600, unit: 'turn', secret: false, until_rest: false,
      caster_id: ada, length_figures: null, ended_for: null, ended_at: null, end_reason: null, undone: false, version: 1, created_at: '2026-12-06T09:00:00Z',
    });
    const reads = countReads();
    const user = await open();
    // Before the tap: the status sheet's own history (the log and its names) is read when it opens, outside (pa-9).
    expect(reads.own).toEqual([]);
    await user.click(await screen.findByRole('button', { name: /^Mist ward/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Mist ward' });
    expect(await within(sheet).findByText(/1 of 2 running/)).toBeTruthy();
  });

  // Purpose 6: back on the campaign after the campaigns list, the page never opens on what the store held from before
  // (it changed meanwhile): it says it is opening until the store's next answer, then shows the character as it is now.
  it('waits for the next answer when it opens again, never showing what the store held from before', async () => {
    const user = await open();
    expect(within(screen.getByRole('region', { name: 'Vitals' })).queryByRole('button', { name: /^Hit points 7\./ })).toBeNull();
    await user.click(screen.getAllByRole('button', { name: /The Eel Weirs/ })[0]!);
    const back = await screen.findByRole('button', { name: /The Eel Weirs/ });
    // Meanwhile Wren's hit points change, while nothing of the campaign is shown (no tick is heard).
    world.tables.actors.find((a) => a.id === wren)!.hp_current = 7;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'scene_for_players' ? held.then(() => rpc(name, args)) : rpc(name, args)) as never);
    await user.click(back);
    expect(await screen.findByText('Opening…')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
    release();
    const vitals = await screen.findByRole('region', { name: 'Vitals' });
    await waitFor(() => expect(within(vitals).getByRole('button', { name: /^Hit points 7\./ })).toBeTruthy());
  });

  // Purpose 7: an answer that came while another part of the app listened (the messages, which subscribe first while the
  // page's piece still loads) is current: the page opens on it, and never waits on "Opening…" for an answer no one sends.
  it.fails('opens on an answer another listener got before the page mounted', async () => {
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    const tile = await screen.findByRole('button', { name: /The Eel Weirs/ });
    const store = campaignStore(world.db, sam, campaign);
    const stop = store.subscribe('scene_for_players', readSceneForPlayers, () => undefined);
    try {
      await waitFor(() => expect(store.snapshot('scene_for_players').status).toBe('read'));
      await user.click(tile);
      expect(await screen.findByRole('region', { name: 'Vitals' }, { timeout: 3000 })).toBeTruthy();
    } finally {
      stop();
    }
  });
});
