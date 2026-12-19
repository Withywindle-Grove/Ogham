// @vitest-environment jsdom
// #1133 C, group a (Francis, 2026-12-19: "take your advice" on the list's rule 3 rows), in the whole app with a fake
// database: each button the group gave an icon draws it as its first child, at the left of its words, so a test fails
// if the icon goes (the review of PR 1435, finding 4, found these rows with no such test). Invented names only.
// What it checks:
//   * Setting rules (R3-27, R3-28, R3-30, R3-31, R3-32): Browse these rules, New homebrew entry and its picker's
//     Cancel; a pack row's Optional rules, Sheet layout, Update from a new file and Remove, then Remove's confirm; the
//     homebrew's What's in it, Edit character fields and Use this sheet layout, then the offer's Use and Not now;
//   * the rules browser (R3-34, R3-35): the level's − and + as icons with no words; Edit as homebrew, then Edit, Delete
//     from homebrew and the delete's Delete and Cancel;
//   * after an edit (R3-25, R3-26): Put yours on top and Keep the order, then Use your edit and Keep the exception.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

/** The element's first drawn child is an icon (an svg), so the icon stands at the left of the words. */
const iconFirst = (el: Element) => el.firstElementChild?.tagName.toLowerCase();

const pack = (gm: string, id: string, name: string, kind: string, campaignId: string | null = null) => ({
  id,
  owner_user_id: gm,
  campaign_id: campaignId,
  name,
  version: '1',
  kind,
  format_version: 2,
  source: '',
  notes: '',
  updated_at: '2026-10-18T12:00:00Z',
});

const link = (campaign: string, packId: string, name: string, priority: number) => ({
  id: `link-${packId}`,
  campaign_id: campaign,
  pack_id: packId,
  pack_name: name,
  option_choices: {},
  overrides: {},
  priority,
});

