// @vitest-environment jsdom
// Add item on the new Pack tab (#1883; docs/specs/pack-tab.md, PKT10; page 100, 100-P21, P22), on the app's own page: the
// plus and the minus, quick taps, where a thing goes, a bundle, who sees what, and a search that finds nothing. The rule for
// where a thing goes is addItemTable.test.ts's; the layout is tests/layout/packAdd.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { loadAddedNotes } from '../../modules/inventory/addedNotes.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, type PackPageFlag } from '../../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let character = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const listed = (id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-p1-fen', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'gear', ...data } });
const lines = () => world.tables.inventory_lines.filter((l) => l.actor_id === character);
const named = (name: string) => lines().filter((l) => l.name === name);
const own = (id: string) => lines().find((l) => l.id === `line-pack-${id}`)!;
const written = () => world.tables.events.filter((e) => /^inventory\.(add|remove|takeBack)$/.test(e.type as string)).map((e) => e.type);

/** Opens Add item on the Pack tab of the player, or of the GM's view. */
async function open({ flag = '1', as = 'player', change }: { flag?: PackPageFlag; as?: 'player' | 'gm'; change?: () => void } = {}): Promise<User> {
  character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, flag);
  change?.();
  world.signInAs(as === 'player' ? sam : gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: /^View .*sheet$/ }));
  }
  await openTab(user, 'Pack');
  await user.click(await screen.findByRole('button', { name: 'Add item' }));
  await sheet();
  return user;
}

const sheet = async () => within(await screen.findByRole('dialog', { name: 'Add item' }));
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const rows = () => [...document.querySelectorAll('.pack-add__list .thing-row')];
const rowOf = (name: string) => rows().find((r) => words(r.querySelector('.thing-row__name')) === name)!;
const rowSays = (name: string) => words(rowOf(name).querySelector('.thing-row__line'));
const count = (name: string) => words(rowOf(name).querySelector('.stepper__value'));
const press = async (user: User, what: 'Add' | 'More' | 'Less', name: string) => user.click(within(rowOf(name) as HTMLElement).getByRole('button', { name: `${what} ${name}` }));
const search = async (user: User, text: string) => user.type((await sheet()).getByLabelText('Search items'), text);
const shut = async (user: User) => {
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add item' })).toBeNull());
};

