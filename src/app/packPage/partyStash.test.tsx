// @vitest-environment jsdom
// The Party Stash on the new Pack tab (#1881; docs/specs/pack-tab.md, PKT9; page 100, 100-P16 to P19, approved
// 2026-12-22), as a player and the GM use it on the app's own page: a plus takes one, quick taps are one change, a thing's
// pop-up, the coin's boxes and Divide. Its layout is tests/layout/partyStash.spec.ts's. Invented names only (hard rule 2).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, addPackParty } from '../../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { addPackState } from '../../testing/layoutPackStates.ts';
import { addStash,type StashFlag } from '../../testing/layoutStash.ts';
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

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  window.history.replaceState(null, '', '/');
});

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const list = () => screen.findByRole('dialog', { name: 'Party Stash' });
const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === `line-stash-${id}`)!;
const mine = (name: string) => world.tables.inventory_lines.filter((l) => l.actor_id === character && l.name === name);
/** The requests that made changes of this type: a split stack's one request logs a line for each part. */
const events = (type: string) => [...new Set(world.tables.events.filter((e) => e.type === type).map((e) => e.request_id))];
const toast = () => document.querySelector<HTMLElement>('.toast');
const rows = () => [...document.querySelectorAll('.party-stash .thing-row__name')].map(words);
const row = (name: string) => rows().find((r) => r.startsWith(name));
/** Longer than the pause after which the taps are sent. */
const soon = { timeout: 3000 };

/** `row`: the GM's own stash, from the row of packs. */
async function open({ flag = '1', as = 'player', change }: { flag?: StashFlag; as?: 'player' | 'tile' | 'row'; change?: () => void } = {}) {
  character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, '1');
  addPackParty(world, character, '1');
  addStash(world, character, flag);
  change?.();
  world.signInAs(as === 'player' ? sam : gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'player') await openTab(user, 'Pack');
  else {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
  }
  await waitFor(() => expect(document.querySelector('.pack-top')).not.toBeNull());
  if (as === 'tile') await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: P1_CHARACTER }));
  const door = as === 'row' ? within(await screen.findByRole('group', { name: 'Whose pack' })) : within(await waitFor(() => document.querySelector<HTMLElement>('.pack-top')!));
  await user.click(door.getByRole('button', { name: 'Party Stash' }));
  await list();
  return user;
}
/** The GM's Players, Inventory, with one read failing (layoutPackStates.ts). */
async function openInventory(state: string) {
  character = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPackPage(world, character, '1');
  addPackState(world, state);
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Inventory' }));
  return user;
}
type User = Awaited<ReturnType<typeof open>>;
const openThing = async (user: User, name: string) => {
  await user.click(within(await list()).getByRole('button', { name: new RegExp(`^${name}`) }));
  return screen.findByRole('dialog', { name });
};

