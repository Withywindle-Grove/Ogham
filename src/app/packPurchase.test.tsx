// @vitest-environment jsdom
// Add item never pays (spec pack-tab-lists-and-rules, Add item; pt-21: buying is in town only; page 85, 85-C1,
// approved 2026-12-10; ticket LR-8 #1029). What PK10b's purchase toast did on the Pack's Add item is gone with it; the
// town's Buy keeps it. Invented coins, things and names only (hard rule 2). Purposes:
//   1. The table shows the cost in the setting's coin words, as reference only: no Bought, no Cost box; the thing is
//      added as found with no cost, the toast is the plain one with no Spend, and the purse is untouched.
//   2. The row's + becomes a stepper once chosen, and the accent names how many ("Add 3 Reed torch").
//   3. Added onto a stack already carried, Undo in the toast takes the added count back off.
//   4. Put on at once by a caster it stops (B25): the toast says casting stopped, with that Undo (take it off).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let wren = '';
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Wren (Sam's) in a campaign whose invented rules name three coins, with a storm lantern and reed torches listed. */
async function shopWorld(coins: Record<string, number> = { crown: 12, heron: 30, bit: 4 }, torches = 0) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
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
        currency: [
          { key: 'crown', label: 'crowns', valueInBase: 100 },
          { key: 'heron', label: 'herons', valueInBase: 10 },
          { key: 'bit', label: 'bits', valueInBase: 1 },
        ],
      },
    },
    { id: 'entry-lantern', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'storm-lantern', name: 'Storm lantern', data: { id: 'storm-lantern', name: 'Storm lantern', category: 'gear', weightCoin: 30, value: { heron: 4 } } },
    { id: 'entry-torch', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reed-torch', name: 'Reed torch', data: { id: 'reed-torch', name: 'Reed torch', category: 'gear', weightCoin: 1, stack: 10, value: { bit: 2 } } },
  );
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  if (torches > 0) {
    world.tables.inventory_lines.push({
      id: 'line-torches',
      campaign_id: campaign,
      actor_id: wren,
      location_id: null,
      library_entry_id: 'entry-torch',
      name: 'Reed torch',
      category: 'gear',
      weight_coin: 1,
      slots: null,
      stack: 10,
      qty: torches,
      container_line_id: null,
      equipped: false,
      how_got: 'found',
      cost: '',
      notes: '',
      item_data: {},
      source_pack_id: 'pack-fen',
      source_entry_id: 'reed-torch',
      charges_left: null,
      charges_hidden: false,
      charges_used: 0,
      spent_shown: false,
      last_roll: null,
      pinned: false,
      at_hand_hidden: false,
      approval: 'approved',
      per_units: 1,
      version: 1,
      created_at: '2026-10-23T10:00:00Z',
    });
  }
  // The purse rows are made on the first read; then Wren's holds what the test gives it.
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.tables.purses.find((p) => p.actor_id === wren)!.coins = coins;
  world.signInAs(sam);
}

async function openPack(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
  return user;
}

/** Opens Add item and chooses the thing by its name (its row's +). */
async function choose(user: User, search: string, name: string) {
  await user.click(screen.getByRole('button', { name: 'Add item' }));
  await user.type(await screen.findByLabelText('Search items'), search);
  await user.click(screen.getByRole('button', { name: `Choose ${name}` }));
}

const purse = () => world.tables.purses.find((p) => p.actor_id === wren)!.coins as Record<string, number>;
const toast = () => document.querySelector('.toast') as HTMLElement | null;

