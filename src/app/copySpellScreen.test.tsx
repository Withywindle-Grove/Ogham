// @vitest-environment jsdom
// Copy a spell (specs/magic-tab.md, MGT10, #999; page 104, frames 104-D6 to D10, Q10 and Q11, approved 2026-12-24),
// rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the Fen Rules and Wenna,
// a level 1 Reed-reader with two spells a day of level 1. Each test's purpose stands above it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;
interface Thing {
  id: string;
  name: string;
  spells: string[];
  category?: string;
  qty?: number;
  identified?: boolean;
  approval?: string;
}

const REED_SCROLL: Thing = { id: 'reed-scroll', name: 'Reed scroll', spells: ['reed-hum'] };

/** Wenna on her Magic tab. `scrollCopy`: the class's rule for a copy, null for none; `roll`: the book rule has a chance. */
async function wenna({
  scrollCopy = { onFailure: 'nextLevel', note: 'The ink of the scroll fades.' },
  roll = true,
  things = [REED_SCROLL],
  books = [{ name: 'Mossy ledger', state: null, spells: ['glimmer'] }],
  failures = [],
  asGm = false,
  openTable = true,
  asSwitch = false,
  learning = [{ key: '≤12', values: ['30%', '1'] }, { key: '13+', values: ['65%', '2'] }],
}: {
  /** The copy table's rows; Wenna has INT 14. */
  learning?: { key: string; values: string[] }[];
  /** The book rule's choices are `off` and `on`, in place of the words standard and advanced. */
  asSwitch?: boolean;
  /** The copy table is marked open to players. */
  openTable?: boolean;
  /** The GM, looking at Wenna's Magic tab: read off the player's store. */
  asGm?: boolean;
  scrollCopy?: Record<string, unknown> | null;
  roll?: boolean;
  things?: Thing[];
  books?: { name: string; state: string | null; spells: string[] }[];
  failures?: { spell: string; again: number | null }[];
} = {}): Promise<User> {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-12-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'INT', short: 'Wits', name: 'Wits' }], saveCategories: [{ key: 'S', name: 'Save vs spells', short: 'Spells' }] });
  entry('class', 'reed-reader', 'Reed-reader', {
    spellcasting: { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy', ...(scrollCopy ? { scrollCopy } : {}) },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { S: 13 }, spellSlots: [2] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  for (const [id, name] of [['glimmer', 'Glimmer'], ['reed-hum', 'Reed hum'], ['mud-wink', 'Mud wink'], ['heron-eye', 'Heron eye'], ['bog-prayer', 'Bog prayer']] as const) entry('spell', id, name, { range: '30 ft', notes: `The words of ${name}.` });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer', 'reed-hum', 'mud-wink'] }, { level: 2, spells: ['heron-eye'] }] });
  const choice = roll ? { id: 'advanced-books', name: 'Advanced books', tableId: 'book-learning', ability: 'INT', chanceColumn: 'Copy chance', capColumn: 'Spells a level', notes: 'Roll to learn the spell.' } : { id: 'standard', name: 'Standard books' };
  if (asSwitch) choice.id = roll ? 'on' : 'off';
  entry('option', 'fen-books', 'Book learning', { ruleKey: 'spell-books', default: choice.id, choices: asSwitch ? [choice, { id: roll ? 'off' : 'on', name: 'The other' }] : [choice] });
  // Open to players, as a pack marks it: without the mark the table is the GM's, and no chance shows.
  entry('table', 'book-learning', 'Book learning', { ...(openTable ? { gmOnly: false } : {}), columns: ['Copy chance', 'Spells a level'], rows: learning });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Wenna Rook', { ownerId: me });
  const inHand = [...new Set(books.filter((b) => b.state === null).flatMap((b) => b.spells))];
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 1, hp_current: 6, hp_max: 6, fields: { INT: 14 }, classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }], spell_book: inHand, creation: {} });
  const at = '2026-12-18T12:00:00Z';
  books.forEach((book, i) => world.tables.spell_books.push({ id: `book-${i + 1}`, campaign_id: campaign, actor_id: actor, ...book, place: i + 1, undone: false, created_at: at, updated_at: at }));
  failures.forEach((f, i) => world.tables.spell_failures.push({ id: `failure-${i + 1}`, campaign_id: campaign, actor_id: actor, spell: f.spell, again_at_level: f.again, undone: false, created_at: at, updated_at: at }));
  things.forEach((thing) => {
    const category = thing.category ?? 'scroll';
    world.tables.inventory_lines.push({
      id: `line-${thing.id}`, campaign_id: campaign, actor_id: actor, location_id: null, library_entry_id: null, name: thing.name, category, weight_coin: 1, slots: null, stack: 10, qty: thing.qty ?? 1,
      container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: { id: thing.id, name: thing.name, category, spells: thing.spells }, source_pack_id: null, source_entry_id: null,
      charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: thing.approval ?? 'approved', identified: thing.identified ?? true,
      appears_as: null, noticed: false, revealed_fields: [], per_units: 1, version: 1, created_at: at,
    });
  });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(asGm ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (asGm) {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: /^Open Wenna.*magic$/ }));
  } else await openTab(user, 'Magic');
  await user.click(await screen.findByRole('button', { name: /^Grimoire/ }));
  await screen.findByRole('dialog', { name: /^Spell books?$/ });
  return user;
}