describe('the Party Stash’s list (#1881)', () => {
  // Purpose: 100-P16. Over the page: the coin first, the loose things by name, then the chest with how full it is and its
  // things; a row says no weight, and each has a plus.
  it('shows the coin, the loose things and each container', async () => {
    await open();
    expect(rows()).toEqual(['40 Gold, 12 Silver', 'Coil of rope', 'Marsh-glass beads ×12', 'Silver ewer', 'Storm flasks ×4', 'Bolt of sailcloth', 'Lamp oil ×6']);
    expect(words(screen.getByRole('button', { name: /^Reed chest/ }))).toBe('Reed chest holds 120 of 500');
    expect(document.querySelector('.party-stash .thing-row__weight, .party-stash .pin-star')).toBeNull();
    expect(within(await list()).getAllByRole('button', { name: /^Take/ })).toHaveLength(7);
    expect(document.querySelector('.pack-top')).not.toBeNull();
  });

  // Purpose: 100-P17. An empty stash says how a thing comes there, and keeps Divide, which says why it can't.
  it('keeps Divide when the stash is empty', async () => {
    const user = await open({ flag: 'empty' });
    expect(words(document.querySelector('.party-stash'))).toBe('Nothing in the stash. Give sends a thing here.');
    await user.click(screen.getByRole('button', { name: 'Divide' }));
    const divide = await screen.findByRole('dialog', { name: 'Divide the stash' });
    await within(divide).findByText('Nothing in the stash.');
    await user.click(within(divide).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText(/^Nothing would move/)).toBeTruthy();
    expect(events('stash.divide')).toHaveLength(0);
  });

  // Purpose: Divide takes the list's place, shares the stash, and comes back to the list, which has less.
  it('divides, and comes back to the list', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Divide' }));
    const divide = await screen.findByRole('dialog', { name: 'Divide the stash' });
    expect(screen.queryByRole('dialog', { name: 'Party Stash' })).toBeNull();
    await user.click(await within(divide).findByRole('button', { name: `${P1_CHARACTER} gets Silver ewer` }));
    await user.click(within(divide).getByRole('button', { name: 'Divide' }));
    await list();
    await waitFor(() => expect(row('Silver ewer')).toBeUndefined());
    expect(mine('Silver ewer')).toHaveLength(1);
  });
});

