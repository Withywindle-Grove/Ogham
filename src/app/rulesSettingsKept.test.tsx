// @vitest-environment jsdom
// One changed setting keeps every other (#1984). The campaign's settings are one record, saved whole, so a change made
// on a record that wasn't read, or was read a while ago, would put the others back. Purposes, in plain words:
//   * a failed re-read never makes the next switch wipe the other settings;
//   * a failed first read never shows the defaults as the campaign's settings;
//   * a switch tapped while the settings can't be read saves nothing and says so;
//   * a setting changed on another device since the screen loaded is kept;
//   * on Setting rules, "New choice for <topic>" keeps the other settings too, and isn't offered while they are unread.
// Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { setPackOptions } from '../modules/library/campaignPacks.ts';
import { createFakeDb, type FailingRead, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { READ_FAILED_WORDS, RulesForCampaign } from './RulesForCampaign.tsx';
import { registry } from './services.ts';
import { SettingRules } from './SettingRules.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaignId: string;
let gm: CurrentUser;
const KEPT = { startLevelFixed: 3, caller: 'actor-wren', ruleGroups: { 'rest-rules': 'pack-mire' } };

const stored = () => world.tables.campaigns.find((c) => c.id === campaignId)!.settings as Record<string, unknown>;
const campaign = (): OpenCampaign => ({ id: campaignId, name: 'The Mire Road', role: 'gm', line: null });

/** A pack in the GM's library with one optional rule on how items load the bearer. */
function addPack(id: string, name: string, kind: 'setting' | 'homebrew', choices: string[]) {
  world.tables.packs.push({ id, owner_user_id: gm.id, campaign_id: null, name, version: '0.4', kind, format_version: 2, source: '', notes: '', extra_meta: { shortName: name }, updated_at: '2026-11-01T12:00:00Z' });
  world.tables.library_entries.push({
    id: `${id}-load`, pack_id: id, kind: 'option', pack_entry_id: `${id}-load`, name: 'Item load',
    data: { id: `${id}-load`, name: 'Item load', default: choices[0], changeLater: 'allow', ruleKey: 'item-load', choices: choices.map((c) => ({ id: c, name: c })) },
  });
}

beforeEach(async () => {
  forgetCampaignSetting();
  world = createFakeDb();
  const id = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(id);
  campaignId = world.addCampaign('The Mire Road', id);
  world.tables.campaigns.find((c) => c.id === campaignId)!.settings = { ...KEPT };
  gm = (await loadCurrentUser(world.db))!;
  addPack('pack-mire', 'Mire', 'setting', ['weight', 'count']);
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaignId, pack_id: 'pack-mire', pack_name: 'Mire', option_choices: {}, priority: 1 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const show = (what: 'rules' | 'setting') =>
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm} campaignId={campaignId}>
        {what === 'rules' ? <RulesForCampaign db={world.db} user={gm} campaign={campaign()} /> : <SettingRules db={world.db} user={gm} campaign={campaign()} />}
      </CampaignLog>
    </ToastHost>,
  );
const openItems = async (tapper: ReturnType<typeof userEvent.setup>) => tapper.click(await screen.findByRole('button', { name: /^Items and treasure/ }));
/** The toggle (#2509), off as the campaign starts: a tap turns it on. */
const rechargeToggle = () => screen.getByRole('switch', { name: 'Charged items can be recharged' });

/** From now on each read of the campaign's row fails while `broken()`; returns how many did. */
function breakSettingsReads(broken: () => boolean): { failed: number } {
  const count = { failed: 0 };
  const from = world.db.from.bind(world.db) as unknown as (table: string) => { select(columns?: string): FailingRead };
  const breaking = (table: string) => {
    const query = from(table);
    if (table !== 'campaigns') return query;
    const select = query.select.bind(query);
    query.select = (columns) => {
      const read = select(columns);
      if (!broken() || !columns?.includes('settings')) return read;
      count.failed += 1;
      return read.failing({ message: 'The connection dropped.' });
    };
    return query;
  };
  vi.spyOn(world.db, 'from').mockImplementation(breaking as unknown as typeof world.db.from);
  return count;
}

describe('Rules for this campaign: one change keeps the other settings', () => {
  // Purpose (#2509): a toggle's tap is one change on the log, and the log's Undo puts the setting back, the others kept.
  it('a toggle is logged, and the log takes it back', async () => {
    const tapper = userEvent.setup();
    show('rules');
    await openItems(tapper);
    await tapper.click(rechargeToggle());
    await waitFor(() => expect(stored()).toMatchObject({ ...KEPT, rechargeDefault: true }));
    expect(world.tables.events.filter((e) => e.type === 'campaign.update')).toHaveLength(1);
    expect(await undoNewestFromLog(world, gm, campaignId, 'campaign.update')).toMatchObject({ ok: true });
    expect(stored()).toEqual(KEPT);
  });

  // Purpose: the settings were read once; a later read of them fails (the log moved, the line dropped); the next switch
  // saves its own setting and leaves every other one as it was.
  it('a failed re-read does not make the next switch wipe the others', async () => {
    let down = false;
    const reads = breakSettingsReads(() => down);
    const tapper = userEvent.setup();
    show('rules');
    await openItems(tapper);
    down = true;
    await runCommand(registry, world.db, gm, setPackOptions, { campaignId, campaignPackId: 'link-mire', optionChoices: { 'pack-mire-load': 'count' } });
    await waitFor(() => expect(reads.failed).toBeGreaterThan(0));
    await new Promise((done) => setTimeout(done, 50));
    down = false;
    await tapper.click(rechargeToggle());
    await waitFor(() => expect(stored().rechargeDefault).toBe(true));
    expect(stored()).toEqual({ ...KEPT, rechargeDefault: true });
  });

  // Purpose: the first read fails: no switch stands at a default the campaign never chose, and the screen says the
  // settings couldn't be read instead of staying blank (#2033); a later read that goes through draws them.
  it('a failed first read says so and shows no settings, not the defaults; the next read draws them', async () => {
    let down = true;
    breakSettingsReads(() => down);
    show('rules');
    const words = "Couldn't read the campaign's settings. Check your connection and try again.";
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Items and treasure/ })).toBeNull();
    down = false;
    await runCommand(registry, world.db, gm, setPackOptions, { campaignId, campaignPackId: 'link-mire', optionChoices: { 'pack-mire-load': 'count' } });
    expect(await screen.findByRole('button', { name: /^Items and treasure/ })).toBeTruthy();
    expect(screen.queryByText(words)).toBeNull();
  });

  // Purpose: the settings can't be read when the GM taps: nothing is saved, and the app says so.
  it('a switch tapped while the settings cannot be read saves nothing and says so', async () => {
    let down = false;
    breakSettingsReads(() => down);
    const tapper = userEvent.setup();
    show('rules');
    await openItems(tapper);
    down = true;
    await tapper.click(rechargeToggle());
    expect(await screen.findByText(READ_FAILED_WORDS)).toBeTruthy();
    expect(stored()).toEqual(KEPT);
  });

  // Purpose: another device changed a setting since this screen read them; a switch here keeps that change.
  it('keeps a setting changed elsewhere since the screen loaded', async () => {
    const tapper = userEvent.setup();
    show('rules');
    await openItems(tapper);
    world.tables.campaigns.find((c) => c.id === campaignId)!.settings = { ...KEPT, caller: 'actor-moss' };
    await tapper.click(rechargeToggle());
    await waitFor(() => expect(stored().rechargeDefault).toBe(true));
    expect(stored().caller).toBe('actor-moss');
  });
});

