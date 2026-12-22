// @vitest-environment jsdom
// Fix 2a of the perf report (2026-11-06): the Rules screen, the GM reference and Setting rules reuse the setting rules
// the app already downloaded (for creation and the Pack screen) instead of reading every entry again; the kept copy is
// per person and forgotten when the rules change. Only how often the same reads run changes, never what they return.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCurrentUser } from '../core/currentUser.ts';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting, loadCampaignPacksAndEntries, loadCampaignSetting } from './campaignSetting.ts';
import { GmReference } from './GmReference.tsx';
import { readStoredCampaign, storeSettled, usePackStore } from './packCache.ts';
import { memoryPackStore } from '../testing/memoryPackStore.ts';
import { CampaignRules } from './RulesBrowser.tsx';
import { SettingRules } from './SettingRules.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let campaignId: string;
/** How many times the campaign's setting rules were read from the database (`campaign_rules`, SB-2: one request each). */
let entryReads: number;
/** Set to make the rules read fail. */
let entriesBroken: boolean;
/** Set to make each rules read take a moment, so reads can overlap. */
let entriesSlow: boolean;
/**
 * Set with `entriesSlow` to hold the next slow read open until `releaseHeld` is called or it is aborted, so a test
 * knows that read is still out, however busy the machine is (#1485).
 */
let holdNextRead: boolean;
/** Answers the held read, if one is held. */
let releaseHeld: () => void;
/** The most rules reads out at the same time. */
let mostAtOnce: number;
/** Set to make a rules read never answer (until it is aborted). */
let entriesHang: boolean;
/** How many rules reads were aborted after they were sent. */
let aborted: number;
/** Every request sent, in order: `rpc <name>` or the table read. */
let sent: string[];

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Mire Road', gm);
  world.tables.packs.push({
    id: 'pack-mire',
    owner_user_id: gm,
    campaign_id: null,
    name: 'Mire Rules',
    version: '0.1',
    kind: 'setting',
    format_version: 2,
    source: '',
    notes: '',
    extra_meta: {},
    updated_at: '2026-11-01T12:00:00Z',
  });
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaignId, pack_id: 'pack-mire', pack_name: 'Mire Rules', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'e-lurker', pack_id: 'pack-mire', kind: 'monster', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker' } });
  world.tables.library_entries.push({ id: 'e-lantern', pack_id: 'pack-mire', kind: 'item', pack_entry_id: 'reed-lantern', name: 'Reed lantern', data: { id: 'reed-lantern', category: 'gear' } });
  entryReads = 0;
  entriesBroken = false;
  entriesSlow = false;
  holdNextRead = false;
  releaseHeld = () => undefined;
  mostAtOnce = 0;
  entriesHang = false;
  aborted = 0;
  sent = [];
  let running = 0;
  const counted = world.db as unknown as { rpc: (name: string, args: Record<string, unknown>) => unknown; from: (table: string) => unknown };
  const rpc = counted.rpc.bind(counted);
  const from = counted.from.bind(counted);
  vi.spyOn(counted, 'from').mockImplementation((table) => {
    sent.push(table);
    return from(table);
  });
  // The campaign's setting rules are one read (`campaign_rules`, SB-2): each ask is one request, which the app may abort.
  vi.spyOn(counted, 'rpc').mockImplementation((name, args) => {
    sent.push(`rpc ${name}`);
    if (name !== 'campaign_rules') return rpc(name, args);
    entryReads += 1;
    if (entriesBroken) throw new Error('offline');
    let signal: AbortSignal | null = null;
    // As postgrest's: an aborted request answers an AbortError with no data.
    const abortedAnswer = { data: null, error: { message: 'AbortError: The user aborted a request.', code: '' }, status: 0 };
    const call = {
      abortSignal(given: AbortSignal) {
        signal = given;
        given.addEventListener('abort', () => void (aborted += 1));
        return call;
      },
      then(onDone: (value: unknown) => unknown, onFail: (reason: unknown) => unknown) {
        if (entriesHang) return new Promise((done) => signal?.addEventListener('abort', () => done(abortedAnswer))).then(onDone, onFail);
        if (!entriesSlow) return Promise.resolve(rpc(name, args)).then(onDone, onFail);
        // Out from when it is sent until it answers or is aborted.
        running += 1;
        mostAtOnce = Math.max(mostAtOnce, running);
        let out = true;
        const over = () => void (out && ((out = false), (running -= 1)));
        signal?.addEventListener('abort', over);
        // A held read waits for its release or its abort; any other slow read takes 20 ms.
        const held = holdNextRead;
        holdNextRead = false;
        return new Promise<void>((done) => {
          if (!held) return void setTimeout(done, 20);
          // A listener added after the abort never fires, so an already aborted read answers at once.
          if (signal?.aborted) return void done();
          releaseHeld = done;
          signal?.addEventListener('abort', () => done());
        })
          .then(() => (signal?.aborted ? abortedAnswer : rpc(name, args)))
          .finally(over)
          .then(onDone, onFail);
      },
    };
    return call;
  });
});

