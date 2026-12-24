// @vitest-environment jsdom
// "Change how load counts?" (#2100; Francis, 2026-12-24): setting rules added to a campaign that already plays, which
// count load in another way than it does, ask the GM first; and the rule's row says what the campaign uses. On the
// stand-in database, with invented packs: Fen Rules (coin data) and The Reed Almanac (slots, with a rule "Carrying").
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCurrentUser } from '../core/currentUser.ts';
import { encumbranceModeOf, ruleGroupPicksOf } from '../core/campaignSettings.ts';
import { SETTINGS_UNREAD_WORDS } from '../core/campaignSettingsChange.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { RulesForCampaign } from './RulesForCampaign.tsx';
import { SettingRules } from './SettingRules.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const TITLE = 'Change how load counts?';
const ALL_MODES = { coin: { maxLoadCoin: 500 }, slot: { baseSlots: 12, tiers: [{ label: 'Light', maxSlots: 12, effect: 'Full pace' }] } };
const SLOTS = { id: 'slots', name: 'Slots' };
const COINS = { id: 'coins', name: 'Coin weight' };
const NONE = { id: 'none', name: 'Not reckoned' };

let world: FakeWorld;
let campaignId: string;
let gm: string;

function pack(id: string, name: string, link?: { choices: Record<string, string>; priority: number }) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-11-01T12:00:00Z' });
  if (link) world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: link.choices, priority: link.priority });
}
function entry(packId: string, kind: string, id: string, data: Record<string, unknown>) {
  world.tables.library_entries.push({ id: `e-${packId}-${id}`, pack_id: packId, kind, pack_entry_id: id, name: String(data.name ?? id), data: { id, ...data } });
}
/** The Reed Almanac: its rule Carrying decides how load counts, slots by default. */
function almanac(choices: { id: string; name: string }[], extra: Record<string, unknown> = {}, link?: { choices: Record<string, string>; priority: number }) {
  pack('reed', 'The Reed Almanac', link);
  entry('reed', 'option', 'carrying', { name: 'Carrying', default: 'slots', changeLater: 'allow', choices, ...extra });
  entry('reed', 'rulesSet', 'reed-rules', { encumbrance: { ...ALL_MODES, byOption: { 'carrying=slots': { mode: 'slot' }, 'carrying=coins': { mode: 'coin' }, 'carrying=none': { mode: 'none' } } } });
}

const settings = () => world.tables.campaigns.find((c) => c.id === campaignId)!.settings;
const mode = () => encumbranceModeOf(settings());
const reedLink = () => world.tables.campaign_packs.find((l) => l.pack_id === 'reed');

/** The Mire Road counts load in coins. */
beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Mire Road', gm);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { settings: { encumbrance: { mode: 'coin' } } });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function open(screenOf: 'packs' | 'rules') {
  cleanup();
  forgetCampaignSetting();
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  const campaign: OpenCampaign = { id: campaignId, name: 'The Mire Road', role: 'gm', line: null };
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        {screenOf === 'packs' ? <SettingRules db={world.db} user={user} campaign={campaign} /> : <RulesForCampaign db={world.db} user={user} campaign={campaign} />}
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

/** Setting rules, The Reed Almanac picked from the library and its optional rules left as they stand. */
async function addAlmanac() {
  const tap = await open('packs');
  await tap.click(await screen.findByRole('button', { name: 'From your library' }));
  await tap.click(await screen.findByRole('button', { name: 'Add The Reed Almanac to this campaign' }));
  await tap.click(await screen.findByRole('button', { name: 'Add to this campaign' }));
  return tap;
}

/** Rules for this campaign with the almanac's rules open: the Carrying row. */
async function carryingRow() {
  const tap = await open('rules');
  await tap.click(await screen.findByRole('button', { name: /^Optional rules: The Reed Almanac/ }));
  return { tap, row: () => within(screen.getByRole('group', { name: 'Carrying' })) };
}
const chosen = (row: { getAllByRole: (role: string) => HTMLElement[] }) => row.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

