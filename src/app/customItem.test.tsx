// @vitest-environment jsdom
// The custom item's form (docs/specs/pack-tab.md, PKT10; #1884; page 100, 100-P23), opened from today's Pack tab and from
// Add item; it takes the place of the make sheet (MG-2, #1032). Invented packs, things and names only (hard rule 2).
// Purposes:
//   1. It has no title on screen and is named "Custom item" for a screen reader. The type is one of six tiles; a weapon
//      asks Damage, armour Armour class, a container Holds; nothing says that the GM sees it first (ptb-26, #1825).
//   2. Add adds a thing that counts at once, with its words, its type's figure, how many, and its value as a whole number
//      of the coin that the label names, kept apart so no total counts it (B2).
//   3. "Copy a list item" opens the lists in the form's place; a pick fills the form and keeps how many; closing the lists
//      brings the form back as it was.
//   4. The form's check: with no name, or a value in words, Add stays a button, says what is wrong and writes nothing.
//   5. Offline, Add stays a button and says why it waits; nothing is written.
//   6. What the GM makes goes into the campaign's homebrew with its figures, then to the character.
//   7. Small has no weight; a tap on the weight's + takes Small off again.
//   8. It lands by Add item's rules: arrows made for a quiver with room go in it; any other thing is carried loose.
//   9. From Add item's search the form opens with those words as its name, and its ✕ goes back to the page.
//  10. A campaign that does not track the load asks no Weight; a setting that names no coin asks no Value; with the load in
//      slots, Weight says so.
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

/** Wren (Sam's) in a campaign whose fen rules name crowns, then herons (worth 1), and list a reed helmet. */
function fenWorld({ mode = 'coin', coins = true }: { mode?: 'coin' | 'slot' | 'none'; coins?: boolean } = {}) {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const tiers = [{ label: 'Light', max: 400, movement: '125' }, { label: 'Laden', max: 1200, movement: '60' }];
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
        encumbrance: {
          mode,
          coin: { maxLoadCoin: 1200, tiers, overMax: 'Stuck in the mud' },
          slot: { maxSlots: 16, tiers: [{ label: 'Light', max: 8, movement: '125' }, { label: 'Laden', max: 16, movement: '60' }], overMax: 'Stuck in the mud' },
        },
        ...(coins
          ? {
              currency: [
                { key: 'crown', label: 'crowns', valueInBase: 20 },
                { key: 'heron', label: 'herons', valueInBase: 1 },
              ],
            }
          : {}),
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
      data: { id: 'reed-helmet', name: 'Reed helmet', category: 'armour', weightCoin: 40, value: { crown: 1, heron: 3 }, description: 'Woven tight.', armour: { aac: 11 } },
    },
  );
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.signInAs(sam);
  return { campaign, wren };
}

async function openPack(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  return user;
}

async function openForm(): Promise<User> {
  const user = await openPack();
  await user.click(screen.getByRole('button', { name: 'Make an item' }));
  await screen.findByRole('dialog', { name: 'Custom item' });
  return user;
}

const form = () => within(screen.getByRole('dialog', { name: 'Custom item' }));
const box = (name: string) => form().getByLabelText(name, { selector: 'input, textarea' }) as HTMLInputElement;

async function openLists(user: User) {
  await user.click(form().getByRole('button', { name: 'Copy a list item' }));
  return within(await screen.findByRole('dialog', { name: 'Copy from an item in the lists' }));
}

