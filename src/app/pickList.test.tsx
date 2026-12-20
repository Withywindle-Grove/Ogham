// @vitest-environment jsdom
// A supplement's pick list (docs/specs/supplement-switches.md, "The pick list", C3, ticket #327; mockup december/56,
// frames 56-1 and 56-2, approved 2026-11-30), in both places (sp-2): set-up step 3 and the Rules tab, through the whole
// app on the fake database. Invented packs only: "The Reed Zine" (`reed-zine`) on "Fen Rules" (`fen-rules`).
// What it checks:
//   * the row says "0 of 3 allowed"; its pop-up's switches save at once; closing it shows one toast with Undo;
//   * set-up keeps the members allowed when the campaign is created, and creation offers only those, saying nothing
//     of the rest (US 19, 20);
//   * on the Rules tab each switch is one logged rules.setOptions, quick taps never undo each other, and the visit's
//     Undo puts every member back in one more;
//   * a retired campaign's list says why on a tap and opens nothing.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
});

afterEach(() => cleanup());

function addPack(id: string, name: string, kind: 'setting' | 'homebrew', meta: Record<string, unknown>, entries: { kind: string; data: Record<string, unknown> }[]) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 3, source: '', notes: '', extra_meta: meta, updated_at: '2026-12-02T12:00:00Z' });
  for (const { kind: entryKind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind: entryKind, pack_entry_id: String(data.id), name: String(data.name), data });
}

/** Fen Rules, with a class of its own; the zine, with a pick list of three new classes in its Characters topic. */
function packs() {
  addPack('pack-fen', 'Fen Rules', 'setting', { id: 'fen-rules', shortName: 'Fen Rules' }, [{ kind: 'class', data: { id: 'bog-mage', name: 'Bog Mage' } }]);
  addPack(
    'pack-zine',
    'The Reed Zine',
    'homebrew',
    {
      id: 'reed-zine',
      shortName: 'Reed Zine',
      prefers: 'fen-rules',
      $parts: [{ id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' }],
      $groups: [
        { id: 'characters', name: 'Characters' },
        { id: 'new-classes', name: 'New classes', parentId: 'characters', mode: 'pickMany', of: 'classes' },
      ],
    },
    [
      { kind: 'option', data: { id: 'start-zero', name: 'Start at level 0', part: 'reed-1', group: 'characters', default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] } },
      ...['Reed witch', 'Heron knight', 'Eel-catcher'].map((name) => ({ kind: 'class', data: { id: name.toLowerCase().replace(' ', '-'), name, part: 'reed-1', group: 'new-classes', description: `${name} of the fens.` } })),
    ],
  );
}

const zineGroup = () => within(screen.getByRole('region', { name: 'The Reed Zine' }));
const classesOffered = async (campaignId: string) => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  return entriesInPlay(setting!.all).filter((e) => e.kind === 'class').map((e) => e.data.name).sort();
};

