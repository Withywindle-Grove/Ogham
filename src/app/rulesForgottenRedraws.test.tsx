// @vitest-environment jsdom
// The review of PR 1208 (speed-table, ST2): what a forget of the kept setting rules reaches. Invented names only (hard
// rule 2). Purposes:
//   1. A forget that lands after the store's answer (the find's stamps check held back until then) is still drawn: the
//      Pack tab's load line shows the rules as they are now (finding 2).
//   2. (Left out: the Player tab's tile is drawn afresh by the store's answer already, so a test there proves nothing.)
//   3. A find undone reaches a player's device: its lines going (no `after`) check the stamps, so the kept rules are
//      forgotten and the next read no longer holds the item (finding 3).
//   4. The lines of one command share one stamps check (nit): a find of two items sends one stamps read.
//   5. Kept rules still being read are waited for, not forgotten at once (nit): a moved line that made nothing known
//      keeps the read under way.
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { giveFind, undoFind } from '../modules/expedition/findSend.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { memoryPackStore } from '../testing/memoryPackStore.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { CampaignLog, useLogVersion } from './campaignLog.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { storeSettled, usePackStore } from './packCache.ts';

/** While set, each read of the campaign's stamps waits for it (the find's stamps check held back). */
let hold: Promise<void> | null = null;
/** How many times the campaign's stamps were read. */
let stampsReads = 0;
vi.mock('../modules/library/campaignPacks.ts', async (load) => {
  const real = await load<typeof import('../modules/library/campaignPacks.ts')>();
  return {
    ...real,
    loadRulesStamps: async (...args: Parameters<typeof real.loadRulesStamps>) => {
      stampsReads += 1;
      if (hold) await hold;
      return real.loadRulesStamps(...args);
    },
  };
});
vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(() => {
  forgetCampaignSetting();
  usePackStore(memoryPackStore());
  world = createFakeDb();
  localStorage.removeItem('grimoire.packOpen');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules',
    data: { id: 'fen-rules', name: 'Fen rules', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }], overMax: 'Stuck in the mud' } }, currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] },
  });
  world.tables.library_entries.push({ id: 'entry-opal', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'moon-opal', name: 'Moon opal', data: { id: 'moon-opal', name: 'Moon opal', category: 'gem', weightCoin: 300 } });
  world.tables.library_entries.push({ id: 'entry-reed', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reed-pipe', name: 'Reed pipe', data: { id: 'reed-pipe', name: 'Reed pipe', category: 'gear', weightCoin: 10 } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.tables.places.push({ id: 'place-stair', campaign_id: campaign, name: 'The Reed Stair', players_name: 'A stair', undone: false, version: 1 });
  // A player reads an item only once the party has held it, as the database does.
  world.closeItemsUntilKnown(campaign);
  hold = null;
  stampsReads = 0;
  world.signInAs(sam);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  usePackStore(null);
  hold = null;
});

const asGm = () => ({ id: gm, roles: { [campaign]: 'gm' as const } });
const asSam = () => ({ id: sam, roles: { [campaign]: 'player' as const } });
const itemNames = async () => (await loadCampaignSetting(world.db, sam, campaign))?.items.map((e) => e.name) ?? [];
const pause = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));

/** The GM sends finds to Wren (K16b), from another device; answers the send's first line, for its Undo. */
async function send(entries: string[]): Promise<string> {
  world.signInAs(gm);
  const done = await runCommand(registry, world.db, asGm(), giveFind, { campaignId: campaign, to: wren, placeId: 'place-stair', things: entries.map((libraryEntryId) => ({ libraryEntryId, qty: 1 })), coins: {}, rows: [] });
  world.signInAs(sam);
  if (!done.ok) throw new Error(done.message);
  return done.value.eventId;
}

/**
 * The GM raises the most a character may carry to 1,500 coins (the seen stamp moves, as a change of the pack does),
 * then sends the Moon opal while the stamps check is held; the store answers first, then the check is let go.
 */
