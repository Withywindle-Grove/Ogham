// @vitest-environment jsdom
// The book's whole words behind an optional rule's ⓘ (#2493; std-39), in each place the GM meets the rule: New campaign's
// step, Rules for this campaign, and setting rules being added to a campaign. Invented pack only
// (src/testing/ruleWordsPack.ts).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { TIDE_OPTIONS, TIDE_PANELS, WATCH_TABLE } from '../testing/ruleWordsPack.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '0.1', kind: 'setting', format_version: 4, source: '', notes: '', extra_meta: { id: 'fen-rules', shortName: 'Fen Rules' }, updated_at: '2027-01-02T12:00:00Z' });
  const add = (kind: string, data: { id: string; name?: string; title?: string }) =>
    world.tables.library_entries.push({ id: `fen-${data.id}`, pack_id: 'pack-fen', kind, pack_entry_id: data.id, name: data.name ?? data.title ?? '', data });
  for (const option of TIDE_OPTIONS) add('option', option);
  for (const panel of TIDE_PANELS) add('gmReferencePanel', panel);
  add('table', WATCH_TABLE);
});

afterEach(() => cleanup());

/** Opens the rule's ⓘ and gives its pop-up. */
async function about(user: UserEvent, name: string) {
  await user.click(await screen.findByRole('button', { name: `About ${name}` }));
  return screen.findByRole('dialog', { name });
}

const PLACES: [string, () => Promise<UserEvent>][] = [
  [
    'New campaign',
    async () => {
      const user = userEvent.setup();
      render(<Root db={world.db} />);
      await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
      await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
      await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
      await user.click(await screen.findByRole('checkbox', { name: 'Pick Fen Rules' }));
      await user.click(screen.getByRole('button', { name: 'Next' }));
      await screen.findByRole('button', { name: /^Fen Rules, 4 rules/, expanded: true });
      return user;
    },
  ],
  ['Rules for this campaign', () => openRules({})],
  ['Rules for this campaign, the rules on', () => openRules({ tides: 'on', fog: 'on' })],
  [
    'setting rules being added',
    async () => {
      const user = await openCampaign();
      await user.click(await screen.findByRole('button', { name: 'From your library' }));
      await user.click(await screen.findByRole('button', { name: 'Add Fen Rules to this campaign' }));
      await screen.findByRole('heading', { name: 'Optional rules for Fen Rules' });
      return user;
    },
  ],
];

async function openCampaign(attached?: Record<string, string>) {
  const campaignId = world.addCampaign('The Ash Barrows', gm);
  if (attached) world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: attached, priority: 1 });
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  return user;
}

async function openRules(choices: Record<string, string>) {
  const user = await openCampaign(choices);
  await user.click(await screen.findByRole('button', { name: /^Optional rules: Fen Rules/ }));
  return user;
}

describe.each(PLACES)("a rule's book words behind its ⓘ: %s (#2493)", (_place, open) => {
  // Purpose: the two entries that name the rule stand there whole, in order, each with its heading and page, bold and lists
  // drawn; the heading that is the rule's own name is not said twice; the short line and an unmarked entry are not there.
  it('shows each marked entry as the book sets it out, in place of the short line', async () => {
    const user = await open();
    const dialog = await about(user, 'Tides');
    expect(within(dialog).getByText('twice a day').tagName).toBe('B');
    // The book's list; the rule's two choices are the list after it.
    expect(within(within(dialog).getAllByRole('list')[0]!).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['A raft rises with it.', 'A lantern does not.']);
    const words = dialog.textContent ?? '';
    const order = ['The sea comes up the fen', 'p. 40', 'High Water in Fog', 'the causeway is lost until noon', 'p. 41', 'Who Calls the Tide', 'The heron under the mill', 'p. 42'].map((w) => words.indexOf(w));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(words).not.toContain('The short line');
    expect(words).not.toContain('Mud');
    expect(within(dialog).getAllByText('Tides')).toHaveLength(1);
    // The choices keep their own words.
    expect(words).toContain('The water comes in twice a day.');
  });

  // Purpose: an entry that names two rules is at the second one too; a rule no entry names shows its short line as before.
  it('shows a shared entry at each rule, and the short line where the book has no marked words', async () => {
    const user = await open();
    const fog = await about(user, 'Fog');
    expect(fog.textContent).toContain('High Water in Fog');
    expect(fog.textContent).not.toContain('The short line');
    await user.click(within(fog).getByRole('button', { name: 'Close' }));
    expect((await about(user, 'Eel luck')).textContent).toContain('The short line on the eels.');
  });

  // Purpose: a rule with four choices keeps its short line on its row and has the book's long words behind an ⓘ, with the
  // table they name; its choices, which have no words of their own, are not listed again there.
  it('gives a rule with many choices its ⓘ, its words whole and its table', async () => {
    const user = await open();
    expect((await screen.findByRole('group', { name: 'Night watch' })).textContent).toContain('The short line on the watch.');
    const dialog = await about(user, 'Night watch');
    expect(dialog.textContent).toContain('On the first night');
    expect(dialog.textContent).toContain('On the twelfth night');
    expect(dialog.textContent).toContain('Who Wakes');
    expect(dialog.textContent).toContain('The one who sang last');
    expect(dialog.textContent).not.toContain('By lot');
  });
});