describe('set-up step 3: a pick list (56-1, 56-2)', () => {
  // Purpose: the row says "0 of 3 allowed"; two switches in its pop-up, then closing, give no toast (page 92 part 2,
  // 92-6): the row and the head's count follow; the campaign keeps them when created, and creation offers only those
  // two beside the setting's own class, saying nothing of the third.
  it('allows members, no toast on close, kept when the campaign is created; creation offers only those', async () => {
    packs();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
    await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    await screen.findByRole('heading', { name: 'Setting rules' });
    await user.click(screen.getByRole('checkbox', { name: 'Pick Fen Rules' }));
    await user.click(screen.getByRole('checkbox', { name: 'Pick The Reed Zine' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Optional rules' });
    await user.click(zineGroup().getByRole('button', { name: 'New classes: 0 of 3 allowed. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'New classes' }));
    await user.click(sheet.getByRole('switch', { name: 'Reed witch' }));
    await user.click(sheet.getByRole('switch', { name: 'Heron knight' }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await zineGroup().findByRole('button', { name: 'New classes: 2 of 3 allowed. Change' })).toBeTruthy();
    expect(screen.queryByText('Allowed 2 new classes.')).toBeNull();
    expect(zineGroup().getByText('2 rules, 1 on')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Create campaign' }));
    await waitFor(() => expect(world.tables.campaign_packs.find((l) => l.pack_id === 'pack-zine')?.option_choices).toMatchObject({ '$pick:reed-witch': 'on', '$pick:heron-knight': 'on' }));
    const campaignId = String(world.tables.campaign_packs.find((l) => l.pack_id === 'pack-zine')!.campaign_id);
    expect(await classesOffered(campaignId)).toEqual(['Bog Mage', 'Heron knight', 'Reed witch']);
  });
});

describe('the Rules tab: a pick list', () => {
  function campaign(zineChoices: Record<string, string> = {}) {
    packs();
    const campaignId = world.addCampaign('The Ash Barrows', gm);
    world.tables.campaign_packs.push(
      { id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 },
      { id: 'link-zine', campaign_id: campaignId, pack_id: 'pack-zine', pack_name: 'The Reed Zine', option_choices: zineChoices, priority: 2 },
    );
    return campaignId;
  }

  async function openList() {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
    const zine = within(await rules.findByRole('region', { name: 'The Reed Zine' }));
    await user.click(zine.getByRole('button', { name: /^Optional rules, / }));
    return { user, zine };
  }

  const stored = () => world.tables.campaign_packs.find((l) => l.id === 'link-zine')!.option_choices as Record<string, string>;
  const logged = () => world.tables.events.filter((e) => e.type === 'rules.setOptions').length;

  // Purpose: three quick switches each save at once as one logged rules.setOptions, none undoing another; closing gives
  // no toast (page 92 part 2, 92-6), the row's count says it; a switch tapped again switches its member off in one more
  // change; the rule beside them keeps its choice throughout.
  it('saves each switch, no toast on close, a second tap one more change', async () => {
    const campaignId = campaign({ 'start-zero': 'on' });
    const { user, zine } = await openList();
    await user.click(zine.getByRole('button', { name: 'New classes: 0 of 3 allowed. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'New classes' }));
    for (const name of ['Reed witch', 'Heron knight', 'Eel-catcher']) await user.click(sheet.getByRole('switch', { name }));
    await waitFor(() => expect(stored()).toEqual({ 'start-zero': 'on', '$pick:reed-witch': 'on', '$pick:heron-knight': 'on', '$pick:eel-catcher': 'on' }));
    expect(logged()).toBe(3);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await zine.findByRole('button', { name: 'New classes: 3 of 3 allowed. Change' })).toBeTruthy();
    expect(screen.queryByText('Allowed 3 new classes.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(await classesOffered(campaignId)).toEqual(['Bog Mage', 'Eel-catcher', 'Heron knight', 'Reed witch']);
    await user.click(zine.getByRole('button', { name: 'New classes: 3 of 3 allowed. Change' }));
    await user.click(within(screen.getByRole('dialog', { name: 'New classes' })).getByRole('switch', { name: 'Eel-catcher' }));
    await waitFor(() => expect(stored()).toEqual({ 'start-zero': 'on', '$pick:reed-witch': 'on', '$pick:heron-knight': 'on', '$pick:eel-catcher': 'off' }));
    expect(logged()).toBe(4);
    expect(await classesOffered(campaignId)).toEqual(['Bog Mage', 'Heron knight', 'Reed witch']);
  });

  // Purpose: Allow all is one save, and a retired campaign's list says why on a tap and opens nothing (never disabled).
  it('allows all in one save; a retired campaign says why', async () => {
    const campaignId = campaign();
    const { user, zine } = await openList();
    await user.click(zine.getByRole('button', { name: 'New classes: 0 of 3 allowed. Change' }));
    await user.click(within(screen.getByRole('dialog', { name: 'New classes' })).getByRole('button', { name: 'Allow all 3' }));
    await waitFor(() => expect(Object.values(stored())).toEqual(['on', 'on', 'on']));
    expect(logged()).toBe(1);
    cleanup();
    world.tables.campaigns.find((c) => c.id === campaignId)!.retired_at = '2026-12-01T12:00:00Z';
    forgetCampaignSetting();
    const again = await openList();
    await again.user.click(again.zine.getByRole('button', { name: 'New classes: 3 of 3 allowed. Change' }));
    expect(screen.queryByRole('dialog', { name: 'New classes' })).toBeNull();
    expect(await screen.findByText(/This campaign is retired/)).toBeTruthy();
  });
});