/** A GM with The Ash Barrows and River Rules in it, holding Rope; returns the ids. */
function gmWithRiver() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push(pack(gm, 'pack-river', 'River Rules', 'setting'));
  world.tables.library_entries.push({ id: 'entry-rope', pack_id: 'pack-river', kind: 'item', pack_entry_id: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope', weightCoin: 50 } });
  return { gm, campaign };
}

async function openRules(user: ReturnType<typeof userEvent.setup>) {
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  await screen.findAllByText('River Rules');
}

/** Opens Rope in the rules browser (Browse these rules first, unless it is open) and saves 40 as its weight in the homebrew. */
async function editRope(user: ReturnType<typeof userEvent.setup>) {
  const browse = screen.queryByRole('button', { name: 'Browse these rules' });
  if (browse) await user.click(browse);
  await user.click(screen.getByText('Items: 1'));
  // "Rope", with "From River Rules" under it where the campaign has more than one pack.
  await user.click(screen.getByRole('button', { name: /^Rope/ }));
  const edit = within(await screen.findByRole('article', { name: 'Rope' })).getByRole('button', { name: 'Edit as homebrew' });
  expect(iconFirst(edit)).toBe('svg');
  await user.click(edit);
  const form = within(await screen.findByRole('form', { name: 'Edit Rope' }));
  await user.clear(form.getByLabelText('Weight (coins)'));
  await user.type(form.getByLabelText('Weight (coins)'), '40');
  await user.click(form.getByRole('button', { name: 'Save' }));
}

describe('#1133 C, group a: the icons at the left of the words', () => {
  // Purpose (R3-27, R3-28, R3-30, R3-31, R3-32): every Setting rules button the group gave an icon draws it first.
  it('Setting rules: the foot, a pack row, its Remove confirm and the homebrew’s buttons draw their icons first', async () => {
    const { gm, campaign } = gmWithRiver();
    world.tables.packs.push(pack(gm, 'pack-home', 'The Ash Barrows homebrew', 'homebrew', campaign));
    world.tables.campaign_packs.push(link(campaign, 'pack-river', 'River Rules', 1), link(campaign, 'pack-home', 'The Ash Barrows homebrew', 2));
    world.tables.library_entries.push(
      { id: 'entry-oil', pack_id: 'pack-river', kind: 'option', pack_entry_id: 'lantern-oil', name: 'Lanterns need oil', data: { id: 'lantern-oil', name: 'Lanterns need oil', default: 'on', changeLater: 'allow', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] } },
      { id: 'entry-sheet', pack_id: 'pack-river', kind: 'fieldTemplate', pack_entry_id: 'river-sheet', name: 'river-sheet', data: { id: 'river-sheet', appliesTo: 'pc', fields: [{ key: 'LUCK', label: 'Luck', type: 'number', group: 'Abilities' }] } },
      { id: 'entry-home-lurker', pack_id: 'pack-home', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker' } },
    );
    world.signInAs(gm);
    const user = userEvent.setup();
    await openRules(user);

    // The foot (R3-27) and the homebrew picker's Cancel (R3-28).
    expect(iconFirst(screen.getByRole('button', { name: 'Browse these rules' }))).toBe('svg');
    const newEntry = screen.getByRole('button', { name: '+ New homebrew entry' });
    expect(iconFirst(newEntry)).toBe('svg');
    await user.click(newEntry);
    expect(iconFirst(within(screen.getByRole('group', { name: 'New homebrew entry' })).getByRole('button', { name: 'Cancel' }))).toBe('svg');
    await user.click(within(screen.getByRole('group', { name: 'New homebrew entry' })).getByRole('button', { name: 'Cancel' }));

    // River Rules' row (R3-30): Optional rules, Sheet layout, Update from a new file (a label for its file field), Remove.
    const river = within(screen.getByText('River Rules', { selector: '.setting-rules__name' }).closest<HTMLElement>('.setting-rules__pack')!);
    expect(iconFirst(river.getByRole('button', { name: /^Optional rules/ }))).toBe('svg');
    expect(iconFirst(river.getByRole('button', { name: 'Sheet layout' }))).toBe('svg');
    expect(iconFirst(river.getByText('Update from a new file').closest('label')!)).toBe('svg');
    const remove = screen.getByRole('button', { name: 'Remove River Rules from this campaign' });
    expect(iconFirst(remove)).toBe('svg');
    // Remove's confirm (R3-31): Remove and Cancel.
    await user.click(remove);
    for (const name of ['Remove', 'Cancel']) expect(iconFirst(screen.getByRole('button', { name }))).toBe('svg');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // The homebrew (R3-30, R3-32): What's in it, then Edit character fields and Use this sheet layout, then the offer's
    // Use this sheet layout and Not now.
    const toggle = screen.getByRole('button', { name: "What's in it" });
    expect(iconFirst(toggle)).toBe('svg');
    await user.click(toggle);
    const panel = within(screen.getByRole('region', { name: "What's in The Ash Barrows homebrew" }));
    expect(iconFirst(panel.getByRole('button', { name: 'Edit character fields' }))).toBe('svg');
    const useLayout = panel.getByRole('button', { name: 'Use this sheet layout' });
    expect(iconFirst(useLayout)).toBe('svg');
    await user.click(useLayout);
    const offer = within(await panel.findByRole('group', { name: 'Sheet layout of River Rules' }));
    for (const name of ['Use this sheet layout', 'Not now']) expect(iconFirst(offer.getByRole('button', { name }))).toBe('svg');
  });

  // Purpose (R3-34, R3-35): the level's − and + are icons with no words; the entry's Edit as homebrew, Edit, Delete from
  // homebrew and the delete's Delete and Cancel draw their icons first.
  it('the rules browser: the level’s − and +, Edit, Delete from homebrew and its confirm draw their icons', async () => {
    const { gm, campaign } = gmWithRiver();
    world.tables.library_entries.push({ id: 'entry-glimmer', pack_id: 'pack-river', kind: 'spell', pack_entry_id: 'glimmer', name: 'Glimmer', data: { id: 'glimmer', name: 'Glimmer', duration: { formula: '2 + level', unit: 'turn' } } });
    world.tables.campaign_packs.push(link(campaign, 'pack-river', 'River Rules', 1));
    world.signInAs(gm);
    const user = userEvent.setup();
    await openRules(user);

    await user.click(screen.getByRole('button', { name: 'Browse these rules' }));
    await user.click(screen.getByText('Spells: 1'));
    await user.click(screen.getByRole('button', { name: 'Glimmer' }));
    const level = within(within(await screen.findByRole('article', { name: 'Glimmer' })).getByRole('group', { name: 'Work out at level' }));
    for (const name of ['Lower level', 'Higher level']) {
      const step = level.getByRole('button', { name });
      expect(iconFirst(step)).toBe('svg');
      expect(step.textContent).toBe('');
    }
    await user.click(screen.getByRole('button', { name: '‹ Back to the list' }));
    await user.click(screen.getByText('Spells: 1'));

    await editRope(user);
    const article = within(await screen.findByRole('article', { name: 'Rope' }));
    await waitFor(() => expect(article.getByRole('button', { name: 'Delete from homebrew' })).toBeTruthy());
    for (const name of ['Edit', 'Delete from homebrew']) expect(iconFirst(article.getByRole('button', { name }))).toBe('svg');
    await user.click(article.getByRole('button', { name: 'Delete from homebrew' }));
    const confirm = within(article.getByRole('group', { name: 'Delete Rope from the homebrew' }));
    for (const name of ['Delete', 'Cancel']) expect(iconFirst(confirm.getByRole('button', { name }))).toBe('svg');
  });

  // Purpose (R3-25, R3-26): after an edit that a higher homebrew pack and an exception both hide, "Make your edit count?" draws
  // Put yours on top and Keep the order, then Use your edit and Keep the exception, each with its icon first.
  it('after an edit: Put yours on top, Keep the order, Use your edit and Keep the exception draw their icons', async () => {
    const { gm, campaign } = gmWithRiver();
    world.tables.packs.push(pack(gm, 'pack-home', 'The Ash Barrows homebrew', 'homebrew', campaign), pack(gm, 'pack-reed', 'Reed Zine', 'homebrew'));
    world.tables.library_entries.push(
      { id: 'entry-home-lurker', pack_id: 'pack-home', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker' } },
      { id: 'entry-reed-rope', pack_id: 'pack-reed', kind: 'item', pack_entry_id: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope', weightCoin: 30 } },
    );
    // A library homebrew with its own Rope above the campaign's homebrew (the homebrew layer sits over the setting), and
    // an exception that uses River Rules' Rope.
    world.tables.campaign_packs.push(link(campaign, 'pack-home', 'The Ash Barrows homebrew', 1), link(campaign, 'pack-river', 'River Rules', 2), link(campaign, 'pack-reed', 'Reed Zine', 3));
    world.tables.campaign_pack_secrets.push({ id: 'link-pack-river', campaign_id: campaign, overrides: { 'item:rope': 'Rope' } });
    world.signInAs(gm);
    const user = userEvent.setup();
    await openRules(user);

    await editRope(user);
    let ask = within(await screen.findByRole('dialog', { name: 'Make your edit count?' }));
    for (const name of ['Put yours on top', 'Keep the order']) expect(iconFirst(ask.getByRole('button', { name }))).toBe('svg');
    await user.click(ask.getByRole('button', { name: 'Keep the order' }));
    ask = within(await screen.findByRole('dialog', { name: 'Make your edit count?' }));
    await waitFor(() => expect(ask.getByRole('button', { name: 'Use your edit' })).toBeTruthy());
    for (const name of ['Use your edit', 'Keep the exception']) expect(iconFirst(ask.getByRole('button', { name }))).toBe('svg');
  });
});