describe('adding setting rules that count load another way (#2100)', () => {
  // Purpose: the app asks before anything is saved, naming both ways; closing the question adds nothing.
  it('asks first, and closing the question adds nothing', async () => {
    almanac([SLOTS, COINS]);
    const tap = await addAlmanac();
    const question = await screen.findByRole('dialog', { name: TITLE });
    expect(question.textContent).toContain('This campaign: Coin weight.');
    expect(question.textContent).toContain('The Reed Almanac: Slots.');
    expect(reedLink()).toBeUndefined();
    await tap.click(within(question).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull();
    expect(reedLink()).toBeUndefined();
    expect(mode()).toBe('coin');
    expect(world.tables.events.some((e) => e.type === 'rules.attach')).toBe(false);
  });

  // Purpose: a yes adds the pack and moves the campaign's way of counting, in one logged change.
  it('Change adds the setting rules and counts load their way, in one logged change', async () => {
    almanac([SLOTS, COINS]);
    const tap = await addAlmanac();
    await tap.click(await screen.findByRole('button', { name: 'Change to Slots' }));
    await waitFor(() => expect(mode()).toBe('slot'));
    expect(reedLink()?.option_choices).toEqual({ carrying: 'slots' });
    const logged = world.tables.events.filter((e) => e.campaign_id === campaignId);
    expect(new Set(logged.map((e) => e.type))).toEqual(new Set(['rules.attach']));
    expect(new Set(logged.map((e) => e.request_id)).size).toBe(1);
  });

  // Purpose: a no still adds the pack, leaves the way of counting alone, and the rule's row says the campaign's way.
  // Later the GM changes it on that row, and load follows.
  it("Keep adds them, load counts as before, and the rule's row says so and can change it later", async () => {
    almanac([SLOTS, COINS]);
    const tap = await addAlmanac();
    await tap.click(await screen.findByRole('button', { name: 'Keep Coin weight' }));
    await waitFor(() => expect(reedLink()?.option_choices).toEqual({ carrying: 'coins' }));
    expect(mode()).toBe('coin');
    const later = await carryingRow();
    expect(chosen(later.row())).toEqual(['Coin weight']);
    await later.tap.click(later.row().getByRole('button', { name: 'Slots' }));
    await waitFor(() => expect(mode()).toBe('slot'));
    await waitFor(() => expect(chosen(later.row())).toEqual(['Slots']));
  });

  // Purpose: nothing to choose, nothing asked: a pack that counts as the campaign does is added at once.
  it('asks nothing when the setting rules count load as the campaign does', async () => {
    Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { settings: { encumbrance: { mode: 'slot' } } });
    almanac([SLOTS, COINS]);
    await addAlmanac();
    await waitFor(() => expect(reedLink()).toBeTruthy());
    expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull();
  });

  // Purpose: with the campaign's settings unread the app can't know whether to ask, so it adds nothing and says so.
  it("adds nothing when the campaign's settings can't be read", async () => {
    almanac([SLOTS, COINS]);
    const tap = await open('packs');
    await tap.click(await screen.findByRole('button', { name: 'From your library' }));
    await tap.click(await screen.findByRole('button', { name: 'Add The Reed Almanac to this campaign' }));
    const add = await screen.findByRole('button', { name: 'Add to this campaign' });
    const from = world.db.from.bind(world.db);
    const unread: Record<string, unknown> = {
      ...Object.fromEntries(['select', 'eq', 'maybeSingle', 'single'].map((step) => [step, () => unread])),
      then: (answer: (result: unknown) => unknown) => answer({ data: null, error: { message: 'Failed to fetch' } }),
    };
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'campaigns' ? unread : from(table as never))) as unknown as typeof world.db.from);
    await tap.click(add);
    expect(await screen.findByText(SETTINGS_UNREAD_WORDS)).toBeTruthy();
    expect(reedLink()).toBeUndefined();
  });
});

describe('two packs with one topic for load (`ruleKey`)', () => {
  /** Fen Rules, in the campaign, answers the same topic with coins. */
  function fen() {
    pack('fen', 'Fen Rules', { choices: {}, priority: 1 });
    entry('fen', 'option', 'burden', { name: 'Burden', ruleKey: 'encumbrance', default: 'coins', changeLater: 'allow', choices: [COINS, NONE] });
    entry('fen', 'rulesSet', 'fen-rules', { encumbrance: { ...ALL_MODES, byOption: { 'burden=coins': { mode: 'coin' }, 'burden=none': { mode: 'none' } } } });
  }

  // Purpose: the question answers the topic, so "New choice for encumbrance" doesn't ask it again; a no keeps the pack
  // that decided it.
  it('Keep leaves the topic with the pack that decided it, and does not ask again', async () => {
    fen();
    almanac([SLOTS, COINS], { ruleKey: 'encumbrance' });
    const tap = await addAlmanac();
    await tap.click(await screen.findByRole('button', { name: 'Keep Coin weight' }));
    await waitFor(() => expect(reedLink()).toBeTruthy());
    expect(ruleGroupPicksOf(settings())).toEqual({ encumbrance: 'fen' });
    expect(mode()).toBe('coin');
    expect(screen.queryByText(/New choice for/)).toBeNull();
  });

  // Purpose: a yes gives the topic to the new pack, also where the GM had picked another pack for it before.
  it('Change gives the topic to the new pack over an earlier pick', async () => {
    fen();
    Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { settings: { encumbrance: { mode: 'coin' }, ruleGroups: { encumbrance: 'fen' } } });
    almanac([SLOTS, COINS], { ruleKey: 'encumbrance' });
    const tap = await addAlmanac();
    await tap.click(await screen.findByRole('button', { name: 'Change to Slots' }));
    await waitFor(() => expect(mode()).toBe('slot'));
    expect(ruleGroupPicksOf(settings())).toEqual({ encumbrance: 'reed' });
  });

  // Purpose: on the topic's card in Rules for this campaign, one tap on the other pack's choice moves the pick and the
  // way load counts together, though that pack's own choice was already the one tapped.
  it("a tap on the other pack's choice moves the pick and the load method", async () => {
    fen();
    almanac([SLOTS, COINS], { ruleKey: 'encumbrance' }, { choices: { carrying: 'slots' }, priority: 2 });
    Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { settings: { encumbrance: { mode: 'slot' } } });
    const tap = await open('rules');
    await screen.findByText(/Optional rules: The Reed Almanac/);
    if (!screen.queryByRole('group', { name: 'Fen Rules' })) await tap.click(screen.getByRole('button', { name: /^Encumbrance/i }));
    await tap.click(within(screen.getByRole('group', { name: 'Fen Rules' })).getByRole('button', { name: /Coin weight/ }));
    await waitFor(() => expect(ruleGroupPicksOf(settings())).toEqual({ encumbrance: 'fen' }));
    expect(mode()).toBe('coin');
  });
});

