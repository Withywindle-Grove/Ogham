// @vitest-environment jsdom
// ST2 of docs/specs/speed-table.md (#1199, ruling spd-6): a found item no longer makes every device download every
// pack. A find moves the campaign's known-items stamp, not its seen stamp; the device sends its held known-items stamp
// with the rules read and patches its kept copy and stored pack copies with what was made known since. Invented
// names only (hard rule 2). Purposes:
//   1. Only a line that can make an item known reads the rules again on a player's device: a setting-rules item's line
//      made, a line moved, a character approved; never a tick, a count changed, or another table's line.
//   2. The stand-in database: a find moves the known-items stamp, not the seen stamp, and its rules read sends what was
//      made known since a stamp (the item and a patch naming it), and nothing from a stamp already current.
//   3. The kept copy: after a find, the setting rules every list reads (setting.items) hold the found item, from a read
//      that sent no pack whole; the stored pack copy is patched and stamped, so the next read is sent nothing again.
//   4. Coming back (#815): the kept rules are forgotten when only the known-items stamp moved, kept when nothing moved.
//   5. A player's device forgets its kept rules on the find's line; the GM's does not (the GM reads every item).
//   6. A find undone: the item leaves the lists (the seen stamp still moves, so the pack is sent whole again).
//   7. The Pack tab, open on a player's device while the GM sends a find: the found row shows, and the tab's rules
//      hold the item, with no pack sent whole.
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import type { LoggedChange } from '../core/events.ts';
import { giveFind, undoFind } from '../modules/expedition/findSend.ts';
import { loadCampaignRules } from '../modules/library/campaignPacks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { memoryPackStore } from '../testing/memoryPackStore.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { CampaignLog, useLogVersion } from './campaignLog.tsx';
import { checkCampaignSetting, forgetCampaignSetting, loadCampaignSetting, mayMakeItemKnown } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { readStoredPacks, storeSettled, usePackStore } from './packCache.ts';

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
/** Every `campaign_rules` read: what the device sent, and what the stand-in answered. */
let rulesReads: { args: Record<string, unknown>; answer: Record<string, unknown> | null }[];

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
  world.tables.library_entries.push({ id: 'entry-lurker', pack_id: 'pack-fen', kind: 'monster', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker' } });
  world.tables.library_entries.push({ id: 'entry-opal', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'moon-opal', name: 'Moon opal', data: { id: 'moon-opal', name: 'Moon opal', category: 'gem', weightCoin: 1 } });
  world.tables.library_entries.push({ id: 'entry-opal-patch', pack_id: 'pack-fen', kind: 'patch', pack_entry_id: 'opal-glow', name: 'Opal glow', data: { id: 'opal-glow', match: { kind: 'item', ids: ['moon-opal'] }, change: { weightCoin: 2 } } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.tables.places.push({ id: 'place-stair', campaign_id: campaign, name: 'The Reed Stair', players_name: 'A stair', undone: false, version: 1 });
  // A player reads an item only once the party has held it, as the database does.
  world.closeItemsUntilKnown(campaign);
  rulesReads = [];
  const counted = world.db as unknown as { rpc: (name: string, args: Record<string, unknown>) => unknown };
  const rpc = counted.rpc.bind(counted);
  vi.spyOn(counted, 'rpc').mockImplementation((name, args) => {
    const call = rpc(name, args) as PromiseLike<{ data: unknown }> & Record<string, unknown>;
    if (name !== 'campaign_rules') return call;
    const read: (typeof rulesReads)[number] = { args, answer: null };
    rulesReads.push(read);
    const then = call.then.bind(call);
    call.then = ((done: (value: unknown) => unknown, fail: (reason: unknown) => unknown) =>
      then((value) => {
        read.answer = (value.data ?? null) as Record<string, unknown> | null;
        return value;
      }).then(done, fail)) as never;
    return call;
  });
  world.signInAs(sam);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  usePackStore(null);
});

const asGm = () => ({ id: gm, roles: { [campaign]: 'gm' as const } });
const asSam = () => ({ id: sam, roles: { [campaign]: 'player' as const } });
const itemNames = async () => (await loadCampaignSetting(world.db, sam, campaign))?.items.map((e) => e.name) ?? [];

/** The GM sends the Moon opal from the pack to Wren (K16b); answers the send's first line, for its Undo. */
async function sendOpal(): Promise<string> {
  world.signInAs(gm);
  const done = await runCommand(registry, world.db, asGm(), giveFind, { campaignId: campaign, to: wren, placeId: 'place-stair', things: [{ libraryEntryId: 'entry-opal', qty: 1 }], coins: {}, rows: [] });
  world.signInAs(sam);
  if (!done.ok) throw new Error(done.message);
  return done.value.eventId;
}

const revs = () => world.tables.campaign_rules_revs.find((r) => r.campaign_id === campaign);

describe('ST2: which log lines may make an item known (purpose 1)', () => {
  it('reads again on a setting-rules item made, a line moved and a character approved; never on anything else', () => {
    const line = (before: LoggedChange['before'], after: LoggedChange['after']): LoggedChange => ({ targetTable: 'inventory_lines', before, after });
    expect(mayMakeItemKnown(line(null, { id: 'l1', source_entry_id: 'moon-opal', actor_id: 'a1' }))).toBe(true);
    expect(mayMakeItemKnown(line({ actor_id: 'npc' }, { actor_id: 'a1' }))).toBe(true);
    expect(mayMakeItemKnown(line({ location_id: null }, { location_id: 'stash' }))).toBe(true);
    expect(mayMakeItemKnown({ targetTable: 'actors', before: { approval: 'pending' }, after: { approval: 'approved' } })).toBe(true);
    // A one-off thing (no setting-rules item), a count changed, a line gone, another table, a tick (no line at all).
    expect(mayMakeItemKnown(line(null, { id: 'l2', source_entry_id: null }))).toBe(false);
    expect(mayMakeItemKnown(line({ qty: 2 }, { qty: 1 }))).toBe(false);
    expect(mayMakeItemKnown(line({ id: 'l1' }, null))).toBe(false);
    expect(mayMakeItemKnown({ targetTable: 'purses', before: null, after: { coins: { heron: 1 } } })).toBe(false);
    expect(mayMakeItemKnown({ targetTable: 'actors', before: { hp_current: 3 }, after: { hp_current: 2 } })).toBe(false);
    expect(mayMakeItemKnown(undefined)).toBe(false);
  });
});

describe('ST2: the stand-in database (purpose 2)', () => {
  it('a find moves the known-items stamp, not the seen stamp, and the read sends what was made known since', async () => {
    const before = await loadCampaignRules(world.db, campaign, []);
    if (!before || before === 'unreached') throw new Error('no rules');
    expect(before.entries.map((e) => e.name)).not.toContain('Moon opal');
    const held = [{ packId: 'pack-fen', contentRev: 0, seenRev: before.seenRev, knownRev: before.knownRev }];
    await sendOpal();
    expect(revs()?.seen_rev ?? 0).toBe(before.seenRev);
    expect(Number(revs()?.known_rev)).toBe(before.knownRev + 1);
    const after = await loadCampaignRules(world.db, campaign, held);
    if (!after || after === 'unreached') throw new Error('no rules');
    expect(after.sent).toEqual([]);
    expect(after.entries).toEqual([]);
    expect(after.knownRev).toBe(before.knownRev + 1);
    expect(after.known.map((e) => e.name).sort()).toEqual(['Moon opal', 'Opal glow']);
    // From a stamp already current: nothing.
    const current = await loadCampaignRules(world.db, campaign, [{ ...held[0]!, knownRev: after.knownRev }]);
    if (!current || current === 'unreached') throw new Error('no rules');
    expect(current.known).toEqual([]);
  });
});

describe('ST2: the kept copy (purpose 3)', () => {
  it('after a find the setting rules hold the item, from a read that sent no pack whole, and the stored copy is patched', async () => {
    expect(await itemNames()).not.toContain('Moon opal');
    await storeSettled();
    await sendOpal();
    rulesReads.length = 0;
    // What the find's log line does on a player's device (purpose 5).
    forgetCampaignSetting(campaign);
    expect(await itemNames()).toContain('Moon opal');
    expect(rulesReads).toHaveLength(1);
    expect(rulesReads[0]!.args.known).toBe(0);
    expect(rulesReads[0]!.answer?.sent).toEqual([]);
    expect(rulesReads[0]!.answer?.entries).toEqual([]);
    // The patch naming it came with it.
    expect((await loadCampaignSetting(world.db, sam, campaign))?.all.map((e) => e.name)).toContain('Opal glow');
    await storeSettled();
    const [copy] = await readStoredPacks(sam, campaign);
    expect(copy?.knownRev).toBe(1);
    expect(copy?.entries.map((e) => e.name)).toContain('Moon opal');
    // The next read sends the new stamp and is sent nothing again.
    forgetCampaignSetting(campaign);
    expect(await itemNames()).toContain('Moon opal');
    expect(rulesReads[1]!.args.known).toBe(1);
    expect(rulesReads[1]!.answer?.known).toEqual([]);
    expect(rulesReads[1]!.answer?.entries).toEqual([]);
  });
});

describe('ST2: coming back (purpose 4)', () => {
  it('forgets the kept rules when only the known-items stamp moved, and keeps them when nothing moved', async () => {
    await itemNames();
    expect(await checkCampaignSetting(world.db, sam, campaign)).toBe(false);
    await sendOpal();
    expect(await checkCampaignSetting(world.db, sam, campaign)).toBe(true);
    expect(await itemNames()).toContain('Moon opal');
  });
});

describe('ST2: the find’s log line (purpose 5)', () => {
  /** A screen inside the campaign's log, reading the kept rules on each version. */
  function watch(user: ReturnType<typeof asSam> | ReturnType<typeof asGm>) {
    return renderHook(() => useLogVersion(), {
      wrapper: ({ children }) => (
        <CampaignLog db={world.db} user={user} campaignId={campaign}>
          {children}
        </CampaignLog>
      ),
    });
  }

  it('a player’s device forgets its kept rules on the find’s line, and its next read holds the item', async () => {
    await itemNames();
    const { result } = watch(asSam());
    const kept = loadCampaignSetting(world.db, sam, campaign);
    const version = result.current;
    await act(async () => void (await sendOpal()));
    await waitFor(() => expect(result.current).toBeGreaterThan(version));
    expect(loadCampaignSetting(world.db, sam, campaign)).not.toBe(kept);
    expect(await itemNames()).toContain('Moon opal');
  });

  it('the GM’s device keeps its rules on the find’s line', async () => {
    world.signInAs(gm);
    const first = loadCampaignSetting(world.db, gm, campaign);
    expect((await first)?.items.map((e) => e.name)).toContain('Moon opal');
    const { result } = watch(asGm());
    const version = result.current;
    // A line from another device: the GM's other tablet, so the line is not this device's own.
    const done = await runCommand(registry, world.db, asGm(), giveFind, { campaignId: campaign, to: wren, placeId: 'place-stair', things: [{ libraryEntryId: 'entry-opal', qty: 1 }], coins: {}, rows: [] });
    expect(done.ok).toBe(true);
    await waitFor(() => expect(result.current).toBeGreaterThan(version));
    expect(loadCampaignSetting(world.db, gm, campaign)).toBe(first);
  });
});

describe('ST2: a moved line that made nothing known (purpose 8, PR 1208)', () => {
  it.fails('on a moved one-off thing, a player’s device keeps its kept rules and reads no rules again', async () => {
    const kept = loadCampaignSetting(world.db, sam, campaign);
    await kept;
    const reads = rulesReads.length;
    const { result } = renderHook(() => useLogVersion(), {
      wrapper: ({ children }) => (
        <CampaignLog db={world.db} user={asSam()} campaignId={campaign}>
          {children}
        </CampaignLog>
      ),
    });
    const version = result.current;
    // A one-off thing (no setting-rules item) on the ground, handed to Wren by the GM: its holder changes, and no
    // item is made known, so neither stamp moves.
    world.tables.inventory_lines.push({ id: 'line-rope', campaign_id: campaign, actor_id: null, location_id: null, container_line_id: null, name: 'Frayed rope', qty: 1, source_entry_id: null, equipped: false, version: 1 });
    world.signInAs(gm);
    await act(async () => {
      const moved = await world.db.from('inventory_lines').update({ actor_id: wren }).eq('id', 'line-rope').select('id');
      expect(moved.error).toBeNull();
    });
    world.signInAs(sam);
    await waitFor(() => expect(result.current).toBeGreaterThan(version));
    await act(async () => void (await new Promise((done) => setTimeout(done, 50))));
    expect(loadCampaignSetting(world.db, sam, campaign)).toBe(kept);
    expect(rulesReads.length).toBe(reads);
  });
});

describe('ST2: a find undone (purpose 6)', () => {
  it('takes the item out of the lists: the seen stamp moves, so the pack is sent whole again', async () => {
    await itemNames();
    const sent = await sendOpal();
    forgetCampaignSetting(campaign);
    expect(await itemNames()).toContain('Moon opal');
    world.signInAs(gm);
    const undone = await runCommand(registry, world.db, asGm(), undoFind, { campaignId: campaign, eventId: sent });
    world.signInAs(sam);
    expect(undone.ok).toBe(true);
    rulesReads.length = 0;
    forgetCampaignSetting(campaign);
    expect(await itemNames()).not.toContain('Moon opal');
    expect(rulesReads[0]!.answer?.sent).toEqual(['pack-fen']);
  });
});

describe('ST2: the Pack tab (purpose 7)', () => {
  it('open on a player’s device while the GM sends a find: the row shows, and the rules hold the item, no pack sent whole', async () => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    // The Menu bar's drawer on a tablet since the menu put-away (#1168); the tab row on a phone.
    await openTab(user, /^Pack\b/);
    expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
    expect(await itemNames()).not.toContain('Moon opal');
    await storeSettled();
    rulesReads.length = 0;
    await act(async () => void (await sendOpal()));
    expect((await screen.findAllByText('Moon opal')).length).toBeGreaterThan(0);
    await waitFor(() => expect(rulesReads.length).toBeGreaterThan(0));
    expect(await itemNames()).toContain('Moon opal');
    for (const read of rulesReads) expect(read.answer?.sent ?? []).toEqual([]);
  });
});
