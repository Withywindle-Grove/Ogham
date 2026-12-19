// @vitest-environment jsdom
// Fewer toasts on Rules for this campaign (#1341, Fewer toasts 7e; page 92 part 2, table 92-T, ⚑ 10 and ⚑ 11). The GM
// changes rules on the stand-in database. Purposes, in plain words:
//   * an app rule saved says a quiet "Saved" beside the screen's heading, with no toast, and the word goes after 3 s;
//   * one optional rule chosen that moves nothing else shows in its row, with no toast, and its line is in the log;
//   * Reset to the books' defaults with something to reset keeps its toast with Undo (what it moves is out of sight);
//   * Reset with nothing to reset says so in the pop-up from the Reset button, not in a toast.
// Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCurrentUser } from '../core/currentUser.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { AT_DEFAULTS_WORDS, RulesForCampaign } from './RulesForCampaign.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaignId: string;

/** The Mire Road with Mire Rules attached, its one optional rule "Lantern limits" set as given. */
function mireRoad(choices: Record<string, string>) {
  forgetCampaignSetting();
  world = createFakeDb();
  const gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Mire Road', gm);
  world.tables.packs.push({ id: 'pack-mire', owner_user_id: gm, campaign_id: null, name: 'Mire Rules', version: '0.4.2', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-11-01T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaignId, pack_id: 'pack-mire', pack_name: 'Mire Rules', option_choices: choices, priority: 1 });
  world.tables.library_entries.push({
    id: 'e-limits',
    pack_id: 'pack-mire',
    kind: 'option',
    pack_entry_id: 'lantern-limits',
    name: 'Lantern limits',
    data: { id: 'lantern-limits', default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'lifted', name: 'Lifted' }] },
  });
}

beforeEach(() => mireRoad({}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const campaign = (): OpenCampaign => ({ id: campaignId, name: 'The Mire Road', role: 'gm', line: null });
const stored = () => world.tables.campaign_packs[0]!.option_choices as Record<string, string>;

async function openRules() {
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        <RulesForCampaign db={world.db} user={user} campaign={campaign()} />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByText(/Optional rules: Mire Rules/);
  return userEvent.setup();
}

describe('Rules for this campaign: fewer toasts (7e)', () => {
  // Purpose: an app rule saved shows "Saved" beside the heading, a status, with no toast; 3 seconds on, it is gone.
  it('says a quiet "Saved" beside the heading after an app rule saves, then lets it go', async () => {
    const tapper = await openRules();
    await tapper.click(screen.getByRole('button', { name: /^Items and treasure/ }));
    await tapper.click(within(await screen.findByRole('group', { name: 'Charged items can be recharged' })).getByRole('button', { name: 'Yes' }));
    const head = document.querySelector('.quiet-saved__head')!;
    expect(within(head as HTMLElement).getByRole('heading', { name: 'Rules for this campaign' })).toBeTruthy();
    await waitFor(() => expect(within(head as HTMLElement).getByRole('status').textContent).toBe('Saved'));
    expect(document.querySelector('.toast')).toBeNull();
    await waitFor(() => expect(within(head as HTMLElement).getByRole('status').textContent).toBe(''), { timeout: 4500 });
  });

  // Purpose: one optional rule chosen, which moves nothing else, shows in its row with no toast and the quiet "Saved"
  // beside the heading; its change is a logged rules.setOptions, whose Undo is the log's.
  it('changes one rule in its row with no toast but the quiet "Saved", logged', async () => {
    const tapper = await openRules();
    await tapper.click(screen.getByRole('button', { name: /^Optional rules: Mire Rules/ }));
    const choose = () => within(screen.getByRole('group', { name: 'Choose Lantern limits' }));
    await tapper.click(choose().getByRole('button', { name: 'Lifted' }));
    await waitFor(() => expect(stored()).toEqual({ 'lantern-limits': 'lifted' }));
    expect(world.tables.events.filter((e) => e.type === 'rules.setOptions')).toHaveLength(1);
    await waitFor(() => expect(choose().getByRole('button', { name: 'Lifted' }).getAttribute('aria-pressed')).toBe('true'));
    expect(document.querySelector('.toast')).toBeNull();
    await waitFor(() => expect(document.querySelector('.quiet-saved')!.textContent).toBe('Saved'));
  });

  // Purpose: Reset with a rule to reset keeps its toast with Undo (the rules it moves may be folded out of sight), and
  // its Undo puts the rule back.
  it("keeps Reset to the books' defaults' toast with Undo", async () => {
    mireRoad({ 'lantern-limits': 'lifted' });
    const tapper = await openRules();
    await tapper.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    await waitFor(() => expect(stored()['lantern-limits']).toBe('off'));
    const toast = (await screen.findByText("Optional rules reset to the books' defaults")).closest('.toast') as HTMLElement;
    await tapper.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(stored()['lantern-limits']).toBe('lifted'));
  });

  // Purpose: Reset with nothing to reset says so from the Reset button (the pop-up from the button, 92-8), never a
  // toast, and writes nothing.
  it('says from the Reset button that there is nothing to reset', async () => {
    const tapper = await openRules();
    await tapper.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    const words = await screen.findByText(AT_DEFAULTS_WORDS);
    expect(words.closest('.button-tip')).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.events.some((e) => e.type === 'rules.setOptions')).toBe(false);
  });
});