describe("the rule's row says what the campaign uses (#2100)", () => {
  // Purpose: a pack attached before the app asked left its rule at Slots in a campaign that counts coins. The row says
  // Coin weight, and a tap on Slots makes the campaign count slots.
  it("shows the choice that gives the campaign's way, not the one stored", async () => {
    almanac([SLOTS, COINS], {}, { choices: { carrying: 'slots' }, priority: 1 });
    const { tap, row } = await carryingRow();
    expect(chosen(row())).toEqual(['Coin weight']);
    await tap.click(row().getByRole('button', { name: 'Slots' }));
    await waitFor(() => expect(mode()).toBe('slot'));
  });

  // Purpose: a rule with no choice stored (new in an update of its pack) reads at its default, over a pack under it that
  // counts as the campaign does: the row still says the campaign's way.
  it('reads a rule with nothing stored at its default', async () => {
    pack('fen', 'Fen Rules', { choices: {}, priority: 1 });
    entry('fen', 'rulesSet', 'fen-rules', { encumbrance: { ...ALL_MODES, mode: 'coin' } });
    almanac([SLOTS, COINS], {}, { choices: {}, priority: 2 });
    const { row } = await carryingRow();
    expect(chosen(row())).toEqual(['Coin weight']);
  });

  // Purpose: with no choice for the campaign's way, the row chooses none and names the way in words; the choice the
  // pack has stored can still be tapped, and then counts.
  it('names the way in words where the rule has no choice for it', async () => {
    almanac([SLOTS, NONE], {}, { choices: { carrying: 'slots' }, priority: 1 });
    const { tap, row } = await carryingRow();
    expect(chosen(row())).toEqual([]);
    expect(row().getByText(/This campaign counts load another way: Coin weight/)).toBeTruthy();
    await tap.click(row().getByRole('button', { name: 'Slots' }));
    await waitFor(() => expect(mode()).toBe('slot'));
    await waitFor(() => expect(chosen(row())).toEqual(['Slots']));
  });

  // Purpose: Setting rules' own read-only list of a pack's choices says the same.
  it("says so in the pack's list on Setting rules too", async () => {
    almanac([SLOTS, COINS], {}, { choices: { carrying: 'slots' }, priority: 1 });
    const tap = await open('packs');
    await tap.click(await screen.findByRole('button', { name: /^Optional rules/ }));
    const list = await screen.findByRole('group', { name: 'Optional rules for The Reed Almanac' });
    expect(list.textContent).toContain('Coin weight');
    expect(list.textContent).not.toContain('Slots');
  });

  // Purpose: another rule changed on a pack whose stored choice differs leaves the way load counts alone.
  it('a change of another rule moves nothing about load', async () => {
    almanac([SLOTS, COINS], {}, { choices: { carrying: 'slots' }, priority: 1 });
    entry('reed', 'option', 'songs', { name: 'Songs', default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Quiet' }, { id: 'loud', name: 'Loud' }] });
    const { tap } = await carryingRow();
    await tap.click(within(screen.getByRole('group', { name: 'Songs' })).getByRole('button', { name: 'Loud' }));
    await waitFor(() => expect(reedLink()?.option_choices).toMatchObject({ songs: 'loud' }));
    expect(mode()).toBe('coin');
  });
});