describe('the custom item’s form (100-P23)', () => {
  it('shows no title; the type is one of six tiles, each with its own field; nothing says the GM sees it first', async () => {
    fenWorld();
    const user = await openForm();
    expect(form().queryByText('Custom item')).toBeNull();
    const types = within(form().getByRole('group', { name: 'Type' }));
    expect(types.getAllByRole('button').map((b) => b.textContent)).toEqual(['Gear', 'Weapon', 'Armour', 'Container', 'Treasure', 'Other']);
    expect(types.getByRole('button', { name: 'Gear' }).getAttribute('aria-pressed')).toBe('true');
    expect(form().queryByLabelText('Damage')).toBeNull();
    await user.click(types.getByRole('button', { name: 'Weapon' }));
    expect(types.getByRole('button', { name: 'Gear' }).getAttribute('aria-pressed')).toBe('false');
    expect(box('Damage')).toBeTruthy();
    await user.click(types.getByRole('button', { name: 'Armour' }));
    expect(form().queryByLabelText('Damage')).toBeNull();
    expect(box('Armour class')).toBeTruthy();
    await user.click(types.getByRole('button', { name: 'Container' }));
    expect(box('Holds')).toBeTruthy();
    expect(form().queryByText(/GM/)).toBeNull();
  });

  it('adds a thing that counts at once, with its words, its damage, how many and its value in the coin the label names', async () => {
    fenWorld();
    const user = await openForm();
    await user.type(box('Name'), 'Eel hook');
    await user.click(form().getByRole('button', { name: 'Weapon' }));
    await user.type(box('Damage'), '1d2');
    await user.click(form().getByRole('button', { name: 'Raise How many' }));
    expect(form().getByText('in herons')).toBeTruthy();
    await user.type(form().getByLabelText('Value in herons'), '2');
    await user.type(box('What it is'), 'Barbed iron on an ash pole.');
    await user.click(form().getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(world.tables.inventory_lines).toMatchObject([
        {
          name: 'Eel hook',
          library_entry_id: null,
          approval: 'approved',
          how_got: 'found',
          qty: 2,
          weight_coin: 1,
          container_line_id: null,
          item_data: { description: 'Barbed iron on an ash pole.', weapon: { damage: '1d2' }, madeValue: { heron: 2 } },
        },
      ]),
    );
    expect(world.tables.inventory_lines[0]!.item_data).not.toHaveProperty('value');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Custom item' })).toBeNull());
  });

  it('copies a list item into the form, for the player to change; how many stays', async () => {
    fenWorld();
    const user = await openForm();
    await user.click(form().getByRole('button', { name: 'Raise How many' }));
    const lists = await openLists(user);
    // One pop-up at a time: the lists stand in the form's place.
    expect(screen.queryByRole('dialog', { name: 'Custom item' })).toBeNull();
    await user.click(lists.getByRole('button', { name: 'Copy Reed helmet' }));
    await screen.findByRole('dialog', { name: 'Custom item' });
    expect(screen.queryByRole('dialog', { name: 'Copy from an item in the lists' })).toBeNull();
    expect(box('Name').value).toBe('Reed helmet');
    expect(form().getByRole('button', { name: 'Armour' }).getAttribute('aria-pressed')).toBe('true');
    expect(box('Armour class').value).toBe('11');
    expect(box('Weight').value).toBe('40');
    expect((form().getByLabelText('Value in herons') as HTMLInputElement).value).toBe('23');
    expect(box('What it is').value).toBe('Woven tight.');
    expect(box('How many').value).toBe('2');
  });

  it('closing the lists with nothing picked brings the form back as it was', async () => {
    fenWorld();
    const user = await openForm();
    await user.type(box('Name'), 'Eel hook');
    await user.click(form().getByRole('button', { name: 'Weapon' }));
    const lists = await openLists(user);
    await user.click(lists.getByRole('button', { name: 'Close' }));
    await screen.findByRole('dialog', { name: 'Custom item' });
    expect(box('Name').value).toBe('Eel hook');
    expect(form().getByRole('button', { name: 'Weapon' }).getAttribute('aria-pressed')).toBe('true');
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
    const user = await openForm();
    const lists = await openLists(user);
    await user.click(lists.getByRole('button', { name: 'Copy Bog-iron coat' }));
    await screen.findByRole('dialog', { name: 'Custom item' });
    expect(box('Armour class').value).toBe('5');
    await user.click(form().getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(world.tables.inventory_lines).toHaveLength(1));
    expect((world.tables.inventory_lines[0]!.item_data as { armour?: unknown }).armour).toEqual({ ac: 5 });
    expect((await loadMadeRules(world.db, gm, String(world.tables.campaigns[0]!.id)))?.ascending).toBe(false);
  });

  it('with no name, or a value in words, Add stays a button, says what is wrong and writes nothing', async () => {
    fenWorld();
    const user = await openForm();
    const add = form().getByRole('button', { name: 'Add' });
    expect(add.hasAttribute('disabled')).toBe(false);
    await user.click(add);
    expect(await screen.findByText('Give the item a name.')).toBeTruthy();
    await user.type(box('Name'), 'Eel hook');
    await user.type(form().getByLabelText('Value in herons'), 'a lot');
    await user.click(add);
    expect(await screen.findByText('Value must be a whole number of herons.')).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(0);
  });

  it('offline, Add stays a button and says why it waits; nothing is written', async () => {
    fenWorld();
    const user = await openForm();
    await user.type(box('Name'), 'Eel hook');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    await user.click(form().getByRole('button', { name: 'Add' }));
    const why = within(await screen.findByRole('dialog', { name: 'You’re offline' }));
    expect(why.getByText('Making an item waits until you’re back.')).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(0);
  });

  it('Small has no weight; + on the weight takes Small off again', async () => {
    fenWorld();
    const user = await openForm();
    await user.type(box('Name'), 'Fish scale');
    const small = form().getByRole('button', { name: 'Small' });
    await user.click(small);
    await user.click(form().getByRole('button', { name: 'Raise Weight' }));
    expect(small.getAttribute('aria-pressed')).toBe('false');
    await user.click(small);
    expect(small.getAttribute('aria-pressed')).toBe('true');
    await user.click(form().getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(world.tables.inventory_lines).toMatchObject([{ name: 'Fish scale', weight_coin: null }]));
  });

  it('a thing goes into the bag made for its kind while that has room, else it is carried loose', async () => {
    const { campaign, wren } = fenWorld();
    world.tables.inventory_lines.push({
      id: 'line-tin', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: 'Tinker’s roll', category: 'other', weight_coin: 5, slots: null, stack: 1, qty: 1,
      container_line_id: null, equipped: false, pinned: false, approval: 'approved', identified: true, version: 1, how_got: 'found', cost: '', notes: '', charges_left: null, charges_max: null, per_units: 1,
      item_data: { container: { holds: ['gear'], capacityCount: 3 } },
    });
    const user = await openPack();
    const make = async (name: string, more: number) => {
      await user.click(screen.getByRole('button', { name: 'Make an item' }));
      await screen.findByRole('dialog', { name: 'Custom item' });
      await user.type(box('Name'), name);
      for (let i = 0; i < more; i++) await user.click(form().getByRole('button', { name: 'Raise How many' }));
      await user.click(form().getByRole('button', { name: 'Add' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Custom item' })).toBeNull());
      return world.tables.inventory_lines.find((l) => l.name === name);
    };
    expect(await make('Bent awl', 1)).toMatchObject({ qty: 2, container_line_id: 'line-tin' });
    expect(await make('Brass file', 1)).toMatchObject({ qty: 2, container_line_id: null, equipped: false });
  });

  // Purpose: a made weapon lands as a listed one does (pkb-17): in a free hand; with no hand free, carried loose.
  it('a weapon goes in a free hand, and the third one is carried loose', async () => {
    fenWorld();
    const user = await openPack();
    const make = async (name: string) => {
      await user.click(screen.getByRole('button', { name: 'Make an item' }));
      await screen.findByRole('dialog', { name: 'Custom item' });
      await user.click(form().getByRole('button', { name: 'Weapon' }));
      await user.type(box('Name'), name);
      await user.click(form().getByRole('button', { name: 'Add' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Custom item' })).toBeNull());
      return world.tables.inventory_lines.find((l) => l.name === name);
    };
    expect(await make('Eel hook')).toMatchObject({ equipped: true, container_line_id: null });
    expect(await make('Reed cudgel')).toMatchObject({ equipped: true });
    expect(await make('Bone pin')).toMatchObject({ equipped: false, container_line_id: null });
  });

  it('from Add item, the search’s words are its name; its ✕ goes back to the page', async () => {
    fenWorld();
    const user = await openPack();
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    await user.type(await screen.findByLabelText('Search items'), 'eel hook');
    await user.click(screen.getByRole('button', { name: 'Not here? Make an item' }));
    await screen.findByRole('dialog', { name: 'Custom item' });
    expect(box('Name').value).toBe('eel hook');
    await user.click(form().getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('asks no Weight where the load is not tracked, and no Value where the setting names no coin', async () => {
    fenWorld({ mode: 'none', coins: false });
    await openForm();
    expect(form().queryByLabelText('Weight')).toBeNull();
    expect(form().queryByRole('button', { name: 'Small' })).toBeNull();
    expect(form().queryByText('Value')).toBeNull();
    expect(box('How many')).toBeTruthy();
  });

  it('with the load in slots, Weight says so and is kept in slots', async () => {
    fenWorld({ mode: 'slot' });
    const user = await openForm();
    expect(form().getByText('in slots')).toBeTruthy();
    await user.type(box('Name'), 'Boat pole');
    await user.click(form().getByRole('button', { name: 'Raise Weight' }));
    await user.click(form().getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(world.tables.inventory_lines).toMatchObject([{ name: 'Boat pole', slots: 2, weight_coin: null }]));
  });
});

describe('the GM’s custom item', () => {
  it('goes into the campaign’s homebrew with its figures, then to the character, given', async () => {
    fenWorld();
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Wren’s pack' }));
    await user.click(await screen.findByRole('button', { name: 'Make an item' }));
    await screen.findByRole('dialog', { name: 'Custom item' });
    await user.type(box('Name'), 'Mill bell');
    await user.click(form().getByRole('button', { name: 'Treasure' }));
    await user.type(form().getByLabelText('Value in herons'), '30');
    await user.click(form().getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(world.tables.inventory_lines).toMatchObject([{ name: 'Mill bell', approval: 'approved', how_got: 'given' }]));
    const brewed = world.tables.library_entries.find((e) => e.kind === 'item' && e.name === 'Mill bell');
    expect(brewed?.data).toMatchObject({ category: 'treasure', treasure: true, madeValue: { heron: 30 } });
    expect(world.tables.inventory_lines[0]!.library_entry_id).toBe(brewed!.id);
  });
});
