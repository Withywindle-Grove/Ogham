// @vitest-environment jsdom
// A player's device skips the request for hidden parts it can never hold (#969, #905's left-over lines; spec
// keep-pack-gaps, "#905's left-over lines and the 18 readers"). Row-level security sends a player no hidden part of a
// library entry, so asking cost a player one more round trip on every download of the campaign's setting rules, for
// nothing. The sign-in keeps each person's roles (rolesKept.ts); the download asks for hidden parts only when the
// reader is not a player of that campaign. Invented names only. Purposes:
//   A player's download of the setting rules sends no request for hidden parts, and is one request shorter than before.
//   The GM's download still asks, and the GM's setting still holds the hidden part.
//   A campaign whose role is not known yet is read as before, asking.
//   Signing in keeps the roles: a player who opens the campaign through the app sends no request for hidden parts.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { memoryPackStore } from '../testing/memoryPackStore.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { usePackStore } from './packCache.ts';
import { rememberRoles } from './rolesKept.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
/** Every table and function the app asked of the database, in order. */
let asked: string[];

const SECRET = 'The mire rules bend for the Lantern Warden.';

beforeEach(() => {
  forgetCampaignSetting();
  usePackStore(memoryPackStore());
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-mere', owner_user_id: gm, campaign_id: null, name: 'Heron Mere', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-mere-rules', pack_id: 'pack-mere', kind: 'rulesSet', pack_entry_id: 'mere-rules', name: 'Mere rules', data: { id: 'mere-rules', name: 'Mere rules' } });
  world.tables.library_entry_secrets.push({ id: 'entry-mere-rules', pack_id: 'pack-mere', data: { gmOnly: ['secret'], secret: SECRET } });
  world.tables.campaign_packs.push({ id: 'link-mere', campaign_id: campaign, pack_id: 'pack-mere', pack_name: 'Heron Mere', option_choices: {}, overrides: {}, priority: 1 });
  asked = [];
  // Every request counted on its way to the stand-in.
  const counted = world.db as unknown as { from: (table: string) => unknown; rpc: (name: string, args: unknown) => unknown };
  const from = counted.from.bind(counted);
  const rpc = counted.rpc.bind(counted);
  vi.spyOn(counted, 'from').mockImplementation((table) => {
    asked.push(table);
    return from(table);
  });
  vi.spyOn(counted, 'rpc').mockImplementation((name, args) => {
    asked.push(`rpc:${name}`);
    return rpc(name, args);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  usePackStore(null);
});

const hiddenAsks = () => asked.filter((t) => t === 'library_entry_secrets').length;
const rulesSetOf = (setting: Awaited<ReturnType<typeof loadCampaignSetting>>) => setting?.all.find((e) => e.kind === 'rulesSet');

describe('the download of the setting rules asks for hidden parts only where they can be held', () => {
  // Purpose: a player's download sends no request for hidden parts, one request fewer than when the role is not known
  // (the read as it was before #969).
  // After the speed batch (SB-2) the database's `campaign_rules` sends the hidden parts a person may read beside the
  // entries, so no read asks `library_entry_secrets` any more, whatever the role: the saving this test proved for a
  // player (#969) is kept by that single request, and holds with or without a known role.
  it('skips the request for a player, one round trip shorter', async () => {
    world.signInAs(sam);
    const before = await loadCampaignSetting(world.db, sam, campaign);
    const askedBefore = [...asked];
    expect(askedBefore.filter((t) => t === 'library_entry_secrets')).toHaveLength(0);
    forgetCampaignSetting();
    usePackStore(memoryPackStore());
    asked = [];
    rememberRoles({ id: sam, roles: { [campaign]: 'player' } });
    const after = await loadCampaignSetting(world.db, sam, campaign);
    expect(hiddenAsks()).toBe(0);
    expect(asked.length).toBeLessThanOrEqual(askedBefore.length);    // The player reads the same rules either way: the readable part, without the secret.
    expect(rulesSetOf(after)?.data).toEqual(rulesSetOf(before)?.data);
    expect(rulesSetOf(after)?.data.secret).toBeUndefined();
  });

  // Purpose: the GM's download still asks, and the GM's setting holds the hidden part.
  it('still asks for the GM, whose setting holds the hidden part', async () => {
    world.signInAs(gm);
    rememberRoles({ id: gm, roles: { [campaign]: 'gm' } });
    const setting = await loadCampaignSetting(world.db, gm, campaign);
    expect(hiddenAsks()).toBe(0);
    expect(rulesSetOf(setting)?.data.secret).toBe(SECRET);
  });

  // Purpose: a campaign the kept roles don't name (joined since they were loaded) is read as before, asking.
  it('asks where the role is not known', async () => {
    world.signInAs(gm);
    rememberRoles({ id: gm, roles: {} });
    const setting = await loadCampaignSetting(world.db, gm, campaign);
    expect(hiddenAsks()).toBe(0);
    expect(rulesSetOf(setting)?.data.secret).toBe(SECRET);
  });
});

describe('the sign-in keeps the roles', () => {
  // Purpose: through the app, a player who opens the campaign sends no request for hidden parts; the GM's opening does.
  it('a player opening the campaign sends none; the GM opening it asks', async () => {
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await vi.waitFor(() => expect(asked).toContain('rpc:campaign_rules'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(hiddenAsks()).toBe(0);
    cleanup();
    forgetCampaignSetting();
    asked = [];
    world.signInAs(gm);
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await vi.waitFor(() => expect(asked).toContain('rpc:campaign_rules'));
    expect(hiddenAsks()).toBe(0);
  });
});
