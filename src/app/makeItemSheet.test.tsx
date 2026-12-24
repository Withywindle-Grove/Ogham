// @vitest-environment jsdom
// Make an item (spec pack-tab-make-give-reveal, The screens: the make sheet; page 85, 85-D1, approved 2026-12-10,
// redrawn and approved 17 Dec; ticket MG-2 #1032; seam B). Invented packs, things and names only (hard rule 2). Purposes:
//   1. A player's make sheet asks the type as a J2 group; a weapon shows Damage, armour Armour class, a container how
//      much it holds; ⓘ at its head says the GM sees it first.
//   2. Send to the GM adds a one-off that waits for the GM, with its words, its type's figure, how many, and its value
//      kept apart so no total counts it (B2).
//   3. Copy from an item in the lists fills the form from the lists' item, for the player to change.
//   4. The form's check: with no name, Send stays a button, says what is wrong and writes nothing.
//   5. Offline, Send stays a button and says why it waits (as Take does); nothing is written.
//   6. The GM's sheet has no ⓘ and adds at once (Add), into the campaign's homebrew with the made thing's figures.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { loadMadeRules } from './MadeThingSheet.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Wren (Sam's) in a campaign whose fen rules name herons and gear, and list a dented helmet. */
function fenWorld() {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push(
    {
      id: 'entry-fen-rules',
      pack_id: 'pack-fen',
      kind: 'rulesSet',
      pack_entry_id: 'fen-rules',
      name: 'Fen rules',
      data: {
        id: 'fen-rules',
        name: 'Fen rules',
        encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }, { label: 'Laden', max: 1200, movement: '60' }], overMax: 'Stuck in the mud' } },
        currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }],
        itemCategories: [
          { id: 'gear', name: 'Gear', order: 1 },
          { id: 'armour', name: 'Armour', order: 2 },
        ],
      },
    },
    {
      id: 'entry-helmet',
      pack_id: 'pack-fen',
      kind: 'item',
      pack_entry_id: 'reed-helmet',
      name: 'Reed helmet',
      data: { id: 'reed-helmet', name: 'Reed helmet', category: 'armour', weightCoin: 40, value: { heron: 3 }, description: 'Woven tight.', armour: { aac: 11 } },
    },
  );
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.signInAs(sam);
}

async function openMake(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  await user.click(screen.getByRole('button', { name: 'Make an item' }));
  await screen.findByRole('dialog', { name: 'Make an item' });
  return user;
}

const sheet = () => within(screen.getByRole('dialog', { name: 'Make an item' }));