describe('Add item’s plus and minus (#1883)', () => {
  // Purpose: 100-P21. A plus adds one at once and becomes − 1 +; the row says how many and where it went. The list goes by
  // name, with no cost, weight or pack on a row.
  it('adds one with a tap, and says where it went', async () => {
    const user = await open();
    const names = rows().map((r) => words(r.querySelector('.thing-row__name')));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(rowSays('Reed rope')).toBe('');
    await press(user, 'Add', 'Reed rope');
    expect(count('Reed rope')).toBe('1');
    await waitFor(() => expect(rowSays('Reed rope')).toBe('You have 1, in the backpack'));
    expect(named('Reed rope')).toMatchObject([{ qty: 1, container_line_id: 'line-pack-backpack', equipped: false, how_got: 'found', cost: '' }]);
  });

  // Purpose: Add item is not a shop (pt-21): a thing with a cost goes in the Pack, no purse changes and no spend is written.
  it('leaves the purse as it is', async () => {
    const user = await open({ change: () => Object.assign(world.tables.library_entries.find((e) => e.name === 'Reed rope')!.data as object, { cost: { amount: 1, coin: 'heron' } }) });
    const purses = () => structuredClone(world.tables.purses.map((p) => [p.id, p.coins]));
    const before = purses();
    expect(before.some(([, coins]) => Object.values(coins as Record<string, number>).some((n) => n > 0))).toBe(true);
    await press(user, 'Add', 'Reed rope');
    await press(user, 'More', 'Reed rope');
    await waitFor(() => expect(named('Reed rope').reduce((sum, l) => sum + (l.qty as number), 0)).toBe(2));
    await shut(user);
    expect(purses()).toEqual(before);
    expect(world.tables.events.filter((e) => /^purse\./.test(e.type as string))).toEqual([]);
  });

  // Purpose: the quick taps rule. Twenty taps are twenty things, few changes, one line, and the thing once in the GM's
  // note with its count (#1843, by #1825's own reader).
  it('joins twenty quick taps into few changes and one name in the GM’s note', async () => {
    const user = await open();
    await press(user, 'Add', 'Eel hooks');
    for (let tap = 1; tap < 20; tap++) await press(user, 'More', 'Eel hooks');
    expect(count('Eel hooks')).toBe('20');
    await waitFor(() => expect(named('Eel hooks').reduce((sum, l) => sum + (l.qty as number), 0)).toBe(20));
    expect(named('Eel hooks')).toHaveLength(1);
    // One change for one run of taps; a slow machine may end a run early.
    expect(written().length).toBeLessThanOrEqual(4);
    world.signInAs(gm);
    const notes = (await loadAddedNotes(world.db, world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!.id as string))!;
    expect(notes.flatMap((n) => n.things).filter((t) => t.what === 'Eel hooks').map((t) => t.qty)).toEqual([20]);
  });

  // Purpose: − takes back what this pop-up added, down to none, and never what was there before: three of a stack stay
  // three. At none the row is a plus again, and the keyboard's place is on it.
  it('takes back only what it added', async () => {
    const user = await open({
      change: () => Object.assign(own('rations'), { stack: 7, weight_coin: 20, source_pack_id: 'pack-p1-fen', source_entry_id: 'dry-rations', library_entry_id: world.tables.library_entries.find((e) => e.pack_entry_id === 'dry-rations')!.id }),
    });
    expect(rowSays('Dry rations')).toBe('You have 3');
    await press(user, 'Add', 'Dry rations');
    await press(user, 'More', 'Dry rations');
    await waitFor(() => expect(own('rations').qty).toBe(5));
    await waitFor(() => expect(rowSays('Dry rations')).toBe('You have 5, in the backpack'));
    await press(user, 'Less', 'Dry rations');
    await press(user, 'Less', 'Dry rations');
    expect(within(rowOf('Dry rations') as HTMLElement).queryByRole('button', { name: 'Less Dry rations' })).toBeNull();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Add Dry rations');
    await waitFor(() => expect(own('rations').qty).toBe(3));
    expect(named('Dry rations')).toHaveLength(1);
    expect(rowSays('Dry rations')).toBe('You have 3');
  });

  // Purpose: the GM's note follows the minus (#2690): three added and one taken back are two in the note.
  it('takes what it takes back off the GM’s note', async () => {
    const user = await open();
    await press(user, 'Add', 'Eel hooks');
    await press(user, 'More', 'Eel hooks');
    await press(user, 'More', 'Eel hooks');
    const held = () => named('Eel hooks').reduce((sum, l) => sum + (l.qty as number), 0);
    await waitFor(() => expect(held()).toBe(3));
    await press(user, 'Less', 'Eel hooks');
    await waitFor(() => expect(held()).toBe(2));
    world.signInAs(gm);
    const notes = (await loadAddedNotes(world.db, world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!.id as string))!;
    expect(notes.flatMap((n) => n.things).filter((t) => t.what === 'Eel hooks').map((t) => t.qty)).toEqual([2]);
  });

  // Purpose: a tap taken back before it is sent writes nothing.
  it('writes nothing for a tap taken back at once', async () => {
    const user = await open();
    await press(user, 'Add', 'Reed rope');
    await press(user, 'Less', 'Reed rope');
    await shut(user);
    await new Promise((done) => setTimeout(done, 50));
    expect(written()).toEqual([]);
  });

  // Purpose: a bundle comes whole and leaves whole: seven days a tap.
  it('adds a bundle whole and takes it back whole', async () => {
    const user = await open();
    await press(user, 'Add', 'Fen rations (1 week)');
    expect(count('Fen rations (1 week)')).toBe('7');
    await press(user, 'More', 'Fen rations (1 week)');
    expect(count('Fen rations (1 week)')).toBe('14');
    const days = () => lines().filter((l) => l.source_entry_id === 'fen-rations-week').reduce((sum, l) => sum + (l.qty as number), 0);
    await waitFor(() => expect(days()).toBe(14));
    await press(user, 'Less', 'Fen rations (1 week)');
    await waitFor(() => expect(days()).toBe(7));
  });

  // Purpose: closing Add item loses no tap: what waits is sent then.
  it('sends the last taps when it shuts', async () => {
    const user = await open();
    await press(user, 'Add', 'Reed rope');
    await press(user, 'More', 'Reed rope');
    await shut(user);
    await waitFor(() => expect(named('Reed rope').reduce((sum, l) => sum + (l.qty as number), 0)).toBe(2));
  });

  // Purpose: never more than 999 at once; the plus stays tappable and says why (hard rule 10).
  it('stops at 999 and says why', async () => {
    const user = await open({ change: () => listed('reed-crate', 'Crate of pegs', { bundle: 500, weightCoin: 1 }) });
    await press(user, 'Add', 'Crate of pegs');
    await press(user, 'More', 'Crate of pegs');
    expect(await screen.findByRole('dialog', { name: '500 at most' })).toBeTruthy();
    expect(count('Crate of pegs')).toBe('500');
  });

  // Purpose: a refused add says so, and the count goes back to what is saved.
  it('goes back to what is saved when an add is refused', async () => {
    const user = await open();
    await press(user, 'Add', 'Reed rope');
    await waitFor(() => expect(named('Reed rope')).toHaveLength(1));
    await waitFor(() => expect(rowSays('Reed rope')).toBe('You have 1, in the backpack'));
    world.failTable('inventory_lines', 'Failed to fetch');
    await press(user, 'More', 'Reed rope');
    expect(count('Reed rope')).toBe('2');
    await waitFor(() => expect(count('Reed rope')).toBe('1'));
    expect(document.querySelector('.toast')).not.toBeNull();
    // The next tap works once the line is back.
    world.failTable('inventory_lines', null);
    await press(user, 'More', 'Reed rope');
    await waitFor(() => expect(named('Reed rope').reduce((sum, l) => sum + (l.qty as number), 0)).toBe(2));
  });
});