const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }));
async function openList(user: User) {
  await user.click(screen.getByRole('button', { name: 'Copy a spell' }));
  return dialog('Copy a spell');
}
async function openRoll(user: User, spell = 'Reed hum') {
  await user.click((await openList(user)).getByRole('button', { name: `Copy ${spell}` }));
  return dialog(spell);
}
const copies = () => world.tables.events.filter((e) => e.type === 'spellBook.copy');
const bookOf = (n: number) => world.tables.spell_books.find((b) => b.id === `book-${n}`)!.spells;

describe('Copy a spell: what there is to copy from (104-D6)', () => {
  // Purpose: hard rule 5. A thing that is not identified shows nowhere here, not its name and not its spell, even when
  // the device was sent both (as a GM's is).
  it('leaves out a thing that is not identified, and one that waits for the GM’s yes', async () => {
    const user = await wenna({
      things: [REED_SCROLL, { id: 'damp-scroll', name: 'Damp scroll', spells: ['mud-wink'], identified: false }, { id: 'asked-scroll', name: 'Asked scroll', spells: ['mud-wink'], approval: 'pending' }],
    });
    const list = await openList(user);
    expect(await list.findByRole('region', { name: 'Reed scroll' })).toBeTruthy();
    expect(list.queryByText('Damp scroll')).toBeNull();
    expect(list.queryByText('Asked scroll')).toBeNull();
    expect(list.queryByText('Mud wink')).toBeNull();
  });

  // Purpose: with only an unidentified thing the list reads as empty: no hint that something holds a spell.
  it('says that there is nothing to copy from, with an unidentified scroll in the pack', async () => {
    const user = await wenna({ things: [{ id: 'damp-scroll', name: 'Damp scroll', spells: ['mud-wink'], identified: false }] });
    const list = await openList(user);
    expect(await list.findByText('Nothing to copy from. A scroll or a spell book in your pack shows here.')).toBeTruthy();
    expect(list.queryByText('Damp scroll')).toBeNull();
  });

  // Purpose: hard rule 5 on the GM's device, which reads the pack itself and holds the unidentified scroll whole: the
  // GM may be showing the screen to the player, so the list says no word of it either.
  it('shows the GM no unidentified thing', async () => {
    const user = await wenna({ asGm: true, things: [REED_SCROLL, { id: 'damp-scroll', name: 'Damp scroll', spells: ['mud-wink'], identified: false }] });
    const list = await openList(user);
    expect(await list.findByRole('region', { name: 'Reed scroll' })).toBeTruthy();
    expect(list.queryByText('Damp scroll')).toBeNull();
    expect(list.queryByText('Mud wink')).toBeNull();
  });

  // Purpose: a pack that couldn't be read says so, never "Nothing to copy from", and Try again reads it.
  it('says that the pack could not be read, and reads it again', async () => {
    const user = await wenna({ asGm: true });
    const from = world.db.from.bind(world.db);
    let down = true;
    const failing: object = new Proxy({}, { get: (_, key) => (key === 'then' ? (done: (answer: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failing) });
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (down && table === 'inventory_lines' ? failing : from(table as never))) as never);
    const list = await openList(user);
    expect(await list.findByText('Couldn’t read what you carry.')).toBeTruthy();
    expect(list.queryByText(/^Nothing to copy from/)).toBeNull();
    down = false;
    await user.click(list.getByRole('button', { name: 'Try again' }));
    expect(await list.findByRole('region', { name: 'Reed scroll' })).toBeTruthy();
  });

  // Purpose: a spell that can't be copied keeps its place, its plus stays tappable and says why, and stores nothing (hr10-1).
  it('says why each grey plus is grey, and opens no roll', async () => {
    const user = await wenna({
      things: [{ id: 'long-scroll', name: 'Long scroll', spells: ['glimmer', 'reed-hum', 'mud-wink', 'bog-prayer', 'heron-eye'] }],
      failures: [{ spell: 'reed-hum', again: null }, { spell: 'mud-wink', again: 2 }],
    });
    const list = await openList(user);
    expect(await list.findByText('Can never learn')).toBeTruthy();
    expect(list.getByText('Try again at level 2')).toBeTruthy();
    for (const [spell, title, why] of [
      ['Glimmer', 'You know Glimmer', 'It is in one of your spell books.'],
      ['Reed hum', 'You can never learn Reed hum', 'You failed to copy it before.'],
      ['Mud wink', 'You can’t copy Mud wink yet', 'You failed to copy it before. Try again at level 2.'],
      ['Bog prayer', 'You can’t copy Bog prayer', 'It is not on your class’s spell list.'],
      ['Heron eye', 'You can’t copy Heron eye yet', 'You can’t cast level 2 spells yet.'],
    ] as const) {
      const plus = list.getByRole('button', { name: `Copy ${spell}` });
      expect(plus.getAttribute('aria-disabled')).toBe('true');
      expect(plus.hasAttribute('disabled')).toBe(false);
      await user.click(plus);
      expect(await screen.findByText(title)).toBeTruthy();
      expect(screen.getByText(why)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
      await user.keyboard('{Escape}');
    }
    expect(copies()).toHaveLength(0);
  });

  // Purpose: a spell read from the list is only to read: it has no Cast and no copy of its own.
  it('opens a spell to read, with no Cast', async () => {
    const user = await wenna();
    await user.click(await (await openList(user)).findByRole('button', { name: /^Reed hum/ }));
    const spell = await dialog('Reed hum');
    expect(spell.getByText('The words of Reed hum.')).toBeTruthy();
    expect(spell.queryByRole('button', { name: /^Cast|Copied/ })).toBeNull();
  });
});

describe('Copy a spell: the tile (104-D1)', () => {
  // Purpose: a class whose rules give no copy has no tile, so no player is led to one.
  it('is not there for a class with no rule for a copy', async () => {
    await wenna({ scrollCopy: null });
    expect(screen.queryByRole('button', { name: 'Copy a spell' })).toBeNull();
  });

  // Purpose: where a copy takes downtime the tile says that downtime is not in the app, and opens and stores nothing (MGT11).
  it('says that downtime is not in the app yet, where a copy takes downtime', async () => {
    const user = await wenna({ scrollCopy: { when: 'downtime' } });
    await user.click(screen.getByRole('button', { name: 'Copy a spell' }));
    expect(await screen.findByText('Downtime is not in the app yet.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Copy a spell' })).toBeNull();
    expect(copies()).toHaveLength(0);
  });
});