describe('Setting rules: a new choice keeps the other settings', () => {
  const addZine = async (tapper: ReturnType<typeof userEvent.setup>) => {
    addPack('pack-zine', 'Zine', 'homebrew', ['counts', 'weight']);
    show('setting');
    await tapper.click(await screen.findByRole('button', { name: 'From your library' }));
    await tapper.click(await screen.findByRole('button', { name: 'Add Zine to this campaign' }));
    await tapper.click(await screen.findByRole('button', { name: 'Add to this campaign' }));
  };

  // Purpose: a setting changed elsewhere while the offer stood is kept when the GM picks.
  it('the pick is saved beside the settings as they are now', async () => {
    const tapper = userEvent.setup();
    await addZine(tapper);
    const callout = within(await screen.findByRole('group', { name: 'New choice for item load' }));
    const row = world.tables.campaigns.find((c) => c.id === campaignId)!;
    row.settings = { ...(row.settings as object), startLevelFixed: 5 };
    await tapper.click(callout.getByRole('button', { name: 'Zine, counts' }));
    await waitFor(() => expect(stored().ruleGroups).toEqual({ 'rest-rules': 'pack-mire', 'item-load': 'pack-zine' }));
    expect(stored()).toMatchObject({ startLevelFixed: 5, caller: 'actor-wren' });
  });

  // Purpose: the settings can't be read after the pack is added: which pack decides isn't known, so no choice is shown
  // as "kept" and none can be saved over the settings.
  it('offers no choice while the settings are unread', async () => {
    const reads = breakSettingsReads(() => world.tables.campaign_packs.some((l) => l.pack_id === 'pack-zine'));
    const tapper = userEvent.setup();
    await addZine(tapper);
    await waitFor(() => expect(reads.failed).toBeGreaterThan(0));
    await new Promise((done) => setTimeout(done, 100));
    expect(screen.queryByRole('group', { name: 'New choice for item load' })).toBeNull();
    expect(stored()).toEqual({ ...KEPT, ruleGroups: { 'rest-rules': 'pack-mire', 'item-load': 'pack-mire' } });
  });
});
