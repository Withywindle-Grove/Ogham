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
import { runCommand } from '../core/commands.ts';
import { detachPack, moveSettingRules } from '../modules/library/campaignPacks.ts';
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
  return { tap, row: () => within(screen.getByRole('group', { name: /^Carrying(, nothing picked yet)?$/ })) };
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

  const IN_LIBRARY = 'Mire Rules was added to your library, not to this campaign. Try again with "From your library".';
  /** Setting rules, Mire Rules picked from a file (load in slots, no optional rules unless given), one tap before it is
   *  saved. */
  async function pickMire(options: Record<string, unknown>[] = []) {
    const tap = await open('packs');
    const file = { format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Mire Rules', version: '1', kind: 'setting' }, rulesSets: [{ id: 'mire', name: 'Mire', encumbrance: { ...ALL_MODES, mode: 'slot' } }], ...(options.length > 0 ? { options } : {}) };
    await tap.upload(await screen.findByLabelText('Import a file'), new File([JSON.stringify(file)], 'mire.json', { type: 'application/json' }));
    await screen.findByRole('button', { name: 'Save to your library' });
    return tap;
  }
  /** Every read of the campaign itself fails, as with no connection. */
  function campaignUnread() {
    const from = world.db.from.bind(world.db);
    const unread: Record<string, unknown> = {
      ...Object.fromEntries(['select', 'eq', 'maybeSingle', 'single'].map((step) => [step, () => unread])),
      then: (answer: (result: unknown) => unknown) => answer({ data: null, error: { message: 'Failed to fetch' } }),
    };
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'campaigns' ? unread : from(table as never))) as unknown as typeof world.db.from);
  }

  /** Every add of a pack to a campaign fails, as with no connection; reads go on. */
  function addFails() {
    const from = world.db.from.bind(world.db);
    const failed: Record<string, unknown> = {
      ...Object.fromEntries(['select', 'eq', 'maybeSingle', 'single'].map((step) => [step, () => failed])),
      then: (answer: (result: unknown) => unknown) => answer({ data: null, error: { message: 'Failed to fetch' } }),
    };
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const rows = from(table as never) as unknown as Record<string, unknown>;
      if (table !== 'campaign_packs') return rows;
      return new Proxy(rows, { get: (target, key) => (key === 'insert' ? () => failed : Reflect.get(target, key, target)) });
    }) as unknown as typeof world.db.from);
  }

  // Purpose: both answers work for a pack from a file: it joins the campaign once, and load moves only on Change.
  it.each([
    { answer: 'Change to Slots', then: 'slot' },
    { answer: 'Keep Coin weight', then: 'coin' },
  ])('adds a pack from a file on "$answer"', async ({ answer, then }) => {
    const tap = await pickMire();
    await tap.click(screen.getByRole('button', { name: 'Save to your library' }));
    await tap.click(await screen.findByRole('button', { name: answer }));
    await waitFor(() => expect(world.tables.campaign_packs).toHaveLength(1));
    await waitFor(() => expect(mode()).toBe(then));
    expect(world.tables.packs.filter((p) => p.name === 'Mire Rules')).toHaveLength(1);
  });

  // Purpose: when the app can't ask about a pack from a file, the pack is in the library all the same: the words say so
  // and "From your library" offers it, so the GM doesn't import it twice.
  it("says a pack from a file is in the library when the campaign's settings can't be read", async () => {
    const tap = await pickMire();
    campaignUnread();
    await tap.click(screen.getByRole('button', { name: 'Save to your library' }));
    expect(await screen.findByText(`Couldn't read this campaign's rules. ${IN_LIBRARY}`)).toBeTruthy();
    expect(world.tables.campaign_packs).toHaveLength(0);
    await tap.click(screen.getByRole('button', { name: 'From your library' }));
    expect(await screen.findByRole('button', { name: 'Add Mire Rules to this campaign' })).toBeTruthy();
  });

  // Purpose: the same when the GM has answered and the add itself fails.
  it('says a pack from a file is in the library when the add fails after the answer', async () => {
    const tap = await pickMire();
    await tap.click(screen.getByRole('button', { name: 'Save to your library' }));
    const keep = await screen.findByRole('button', { name: 'Keep Coin weight' });
    addFails();
    await tap.click(keep);
    expect(await screen.findByText((words) => words.endsWith(IN_LIBRARY))).toBeTruthy();
    expect(world.tables.campaign_packs).toHaveLength(0);
    await tap.click(screen.getByRole('button', { name: 'From your library' }));
    expect(await screen.findByRole('button', { name: 'Add Mire Rules to this campaign' })).toBeTruthy();
  });

  // Purpose: a pack from a file with optional rules still has its step open when the add fails, so the GM tries again
  // there and the words don't send them to the library.
  it('leaves the optional rules step open to try again when the add of a pack from a file fails', async () => {
    const tap = await pickMire([{ id: 'songs', name: 'Songs', default: 'off', choices: [{ id: 'off', name: 'Quiet' }, { id: 'loud', name: 'Loud' }] }]);
    await tap.click(screen.getByRole('button', { name: 'Save to your library' }));
    await tap.click(await screen.findByRole('button', { name: 'Add to this campaign' }));
    const keep = await screen.findByRole('button', { name: 'Keep Coin weight' });
    addFails();
    await tap.click(keep);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText((words) => words.includes(IN_LIBRARY))).toBeNull();
    vi.restoreAllMocks();
    await tap.click(screen.getByRole('button', { name: 'Add to this campaign' }));
    await tap.click(await screen.findByRole('button', { name: 'Keep Coin weight' }));
    await waitFor(() => expect(world.tables.campaign_packs).toHaveLength(1));
    expect(world.tables.packs.filter((p) => p.name === 'Mire Rules')).toHaveLength(1);
  });

  // Purpose: a pack from a file with no optional rules asks too: its preview gives way to the question. ✕ says where
  // the pack is; the pack is imported once.
  it('asks for a pack imported from a file, and ✕ leaves it in the library only', async () => {
    const tap = await pickMire();
    await tap.click(screen.getByRole('button', { name: 'Save to your library' }));
    const question = await screen.findByRole('dialog', { name: TITLE });
    expect(question.textContent).toContain('Mire Rules: Slots.');
    await tap.click(within(question).getByRole('button', { name: 'Close' }));
    expect(await screen.findByText('Mire Rules was added to your library, not to this campaign.')).toBeTruthy();
    expect(world.tables.packs.filter((p) => p.name === 'Mire Rules')).toHaveLength(1);
    expect(world.tables.campaign_packs).toHaveLength(0);
    expect(mode()).toBe('coin');
  });

  // Purpose: with the campaign's settings unread the app can't know whether to ask, so it adds nothing and says so.
  it("adds nothing when the campaign's settings can't be read", async () => {
    almanac([SLOTS, COINS]);
    const tap = await open('packs');
    await tap.click(await screen.findByRole('button', { name: 'From your library' }));
    await tap.click(await screen.findByRole('button', { name: 'Add The Reed Almanac to this campaign' }));
    const add = await screen.findByRole('button', { name: 'Add to this campaign' });
    campaignUnread();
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

  // Purpose: a rule that asks first still asks where the tap moves only the load method: nothing is saved, the pick
  // included, until the GM's yes; Undo then puts both back.
  it('a rule that asks first asks before the pick and the load method move, and Undo puts both back', async () => {
    fen();
    const burden = world.tables.library_entries.find((e) => e.pack_entry_id === 'burden')!;
    burden.data = { ...(burden.data as Record<string, unknown>), changeLater: 'warn' };
    almanac([SLOTS, COINS], { ruleKey: 'encumbrance' }, { choices: { carrying: 'slots' }, priority: 2 });
    Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { settings: { encumbrance: { mode: 'slot' } } });
    const tap = await open('rules');
    await screen.findByText(/Optional rules: The Reed Almanac/);
    await tap.click(screen.getByRole('button', { name: /^Encumbrance/i }));
    await tap.click(within(screen.getByRole('group', { name: 'Fen Rules' })).getByRole('button', { name: /Coin weight/ }));
    const ask = await screen.findByRole('dialog', { name: 'Change Burden?' });
    expect(ask.textContent).toContain('The load method becomes Coin weight');
    expect(mode()).toBe('slot');
    expect(ruleGroupPicksOf(settings())).toEqual({});
    await tap.click(within(ask).getByRole('button', { name: 'Change to Coin weight' }));
    await waitFor(() => expect(ruleGroupPicksOf(settings())).toEqual({ encumbrance: 'fen' }));
    expect(mode()).toBe('coin');
    await tap.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ruleGroupPicksOf(settings())).toEqual({}));
    expect(mode()).toBe('slot');
  });

  // Purpose: the same where the tap also changes that pack's own choice: "Not now" leaves the pick, the choice and the
  // load method as they were, and nothing is logged.
  it('"Not now" on a different choice of a rule that asks first saves nothing, the pick included', async () => {
    fen();
    const burden = world.tables.library_entries.find((e) => e.pack_entry_id === 'burden')!;
    burden.data = { ...(burden.data as Record<string, unknown>), changeLater: 'warn' };
    almanac([SLOTS, COINS], { ruleKey: 'encumbrance' }, { choices: { carrying: 'slots' }, priority: 2 });
    Object.assign(world.tables.campaigns.find((c) => c.id === campaignId)!, { settings: { encumbrance: { mode: 'slot' } } });
    const tap = await open('rules');
    await screen.findByText(/Optional rules: The Reed Almanac/);
    await tap.click(screen.getByRole('button', { name: /^Encumbrance/i }));
    const events = world.tables.events.length;
    await tap.click(within(screen.getByRole('group', { name: 'Fen Rules' })).getByRole('button', { name: /Not reckoned/ }));
    const ask = await screen.findByRole('dialog', { name: 'Change Burden?' });
    await tap.click(within(ask).getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change Burden?' })).toBeNull());
    expect(ruleGroupPicksOf(settings())).toEqual({});
    expect(world.tables.campaign_packs.find((l) => l.pack_id === 'fen')!.option_choices).toEqual({});
    expect(mode()).toBe('slot');
    expect(world.tables.events).toHaveLength(events);
  });

  // Purpose: where the pack that decides has no choice for the campaign's way, its card ticks none of its choices, and
  // the other pack's row says the same as the card, not the deciding pack's stored choice.
  it('ticks no choice of a deciding pack that has none for the way the campaign counts', async () => {
    fen();
    almanac([SLOTS, NONE], { ruleKey: 'encumbrance' }, { choices: { carrying: 'slots' }, priority: 2 });
    const tap = await open('rules');
    await tap.click(await screen.findByRole('button', { name: /^Optional rules: Fen Rules/ }));
    expect(screen.getByRole('button', { name: 'Encumbrance, nothing picked yet' })).toBeTruthy();
    expect(screen.getByText('Decided above: nothing picked yet')).toBeTruthy();
    // With nothing ticked the card stands open from the start.
    expect(chosen(within(await screen.findByRole('group', { name: 'The Reed Almanac' })))).toEqual([]);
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

  // Purpose (#2634; 134-4): where the stored choice is one the pack no longer has, "Until then" names the way the campaign
  // really counts, not the pack's default; and a tap on that same way is saved and takes the line away.
  it('names the campaign’s own way while the stored choice is no longer in the pack', async () => {
    almanac([SLOTS, COINS], {}, { choices: { carrying: 'stones' }, priority: 1 });
    const { tap, row } = await carryingRow();
    expect(chosen(row())).toEqual([]);
    expect(row().getByText('Your choice is no longer in the pack. Pick again. Until then: Coin weight.')).toBeTruthy();
    await tap.click(row().getByRole('button', { name: 'Coin weight' }));
    await waitFor(() => expect(reedLink()!.option_choices).toEqual({ carrying: 'coins' }));
    await waitFor(() => expect(chosen(row())).toEqual(['Coin weight']));
    expect(row().queryByText(/no longer in the pack/)).toBeNull();
    expect(mode()).toBe('coin');
  });

  // Purpose: the same where that rule asks first: the preview opens, and nothing moves before the yes.
  it('asks first on such a row where the rule says so', async () => {
    almanac([SLOTS, NONE], { changeLater: 'warn' }, { choices: { carrying: 'slots' }, priority: 1 });
    const { tap, row } = await carryingRow();
    await tap.click(row().getByRole('button', { name: 'Slots' }));
    const ask = await screen.findByRole('dialog', { name: 'Change Carrying?' });
    expect(mode()).toBe('coin');
    await tap.click(within(ask).getByRole('button', { name: 'Change to Slots' }));
    await waitFor(() => expect(mode()).toBe('slot'));
  });

  // Purpose: a two-state rule with no choice for the campaign's way draws no Switch, which would read as off, but its
  // two choices with none chosen; a rule with many choices names the way on its button.
  it('draws a two-state rule and a long list with none of their choices in use', async () => {
    almanac([{ id: 'slots', name: 'On' }, { id: 'none', name: 'Off' }], {}, { choices: { carrying: 'slots' }, priority: 1 });
    const pair = await carryingRow();
    expect(pair.row().queryByRole('switch')).toBeNull();
    expect(pair.row().getByRole('button', { name: 'On' })).toBeTruthy();
    expect(chosen(pair.row())).toEqual([]);
    const carrying = world.tables.library_entries.find((e) => e.pack_entry_id === 'carrying')!;
    carrying.data = { ...(carrying.data as Record<string, unknown>), choices: [SLOTS, NONE, { id: 'a', name: 'By the armful' }, { id: 'b', name: 'By the barrow' }] };
    // Those two set no way of their own and nothing else does, so the campaign's coins are in none of the four.
    const list = await carryingRow();
    expect(list.row().getByRole('button', { name: 'Carrying: Coin weight. Change' })).toBeTruthy();
  });

  // Purpose: the ticket's other two ways to the same state: a pack removed, and a pack moved over another. The campaign
  // counts as before, and the row of the rule left deciding says that way.
  it('says the campaign’s way after a pack above is removed or moved', async () => {
    almanac([SLOTS, COINS], {}, { choices: { carrying: 'slots' }, priority: 1 });
    pack('fen', 'Fen Rules', { choices: {}, priority: 2 });
    entry('fen', 'rulesSet', 'fen-rules', { encumbrance: { ...ALL_MODES, mode: 'coin' } });
    const user = (await loadCurrentUser(world.db))!;
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const registry = createAppRegistry();
    expect(await runCommand(registry, world.db, user, moveSettingRules, { campaignId, campaignPackId: 'link-reed', direction: 'up' })).toMatchObject({ ok: true });
    expect(mode()).toBe('coin');
    expect(chosen((await carryingRow()).row())).toEqual(['Coin weight']);
    expect(await runCommand(registry, world.db, user, detachPack, { campaignId, campaignPackId: 'link-fen' })).toMatchObject({ ok: true });
    expect(mode()).toBe('coin');
    expect(chosen((await carryingRow()).row())).toEqual(['Coin weight']);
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

  // Purpose: that list names the way in words too where the rule has no choice for it, and says it is not the pack's
  // default, as the row in Rules for this campaign does.
  it("names the way in the pack's list where the rule has no choice for it", async () => {
    almanac([SLOTS, NONE], {}, { choices: { carrying: 'slots' }, priority: 1 });
    const tap = await open('packs');
    await tap.click(await screen.findByRole('button', { name: /^Optional rules/ }));
    const list = await screen.findByRole('group', { name: 'Optional rules for The Reed Almanac' });
    expect(list.textContent).toContain('Carrying Coin weight, changed from default');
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