async function raiseLoadThenSendHeld(): Promise<void> {
  let release: () => void = () => undefined;
  hold = new Promise<void>((done) => (release = done));
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!;
  (rules.data as { encumbrance: { coin: { maxLoadCoin: number } } }).encumbrance.coin.maxLoadCoin = 1500;
  const revs = world.tables.campaign_rules_revs.find((r) => r.campaign_id === campaign);
  if (revs) revs.seen_rev = Number(revs.seen_rev ?? 0) + 1;
  else world.tables.campaign_rules_revs.push({ campaign_id: campaign, seen_rev: 1, known_rev: 0 });
  await act(async () => void (await send(['entry-opal'])));
  // The store's answer is drawn (the row) while the check is still out.
  expect((await screen.findAllByText('Moon opal')).length).toBeGreaterThan(0);
  await pause(600);
  hold = null;
  release();
}

describe('a forget after the store’s answer is drawn (purposes 1 and 2)', () => {
  it('the Pack tab’s load line shows the rules as they are after the held check forgets them', async () => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Pack\b/);
    expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
    await storeSettled();
    await raiseLoadThenSendHeld();
    // The Pack tab's load line (85-A1) reads "300 of 1,500 coins’ weight, …" in one line.
    expect(await screen.findByText(/^300 of 1,500 coins’ weight/)).toBeTruthy();
  });
});

describe('a find undone reaches a player’s device (purpose 3)', () => {
  it('through the campaign’s log: the kept rules are forgotten and the next read no longer holds the item', async () => {
    const sent = await send(['entry-opal']);
    expect(await itemNames()).toContain('Moon opal');
    const { result } = renderHook(() => useLogVersion(), {
      wrapper: ({ children }) => (
        <CampaignLog db={world.db} user={asSam()} campaignId={campaign}>
          {children}
        </CampaignLog>
      ),
    });
    const kept = loadCampaignSetting(world.db, sam, campaign);
    const version = result.current;
    await act(async () => {
      world.signInAs(gm);
      const undone = await runCommand(registry, world.db, asGm(), undoFind, { campaignId: campaign, eventId: sent });
      world.signInAs(sam);
      expect(undone.ok).toBe(true);
    });
    await waitFor(() => expect(result.current).toBeGreaterThan(version));
    await waitFor(() => expect(loadCampaignSetting(world.db, sam, campaign)).not.toBe(kept));
    expect(await itemNames()).not.toContain('Moon opal');
  });
});

describe('the stamps check on a player’s device (purposes 4 and 5)', () => {
  const watch = () =>
    renderHook(() => useLogVersion(), {
      wrapper: ({ children }) => (
        <CampaignLog db={world.db} user={asSam()} campaignId={campaign}>
          {children}
        </CampaignLog>
      ),
    });

  it('a find of two items, its lines one command’s, sends one stamps read', async () => {
    await itemNames();
    const { result } = watch();
    const version = result.current;
    stampsReads = 0;
    await act(async () => void (await send(['entry-opal', 'entry-reed'])));
    await waitFor(() => expect(result.current).toBeGreaterThan(version));
    await pause(50);
    expect(stampsReads).toBe(1);
    expect(await itemNames()).toEqual(expect.arrayContaining(['Moon opal', 'Reed pipe']));
  });

  it('a moved line that made nothing known, while the kept rules are still being read, keeps that read', async () => {
    const { result } = watch();
    const version = result.current;
    forgetCampaignSetting(campaign);
    const reading = loadCampaignSetting(world.db, sam, campaign);
    world.tables.inventory_lines.push({ id: 'line-rope', campaign_id: campaign, actor_id: null, location_id: null, container_line_id: null, name: 'Frayed rope', qty: 1, source_entry_id: null, equipped: false, version: 1 });
    world.signInAs(gm);
    await act(async () => {
      const moved = await world.db.from('inventory_lines').update({ actor_id: wren }).eq('id', 'line-rope').select('id');
      expect(moved.error).toBeNull();
    });
    world.signInAs(sam);
    await waitFor(() => expect(result.current).toBeGreaterThan(version));
    await reading;
    await pause(50);
    expect(loadCampaignSetting(world.db, sam, campaign)).toBe(reading);
  });
});
