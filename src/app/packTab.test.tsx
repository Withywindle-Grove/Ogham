// @vitest-environment jsdom
// The Pack tab rebuilt (LR-6, #1027; spec 10a; mockup 85, frames 85-A1, 85-A2, 85-P1). Invented rules and names only
// (hard rule 2). Purposes, in plain words:
//   The list sorts by Name, A to Z, until a head is tapped; Weight sorts heaviest first; a second tap on the same head
//   turns the order round; the chosen head is pressed and says its order ("Name, A to Z"); the choice is kept on this
//   device and holds after the app opens again (B3).
//   Each container is its own box, open at first, with "Holds X of Y" and a › that opens its sheet; its fold is kept on
//   this device under one key per container ("box:<line id>"), and a folded box shows its summary line.
//   Every row has a pin star; a tap pins the item at once with an Undo toast, and Undo unpins it.
//   The tiles: Load and movement, Heaviest (the heaviest things, each opening its sheet) and Party Stash (the Purse tile
//   is in packCoin.test.tsx); Made by you shows only while something waits for the GM. The GM's view of a character has
//   the Party Stash tile too, and the stash's screen comes back to that character's pack (ff-10).
//   The load row, the stash row and the waiting card are no longer in the list: their tiles carry them.
//   An empty pack says so in the list.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTab } from '../testing/playerTabs.ts';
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
let gmId = '';
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  localStorage.removeItem('grimoire.packSort');
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const idOf = (name: string) => `line-${name.toLowerCase().replace(/\W+/g, '-')}`;

/** Wren in coin mode with invented tiers, and the given lines (a stash line has no actor). */
function fenWorld(lines: { name: string; weight?: number; stash?: boolean; extra?: Record<string, unknown> }[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  gmId = gm;
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: { id: 'fen-rules', name: 'Fen rules', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Light', max: 400, movement: '40 ft' }, { label: 'Laden', max: 1000, movement: '20 ft' }], overMax: 'Stuck in the mud' } } },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: idOf(l.name),
      campaign_id: campaign,
      actor_id: l.stash ? null : wren,
      location_id: l.stash ? `location-stash-${campaign}` : null,
      library_entry_id: null,
      name: l.name,
      category: 'gear',
      weight_coin: l.weight ?? 10,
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
      created_at: `2026-10-23T10:00:0${i}Z`,
      ...l.extra,
    });
  }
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

/** The row names of a group, in the order drawn (each row's button starts with the item's name). */
function rowOrder(group: string, names: readonly string[]): string[] {
  const region = screen.getByRole('region', { name: group });
  return within(region)
    .getAllByRole('button')
    .map((b) => names.find((n) => b.getAttribute('aria-label') === null && (b.textContent ?? '').startsWith(n)))
    .filter((n): n is string => n !== undefined);
}

const sortButton = (words: 'Name' | 'Weight') => within(screen.getByRole('group', { name: 'Sort by' })).getByRole('button', { name: new RegExp(`^${words}\\b`) });