/** Waits until a screen has its setting rules on screen (no "Opening…", no error). */
async function settled() {
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  expect(screen.queryByRole('alert')).toBeNull();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const campaign = (): OpenCampaign => ({ id: campaignId, name: 'The Mire Road', role: 'gm', line: null });

async function signedIn(): Promise<CurrentUser> {
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  return user;
}

describe('the kept setting rules', () => {
  it('a second screen reuses what the first downloaded: the Rules screen after creation reads no entries again', async () => {
    const user = await signedIn();
    expect(await loadCampaignSetting(world.db, user.id, campaignId)).not.toBeNull();
    const afterSetting = entryReads;
    expect(afterSetting).toBeGreaterThan(0);
    render(
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        <CampaignRules db={world.db} campaign={campaign()} backLabel="Back" onBack={() => undefined} />
      </CampaignLog>,
    );
    await settled();
    expect(entryReads).toBe(afterSetting);
  });

  it('the GM reference after the Rules screen reads no entries again', async () => {
    const user = await signedIn();
    render(
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        <CampaignRules db={world.db} campaign={campaign()} backLabel="Back" onBack={() => undefined} />
      </CampaignLog>,
    );
    await settled();
    const once = entryReads;
    cleanup();
    render(
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        <GmReference db={world.db} campaign={campaign()} />
      </CampaignLog>,
    );
    await settled();
    expect(entryReads).toBe(once);
  });

  it('Setting rules opens on the kept copy', async () => {
    const user = await signedIn();
    await loadCampaignSetting(world.db, user.id, campaignId);
    const afterSetting = entryReads;
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={user} campaignId={campaignId}>
          <SettingRules db={world.db} user={user} campaign={campaign()} />
        </CampaignLog>
      </ToastHost>,
    );
    expect(await screen.findAllByText(/Mire Rules/)).not.toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(entryReads).toBe(afterSetting);
  });

  it('once the rules change (forgotten), the next screen reads them afresh and sees the change', async () => {
    const user = await signedIn();
    await loadCampaignPacksAndEntries(world.db, user.id, campaignId);
    world.tables.library_entries.push({ id: 'e-witch', pack_id: 'pack-mire', kind: 'monster', pack_entry_id: 'reed-witch', name: 'Reed Witch', data: { id: 'reed-witch' } });
    const before = entryReads;
    expect((await loadCampaignPacksAndEntries(world.db, user.id, campaignId))?.entries.map((e) => e.name)).not.toContain('Reed Witch');
    expect(entryReads).toBe(before);
    forgetCampaignSetting(campaignId);
    expect((await loadCampaignPacksAndEntries(world.db, user.id, campaignId))?.entries.map((e) => e.name)).toContain('Reed Witch');
    expect(entryReads).toBe(before + 1);
  });

  it("is kept per person: someone else signing in on the same device never gets the first person's copy", async () => {
    const user = await signedIn();
    await loadCampaignPacksAndEntries(world.db, user.id, campaignId);
    const before = entryReads;
    await loadCampaignPacksAndEntries(world.db, 'someone-else', campaignId);
    expect(entryReads).toBe(before + 1);
  });

  it('each screen gets its own lists, so sorting one changes no other', async () => {
    const user = await signedIn();
    const first = await loadCampaignPacksAndEntries(world.db, user.id, campaignId);
    const names = first?.entries.map((e) => e.name);
    first?.entries.reverse();
    first?.entries.pop();
    const second = await loadCampaignPacksAndEntries(world.db, user.id, campaignId);
    expect(second?.entries.map((e) => e.name)).toEqual(names);
    expect(names).toHaveLength(2);
  });

  // Purpose (SB-2, #880): the setting rules come in one request, not the chain of the packs, the stamp, the library
  // pages, the hidden parts and the calendars.
  it('one request reads the setting rules, calendars included', async () => {
    const user = await signedIn();
    expect(await loadCampaignSetting(world.db, `${user.id}-fresh`, campaignId)).not.toBeNull();
    expect(sent.filter((r) => r === 'rpc campaign_rules')).toHaveLength(1);
    const chain = ['rpc campaign_library', 'rpc campaign_exceptions', 'rpc campaign_calendars', 'campaign_packs', 'campaign_rules_revs', 'library_entry_secrets', 'library_entries'];
    expect(sent.filter((r) => chain.includes(r))).toEqual([]);
  });

  // Purpose (SB-2, #880): while a read of the rules is out, forgetting them (a change of the rules brings one forget
  // per log line) and reading again aborts the read that is out and starts the new one at once: at most one is out,
  // and every screen that asked gets the newest read's answer.
  it('a read after a forget aborts the one out and starts at once; every screen gets the newest answer', async () => {
    const user = await signedIn();
    entriesSlow = true;
    // The first read is held open until the forgets come, so it is still out then on a busy machine too (#1485).
    holdNextRead = true;
    // A reader with nothing stored on the device yet, so the first read downloads.
    const reader = `${user.id}-fresh`;
    const first = loadCampaignPacksAndEntries(world.db, reader, campaignId);
    await waitFor(() => expect(entryReads).toBe(1));
    const later: Promise<Awaited<typeof first>>[] = [];
    for (let i = 0; i < 6; i += 1) {
      forgetCampaignSetting(campaignId);
      later.push(loadCampaignPacksAndEntries(world.db, reader, campaignId));
    }
    world.tables.library_entries.push({ id: 'e-witch', pack_id: 'pack-mire', kind: 'monster', pack_entry_id: 'reed-witch', name: 'Reed Witch', data: { id: 'reed-witch' } });
    forgetCampaignSetting(campaignId);
    const last = loadCampaignPacksAndEntries(world.db, reader, campaignId);
    // The first read was aborted by now; this release changes nothing then, and keeps the test from hanging if it was not.
    releaseHeld();
    const answers = await Promise.all([first, ...later, last]);
    expect(mostAtOnce).toBe(1);
    // Each read that was sent and replaced was aborted; the last one answered for all.
    expect(entryReads).toBeGreaterThan(1);
    expect(aborted).toBe(entryReads - 1);
    for (const answer of answers) expect(answer?.entries.map((e) => e.name)).toContain('Reed Witch');
  });

  // Purpose: the read that follows a forget asks the database after the forget, so it holds the change that caused it.
  it('the read that follows a forget made during a download sees the change', async () => {
    const user = await signedIn();
    const first = loadCampaignPacksAndEntries(world.db, user.id, campaignId);
    world.tables.library_entries.push({ id: 'e-witch', pack_id: 'pack-mire', kind: 'monster', pack_entry_id: 'reed-witch', name: 'Reed Witch', data: { id: 'reed-witch' } });
    world.tables.packs[0]!.updated_at = '2026-11-02T12:00:00Z';
    forgetCampaignSetting(campaignId);
    const second = loadCampaignPacksAndEntries(world.db, user.id, campaignId);
    await first;
    expect((await second)?.entries.map((e) => e.name)).toContain('Reed Witch');
    // A second change, forgotten after the follow-up read: one more read is made for it.
    world.tables.library_entries.push({ id: 'e-eel', pack_id: 'pack-mire', kind: 'monster', pack_entry_id: 'mud-eel', name: 'Mud eel', data: { id: 'mud-eel' } });
    forgetCampaignSetting(campaignId);
    expect((await loadCampaignPacksAndEntries(world.db, user.id, campaignId))?.entries.map((e) => e.name)).toContain('Mud eel');
  });

  // Purpose (SB-2, #880; #815's cause): a read that never ends (the tablet slept, the connection is gone) holds up the
  // reload on coming back not at all: the next read starts at once, and the screen still waiting on the hung read gets
  // the new answer, not an error.
  it('a read does not wait for a read that hangs: it aborts it and starts at once', async () => {
    const user = await signedIn();
    const reader = `${user.id}-hung`;
    entriesHang = true;
    const hung = loadCampaignPacksAndEntries(world.db, reader, campaignId);
    await waitFor(() => expect(entryReads).toBe(1));
    entriesHang = false;
    forgetCampaignSetting(campaignId);
    const asked = Date.now();
    expect((await loadCampaignPacksAndEntries(world.db, reader, campaignId))?.entries).toHaveLength(2);
    expect(Date.now() - asked).toBeLessThan(1000);
    expect(aborted).toBe(1);
    expect((await hung)?.entries).toHaveLength(2);
  });

  // Purpose (review of PR 906, finding 7): on a device with a store, when a newer read replaces an older one, the older
  // read's settings (read before the change) are not stored over the newer read's: the newer read's settings are kept.
  it("on a device with a store, the newer read's settings are the ones kept", async () => {
    const user = await signedIn();
    const reader = `${user.id}-kept-extras`;
    usePackStore(memoryPackStore());
    try {
      entriesSlow = true;
      // The older read is held open until the newer one replaces it, so it is still out then on a busy machine too.
      holdNextRead = true;
      const row = world.tables.campaigns.find((c) => c.id === campaignId);
      if (!row) throw new Error('no campaign');
      row.settings = { marker: 'old' };
      const older = loadCampaignSetting(world.db, reader, campaignId);
      await waitFor(() => expect(entryReads).toBe(1));
      row.settings = { marker: 'new' };
      forgetCampaignSetting(campaignId);
      const newer = loadCampaignSetting(world.db, reader, campaignId);
      // The older read was aborted by now; this release changes nothing then, and keeps the test from hanging if it was not.
      releaseHeld();
      await Promise.all([older, newer]);
      await storeSettled();
      // The store was used at all: without one the older read stores nothing, and the test would prove nothing.
      expect(await readStoredCampaign(reader, campaignId)).toBeDefined();
      expect((await readStoredCampaign(reader, campaignId))?.settings).toEqual({ marker: 'new' });
    } finally {
      usePackStore(null);
    }
  });

  // Purpose: a read that fails, with no copy stored on the device, gives nothing and is not kept: the next screen tries again.
  it('a failed read is not kept: the next screen tries again', async () => {
    const user = await signedIn();
    entriesBroken = true;
    expect(await loadCampaignPacksAndEntries(world.db, user.id, campaignId)).toBeNull();
    entriesBroken = false;
    expect((await loadCampaignPacksAndEntries(world.db, user.id, campaignId))?.entries).toHaveLength(2);
  });
});
