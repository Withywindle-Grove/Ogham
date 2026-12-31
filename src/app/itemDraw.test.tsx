// @vitest-environment jsdom
// Draw (#1886; docs/specs/pack-tab.md, PKT5; pkb-37; page 100, 100-P30 to P32), as a player uses it on the app's own
// page: a thing with a table of its own to use, its list of rows by name, then one row read alone. Who the database
// answers is itemTable.scenario.ts's; the layout is tests/layout/itemDraw.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addLeft } from '../testing/layoutPlayerLeft.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { rowWords } from './ItemDraw.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const DECK = 'Deck of the drowned court';
let world: FakeWorld;
let gm = '';
let sam = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function open({ change, as = 'player' }: { change?: () => void; as?: 'player' | 'gm' } = {}) {
  addLeft(world, await addP1Character(world, { gm, sam, fenPack, head: 'spells' }), 'draw');
  change?.();
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await waitFor(() => expect(document.querySelector('.player-page .player-left--pins')).not.toBeNull());
  return user;
}
type User = ReturnType<typeof userEvent.setup>;

async function openThing(user: User, name: string) {
  const from = [...document.querySelectorAll<HTMLElement>('.player-page .hand-row__open')].find((e) => e.textContent?.includes(name))!;
  await user.click(from);
  return screen.findByRole('dialog', { name });
}
/** Opens the thing and taps its Draw. */
async function openList(user: User, name: string) {
  await user.click(await within(await openThing(user, name)).findByRole('button', { name: `Draw from ${name}` }));
  return screen.findByRole('dialog', { name: `Draw from ${name}` });
}
const left = (dialog: HTMLElement) => dialog.querySelector('.thing-popup__left')?.textContent?.trim();
/** Long enough for the read behind Draw to have answered. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('Draw on a deck (100-P30 to P32)', () => {
  // Purpose: the button stands beside the number of cards; the list has every card by name with its suit as the small
  // line, and no card's words; a tap reads that card alone, with its source; Draw another goes back; ✕ goes to the page.
  it('opens the list by name, then the one card tapped, and back', async () => {
    const user = await open();
    const thing = await openThing(user, DECK);
    const button = await within(thing).findByRole('button', { name: `Draw from ${DECK}` });
    expect(left(thing)).toBe('18 cards');
    await user.click(button);
    const list = await screen.findByRole('dialog', { name: `Draw from ${DECK}` });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(list.querySelector('.item-draw__how')?.textContent).toBe('Draw a real card');
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(18);
    expect(rows[1]!.textContent).toBe('The Ferryman Queen of cups');
    expect(list.textContent).not.toContain('A boat waits');
    await user.click(within(list).getByRole('button', { name: 'The Ferryman Queen of cups' }));
    const card = await screen.findByRole('dialog', { name: 'The Ferryman' });
    expect(left(card)).toBe('Queen of cups');
    expect(await within(card).findByText(/A boat waits for you/)).toBeTruthy();
    expect(card.querySelector('.book-source')?.textContent).toContain('p. 61');
    expect(card.textContent).not.toContain('The Heron');
    await user.click(within(card).getByRole('button', { name: 'Draw another' }));
    await screen.findByRole('dialog', { name: `Draw from ${DECK}` });
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // Purpose: drawing writes nothing: no event, and the thing's line is as it was.
  it('stores and logs nothing', async () => {
    const user = await open();
    const before = JSON.stringify([world.tables.events, world.tables.inventory_lines]);
    const list = await openList(user, DECK);
    await user.click(within(list).getByRole('button', { name: /The Heron/ }));
    await screen.findByText('The Heron does what it says at once.');
    expect(JSON.stringify([world.tables.events, world.tables.inventory_lines])).toBe(before);
  });
});

// Purpose: a table with a die says the die to roll, its small line is the number, and its other cells are read under
// their columns' names.
it('says which die to roll for a table that has one', async () => {
  const user = await open();
  const thing = await openThing(user, 'Bog bag');
  await within(thing).findByRole('button', { name: 'Draw from Bog bag' });
  expect(left(thing)).toBe('2 rows');
  await user.click(within(thing).getByRole('button', { name: 'Draw from Bog bag' }));
  const list = await screen.findByRole('dialog', { name: 'Draw from Bog bag' });
  expect(list.querySelector('.item-draw__how')?.textContent).toBe('Roll d4');
  expect(within(list).getAllByRole('listitem').map((r) => r.textContent)).toEqual(['A wet boot (left) 1–2', 'A live eel 3–4']);
  await user.click(within(list).getByRole('button', { name: /A live eel/ }));
  const row = await screen.findByRole('dialog', { name: 'A live eel' });
  await within(row).findByText('Weight');
  expect(left(row)).toBe('3–4');
  expect(row.querySelector('.book-line')?.textContent).toBe('Weight Heavy');
});

// Purpose: a thing with charges and a table keeps its own act: both counts are said, and Draw stands after the act.
it('stands after the thing’s own act', async () => {
  const user = await open({ change: () => Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-left-deck')!, { charges_left: 3, item_data: { charges: { initial: '2d4' } } }) });
  const thing = await openThing(user, DECK);
  await within(thing).findByRole('button', { name: `Draw from ${DECK}` });
  expect([...thing.querySelectorAll('.thing-popup__now button')].map((b) => b.textContent)).toEqual(['Use a charge', 'Draw']);
  expect(left(thing)).toMatch(/3 charges left, 18 cards$/);
});

// Purpose: a row's words in the pack's blocks are drawn as blocks, and a link in them reads as its label, never a mark.
it('reads a row’s blocks, a link in them as its words', async () => {
  const user = await open({
    change: () => {
      const deck = world.tables.library_entries.find((e) => e.id === 'entry-left-deck-rows')!.data as { rows: Record<string, unknown>[] };
      deck.rows[0] = { key: 'The Heron', text: { blocks: [{ h: 'At once' }, { p: 'You hold a [[item:reed-spear|reed spear]].' }] } };
    },
  });
  await user.click(within(await openList(user, DECK)).getByRole('button', { name: 'The Heron' }));
  const card = await screen.findByRole('dialog', { name: 'The Heron' });
  expect((await within(card).findByText('At once')).tagName).toBe('H3');
  expect(within(card).getByText('You hold a reed spear.')).toBeTruthy();
});

describe('who has the button', () => {
  // Purpose: a holder who does not know the thing's true name has no Draw.
  it('is not there before the true name is told', async () => {
    const user = await open();
    const thing = await openThing(user, 'Damp cards');
    await settled();
    expect(within(thing).queryByRole('button', { name: /^Draw/ })).toBeNull();
  });

  // Purpose: the GM's view as the player has the player's Draw, and none where the player does not know the name,
  // though the database would answer the GM.
  it('is in the GM’s view as the player as the player has it', async () => {
    const user = await open({ as: 'gm' });
    const veiled = await openThing(user, 'Damp cards');
    await settled();
    expect(within(veiled).queryByRole('button', { name: /^Draw/ })).toBeNull();
    await user.click(within(veiled).getByRole('button', { name: 'Close' }));
    expect(await within(await openThing(user, DECK)).findByRole('button', { name: `Draw from ${DECK}` })).toBeTruthy();
  });

  // Purpose: the name told is enough, though the rest of the thing is still hidden.
  it('is there once the true name is told', async () => {
    const user = await open({ change: () => Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-left-veiled')!, { name: 'Deck of drowned moons', revealed_fields: ['name'] }) });
    expect(await within(await openThing(user, 'Deck of drowned moons')).findByRole('button', { name: 'Draw from Deck of drowned moons' })).toBeTruthy();
  });

  // Purpose: a table that says what was found gives the player no Draw, and a thing with no table is not asked about.
  it('is not there for a table that is not for use, and a thing with no table is not asked about', async () => {
    const rpc = vi.spyOn(world.db, 'rpc');
    const asked = () => rpc.mock.calls.filter(([name]) => String(name) === 'item_table').length;
    const user = await open({
      change: () => {
        Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-left-deck-rows')!.data as object, { uses: ['treasure.itemFound'] });
        delete (world.tables.library_entries.find((e) => e.id === 'entry-left-bag')!.data as { refs?: unknown }).refs;
      },
    });
    const bag = await openThing(user, 'Bog bag');
    await settled();
    expect(within(bag).queryByRole('button', { name: /^Draw/ })).toBeNull();
    expect(asked()).toBe(0);
    await user.click(within(bag).getByRole('button', { name: 'Close' }));
    const deck = await openThing(user, DECK);
    await waitFor(() => expect(asked()).toBe(1));
    await settled();
    expect(within(deck).queryByRole('button', { name: /^Draw/ })).toBeNull();
  });
});

// Purpose: a card that can't be read says so, and Try again reads it.
it('says a card could not be opened, and reads it on Try again', async () => {
  const user = await open();
  const list = await openList(user, DECK);
  const rpc = vi.spyOn(world.db, 'rpc').mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } } as never);
  await user.click(within(list).getByRole('button', { name: /The Ferryman/ }));
  expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t open the card. Check your connection and try again.');
  rpc.mockRestore();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/A boat waits for you/)).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

// Purpose: what stands in brackets at the end of a card's name is its small line, only there and only when a name is
// left; a row with a die keeps its name whole and its small line is the roll; a row with no name to read has its place.
it.each([
  [{ at: 0, roll: null, name: 'The Heron (King of cups)' }, null, { name: 'The Heron', small: 'King of cups' }],
  [{ at: 0, roll: null, name: 'The (old) Heron' }, null, { name: 'The (old) Heron', small: null }],
  [{ at: 0, roll: null, name: '(King of cups)' }, null, { name: '(King of cups)', small: null }],
  [{ at: 0, roll: '1–2', name: 'A wet boot (left)' }, 'd4', { name: 'A wet boot (left)', small: '1–2' }],
  [{ at: 2, roll: null, name: null }, null, { name: 'Card 3', small: null }],
  [{ at: 2, roll: '5', name: null }, 'd6', { name: 'Row 3', small: '5' }],
])('names a row %j with the die %s', (row, die, words) => {
  expect(rowWords(row, die)).toEqual(words);
});