describe('the Pack tab (LR-6, 85-A1)', () => {
  const loose = [
    { name: 'Bundle of reeds', weight: 5 },
    { name: 'Anvil stone', weight: 80 },
    { name: 'Copper kettle', weight: 30 },
  ];
  const names = loose.map((l) => l.name);

  it('sorts by Name until a head is tapped; Weight puts the heaviest first; a second tap turns it round; the choice is kept', async () => {
    fenWorld(loose);
    const user = await openPack();
    expect(rowOrder('Carried loose', names)).toEqual(['Anvil stone', 'Bundle of reeds', 'Copper kettle']);
    expect(sortButton('Name').getAttribute('aria-pressed')).toBe('true');
    expect(sortButton('Name').getAttribute('aria-label')).toBe('Name, A to Z');
    expect(sortButton('Weight').getAttribute('aria-pressed')).toBe('false');

    await user.click(sortButton('Weight'));
    expect(rowOrder('Carried loose', names)).toEqual(['Anvil stone', 'Copper kettle', 'Bundle of reeds']);
    expect(sortButton('Weight').getAttribute('aria-label')).toBe('Weight, heaviest first');
    await user.click(sortButton('Weight'));
    expect(sortButton('Weight').getAttribute('aria-label')).toBe('Weight, lightest first');
    expect(rowOrder('Carried loose', names)).toEqual(['Bundle of reeds', 'Copper kettle', 'Anvil stone']);
    expect(JSON.parse(localStorage.getItem('grimoire.packSort')!)).toEqual({ by: 'weight', reversed: true });

    cleanup();
    await openPack();
    expect(rowOrder('Carried loose', names)).toEqual(['Bundle of reeds', 'Copper kettle', 'Anvil stone']);
  });

  it('a tap on Name after Weight sorts A to Z, not turned round', async () => {
    fenWorld(loose);
    localStorage.setItem('grimoire.packSort', JSON.stringify({ by: 'weight', reversed: true }));
    const user = await openPack();
    await user.click(sortButton('Name'));
    expect(rowOrder('Carried loose', names)).toEqual(['Anvil stone', 'Bundle of reeds', 'Copper kettle']);
    await user.click(sortButton('Name'));
    expect(rowOrder('Carried loose', names)).toEqual(['Copper kettle', 'Bundle of reeds', 'Anvil stone']);
  });

  it('each container is its own box: open at first, Holds X of Y, its › opens its sheet, its fold kept under its own key', async () => {
    fenWorld([
      { name: 'Sack', weight: 1, extra: { item_data: { container: { capacityCoin: 400 } } } },
      { name: 'Hand drum', weight: 20, extra: { container_line_id: idOf('Sack') } },
      { name: 'Bundle of reeds', weight: 5 },
    ]);
    const user = await openPack();
    const box = within(screen.getByRole('region', { name: 'Sack' }));
    expect(box.getByText(/^Holds 20 of 400/)).toBeTruthy();
    expect(box.getByRole('button', { name: /^Hand drum/ })).toBeTruthy();

    await user.click(box.getByRole('button', { name: 'Sack', expanded: true }));
    expect(box.queryByRole('button', { name: /^Hand drum/ })).toBeNull();
    expect(box.getByText(/Hand drum/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('grimoire.packOpen')!)).toMatchObject({ [`box:${idOf('Sack')}`]: false });

    cleanup();
    await openPack();
    const again = within(screen.getByRole('region', { name: 'Sack' }));
    expect(again.getByRole('button', { name: 'Sack', expanded: false })).toBeTruthy();
    await user.click(again.getByRole('button', { name: 'Open Sack' }));
    expect(await screen.findByRole('dialog', { name: /Sack/ })).toBeTruthy();
  });

  // Purpose (review finding 8 of PR 1053): an over-full box says what it holds, uncut, as its sheet does ("Holds 450 of
  // 400"), and its bar takes the over look.
  it('an over-full box reads what it holds, uncut, with the over look', async () => {
    fenWorld([
      { name: 'Sack', weight: 1, extra: { item_data: { container: { capacityCoin: 400 } } } },
      { name: 'Anvil stone', weight: 450, extra: { container_line_id: idOf('Sack') } },
    ]);
    await openPack();
    const box = screen.getByRole('region', { name: 'Sack' });
    expect(within(box).getByText(/^Holds 450 of 400$/)).toBeTruthy();
    expect(box.querySelector('.load-bar--over')).not.toBeNull();
  });

  // Purpose (page 92 part 2, 92-6): the pin star is an on/off control: a tap pins at once with no toast, the star
  // glows once, and a second tap unpins; each tap is its own logged pin.
  it('every row has a pin star; a tap pins at once with no toast and the star glows, and a second tap unpins', async () => {
    fenWorld(loose);
    const user = await openPack();
    const star = screen.getByRole('button', { name: 'Pin Copper kettle' });
    expect(star.getAttribute('aria-pressed')).toBe('false');
    await user.click(star);
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Copper kettle')!.pinned).toBe(true));
    const pinned = await screen.findByRole('button', { name: 'Unpin Copper kettle' });
    expect(pinned.classList.contains('reveal-glow')).toBe(true);
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await user.click(pinned);
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Copper kettle')!.pinned).toBe(false));
    expect(world.tables.events.filter((e) => e.type === 'inventory.pin')).toHaveLength(2);
  });

  // Purpose (ff-10, F-085; 94-10B): the GM's view of a character has the Party Stash tile too; it opens the stash's
  // screen, whose bar reads "Party Stash" and whose way back returns to the character's pack, not to Players.
  it("the GM's view of Wren's Pack has the Party Stash tile, and the stash's screen comes back to Wren's pack", async () => {
    fenWorld([...loose, { name: 'Silver ewer', stash: true }]);
    world.signInAs(gmId);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Wren’s pack' }));
    const tiles = within(await screen.findByRole('group', { name: 'Pack at a glance' }));
    await user.click(await tiles.findByRole('button', { name: /^Party Stash: 1 thing/ }));
    expect(await screen.findByRole('region', { name: 'Party Stash' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Wren’s pack/ }));
    expect(await within(await screen.findByRole('group', { name: 'Pack at a glance' })).findByRole('button', { name: /^Party Stash: / })).toBeTruthy();
  });

  // Purpose (review of PR 1381, finding 1; cs-41): in the GM's view of Wren, with a character of the GM's own in the
  // campaign, the stash's screen takes for Wren only: Wren's room shows, never the GM's character's, there is no
  // "You are taking for" choice, and Take sends the thing to Wren.
  it("the GM's view of Wren's stash takes for Wren, not for the GM's own character", async () => {
    fenWorld([...loose, { name: 'Silver ewer', stash: true }]);
    world.addCharacter(campaign, 'Ash', { ownerId: gmId });
    world.signInAs(gmId);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Wren’s pack' }));
    const tiles = within(await screen.findByRole('group', { name: 'Pack at a glance' }));
    await user.click(await tiles.findByRole('button', { name: /^Party Stash: 1 thing/ }));
    const stash = await screen.findByRole('region', { name: 'Party Stash' });
    expect(await screen.findByRole('region', { name: 'Wren’s room' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Ash’s room' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'You are taking for' })).toBeNull();
    await user.click(within(stash).getByRole('button', { name: 'Take Silver ewer' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Silver ewer')!.actor_id).toBe(wren));
  });

  it('the tiles: Load and movement, Heaviest opening its sheet, Party Stash; no Made by you while nothing waits', async () => {
    fenWorld([...loose, { name: 'Silver ewer', stash: true }]);
    const user = await openPack();
    const tiles = within(screen.getByRole('group', { name: 'Pack at a glance' }));
    expect(tiles.getByRole('button', { name: /^Load and movement: Light, 40 ft a turn, 115 of 1,000 coins’ weight/ })).toBeTruthy();
    expect(tiles.getByRole('button', { name: /^Party Stash: / })).toBeTruthy();
    expect(tiles.queryByRole('button', { name: /^Made by you/ })).toBeNull();
    const heaviest = tiles.getAllByRole('button', { name: /^Heaviest: / }).map((b) => b.getAttribute('aria-label'));
    expect(heaviest[0]).toMatch(/^Heaviest: Anvil stone, /);

    await user.click(tiles.getByRole('button', { name: /^Heaviest: Anvil stone/ }));
    expect(await screen.findByRole('dialog', { name: /Anvil stone/ })).toBeTruthy();
  });

  it('Made by you shows while something waits for the GM, and the waiting card is not in the list', async () => {
    fenWorld([...loose, { name: 'Strange key', extra: { approval: 'pending' } }]);
    await openPack();
    const tiles = within(screen.getByRole('group', { name: 'Pack at a glance' }));
    expect(tiles.getByRole('button', { name: /^Made by you: 1 item waiting for the GM, Strange key$/ })).toBeTruthy();
    const pack = screen.getByRole('region', { name: 'Wren’s pack' });
    expect(pack.querySelector('.pack__load, .pack__stash, .waiting-card')).toBeNull();
  });

  // Purpose (review of PR 1053, finding 6; pt-29, 85-A1): with a bow and two kinds of arrow in the quiver, the kind the
  // bow fires reads "In use", the other offers "Fire these"; a tap makes the bow fire those at once with no toast (a pick
  // the screen shows, page 92 part 2, 92-7), the marks swap, and Fire these on the first kind swaps them back.
  it('the quiver: the kind in use reads In use, Fire these fires the other with no toast, and back again', async () => {
    const mode = (id: string, name: string, itemId: string) => ({ id, name, draws: { itemId } });
    fenWorld([
      { name: 'Quiver', weight: 5, extra: { item_data: { container: { capacityCount: 24, holds: ['ammunition'] } } } },
      { name: 'Fen bow', weight: 30, extra: { category: 'weapon', equipped: true, mode_id: 'heron', item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d6', modes: { button: 'quiver', list: [mode('heron', 'Heron-fletched arrows', 'heron-arrows'), mode('silver', 'Silver-tipped arrows', 'silver-arrows')] } } } } },
      { name: 'Heron-fletched arrows', weight: 1, extra: { category: 'ammunition', qty: 18, stack: 20, source_entry_id: 'heron-arrows', container_line_id: idOf('Quiver') } },
      { name: 'Silver-tipped arrows', weight: 1, extra: { category: 'ammunition', qty: 4, stack: 20, source_entry_id: 'silver-arrows', container_line_id: idOf('Quiver') } },
    ]);
    const user = await openPack();
    const quiver = screen.getByRole('region', { name: 'Quiver' });
    const rowOf = (name: string) => within(quiver).getByText(name).closest('.pack__item') as HTMLElement;
    expect(within(rowOf('Heron-fletched arrows')).getByText(/In use/)).toBeTruthy();
    expect(within(rowOf('Silver-tipped arrows')).queryByText(/In use/)).toBeNull();
    expect(within(quiver).queryByRole('button', { name: 'Fire Heron-fletched arrows instead' })).toBeNull();

    await user.click(within(quiver).getByRole('button', { name: 'Fire Silver-tipped arrows instead' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Fen bow')!.mode_id).toBe('silver'));
    await waitFor(() => expect(within(rowOf('Silver-tipped arrows')).getByText(/In use/)).toBeTruthy());
    expect(screen.queryByText('Fen bow fires Silver-tipped arrows')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();

    await user.click(within(quiver).getByRole('button', { name: 'Fire Heron-fletched arrows instead' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Fen bow')!.mode_id).toBe('heron'));
    expect(world.tables.events.filter((e) => e.type === 'item.setMode')).toHaveLength(2);
  });

  it('an empty pack says so in the list', async () => {
    fenWorld([]);
    await openPack();
    // #1133 B, X5: the state alone; Add item says the rest.
    expect(screen.getByText('Nothing carried yet.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Sort by' })).toBeNull();
  });
});