describe('the make sheet (85-D1)', () => {
  it('asks the type as a group; each type its own field; ⓘ says the GM sees it first', async () => {
    fenWorld();
    const user = await openMake();
    const types = within(sheet().getByRole('group', { name: 'Type' }));
    expect(types.getAllByRole('button').map((b) => b.textContent)).toEqual(['Gear', 'Weapon', 'Armour', 'Container', 'Treasure', 'Other']);
    expect(types.getByRole('button', { name: 'Gear' }).getAttribute('aria-pressed')).toBe('true');
    expect(sheet().queryByLabelText('Damage')).toBeNull();
    await user.click(types.getByRole('button', { name: 'Weapon' }));
    expect(sheet().getByLabelText('Damage')).toBeTruthy();
    await user.click(types.getByRole('button', { name: 'Armour' }));
    expect(sheet().queryByLabelText('Damage')).toBeNull();
    expect(sheet().getByLabelText('Armour class')).toBeTruthy();
    await user.click(types.getByRole('button', { name: 'Container' }));
    expect(sheet().getByLabelText('Holds, in coins')).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Your GM sees it first. Until then it waits under “Made by you” and counts in nothing.' })).toBeTruthy();
  });

  it('sends a one-off to the GM with its words, its damage, how many and its value kept apart (B2)', async () => {
    fenWorld();
    const user = await openMake();
    await user.type(sheet().getByLabelText('Name'), 'Bone whistle');
    await user.click(sheet().getByRole('button', { name: 'Weapon' }));
    await user.type(sheet().getByLabelText('Damage'), '1d2');
    await user.click(sheet().getByRole('button', { name: 'Raise How many' }));
    await user.type(sheet().getByLabelText('Value (optional)'), '2 herons');
    await user.type(sheet().getByLabelText('What it is'), 'Heard a mile off.');
    await user.click(sheet().getByRole('button', { name: 'Send to the GM' }));
    await waitFor(() =>
      expect(world.tables.inventory_lines).toMatchObject([
        {
          name: 'Bone whistle',
          library_entry_id: null,
          approval: 'pending',
          how_got: 'found',
          qty: 2,
          weight_coin: 1,
          item_data: { description: 'Heard a mile off.', weapon: { damage: '1d2' }, madeValue: { heron: 2 } },
        },
      ]),
    );
    expect(world.tables.inventory_lines[0]!.item_data).not.toHaveProperty('value');
    expect(await screen.findByText('Sent to the GM for approval.')).toBeTruthy();
  });

  it('copies an item from the lists into the form, for the player to change', async () => {
    fenWorld();
    const user = await openMake();
    await user.click(sheet().getByRole('button', { name: 'Copy from an item in the lists' }));
    const lists = within(await screen.findByRole('dialog', { name: 'Copy from an item in the lists' }));
    await user.click(lists.getByRole('button', { name: 'Copy Reed helmet' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Copy from an item in the lists' })).toBeNull());
    expect((sheet().getByLabelText('Name') as HTMLInputElement).value).toBe('Reed helmet');
    expect(sheet().getByRole('button', { name: 'Armour' }).getAttribute('aria-pressed')).toBe('true');
    expect((sheet().getByLabelText('Armour class') as HTMLInputElement).value).toBe('11');
    expect((sheet().getByLabelText('Weight in coins') as HTMLInputElement).value).toBe('40');
    expect((sheet().getByLabelText('Value (optional)') as HTMLInputElement).value).toBe('3 herons');
    expect((sheet().getByLabelText('What it is') as HTMLTextAreaElement).value).toBe('Woven tight.');
  });

  // Purpose (#1988): in a campaign that chose descending armour class, where the setting names both ways, a made armour's
  // class is copied from and kept under the descending figure, the one its sheet reads, and the GM's sheet for the made
  // thing reads it back the same way.
  it('with descending armour class chosen, a made armour’s class is copied, kept and read back as descending', async () => {
    fenWorld();
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!;
    rules.data = { ...(rules.data as object), attack: { unarmouredAC: { ascending: 10, descending: 9 } } };
    const both = ['ascending', 'descending'].map((id) => ({ id, name: id }));
    world.tables.library_entries.push(
      { id: 'entry-ac', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'fen-ac', name: 'Armour class', data: { id: 'fen-ac', name: 'Armour class', default: 'ascending', ruleKey: 'ac-style', choices: both } },
      { id: 'entry-bog-iron', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'bog-iron', name: 'Bog-iron coat', data: { id: 'bog-iron', name: 'Bog-iron coat', category: 'armour', armour: { ac: 5, aac: 14 } } },
    );
    world.tables.campaign_packs.find((p) => p.id === 'link-fen')!.option_choices = { 'fen-ac': 'descending' };
    const user = await openMake();
    await user.click(sheet().getByRole('button', { name: 'Copy from an item in the lists' }));
    const lists = within(await screen.findByRole('dialog', { name: 'Copy from an item in the lists' }));
    await user.click(lists.getByRole('button', { name: 'Copy Bog-iron coat' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Copy from an item in the lists' })).toBeNull());
    expect((sheet().getByLabelText('Armour class') as HTMLInputElement).value).toBe('5');
    await user.click(sheet().getByRole('button', { name: 'Send to the GM' }));
    await waitFor(() => expect(world.tables.inventory_lines).toHaveLength(1));
    expect((world.tables.inventory_lines[0]!.item_data as { armour?: unknown }).armour).toEqual({ ac: 5 });
    expect((await loadMadeRules(world.db, gm, String(world.tables.campaigns[0]!.id)))?.ascending).toBe(false);
  });

  it('with no name, Send stays a button, says what is wrong and writes nothing', async () => {
    fenWorld();
    const user = await openMake();
    const send = sheet().getByRole('button', { name: 'Send to the GM' });
    expect(send.hasAttribute('disabled')).toBe(false);
    await user.click(send);
    expect(await screen.findByText('Give the item a name.')).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(0);
  });

  it('offline, Send stays a button and says why it waits; nothing is written', async () => {
    fenWorld();
    const user = await openMake();
    await user.type(sheet().getByLabelText('Name'), 'Bone whistle');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    await user.click(sheet().getByRole('button', { name: 'Send to the GM' }));
    const why = within(await screen.findByRole('dialog', { name: 'You’re offline' }));
    expect(why.getByText('Sending it to the GM waits until you’re back.')).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(0);
  });
});

describe('the GM’s make sheet', () => {
  it('has no ⓘ and adds at once, into the homebrew with the made thing’s figures', async () => {
    fenWorld();
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Wren’s pack' }));
    await user.click(await screen.findByRole('button', { name: 'Make an item' }));
    await screen.findByRole('dialog', { name: 'Make an item' });
    expect(sheet().queryByRole('button', { name: /Your GM sees it first/ })).toBeNull();
    expect(sheet().queryByRole('button', { name: 'Send to the GM' })).toBeNull();
    await user.type(sheet().getByLabelText('Name'), 'Mill bell');
    await user.click(sheet().getByRole('button', { name: 'Treasure' }));
    await user.type(sheet().getByLabelText('Value (optional)'), '30 herons');
    await user.click(sheet().getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(world.tables.inventory_lines).toMatchObject([{ name: 'Mill bell', approval: 'approved', how_got: 'given' }]));
    const brewed = world.tables.library_entries.find((e) => e.kind === 'item' && e.name === 'Mill bell');
    expect(brewed?.data).toMatchObject({ category: 'treasure', treasure: true, madeValue: { heron: 30 } });
  });
});
