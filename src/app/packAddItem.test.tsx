// @vitest-environment jsdom
// Add item on the Pack tab (spec pack-tab-lists-and-rules, Add item; page 85, 85-C1, 85-G3, 85-P2, approved
// 2026-12-10; ticket LR-8 #1029; seam B). Invented packs, things and names only (hard rule 2). Purposes:
//   1. The table lists every loaded pack's items at once, the pack named on each row, with a caption saying how many
//      were found; "You have 1" marks what the character has.
//   2. "All packs ▾" opens the packs sheet, a tick a pack: one pack ticked narrows the table and the button names it;
//      every pack ticked again reads "All packs ▾"; no pack ticked stays tappable and says why.
//   3. The type group (J2) narrows the table to one type; All shows every type again.
//   4. The place chosen first is LR-2's (B5): arrows go into the quiver made for them; the foot's button names it, and
//      its sheet lists At hand first. A full container stays tappable and says why.
//   5. At hand adds the thing carried loose and pinned (pt-21).
//   6. The tab's foot has Make an item, which opens the make sheet (85-D1, MG-2) straight away.
//   7. Add with nothing chosen stays tappable and says what to do.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mayUndo } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const item = (pack: string, id: string, name: string, data: Record<string, unknown>) => ({ id: `entry-${id}`, pack_id: pack, kind: 'item', pack_entry_id: id, name, data: { id, name, ...data } });

/** A line of Wren's, as the fake database holds it. */
function line(name: string, extra: Record<string, unknown> = {}) {
  world.tables.inventory_lines.push({
    id: `line-${name.toLowerCase().replace(/\s+/g, '-')}`,
    campaign_id: campaign,
    actor_id: wren,
    location_id: null,
    library_entry_id: null,
    name,
    category: 'gear',
    weight_coin: 1,
    slots: null,
    stack: 1,
    qty: 1,
    container_line_id: null,
    equipped: false,
    how_got: 'found',
    cost: '',
    notes: '',
    item_data: {},
    source_pack_id: null,
    source_entry_id: null,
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
    ...extra,
  });
}

/** Wren (Sam's) in a campaign with two packs: the setting's and a zine's, each with lanterns. */
function packsWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push(
    { id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' },
    { id: 'pack-zine', owner_user_id: gm, campaign_id: null, name: 'Mire Zine', version: '1', kind: 'supplement', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' },
  );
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
          { id: 'ammunition', name: 'Ammunition', order: 2 },
        ],
      },
    },
    item('pack-fen', 'storm-lantern', 'Storm lantern', { category: 'gear', weightCoin: 30, value: { heron: 4 }, blurb: 'Hooded; burns oil' }),
    item('pack-fen', 'reed-arrows', 'Reed arrows', { category: 'ammunition', weightCoin: 1, stack: 20 }),
    item('pack-zine', 'beam-lantern', 'Beam lantern', { category: 'gear', weightCoin: 35, value: { heron: 14 } }),
  );
  world.tables.campaign_packs.push(
    { id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 },
    { id: 'link-zine', campaign_id: campaign, pack_id: 'pack-zine', pack_name: 'Mire Zine', option_choices: {}, priority: 2 },
  );
  line('Storm lantern', { library_entry_id: 'entry-storm-lantern', source_pack_id: 'pack-fen', source_entry_id: 'storm-lantern', weight_coin: 30 });
  world.signInAs(sam);
}

async function openAdd(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  await user.click(screen.getByRole('button', { name: 'Add item' }));
  await screen.findByRole('dialog', { name: 'Add item' });
  return user;
}

const sheet = () => within(screen.getByRole('dialog', { name: 'Add item' }));
const shownNames = () => sheet().getAllByRole('button', { name: /^Choose / }).map((b) => b.getAttribute('aria-label')!.replace('Choose ', ''));

