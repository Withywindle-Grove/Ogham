// A storm of forgets of a campaign's setting rules (review of PR 906, finding 2): the GM changing the rules line by
// line forgets them once per change, a few milliseconds apart. A read aborted on the device likely still runs at the
// database, so the storm must not send one whole-library read per forget. Fake timers space the forgets.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { forgetCampaignSetting, loadCampaignPacksAndEntries } from './campaignSetting.ts';

let world: FakeWorld;
let campaignId: string;
let userId: string;
/** How many `campaign_rules` requests were sent. */
let rulesReads: number;

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  userId = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(userId);
  campaignId = world.addCampaign('The Mire Road', userId);
  world.tables.packs.push({
    id: 'pack-mire',
    owner_user_id: userId,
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
  rulesReads = 0;
  const counted = world.db as unknown as { rpc: (name: string, args: Record<string, unknown>) => unknown };
  const rpc = counted.rpc.bind(counted);
  // Each `campaign_rules` request takes 20 ms; an aborted one answers as postgrest's does, with an AbortError.
  vi.spyOn(counted, 'rpc').mockImplementation((name, args) => {
    if (name !== 'campaign_rules') return rpc(name, args);
    rulesReads += 1;
    let signal: AbortSignal | null = null;
    const abortedAnswer = { data: null, error: { message: 'AbortError: The user aborted a request.', code: '' }, status: 0 };
    const call = {
      abortSignal(given: AbortSignal) {
        signal = given;
        return call;
      },
      then(onDone: (value: unknown) => unknown, onFail: (reason: unknown) => unknown) {
        return new Promise((done) => setTimeout(done, 20))
          .then(() => (signal?.aborted ? abortedAnswer : rpc(name, args)))
          .then(onDone, onFail);
      },
    };
    return call;
  });
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a storm of forgets of the setting rules', () => {
  // Purpose (review of PR 906, finding 2): a storm of forgets spaced in time (a GM changing the rules line by line)
  // costs the database its first read and its last, not one whole-library read per forget, and the last answer wins.
  it.fails('ten forgets 5 ms apart send at most three reads, and every screen gets the last answer', async () => {
    const answers = [loadCampaignPacksAndEntries(world.db, userId, campaignId)];
    await vi.advanceTimersByTimeAsync(1);
    expect(rulesReads).toBe(1);
    for (let i = 0; i < 10; i += 1) {
      await vi.advanceTimersByTimeAsync(5);
      if (i === 9) world.tables.library_entries.push({ id: 'e-witch', pack_id: 'pack-mire', kind: 'monster', pack_entry_id: 'reed-witch', name: 'Reed Witch', data: { id: 'reed-witch' } });
      forgetCampaignSetting(campaignId);
      answers.push(loadCampaignPacksAndEntries(world.db, userId, campaignId));
    }
    await vi.advanceTimersByTimeAsync(5000);
    const got = await Promise.all(answers);
    expect(rulesReads).toBeLessThanOrEqual(3);
    for (const answer of got) expect(answer?.entries.map((e) => e.name)).toContain('Reed Witch');
  });

  // Purpose (#815, kept by the fix): one forget, with a read out that replaced none, starts its read at once.
  it('a single forget during a read sends the new read at once', async () => {
    const first = loadCampaignPacksAndEntries(world.db, userId, campaignId);
    await vi.advanceTimersByTimeAsync(1);
    forgetCampaignSetting(campaignId);
    const second = loadCampaignPacksAndEntries(world.db, userId, campaignId);
    await vi.advanceTimersByTimeAsync(1);
    expect(rulesReads).toBe(2);
    await vi.advanceTimersByTimeAsync(100);
    expect((await second)?.entries).toHaveLength(1);
    expect((await first)?.entries).toHaveLength(1);
  });
});
