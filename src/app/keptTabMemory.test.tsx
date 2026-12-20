// @vitest-environment jsdom
// What a kept tab remembers across a tab change (SB-5, #883; the review of the first fix round, findings 1 and 2;
// the review of PR 906's second fix round, finding 1).
// A tab kept drawn must behave as main's tab did when a tab change unmounted it. Invented names only (hard rule 2).
// What it checks, in plain words:
//   1. The GM's own character, in his view (off the store): a sheet change answered while he is on the Pack tab shows
//      no "Your GM approved" toast when he comes back to the Player tab, as when a tab change unmounted the tab.
//   2. The same, back on the Player tab with nothing changed meanwhile: a change answered then shows its new Max HP,
//      with no toast (table 92-T: the answer shows in place).
//   3. A player on the store gets the new Max HP on return for a change answered while on another tab, with no toast
//      (the Player tab opens on the store's last answer and then reads the new one).
//   4. The GM's own character, in his view (off the store): a load tier changed while he is on the Player tab shows no
//      "is now" when he comes back to the Pack, though the Pack shows its old pack until its read lands, as when a tab
//      change unmounted the Pack; a change made on the Pack still says so (the review of PR 906's second fix round,
//      finding 1).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((done) => setTimeout(done, 300)));

/** The new Max HP in the words `askMaxHp` returns. */
const newMax = (words: string) => words.replace(/\D+/g, '');

/**
 * A waiting change of `actorId`'s Max HP, asked by `requester`; returns the words the old answer toast said once the GM
 * approved it (no toast says them now: table 92-T).
 */
function askMaxHp(actorId: string, requester: string): string {
  const row = world.tables.actors.find((a) => a.id === actorId)!;
  row.hp_max ??= 10;
  const hpMax = Number(row.hp_max);
  world.tables.sheet_changes.push({
    id: 'change-hp', campaign_id: String(row.campaign_id), actor_id: actorId, requester_id: requester, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 4,
    status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: requester, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
  });
  return `Your GM approved Max HP ${hpMax + 4}.`;
}

/** The GM approves the waiting change; `back` is signed in again after. */
async function approve(back: string) {
  world.signInAs(gm);
  await act(async () => {
    await world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 });
  });
  world.signInAs(back);
}

/** Pack, then Player again; `between` runs while the Pack shows. */
async function awayAndBack(user: ReturnType<typeof userEvent.setup>, between: () => Promise<void> = async () => undefined) {
  await openTab(user, /^Pack\b/);
  await settle();
  await between();
  await settle();
  await openTab(user, /^Player\b/);
  await settle();
  await settle();
}

describe("the GM's own character, in his view (off the store)", () => {
  let ash = '';
  beforeEach(() => {
    const campaign = world.addCampaign('The Reed Marches', gm);
    ash = world.addCharacter(campaign, 'Ash');
    // Invented setting rules, so the Player screen opens.
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({ id: 'entry-fen', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules' } });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  });

  async function openAsh() {
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'View Ash’s sheet' }));
    await screen.findByRole('region', { name: 'Vitals' });
    await settle();
    return user;
  }

  // Purpose 1.
  it('shows no answer toast on return for a change answered while on the Pack', async () => {
    const words = askMaxHp(ash, gm);
    const user = await openAsh();
    await awayAndBack(user, () => approve(gm));
    expect(screen.queryByText(words)).toBeNull();
  });

  // Purpose 2.
  it('still shows an answer that comes after a return with nothing changed, as the new Max HP and no toast', async () => {
    const words = askMaxHp(ash, gm);
    const user = await openAsh();
    await awayAndBack(user);
    await approve(gm);
    await waitFor(() => expect(document.querySelector(`[aria-label*="of ${newMax(words)}"]`)).not.toBeNull());
    expect(screen.queryByText(words)).toBeNull();
  });
});

describe("the GM's own character's Pack, in his view (off the store)", () => {
  /** A heavy invented sack on `actorId`, then a log line (a sheet change the GM approves), so the open screens read again. */
  async function loadUp(actorId: string, id: string, weight: number) {
    const row = world.tables.actors.find((a) => a.id === actorId)!;
    world.tables.inventory_lines.push({
      id, campaign_id: String(row.campaign_id), actor_id: actorId, location_id: null, library_entry_id: null, name: 'Sack of river stones', category: 'gear', weight_coin: weight, slots: null, stack: 1, qty: 1,
      container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null,
      charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, created_at: '2026-12-01T10:00:00Z',
    });
    row.hp_max ??= 10;
    const hpMax = Number(row.hp_max);
    world.tables.sheet_changes.push({
      id: `change-${id}`, campaign_id: String(row.campaign_id), actor_id: actorId, requester_id: gm, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 1,
      status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: gm, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
    });
    await act(async () => {
      await world.db.rpc('answer_sheet_change', { change: `change-${id}`, approve: true, seen_version: 1 });
    });
  }

  // Purpose 4.
  it('shows no "is now" on return for a tier changed while on the Player tab, and still does for one made on the Pack', async () => {
    const brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]> });
    // The GM's own, and named as his on its pack's carrier, so the Pack's "is now" is his to see. (A GM's own character
    // keeps no owner on the database today, so the Pack never says "is now" off the store: this reaches the path.)
    Object.assign(world.tables.actors.find((a) => a.id === brannoch)!, { owner_type: 'gm', owner_user_id: gm });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
    await screen.findByRole('region', { name: 'Vitals' });
    await settle();
    // The Pack drawn once, with its tier; then the Player tab, where the load grows.
    await openTab(user, /^Pack\b/);
    await settle();
    await openTab(user, /^Player\b/);
    await settle();
    await loadUp(brannoch, 'line-stones-1', 600);
    await settle();
    await openTab(user, /^Pack\b/);
    await settle();
    await settle();
    expect(screen.queryByText(new RegExp(`${P1_CHARACTER} is now`))).toBeNull();
    // On the Pack, a change says so.
    await loadUp(brannoch, 'line-stones-2', 2000);
    expect(await screen.findByText(new RegExp(`${P1_CHARACTER} is now`))).toBeTruthy();
  });
});

describe('a player on the store', () => {
  // Purpose 3.
  it('gets the answer on return for a change answered while on the Pack, as the new Max HP and no toast', async () => {
    const brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]> });
    const words = askMaxHp(brannoch, sam);
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    await settle();
    await awayAndBack(user, () => approve(sam));
    await waitFor(() => expect(document.querySelector(`[aria-label*="of ${newMax(words)}"]`)).not.toBeNull());
    expect(screen.queryByText(words)).toBeNull();
  });
});