describe('Add item never pays (pt-21)', () => {
  it('shows the cost as reference only, and adds the thing as found with no cost; the purse is untouched', async () => {
    await shopWorld();
    const user = await openPack();
    await choose(user, 'lantern', 'Storm lantern');
    const table = within(screen.getByRole('region', { name: '1 found for “lantern”' }));
    expect(table.getByRole('row', { name: /Storm lantern/ }).textContent).toContain('4 herons');
    expect(screen.queryByRole('button', { name: 'Bought' })).toBeNull();
    expect(screen.queryByLabelText('Cost')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add 1 Storm lantern' }));
    await waitFor(() => expect(toast()?.querySelector('.toast__text')?.textContent).toBe('Wren added Storm lantern.'));
    expect(within(toast()!).queryByRole('button', { name: /^Spend/ })).toBeNull();
    expect(world.tables.inventory_lines.map((l) => [l.name, l.how_got, l.cost])).toEqual([['Storm lantern', 'found', '']]);
    expect(purse()).toEqual({ crown: 12, heron: 30, bit: 4 });
    expect(world.tables.events.filter((e) => e.type === 'purse.spend')).toHaveLength(0);
  });

  it('the row’s + becomes a stepper, and the accent names how many', async () => {
    await shopWorld();
    const user = await openPack();
    await choose(user, 'torch', 'Reed torch');
    expect(screen.queryByRole('button', { name: 'Choose Reed torch' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More Reed torch' }));
    await user.click(screen.getByRole('button', { name: 'More Reed torch' }));
    expect(screen.getByRole('button', { name: 'Add 3 Reed torch' })).toBeTruthy();
    // − at one puts the row back to its +.
    await user.click(screen.getByRole('button', { name: 'Less Reed torch' }));
    await user.click(screen.getByRole('button', { name: 'Less Reed torch' }));
    await user.click(screen.getByRole('button', { name: 'Less Reed torch' }));
    expect(screen.getByRole('button', { name: 'Choose Reed torch' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('added onto a stack already carried: Undo takes the added count back off', async () => {
    await shopWorld(undefined, 2);
    const user = await openPack();
    await choose(user, 'torch', 'Reed torch');
    await user.click(screen.getByRole('button', { name: 'More Reed torch' }));
    await user.click(screen.getByRole('button', { name: 'More Reed torch' }));
    await user.click(screen.getByRole('button', { name: 'Add 3 Reed torch' }));
    await waitFor(() => expect(toast()?.querySelector('.toast__text')?.textContent).toBe('Wren added Reed torch ×3.'));
    expect(world.tables.inventory_lines.find((l) => l.id === 'line-torches')?.qty).toBe(5);
    expect(within(toast()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['Undo']);
    await user.click(within(toast()!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.id === 'line-torches')?.qty).toBe(2));
  });

  it('put on at once by a caster it stops: the toast says casting stopped, with its Undo', async () => {
    await shopWorld();
    world.tables.library_entries.push(
      {
        id: 'entry-ember-keeper',
        pack_id: 'pack-fen',
        kind: 'class',
        pack_entry_id: 'ember-keeper',
        name: 'Ember Keeper',
        data: { id: 'ember-keeper', name: 'Ember Keeper', armourAllowed: { types: 'any', shields: true }, spellcasting: { castingType: 'divine', blockedBy: { armour: ['heavy'], shields: true }, statusName: "Can't kindle" } },
      },
      { id: 'entry-plate', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'bog-plate', name: 'Bog plate', data: { id: 'bog-plate', name: 'Bog plate', category: 'armour', slot: 'armour', armourType: 'heavy', weightCoin: 500, value: { heron: 9 } } },
    );
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'ember-keeper', level: 1, xp: 0 }] });
    const user = await openPack();
    await choose(user, 'plate', 'Bog plate');
    // Armour starts on Worn (B5).
    await user.click(screen.getByRole('button', { name: 'Add 1 Bog plate' }));
    await waitFor(() => expect(world.tables.inventory_lines[0]).toMatchObject({ name: 'Bog plate', equipped: true }));
    await waitFor(() => expect(toast()?.querySelector('.toast__text')?.textContent).toBe('Bog plate stops divine casting. Wren added Bog plate.'));
    expect(within(toast()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['Undo']);
    await user.click(within(toast()!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.inventory_lines[0]).toMatchObject({ equipped: false }));
  });
});
