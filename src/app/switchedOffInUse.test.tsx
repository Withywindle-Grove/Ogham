// @vitest-environment jsdom
// Switching off a piece characters use (docs/specs/supplement-switches.md, "The GM's flag", C4, ticket #328; mockup
// december/56, frame 56-3, approved 2026-11-30; sp-5, sp-15), on the GM's Rules tab, through the whole app on the fake
// database. Invented packs and names only: "The Reed Zine" (`reed-zine`) on "Fen Rules" (`fen-rules`); Wren and Pell
// are Ash-kin, Wren holds a sprig of mire moss.
// What it checks:
//   * a kindred switched off in its pick list: its own row says "Used by 2 characters" at once; closing gives the toast
//     "Switched off Ash-kin. Wren and Pell use it." with Undo, no confirm; the list's row says "Ash-kin is off and used
//     by 2 characters"; Undo turns it back on and the lines go;
//   * a kindred no one uses gives the plain toast, "Switched off Moss-kin.", and no line;
//   * a toolkit article switched off names who holds something from it, its row says so, and Undo turns it back on.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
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

/** Fen Rules; the zine with a pick list of three new kindreds and two toolkit articles. Wren and Pell are Ash-kin. */
function campaign(zineChoices: Record<string, string>) {
  addPack('pack-fen', 'Fen Rules', 'setting', { id: 'fen-rules', shortName: 'Fen Rules' }, [{ kind: 'race', data: { id: 'fen-folk', name: 'Fen-folk' } }]);
  addPack(
    'pack-zine',
    'The Reed Zine',
    'homebrew',
    {
      id: 'reed-zine',
      shortName: 'Reed Zine',
      prefers: 'fen-rules',
      $parts: [
        { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
        { id: 'herbs', name: 'Fen herbs and remedies', kind: 'toolkit', source: 'Reed Zine 3' },
        { id: 'boats', name: 'Reed boats', kind: 'toolkit', source: 'Reed Zine 4' },
      ],
      $groups: [
        { id: 'characters', name: 'Characters' },
        { id: 'new-kindreds', name: 'New kindreds', parentId: 'characters', mode: 'pickMany', of: 'races' },
      ],
    },
    [
      ...['Ash-kin', 'Heron-folk', 'Moss-kin'].map((name) => ({ kind: 'race', data: { id: name.toLowerCase(), name, part: 'reed-1', group: 'new-kindreds' } })),
      { kind: 'item', data: { id: 'mire-moss', name: 'Mire moss', part: 'herbs' } },
      { kind: 'item', data: { id: 'reed-punt', name: 'Reed punt', part: 'boats' } },
    ],
  );
  const campaignId = world.addCampaign('The Ash Barrows', gm);
  world.tables.campaign_packs.push(
    { id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 },
    { id: 'link-zine', campaign_id: campaignId, pack_id: 'pack-zine', pack_name: 'The Reed Zine', option_choices: zineChoices, priority: 2 },
  );
  const player = world.addPerson('wren@lantern.example', 'Ola');
  world.addMember(campaignId, player, 'player');
  const wren = world.addCharacter(campaignId, 'Wren', { ownerId: player });
  const pell = world.addCharacter(campaignId, 'Pell');
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { race_ref: 'ash-kin', created_at: '2026-12-01T10:00:00Z' });
  Object.assign(world.tables.actors.find((a) => a.id === pell)!, { race_ref: 'ash-kin', created_at: '2026-12-01T11:00:00Z' });
  world.tables.inventory_lines.push({ id: 'line-moss', campaign_id: campaignId, actor_id: wren, name: 'Mire moss', qty: 1, source_pack_id: 'pack-zine', source_entry_id: 'mire-moss' });
  return campaignId;
}

const stored = () => world.tables.campaign_packs.find((l) => l.id === 'link-zine')!.option_choices as Record<string, string>;

/** The Rules tab, the zine's Optional rules and GM toolkit opened. */
async function openRules() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
  const zine = within(await rules.findByRole('region', { name: 'The Reed Zine' }));
  await user.click(zine.getByRole('button', { name: /^Optional rules, / }));
  await user.click(zine.getByRole('button', { name: /^GM toolkit, / }));
  return { user, zine };
}