describe('where Add item puts a thing (#1883)', () => {
  // Purpose: adding never takes the place of what is worn or in hand, and never asks: with a coat on and both hands full, a
  // second coat too heavy for the bags is carried loose and a knife goes in the backpack.
  it('leaves what is worn and in hand as it is', async () => {
    const user = await open();
    const on = lines().filter((l) => l.equipped).map((l) => l.id).sort();
    await press(user, 'Add', 'Bog-iron coat');
    await waitFor(() => expect(rowSays('Bog-iron coat')).toBe('You have 1, carried loose'));
    await press(user, 'Add', 'Bog sling');
    await waitFor(() => expect(rowSays('Bog sling')).toBe('You have 1, in the backpack'));
    expect(lines().filter((l) => l.equipped).map((l) => l.id).sort()).toEqual(on);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  // Purpose: with nothing worn and one hand free, armour goes on and one of two weapons goes in hand; the second weapon of
  // the same run of taps goes in the backpack, and the row says both places.
  it('puts armour on and a weapon in the free hand, the next one in a bag', async () => {
    const user = await open({ change: () => (world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => !['line-pack-coat', 'line-pack-spear'].includes(l.id as string))) });
    await press(user, 'Add', 'Waxed coat');
    await waitFor(() => expect(rowSays('Waxed coat')).toBe('You have 1, worn'));
    await press(user, 'Add', 'Reed spear');
    await press(user, 'More', 'Reed spear');
    await waitFor(() => expect(rowSays('Reed spear')).toBe('You have 2, in hand and in the backpack'));
    expect(named('Reed spear').map((l) => [l.equipped, l.container_line_id])).toEqual([[true, null], [false, 'line-pack-backpack']]);
    // − takes the last one back first.
    await press(user, 'Less', 'Reed spear');
    await waitFor(() => expect(named('Reed spear').map((l) => l.equipped)).toEqual([true]));
  });

  const bare = (rules: Record<string, unknown>) => () => {
    world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.id !== 'line-pack-coat');
    const warden = world.tables.library_entries.find((e) => e.pack_entry_id === 'lantern-warden')!;
    warden.data = { ...(warden.data as Record<string, unknown>), ...rules };
  };

  // Purpose: armour that the class may not use is not put on and does not ask, though nothing is worn.
  it('puts armour the class may not use in a bag, without asking', async () => {
    const user = await open({ change: bare({ armourAllowed: { types: [], shields: false } }) });
    await press(user, 'Add', 'Waxed coat');
    await waitFor(() => expect(rowSays('Waxed coat')).toBe('You have 1, in the backpack'));
    expect(named('Waxed coat')).toMatchObject([{ equipped: false }]);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  // Purpose: B25: armour that stops the class's casting goes on, a toast says so, and its Undo takes it off.
  it('says when what it put on stops casting, with Undo', async () => {
    const user = await open({ change: bare({ armourAllowed: { types: 'any', shields: true }, spellcasting: { castingType: 'divine', blockedBy: { armour: ['light'], shields: false }, statusName: 'Can’t kindle' } }) });
    await press(user, 'Add', 'Waxed coat');
    await waitFor(() => expect(rowSays('Waxed coat')).toBe('You have 1, worn'));
    const toast = document.querySelector<HTMLElement>('.toast')!;
    expect(words(toast)).toContain('Waxed coat stops');
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(named('Waxed coat')).toMatchObject([{ equipped: false }]));
  });

  // Purpose: magic armour whose base is chosen still asks, once; "Choose later" adds it with none.
  it('asks for the base of a magic armour with its first plus', async () => {
    const eelscale = () => listed('eelscale', 'Eelscale mail', { category: 'armour', slot: 'armour', weightCoin: 100, armour: { acBonus: 1, baseArmour: { choose: ['waxed-coat', 'bog-iron-coat'] } } });
    const user = await open({ change: eelscale });
    await press(user, 'Add', 'Eelscale mail');
    const ask = within(await screen.findByRole('dialog', { name: 'Which base armour?' }));
    expect(ask.getByRole('button', { name: 'Choose later' })).toBeTruthy();
    await user.click(ask.getByRole('radio', { name: /Waxed coat/ }));
    await waitFor(() => expect(named('Eelscale mail')).toMatchObject([{ base_armour_id: 'waxed-coat' }]));
    await press(user, 'More', 'Eelscale mail');
    await waitFor(() => expect(named('Eelscale mail')).toHaveLength(2));
    expect(screen.queryByRole('dialog', { name: 'Which base armour?' })).toBeNull();
  });
});

describe('what Add item lists (#1883)', () => {
  const secret = () => listed('fen-crown', 'Fen crown', { category: 'magic-misc', forSale: false });

  // Purpose: a player sees what is for sale, the GM everything; what the GM adds is given.
  it('lists to a player only what is for sale', async () => {
    await open({ change: secret });
    expect(rowOf('Reed rope')).toBeTruthy();
    expect(rowOf('Fen crown')).toBeUndefined();
  });
  it('lists everything to the GM, whose adds are given', async () => {
    const user = await open({ as: 'gm', change: secret });
    await press(user, 'Add', 'Fen crown');
    await waitFor(() => expect(named('Fen crown')).toMatchObject([{ how_got: 'given' }]));
  });

  // Purpose: the strip of types narrows the list, All shows it whole again; the search narrows by name.
  it('narrows by type and by name', async () => {
    const user = await open();
    const all = rows().length;
    const types = within((await sheet()).getByRole('group', { name: 'Type' }));
    const weapon = types.getAllByRole('button').find((b) => /weapon/i.test(b.textContent ?? ''))!;
    await user.click(weapon);
    expect(weapon.getAttribute('aria-pressed')).toBe('true');
    expect(rows().map((r) => words(r.querySelector('.thing-row__name')))).toEqual(['Bog sling', 'Eel knife', 'Reed spear']);
    await user.click(types.getByRole('button', { name: 'All' }));
    expect(rows()).toHaveLength(all);
    await search(user, 'reed r');
    expect(rows().map((r) => words(r.querySelector('.thing-row__name')))).toEqual(['Reed rope']);
  });

  // Purpose: a thing with no type stands under Other, and that tile and All are two tiles to React (no shared key).
  it('keeps All and the tile of things with no type apart', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const user = await open({ change: () => listed('odd-cup', 'Odd cup', { category: undefined }) });
    const types = within((await sheet()).getByRole('group', { name: 'Type' }));
    await user.click(types.getByRole('button', { name: 'Other' }));
    expect(rows().map((r) => words(r.querySelector('.thing-row__name')))).toEqual(['Odd cup']);
    expect(errors.mock.calls.filter(([said]) => String(said).includes('same key'))).toEqual([]);
  });

  // Purpose: a tap on a row opens the thing to read, its words, weight and cost, and adds nothing.
  it('opens a thing to read from its row', async () => {
    const user = await open();
    await user.click(rowOf('Reed rope').querySelector('.thing-row__open')!);
    const read = within(await screen.findByRole('dialog', { name: 'Reed rope' }));
    expect(read.getByText('Ten yards of twisted reed.')).toBeTruthy();
    expect(read.getByText(/50/)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reed rope' })).toBeNull());
    expect(await sheet()).toBeTruthy();
    expect(written()).toEqual([]);
  });

  // Purpose: 100-P22. A search that finds nothing says so, and the one accent makes that thing: the custom item's
  // form (#1884) opens with the name typed. Add item's quiet button opens the form with no name.
  it('offers to make what the rules do not have', async () => {
    const user = await open();
    await search(user, 'eel hook ');
    expect((await sheet()).queryByRole('button', { name: /^Make/ })).toBeNull();
    await search(user, 'of tin');
    const found = await sheet();
    expect(found.getByRole('status').textContent).toBe('Nothing named “eel hook of tin” in your rules.');
    expect(found.queryByRole('button', { name: 'Custom item' })).toBeNull();
    await user.click(found.getByRole('button', { name: 'Make “eel hook of tin”' }));
    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('eel hook of tin');
    expect(screen.queryByRole('dialog', { name: 'Add item' })).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Add item' }));
    await user.click((await sheet()).getByRole('button', { name: 'Custom item' }));
    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('');
  });
});