describe('a plus takes one (#1881)', () => {
  // Purpose: four quick taps on a stack of four are one change with one toast and one Undo; the last takes the row away at
  // once, and Undo puts the four back.
  it('takes four with four quick taps, as one change with one Undo', async () => {
    const user = await open();
    const plus = () => screen.getByRole('button', { name: /^Take (one: )?Storm flasks$/ });
    for (const left of ['Storm flasks ×3', 'Storm flasks ×2', 'Storm flasks']) {
      fireEvent.click(plus());
      expect(row('Storm flasks')).toBe(left);
    }
    fireEvent.click(plus());
    expect(row('Storm flasks')).toBeUndefined();
    await waitFor(() => expect(events('inventory.move')).toHaveLength(1), soon);
    expect(mine('Storm flasks').map((l) => [l.qty, l.container_line_id])).toEqual([[4, null]]);
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(words(toast())).toContain(`${P1_CHARACTER} took Storm flasks ×4. Load 325 of 1,200`);
    await user.click(within(toast()!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(row('Storm flasks')).toBe('Storm flasks ×4'));
    expect(mine('Storm flasks')).toEqual([]);
  });

  // Purpose: the log's own Undo of that one change brings back all that the taps took.
  it('is one line in the log, whose Undo brings back all of it', async () => {
    const user = await open();
    for (let n = 0; n < 3; n += 1) fireEvent.click(screen.getByRole('button', { name: 'Take one: Marsh-glass beads' }));
    await waitFor(() => expect(mine('Marsh-glass beads').map((l) => l.qty)).toEqual([3]), soon);
    await user.click(within(await list()).getByRole('button', { name: 'Close' }));
    await openTab(user, 'Log');
    const line = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.log__line-button')].filter((b) => /beads/.test(words(b)));
      expect(found).toHaveLength(1);
      return found[0]!;
    });
    await user.click(line);
    await user.click(await within(line.closest('li')!).findByRole('button', { name: /^Undo/ }));
    await waitFor(() => expect(lineOf('beads').qty).toBe(12), soon);
    expect(mine('Marsh-glass beads')).toEqual([]);
  });

  // Purpose (#1606, the write limit): twenty quick taps are one write, and nothing is sent while the taps go on.
  it('sends twenty quick taps as one write', async () => {
    await open({ flag: 'long' });
    for (let n = 0; n < 20; n += 1) fireEvent.click(screen.getByRole('button', { name: /^Take one: Glass trade beads/ }));
    expect(events('inventory.move')).toHaveLength(0);
    await waitFor(() => expect(lineOf('beads').qty).toBe(979), soon);
    expect(events('inventory.move')).toHaveLength(1);
  });

  // Purpose: Undo before the taps are sent drops them: nothing is written at all.
  it('drops taps that are not sent yet', async () => {
    const user = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Take one: Lamp oil' }));
    await user.click(within(toast()!).getByRole('button', { name: 'Undo' }));
    expect(row('Lamp oil')).toBe('Lamp oil ×6');
    await new Promise((done) => setTimeout(done, 1300));
    expect(events('inventory.move')).toHaveLength(0);
  });

  // Purpose: a tap on another row, and the ✕, send what waits: nothing tapped is lost.
  it('sends what waits when another row is tapped and when it closes', async () => {
    const user = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Take one: Lamp oil' }));
    fireEvent.click(screen.getByRole('button', { name: 'Take one: Storm flasks' }));
    await user.click(within(await list()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect([mine('Lamp oil').length, mine('Storm flasks').length]).toEqual([1, 1]));
    expect(events('inventory.move')).toHaveLength(2);
  });

  // Purpose: two take the last one at the same time: the second gets nothing, the toast says why, and the row is gone.
  it('tells the second of two who take the last one why it got nothing', async () => {
    await open();
    const ash = world.tables.actors.find((a) => a.name === 'Ash')!.id;
    Object.assign(lineOf('ewer'), { actor_id: ash, location_id: null, version: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Take Silver ewer' }));
    await waitFor(() => expect(toast()?.className).toContain('error'), soon);
    expect(words(toast())).toMatch(/changed this first/);
    await waitFor(() => expect(row('Silver ewer')).toBeUndefined(), soon);
    expect(lineOf('ewer').actor_id).toBe(ash);
  });

  // Purpose: offline a plus says why it waits, and nothing moves.
  it('says why it waits offline', async () => {
    await open();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Take one: Lamp oil' }));
    expect(await screen.findByText(/Taking from the stash needs the party’s latest/)).toBeTruthy();
    expect(row('Lamp oil')).toBe('Lamp oil ×6');
  });

  // Purpose: 108-2 (#2687). Offline the list says "As last seen", for the player and in the GM's own stash. Back online the
  // words stay until the stash is read again, and go with that read, which brings what changed meanwhile.
  it.each(['player', 'row'] as const)('says "As last seen" from offline until it is read again (%s)', async (as) => {
    await open({ as });
    expect(within(await list()).queryByText('As last seen')).toBeNull();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    expect(within(await list()).getByText('As last seen')).toBeTruthy();
    const ash = world.tables.actors.find((a) => a.name === 'Ash')!.id;
    Object.assign(lineOf('ewer'), { actor_id: ash, location_id: null, version: 2 });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    fireEvent(window, new Event('online'));
    expect(row('Silver ewer')).toBe('Silver ewer');
    expect(screen.getByText('As last seen')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('As last seen')).toBeNull(), soon);
    expect(row('Silver ewer')).toBeUndefined();
  });

  // Purpose: 108-2 (#2687). The words also go when the read brings nothing new: a stash nobody touched is not old.
  it.each(['player', 'row'] as const)('drops "As last seen" when nothing changed meanwhile (%s)', async (as) => {
    await open({ as });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    expect(within(await list()).getByText('As last seen')).toBeTruthy();
    const before = rows();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(screen.queryByText('As last seen')).toBeNull(), soon);
    expect(rows()).toEqual(before);
  });

  // Purpose: #2687. An answer drawn before the page's own flag says online is not old: the words go with it, and do not
  // stay for good. (Here the return is heard by the focus alone, so the flag never turns.)
  it('drops "As last seen" for an answer that comes before the page knows it is online', async () => {
    await open();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    expect(within(await list()).getByText('As last seen')).toBeTruthy();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByText('As last seen')).toBeNull(), soon);
  });

  // Purpose: #2687. A player's stash comes from two reads, the things' and the coin's. When either gets no answer on the
  // return, the words stay, also after the pop-up is shut and opened again; they go when both have answered.
  it.each(['scene_for_players', 'pack_for_players'])('keeps "As last seen" while %s gets no answer, shut and opened again too', async (lost) => {
    const user = await open();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let failing = true;
    let failed = 0;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === lost && failing ? ((failed += 1), Promise.resolve({ data: null, error: { message: 'no answer' } })) : rpc(name, args)) as never);
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    // A read sent in the very millisecond of the loss counts as later than it.
    await new Promise((done) => setTimeout(done, 5));
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(failed).toBeGreaterThan(0), soon);
    await new Promise((done) => setTimeout(done, 100));
    expect(within(await list()).getByText('As last seen')).toBeTruthy();
    await user.click(within(await list()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Party Stash' })).toBeNull());
    await user.click(within(document.querySelector<HTMLElement>('.pack-top')!).getByRole('button', { name: 'Party Stash' }));
    expect(within(await list()).getByText('As last seen')).toBeTruthy();
    failing = false;
    await new Promise((done) => setTimeout(done, 300));
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByText('As last seen')).toBeNull(), soon);
  });

  // Purpose: #2687. In the GM's own stash the coin is a read of its own: with no answer to it the old coin stands, and so
  // do the words.
  it('keeps "As last seen" while the GM’s coin gets no answer', async () => {
    await open({ as: 'row' });
    await waitFor(() => expect(row('40 Gold, 12 Silver')).toBeTruthy());
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    await new Promise((done) => setTimeout(done, 5));
    world.failTable('purses', 'no answer');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    fireEvent(window, new Event('online'));
    await new Promise((done) => setTimeout(done, 400));
    expect(row('40 Gold, 12 Silver')).toBeTruthy();
    expect(screen.getByText('As last seen')).toBeTruthy();
    world.failTable('purses', null);
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(screen.queryByText('As last seen')).toBeNull(), soon);
  });

  // Purpose: #2687. Opened with the device offline already, the words are there from the start.
  it('says "As last seen" when it is opened offline', async () => {
    const user = await open();
    await user.click(within(await list()).getByRole('button', { name: 'Close' }));
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    fireEvent(window, new Event('offline'));
    await user.click(within(document.querySelector<HTMLElement>('.pack-top')!).getByRole('button', { name: 'Party Stash' }));
    expect(within(await list()).getByText('As last seen')).toBeTruthy();
  });
});