describe('Add item (85-C1)', () => {
  it('lists every pack’s items with their pack, a caption, and “You have 1”', async () => {
    packsWorld();
    const user = await openAdd();
    await user.type(sheet().getByLabelText('Search items'), 'lantern');
    const table = within(sheet().getByRole('region', { name: '2 found for “lantern”' }));
    expect(table.getByRole('row', { name: /Storm lantern/ }).textContent).toContain('You have 1');
    expect(table.getByRole('row', { name: /Storm lantern/ }).textContent).toContain('Fen Rules');
    expect(table.getByRole('row', { name: /Beam lantern/ }).textContent).toContain('Mire Zine');
    expect(table.getByRole('row', { name: /Beam lantern/ }).textContent).not.toContain('You have');
  });

  it('narrows to the packs ticked, names them on the button, and reads All packs with every one ticked', async () => {
    packsWorld();
    const user = await openAdd();
    await user.click(sheet().getByRole('button', { name: 'All packs ▾' }));
    const packs = within(await screen.findByRole('dialog', { name: 'Packs' }));
    expect(packs.getAllByRole('checkbox').map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'true']);
    await user.click(packs.getByRole('checkbox', { name: 'Pick Fen Rules' }));
    await user.click(packs.getByRole('button', { name: 'Show 1 pack' }));
    expect(shownNames()).toEqual(['Beam lantern']);
    await user.click(sheet().getByRole('button', { name: 'Mire Zine ▾' }));
    const again = within(await screen.findByRole('dialog', { name: 'Packs' }));
    // None ticked: Show stays tappable and says why (hard rule 10).
    await user.click(again.getByRole('checkbox', { name: 'Pick Mire Zine' }));
    await user.click(again.getByRole('button', { name: 'Show 0 packs' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'No pack ticked' })).getByRole('button', { name: 'Close' }));
    await user.click(again.getByRole('button', { name: 'All' }));
    await user.click(again.getByRole('button', { name: 'Show 2 packs' }));
    expect(sheet().getByRole('button', { name: 'All packs ▾' })).toBeTruthy();
    expect(shownNames()).toEqual(['Storm lantern', 'Reed arrows', 'Beam lantern']);
  });

  it('narrows to one type with the type group, and All shows every type again', async () => {
    packsWorld();
    const user = await openAdd();
    const types = within(sheet().getByRole('group', { name: 'Type' }));
    expect(types.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Gear', 'Ammunition']);
    expect(types.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(types.getByRole('button', { name: 'Ammunition' }));
    expect(shownNames()).toEqual(['Reed arrows']);
    await user.click(types.getByRole('button', { name: 'All' }));
    expect(shownNames()).toHaveLength(3);
  });

  it('starts arrows in the quiver made for them, lists At hand first, and says why a full one can’t take them', async () => {
    packsWorld();
    line('Quiver', { item_data: { container: { capacityCount: 24, holds: ['ammunition'] } } });
    line('Belt pouch', { item_data: { container: { capacityCount: 1 } } });
    line('Chalk', { container_line_id: 'line-belt-pouch' });
    const user = await openAdd();
    await user.click(sheet().getByRole('button', { name: 'Choose Reed arrows' }));
    await user.click(sheet().getByRole('button', { name: 'Into the Quiver ▾' }));
    const places = within(await screen.findByRole('dialog', { name: 'Where it goes' }));
    expect(places.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') !== null).map((b) => b.textContent)).toEqual(['At hand', 'Carried loose', 'Quiver', 'Belt pouch']);
    expect(places.getByRole('button', { name: 'Quiver' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(places.getByRole('button', { name: 'Belt pouch' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Belt pouch is full' })).getByRole('button', { name: 'Close' }));
    await user.click(places.getByRole('button', { name: 'Quiver' }));
    await user.click(sheet().getByRole('button', { name: 'Add 1 Reed arrows' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Reed arrows')).toMatchObject({ container_line_id: 'line-quiver', how_got: 'found', cost: '' }));
  });

  it('adds At hand as carried loose and pinned', async () => {
    packsWorld();
    const user = await openAdd();
    await user.click(sheet().getByRole('button', { name: 'Choose Beam lantern' }));
    await user.click(sheet().getByRole('button', { name: 'Carried loose ▾' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Where it goes' })).getByRole('button', { name: 'At hand' }));
    expect(sheet().getByRole('button', { name: 'At hand ▾' })).toBeTruthy();
    await user.click(sheet().getByRole('button', { name: 'Add 1 Beam lantern' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Beam lantern')).toMatchObject({ pinned: true, container_line_id: null, equipped: false }));
  });

  // Purpose (review finding 2 of PR 1053): At hand is one request, the add and the pin in one write. A stack of the same
  // thing carried loose is left as it was (never pinned by it), the log holds no pin of its own to undo apart, and the
  // two doors agree: like any new line, neither the toast nor the log's line offers an Undo that would leave a pin.
  it('adds At hand in one request, as its own pinned line, leaving a loose stack of the same thing as it was', async () => {
    packsWorld();
    line('Reed arrows', { library_entry_id: 'entry-reed-arrows', source_pack_id: 'pack-fen', source_entry_id: 'reed-arrows', category: 'ammunition', stack: 20, qty: 5 });
    const user = await openAdd();
    await user.click(sheet().getByRole('button', { name: 'Choose Reed arrows' }));
    await user.click(sheet().getByRole('button', { name: 'Carried loose ▾' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Where it goes' })).getByRole('button', { name: 'At hand' }));
    await user.click(sheet().getByRole('button', { name: /^Add \d+ Reed arrows$/ }));
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => l.name === 'Reed arrows')).toHaveLength(2));
    const [old, made] = world.tables.inventory_lines.filter((l) => l.name === 'Reed arrows');
    expect(old).toMatchObject({ id: 'line-reed-arrows', qty: 5, pinned: false });
    expect(made).toMatchObject({ pinned: true, container_line_id: null, equipped: false });
    expect(world.tables.events.filter((e) => e.type === 'inventory.pin')).toEqual([]);
    const adds = world.tables.events.filter((e) => e.type === 'inventory.add');
    expect(adds.map((e) => e.target_id)).toEqual([made!.id]);
    expect(new Set(world.tables.events.filter((e) => e.request_id === adds[0]!.request_id).map((e) => e.type))).toEqual(new Set(['inventory.add']));
    // The log's door: its rule offers no Undo on a line the add made. The toast's door: none either.
    expect(mayUndo('inventory.add', adds.map((e) => ({ before: e.before, after: e.after, targetId: String(e.target_id) })), registry.undoKinds())).toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add item' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('says what to do when Add is tapped with nothing chosen', async () => {
    packsWorld();
    const user = await openAdd();
    const add = sheet().getByRole('button', { name: 'Add' });
    expect(add.hasAttribute('aria-disabled')).toBe(false);
    await user.click(add);
    expect(await screen.findByRole('dialog', { name: 'Nothing chosen yet' })).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(1);
  });
});

describe('Make an item on the tab’s foot (85-A1)', () => {
  it('opens the make sheet at once; ✕ closes it all', async () => {
    packsWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Pack');
    await screen.findByRole('heading', { name: 'Wren’s pack' });
    await user.click(screen.getByRole('button', { name: 'Make an item' }));
    const make = within(await screen.findByRole('dialog', { name: 'Make an item' }));
    expect(make.getByLabelText('Name')).toBeTruthy();
    await user.click(make.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Make an item' })).toBeNull());
    expect(screen.queryByRole('dialog', { name: 'Add item' })).toBeNull();
  });
});