describe('the Rules tab: switching off a piece in use (56-3)', () => {
  // Purpose: switching off Ash-kin, which Wren and Pell use, says "Used by 2 characters" on its own row at once; closing
  // gives no toast and no confirm (page 92 part 2, 92-6): the list's row then says "Ash-kin is off and used by 2
  // characters"; its switch tapped again turns Ash-kin back on and the line goes.
  it('says on its rows who uses a kindred switched off, with no toast; a second tap turns it back on', async () => {
    campaign({ '$pick:ash-kin': 'on', '$pick:heron-folk': 'on' });
    const { user, zine } = await openRules();
    expect(zine.queryByText(/is off and used by/)).toBeNull();
    await user.click(zine.getByRole('button', { name: 'New kindreds: 2 of 3 allowed. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'New kindreds' }));
    expect(sheet.queryByText('Used by 2 characters')).toBeNull();
    await user.click(sheet.getByRole('switch', { name: 'Ash-kin' }));
    expect(within(sheet.getByRole('group', { name: 'Ash-kin' })).getByText('Used by 2 characters')).toBeTruthy();
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('off'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await zine.findByText('Ash-kin is off and used by 2 characters')).toBeTruthy();
    expect(screen.queryByText('Switched off Ash-kin. Wren and Pell use it.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await user.click(zine.getByRole('button', { name: 'New kindreds: 1 of 3 allowed. Change' }));
    await user.click(within(screen.getByRole('dialog', { name: 'New kindreds' })).getByRole('switch', { name: 'Ash-kin' }));
    await waitFor(() => expect(stored()['$pick:ash-kin']).toBe('on'));
    await user.click(within(screen.getByRole('dialog', { name: 'New kindreds' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(zine.queryByText('Ash-kin is off and used by 2 characters')).toBeNull());
    expect(zine.getByRole('button', { name: 'New kindreds: 2 of 3 allowed. Change' })).toBeTruthy();
  });

  // Purpose: a kindred no one uses gives no toast (page 92 part 2, 92-6) and no line on any row; the count says it.
  it('gives no toast and no line for a piece no one uses', async () => {
    campaign({ '$pick:ash-kin': 'on', '$pick:heron-folk': 'on' });
    const { user, zine } = await openRules();
    await user.click(zine.getByRole('button', { name: 'New kindreds: 2 of 3 allowed. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'New kindreds' }));
    await user.click(sheet.getByRole('switch', { name: 'Heron-folk' }));
    expect(sheet.queryByText(/Used by/)).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await zine.findByRole('button', { name: 'New kindreds: 1 of 3 allowed. Change' })).toBeTruthy();
    expect(screen.queryByText('Switched off Heron-folk.')).toBeNull();
    expect(zine.queryByText(/is off and used by/)).toBeNull();
  });

  // Purpose: switching off the herbs' article, from which Wren holds mire moss, gives no toast (page 92 part 2, 92-6):
  // its row says "Used by 1 character"; a second tap turns it back on and the line goes. The boats' article, which no
  // one holds anything from, gives no toast and no line either.
  it('says on its row who holds something from an article switched off, no toast; a second tap turns it back on', async () => {
    campaign({ '$part:herbs': 'on', '$part:boats': 'on' });
    const { user, zine } = await openRules();
    const herbs = () => zine.getByRole('switch', { name: /^Fen herbs and remedies\./ });
    expect(herbs().textContent).not.toMatch(/Used by/);
    await user.click(herbs());
    await waitFor(() => expect(herbs().textContent).toMatch(/Used by 1 character$/));
    expect(screen.queryByText('Switched off Fen herbs and remedies. Wren uses it.')).toBeNull();
    await user.click(herbs());
    await waitFor(() => expect(stored()['$part:herbs']).toBe('on'));
    await waitFor(() => expect(herbs().textContent).not.toMatch(/Used by/));
    await user.click(zine.getByRole('switch', { name: /^Reed boats\./ }));
    await waitFor(() => expect(stored()['$part:boats']).toBe('off'));
    expect(screen.queryByText('Switched off Reed boats.')).toBeNull();
    expect(zine.getByRole('switch', { name: /^Reed boats\./ }).textContent).not.toMatch(/Used by/);
  });

  // Purpose (#448; 60-6): with more articles than the two that always show, one that is off and that Wren holds
  // something from stands outside the fold with its warning; the others stay in it.
  it('shows an article off and in use outside the fold', async () => {
    campaign({});
    const pack = world.tables.packs.find((p) => p.id === 'pack-zine')!;
    const parts = ['Reed boats', 'Eel traps', 'Marsh lights', 'Fen herbs and remedies', 'Mud maps'].map((name) => ({ id: name === 'Fen herbs and remedies' ? 'herbs' : name.toLowerCase().replace(/ /g, '-'), name, kind: 'toolkit' }));
    Object.assign(pack.extra_meta as Record<string, unknown>, { $parts: [{ id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' }, ...parts] });
    const { zine } = await openRules();
    expect(zine.getByRole('switch', { name: /^Fen herbs and remedies\./ }).textContent).toMatch(/Used by 1 character$/);
    expect(zine.queryByRole('switch', { name: /^Marsh lights\./ })).toBeNull();
    expect(zine.getByRole('button', { name: /^2 more/ })).toBeTruthy();
  });
});