describe('Copy a spell: the roll (104-D7, 104-D10)', () => {
  // Purpose: the chance and the rule's words show; Copied puts the spell in the chosen book, uses the scroll up and shows the books.
  it('Copied: the spell joins the book and the scroll is used up', async () => {
    const user = await wenna();
    const roll = await openRoll(user);
    expect(roll.getAllByText('65%')).toHaveLength(2);
    expect(roll.getByText('or lower')).toBeTruthy();
    expect(roll.getByText('Roll to learn the spell.')).toBeTruthy();
    expect(roll.getByText('The ink of the scroll fades.')).toBeTruthy();
    await user.click(roll.getByRole('button', { name: 'Copied' }));
    const books = await dialog('Spell book');
    expect(await books.findByRole('button', { name: /^Reed hum/ })).toBeTruthy();
    expect(bookOf(1)).toEqual(['glimmer', 'reed-hum']);
    expect(world.tables.inventory_lines).toHaveLength(0);
    // The pack is read again, so the scroll is gone from the list too.
    const list = await openList(user);
    expect(await list.findByText(/^Nothing to copy from/)).toBeTruthy();
  });

  // Purpose: Failed goes back to the list, where the row says what the failure did, for each of the three rules.
  it.each([
    ['never', 'Can never learn', null],
    ['nextLevel', 'Try again at level 2', 2],
    ['again', null, undefined],
  ] as const)('Failed, where the rule is %s: the list says %s', async (onFailure, words, again) => {
    const user = await wenna({ scrollCopy: { onFailure }, things: [{ ...REED_SCROLL, qty: 2 }] });
    await user.click((await openRoll(user)).getByRole('button', { name: 'Failed' }));
    const list = await dialog('Copy a spell');
    if (words) expect(await list.findByText(words)).toBeTruthy();
    await waitFor(() => expect(list.getByRole('button', { name: 'Copy Reed hum' }).getAttribute('aria-disabled')).toBe(words ? 'true' : null));
    expect(world.tables.spell_failures.map((f) => f.again_at_level)).toEqual(again === undefined ? [] : [again]);
    expect(bookOf(1)).toEqual(['glimmer']);
    expect(world.tables.inventory_lines[0]!.qty).toBe(1);
  });

  // Purpose: under the advanced rule a table that the player's device lacks (the pack left it the GM's) hides the chance,
  // never the roll: Failed stays, and works, because the database reads the table itself.
  it('keeps Failed where the rule rolls and the device lacks its table', async () => {
    const user = await wenna({ openTable: false, scrollCopy: { onFailure: 'never' }, things: [{ ...REED_SCROLL, qty: 2 }] });
    const roll = await openRoll(user);
    expect(roll.queryByText('or lower')).toBeNull();
    expect(roll.getByText('Roll to learn the spell.')).toBeTruthy();
    expect(roll.getByRole('button', { name: 'Copied' })).toBeTruthy();
    await user.click(roll.getByRole('button', { name: 'Failed' }));
    expect(await (await dialog('Copy a spell')).findByText('Can never learn')).toBeTruthy();
    expect(bookOf(1)).toEqual(['glimmer']);
  });

  // Purpose: an open table that gives the score no chance has no roll, and the database refuses a failure there (#2225):
  // Failed is not offered, and Copied works.
  it.each([
    ['no row', [{ key: '≤12', values: ['30%', '1'] }]],
    ['a cell with no figure', [{ key: '13+', values: ['—', '2'] }]],
  ])('has Copied alone where the open table has %s for the score', async (_, learning) => {
    const user = await wenna({ learning });
    const roll = await openRoll(user);
    expect(roll.queryByText('or lower')).toBeNull();
    expect(roll.queryByRole('button', { name: 'Failed' })).toBeNull();
    await user.click(roll.getByRole('button', { name: 'Copied' }));
    await waitFor(() => expect(bookOf(1)).toEqual(['glimmer', 'reed-hum']));
  });

  // Purpose: a rule with no roll can't fail, so there is no chance and no Failed.
  it('has Copied alone where the rule has no roll', async () => {
    const user = await wenna({ roll: false });
    const roll = await openRoll(user);
    expect(roll.queryByText('or lower')).toBeNull();
    expect(roll.queryByRole('button', { name: 'Failed' })).toBeNull();
    await user.click(roll.getByRole('button', { name: 'Copied' }));
    await waitFor(() => expect(bookOf(1)).toEqual(['glimmer', 'reed-hum']));
  });

  // Purpose: a pack whose rule is a switch shows the same: `on` has the chance and Failed.
  it('shows the chance and Failed where the pack’s rule is a switch that is on', async () => {
    const roll = await openRoll(await wenna({ asSwitch: true }));
    expect(roll.getAllByText('65%')).toHaveLength(2);
    expect(roll.getByRole('button', { name: 'Failed' })).toBeTruthy();
  });

  // Purpose: `off` is the standard rule: Copied alone, and a book is full at the spells a day.
  it('has Copied alone and the standard limit where the pack’s rule is a switch that is off', async () => {
    const user = await wenna({ asSwitch: true, roll: false, books: [{ name: 'Mossy ledger', state: null, spells: ['glimmer', 'mud-wink'] }] });
    const roll = await openRoll(user);
    expect(roll.queryByRole('button', { name: 'Failed' })).toBeNull();
    await user.click(roll.getByRole('button', { name: 'Copied' }));
    expect(await screen.findByText('No room in your spell books')).toBeTruthy();
  });

  // Purpose: the first book with room is chosen, a lost one is not offered, and a full one says why and is not chosen.
  it('chooses the first book with room, leaves a lost one out, and says that a full one is full', async () => {
    const user = await wenna({
      books: [
        { name: 'Torn folio', state: 'lost', spells: [] },
        { name: 'Mossy ledger', state: null, spells: ['glimmer', 'mud-wink'] },
        { name: 'Grey folio', state: null, spells: [] },
        { name: 'Eel-skin book', state: null, spells: [] },
      ],
    });
    const roll = await openRoll(user);
    const offered = within(roll.getByRole('group', { name: 'Copy into' }));
    expect(offered.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Mossy ledger, full', 'false'], ['Grey folio', 'true'], ['Eel-skin book', 'false']]);
    await user.click(offered.getByRole('button', { name: /^Mossy ledger/ }));
    expect(await screen.findByText('Mossy ledger is full')).toBeTruthy();
    expect(screen.getByText('It has no room for one more level 1 spell.')).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click((await dialog('Reed hum')).getByRole('button', { name: 'Eel-skin book' }));
    await user.click((await dialog('Reed hum')).getByRole('button', { name: 'Copied' }));
    await waitFor(() => expect(bookOf(4)).toEqual(['reed-hum']));
    expect(bookOf(3)).toEqual([]);
  });

  // Purpose: with nowhere to write, the answers stay tappable, say why and store nothing.
  it.each([
    ['no book at hand', [{ name: 'Torn folio', state: 'lost', spells: [] }], 'No spell book to copy into'],
    ['every book full', [{ name: 'Mossy ledger', state: null, spells: ['glimmer', 'mud-wink'] }], 'No room in your spell books'],
  ])('says why it can’t copy with %s', async (_, books, title) => {
    const user = await wenna({ books });
    await user.click((await openRoll(user)).getByRole('button', { name: 'Copied' }));
    expect(await screen.findByText(title)).toBeTruthy();
    expect(copies()).toHaveLength(0);
    expect(world.tables.inventory_lines).toHaveLength(1);
  });

  // Purpose: a double tap is one copy: one scroll of two is used up.
  it('makes one copy of two quick taps', async () => {
    const user = await wenna({ things: [{ ...REED_SCROLL, qty: 2 }] });
    await user.dblClick((await openRoll(user)).getByRole('button', { name: 'Copied' }));
    await waitFor(() => expect(bookOf(1)).toEqual(['glimmer', 'reed-hum']));
    await dialog('Spell book');
    expect(world.tables.inventory_lines[0]!.qty).toBe(1);
  });

  // Purpose: a copy whose answer was lost is sent again with its own request id, so the database makes it once.
  it('sends the same request again after a lost answer', async () => {
    const user = await wenna({ things: [{ ...REED_SCROLL, qty: 2 }] });
    const roll = await openRoll(user);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let lose = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      const sent = rpc(name, args);
      if (name !== 'copy_spell' || !lose) return sent;
      lose = false;
      return Object.assign(Promise.resolve(sent).then(() => ({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' } })), { setHeader: () => sent });
    }) as never);
    await user.click(roll.getByRole('button', { name: 'Copied' }));
    if (screen.queryByRole('button', { name: 'Copied' })) {
      await user.keyboard('{Escape}');
      const again = screen.queryByRole('button', { name: 'Copied' });
      if (again) await user.click(again);
    }
    await waitFor(() => expect(bookOf(1)).toEqual(['glimmer', 'reed-hum']));
    expect(world.tables.inventory_lines[0]!.qty).toBe(1);
  });

  // Purpose: a scroll given away while the roll is open is refused in the database's words, and nothing is written.
  it('says it when the scroll is gone', async () => {
    const user = await wenna();
    const roll = await openRoll(user);
    world.tables.inventory_lines.splice(0);
    await user.click(roll.getByRole('button', { name: 'Copied' }));
    expect(await screen.findByText(/This character carries nothing that holds that spell/)).toBeTruthy();
    expect(bookOf(1)).toEqual(['glimmer']);
  });

  // Purpose: each ✕ goes one step back: from the roll to the list, from the list to the books.
  it('closes one step at a time', async () => {
    const user = await wenna();
    await user.click((await openRoll(user)).getByRole('button', { name: 'Close' }));
    await user.click((await dialog('Copy a spell')).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('dialog', { name: 'Spell book' })).toBeTruthy();
  });
});