describe('a thing in the stash (#1881)', () => {
  // Purpose: 100-P18. A tap on a row opens the thing: its words, a Weight line, Take and Give, and no star, place, Drop or
  // act of its own. Take takes it, and the list is back.
  it('opens a thing with its weight, Take and Give', async () => {
    const user = await open();
    const ewer = await openThing(user, 'Silver ewer');
    expect(words(ewer)).toContain('Weight 30');
    expect(words(ewer)).toContain('chip of green glass');
    expect(within(ewer).queryByRole('list', { name: 'Conditions' })).toBeNull();
    expect(within(ewer).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Close', 'Take Silver ewer', 'Give Silver ewer']);
    await user.click(within(ewer).getByRole('button', { name: 'Take Silver ewer' }));
    await list();
    expect(row('Silver ewer')).toBeUndefined();
    await waitFor(() => expect(mine('Silver ewer')).toHaveLength(1));
  });

  // Purpose: what is wrong with a thing is read before it is taken: its name on the row, and its name and words in the
  // pop-up, the person's own condition and the pack's.
  it('says a thing’s conditions on its row and in its pop-up', async () => {
    const user = await open({
      flag: 'long',
      change: () => {
        world.tables.library_entries.push({ id: 'entry-warped', pack_id: 'pack-p1-fen', kind: 'condition', pack_entry_id: 'warped', name: 'Warped', data: { id: 'warped', name: 'Warped', appliesTo: 'item', notes: 'It pulls to the left.' } });
        lineOf('rope').conditions = [{ id: 'warped', name: 'Warped' }];
      },
    });
    const said = (name: string) => words([...document.querySelectorAll('.party-stash .thing-row')].find((r) => words(r).startsWith(name)));
    expect(said('Silver ewer')).toContain('Dented');
    expect(said('Coil of rope')).toContain('Warped');
    const ewer = await openThing(user, 'Silver ewer');
    expect(words(within(ewer).getByRole('list', { name: 'Conditions' }))).toBe('Dented It leaks at the seam.');
    await user.click(within(ewer).getByRole('button', { name: 'Close' }));
    expect(words(within(await openThing(user, 'Coil of rope')).getByRole('list', { name: 'Conditions' }))).toBe('Warped It pulls to the left.');
  });

  // Purpose: a stack's − and + start at all of it, change nothing by themselves, say why at each end, and Take takes that
  // many.
  it('takes as many of a stack as its − and + say', async () => {
    const user = await open();
    const beads = await openThing(user, 'Marsh-glass beads');
    expect(words(beads)).toContain('Weight 1 each, 12 in all');
    const [less, more] = ['Less Marsh-glass beads', 'More Marsh-glass beads'].map((name) => within(beads).getByRole('button', { name }));
    await user.click(more!);
    // The first tap on − closes the words that say there are no more, and takes one off too (#2755).
    expect(document.querySelector('.button-tip')).toBeTruthy();
    await user.click(less!);
    expect(document.querySelector('.button-tip')).toBeNull();
    await user.click(less!);
    expect(lineOf('beads').qty).toBe(12);
    await user.click(within(beads).getByRole('button', { name: 'Take Marsh-glass beads' }));
    await waitFor(() => expect([lineOf('beads').qty, mine('Marsh-glass beads')[0]?.qty]).toEqual([2, 10]));
  });

  // Purpose: a container's name opens it, and Take takes it with all in it; one Undo brings all of it back.
  it('takes a chest with all in it', async () => {
    const user = await open();
    const chest = await openThing(user, 'Reed chest');
    expect(words(chest)).toContain('Weight 170, 50 empty');
    await user.click(within(chest).getByRole('button', { name: 'Take Reed chest' }));
    await list();
    expect(rows()).toEqual(['40 Gold, 12 Silver', 'Coil of rope', 'Marsh-glass beads ×12', 'Silver ewer', 'Storm flasks ×4']);
    await waitFor(() => expect([lineOf('chest'), lineOf('oil'), lineOf('sailcloth')].map((l) => l.actor_id)).toEqual([character, character, character]));
    expect(lineOf('oil').container_line_id).toBe('line-stash-chest');
    expect(words(toast())).toContain('Load 455 of 1,200');
    await user.click(within(toast()!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(row('Lamp oil')).toBe('Lamp oil ×6'));
  });

  // Purpose: Give hands a thing from the stash to a friend, and the list is back.
  it('gives a thing to a friend', async () => {
    const user = await open();
    await user.click(within(await openThing(user, 'Coil of rope')).getByRole('button', { name: 'Give Coil of rope' }));
    await user.click(await screen.findByRole('radio', { name: /^Ash/ }));
    await user.click(screen.getByRole('button', { name: /^Give/ }));
    const ash = world.tables.actors.find((a) => a.name === 'Ash')!.id;
    await waitFor(() => expect(lineOf('rope').actor_id).toBe(ash));
    await waitFor(() => expect(row('Coil of rope')).toBeUndefined());
  });

  // Purpose (hard rule 5): a wand nobody knows has a plain icon and says no kind, to a player.
  it('keeps the kind of an unknown thing from a player', async () => {
    const user = await open({ flag: 'long' });
    const icon = (name: string) => [...document.querySelectorAll('.party-stash .thing-row')].find((r) => words(r).startsWith(name))!.querySelector('.thing-row__icon')!;
    expect(icon('Pale stick').innerHTML).toBe(icon('Coil of rope').innerHTML);
    expect(icon('Pale stick').className).not.toContain('magic');
    expect(words(await openThing(user, 'Pale stick'))).not.toMatch(/wand|charge/i);
  });
});

describe('the coin in the stash (#1881)', () => {
  // Purpose: 100-P19. The plus opens the boxes with the stash's coin and what the taker has; too much says so; Take moves
  // it, and the list has less.
  it('takes coin from its boxes', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Take coin' }));
    const coin = await screen.findByRole('dialog', { name: 'Coin in the stash' });
    expect(words(coin)).toMatch(/40 Gold.*You have 12.*12 Silver.*You have 30/);
    const [gold] = within(coin).getAllByRole('textbox');
    const take = within(coin).getByRole('button', { name: 'Take' });
    await user.type(gold!, '41');
    await user.click(take);
    expect(words(coin)).toContain('The stash has 40 Gold.');
    await user.clear(gold!);
    await user.type(gold!, '15');
    await user.click(take);
    await list();
    await waitFor(() => expect(row('25 Gold, 12 Silver')).toBeTruthy());
    expect(world.tables.purses.find((p) => p.actor_id === character)!.coins).toMatchObject({ gp: 27 });
  });
});

describe('the GM’s own stash (#1881)', () => {
  // Purpose: from the row of packs there is no character: no plus on any row, the coin opens nothing, and a thing has Give
  // alone, with no − and +.
  it('has no plus, and Give alone', async () => {
    const user = await open({ as: 'row' });
    expect(within(await list()).queryByRole('button', { name: /^Take/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /40 Gold/ })).toBeNull();
    const flasks = await openThing(user, 'Storm flasks');
    expect(words(flasks)).toContain('4 in the stash');
    expect(within(flasks).queryByRole('button', { name: /^(Take|Less|More|Drop)/ })).toBeNull();
    expect(within(flasks).getByRole('button', { name: 'Give Storm flasks' })).toBeTruthy();
  });

  // Purpose: with its coin not read the stash says so, lists its things, and never says that it holds nothing.
  it('says when its coin can’t be read', async () => {
    await open({ as: 'row', change: () => addPackState(world, 'stashCoin') });
    expect(await within(await list()).findByText('The stash’s coin couldn’t be read.')).toBeTruthy();
    expect(within(await list()).getByRole('button', { name: /^Storm flasks/ })).toBeTruthy();
    expect(words(await list())).not.toContain('Nothing in the stash');
  });

  // Purpose: "Whose pack" that can't be read says so, and what to do.
  it('says when Whose pack can’t be read', async () => {
    await openInventory('whose');
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t open the pack. Check your connection and try again.');
    expect(document.querySelector('.pack-page')).toBeNull();
  });

  // Purpose: the stash that can't be read says so over the page, where the GM's tap was, not under the whole pack.
  it('says over the page when the stash can’t be read', async () => {
    const user = await openInventory('whoseStash');
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Party Stash' }));
    const said = await screen.findByText('Couldn’t open the pack. Check your connection and try again.');
    expect(said.compareDocumentPosition(document.querySelector('.pack-page')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Party Stash' })).toBeNull();
  });

  // Purpose: from a character's own page the GM takes for that character, and quick taps still join off the campaign store.
  it('takes for the character whose page it is', async () => {
    await open({ as: 'tile' });
    for (let n = 0; n < 2; n += 1) fireEvent.click(await screen.findByRole('button', { name: 'Take one: Storm flasks' }));
    expect(row('Storm flasks')).toBe('Storm flasks ×2');
    await waitFor(() => expect(mine('Storm flasks').map((l) => l.qty)).toEqual([2]), soon);
    expect(events('inventory.move')).toHaveLength(1);
    await waitFor(() => expect(row('Storm flasks')).toBe('Storm flasks ×2'));
  });
});
