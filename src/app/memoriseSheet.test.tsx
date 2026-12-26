// @vitest-environment jsdom
// Memorise (specs/magic-tab.md, MGT8, #2138; page 104, frames 104-C1, C3 to C5, approved 2026-12-23). Rendered on the
// stand-in database with the real commands, as the Magic tab opens it. Invented names only (hard rule 2): the Fen Rules,
// Wenna Rook a Reed-reader (an arcane book caster), Brother Aldo (divine); Glimmer, Reed whisper, Unmake fear (reversed:
// Make fear), Heron hush (level 2). Purposes, each a plain sentence:
//   1. Memorise opens a pop-up with no drawn title: the search, the rule book and ✕, a tile a level that says its places in
//      its spoken name, and the level's spells by name; no button saves and none says Same as today.
//   2. Each − and + saves at once, with no toast, and the spell keeps its place in the list and the finger its button.
//   3. A tap while a save is on its way, then ✕, is kept.
//   4. Changing nothing saves nothing, and gives the same spells after the rest.
//   5. A refused save is said, and the list goes back to the choice as saved.
//   6. A plus on a full level, or on a spell taken once where the class takes each once, is grey, stays tappable and
//      says why.
//   7. A reversible spell under `reverseAt: "memorise"` offers its two ways; the way picked is saved with the spell; a
//      choice holding both ways shows neither pressed; a spell ready its other way is cast that way.
//   8. Memorise lists only the spells of books neither lost nor destroyed; one of a lost book takes no place and is not
//      saved again; with every book lost the list is empty, with no words; an empty book that is not lost has its note.
//   9. A level the caster cannot cast has no tile.
//   10. A search looks through every level and says each spell's level; a level's tile ends it.
//   11. The rule book opens Spellcasting at the memorising section.
//   12. A divine caster's Pray opens Pray, never Memorise or Prepare.
//   13. The pop-up, and the tab's Same as today (a class with no casting kind keeps that switch, and chooses in Prepare),
//       know the choice just saved though the row on screen is from before it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { afterRest } from '../modules/characters/afterRest.ts';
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

type Spell = { spell: string; level: number; reversed?: true };
type Book = { name: string; spells: string[]; state?: 'lost' | 'destroyed' };

/**
 * A level 1 caster of the Fen Rules with `slots` spells a day (2 at level 1): `kind` arcane (Wenna, a book of every
 * spell, or the `books` given) or divine (Aldo). `duplicates`: the class's `spellcasting.duplicates`; `memoriseWay`:
 * `reverseAt: "memorise"`; `noKind`: a class that says neither arcane nor divine; `prepared` and `chosen`: the play row's.
 */
async function caster(
  kind: 'arcane' | 'divine',
  {
    duplicates,
    memoriseWay = false,
    prepared = [{ spell: 'glimmer', level: 1 }, { spell: 'glimmer', level: 1 }],
    chosen = null,
    slots = [2],
    books = null,
    noKind = false,
  }: { duplicates?: boolean; memoriseWay?: boolean; prepared?: Spell[]; chosen?: Spell[] | null; slots?: number[]; books?: Book[] | null; noKind?: boolean } = {},
) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    saveCategories: [{ key: 'S', name: 'Save vs spells', short: 'Spells' }],
    magic: { text: { blocks: [{ h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Memorising spells' }, { p: 'A caster studies at dawn.' }] } },
  });
  const arcane = kind === 'arcane';
  entry('class', 'reed-reader', arcane ? 'Reed-reader' : 'Lantern Warden', {
    spellcasting: arcane
      ? { listId: 'fen-list', type: 'book', ...(noKind ? {} : { castingType: 'arcane' }), recover: 'restAndStudy', ...(duplicates === undefined ? {} : { duplicates }), ...(memoriseWay ? { reverseAt: 'memorise' } : {}) }
      : { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { S: 13 }, spellSlots: slots }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', notes: 'A small green light.' });
  entry('spell', 'reed-whisper', 'Reed whisper', { range: 'Touch', notes: 'The reeds carry a word.' });
  entry('spell', 'unmake-fear', 'Unmake fear', { range: '60 ft', notes: 'Courage returns.', reversible: true, reversedName: 'Make fear' });
  entry('spell', 'heron-hush', 'Heron hush', { range: 'Touch', notes: 'The marsh falls still.' });
  // Out of order on purpose: the pop-up lists them by name.
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['unmake-fear', 'glimmer', 'reed-whisper'] }, { level: 2, spells: ['heron-hush'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, arcane ? 'Wenna Rook' : 'Brother Aldo', { ownerId: me });
  const every = ['glimmer', 'reed-whisper', 'unmake-fear', 'heron-hush'];
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }],
    spell_book: arcane ? (books ? [...new Set(books.flatMap((b) => b.spells))] : every) : [],
  });
  (books ?? []).forEach(({ name, spells, state = undefined }, i) =>
    world.tables.spell_books.push({ id: `book-${i + 1}`, campaign_id: campaign, actor_id: actor, name, state: state ?? null, spells, place: i + 1, undone: false, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' }),
  );
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared, chosen, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

type User = Awaited<ReturnType<typeof caster>>;
const play = () => world.tables.character_play[0]!;
const today = () => within(screen.getByRole('group', { name: 'Magic today' }));
/** The Next rest tile's switch, which only a class with no casting kind keeps (#2141, until #2145). */
const sameAsToday = () => within(screen.getByRole('group', { name: 'More magic' })).getByRole('switch', { name: 'Same as today' });

/** By the tab's tile: "Memorise", or "Memorise, a spell book is lost" (#2141). */
async function openMemorise(user: User) {
  await user.click(today().getByRole('button', { name: /^Memorise(, |$)/ }));
  return within(await screen.findByRole('dialog', { name: 'Memorise' }));
}
type Sheet = Awaited<ReturnType<typeof openMemorise>>;

const closed = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull());
const tiles = (sheet: Sheet) => within(sheet.getByRole('group', { name: 'Spell levels' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
/** The rows as read: each spell's name and how many are chosen. */
const rows = (sheet: Sheet) => sheet.queryAllByRole('listitem').map((row) => [within(row).getByRole('group', { name: /^(?!Memorise )/ }).getAttribute('aria-label'), within(row).getByRole('status').textContent]);
const glimmerAnd = (spell: string) => [{ spell: 'glimmer', level: 1 }, { spell, level: 1 }];

/** From now on each save of the play row waits for its `answers` entry: call it to let the save through. */
function savesHeld() {
  const answers: (() => void)[] = [];
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table) as { upsert: (row: unknown) => { select: (columns: string) => PromiseLike<unknown> } };
    const upsert = query.upsert.bind(query);
    if (table === 'character_play')
      query.upsert = (row) => ({ select: (columns) => new Promise((done) => answers.push(() => void upsert(row).select(columns).then(done))) });
    return query;
  }) as never);
  return answers;
}

/** From now on no read of the Scene, which brings the play row, is answered: the row on screen stays as it is. */
function playReadsHeld() {
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => PromiseLike<unknown>;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args?: unknown) => {
    const request = rpc(name, args);
    if (name === 'scene_for_players') request.then = (() => new Promise(() => undefined)) as never;
    return request;
  }) as never);
}

describe('Memorise (MGT8 #2138; 104-C1, C3 to C5)', () => {
  // Purpose 3, the ticket's first test.
  it('a tap while a save is on its way, then ✕, is kept', async () => {
    const user = await caster('arcane');
    const answers = savesHeld();
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await waitFor(() => expect(answers).toHaveLength(1));
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    expect(rows(sheet)).toEqual([['Glimmer', '1'], ['Reed whisper', '1'], ['Unmake fear', '0']]);
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await closed();
    answers[0]!();
    await waitFor(() => expect(answers).toHaveLength(2));
    answers[1]!();
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
  });

  // Purpose 1.
  it('opens with the search, the rule book, a tile a level and the spells by name; no title and no button that saves', async () => {
    const user = await caster('arcane');
    const sheet = await openMemorise(user);
    expect(sheet.queryByRole('heading')).toBeNull();
    expect(sheet.getByRole('searchbox', { name: 'Search spells' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Memorising rules' })).toBeTruthy();
    expect(tiles(sheet)).toEqual(['Level 1, 2 of 2 chosen']);
    expect(sheet.getByRole('button', { name: 'Level 1, 2 of 2 chosen' }).getAttribute('aria-pressed')).toBe('true');
    expect(rows(sheet)).toEqual([['Glimmer', '2'], ['Reed whisper', '0'], ['Unmake fear', '0']]);
    // A spell not chosen has its plus alone.
    expect(sheet.queryByRole('button', { name: 'Less Reed whisper' })).toBeNull();
    expect(sheet.queryByRole('button', { name: /^(Memorise|Same as today)$/ })).toBeNull();
    // Its words open the spell.
    await user.click(sheet.getByRole('button', { name: 'Glimmer, Instant, 30 ft' }));
    expect(await screen.findByText('A small green light.')).toBeTruthy();
  });

  // Purpose 2.
  it('each − and + saves at once, with no toast; the spell keeps its place and the focus stays in its row', async () => {
    const user = await caster('arcane');
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }]));
    expect(tiles(sheet)).toEqual(['Level 1, 1 of 2 chosen']);
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('unmake-fear')));
    expect(document.activeElement).toBe(sheet.getByRole('button', { name: 'More Unmake fear' }));
    expect(rows(sheet)).toEqual([['Glimmer', '1'], ['Reed whisper', '0'], ['Unmake fear', '1']]);
    await user.click(sheet.getByRole('button', { name: 'Less Unmake fear' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }]));
    expect(document.activeElement).toBe(sheet.getByRole('button', { name: 'More Unmake fear' }));
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose 4.
  it('changing nothing saves nothing, and gives the same spells after the rest', async () => {
    const prepared = [{ spell: 'reed-whisper', level: 1 }, { spell: 'glimmer', level: 1 }];
    const user = await caster('arcane', { prepared });
    const sheet = await openMemorise(user);
    expect(rows(sheet)).toEqual([['Glimmer', '1'], ['Reed whisper', '1'], ['Unmake fear', '0']]);
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await closed();
    expect(play().chosen).toBeNull();
    expect(afterRest(play() as never).prepared).toEqual(prepared);
  });

  // Purpose 5.
  it('a refused save is said, and the list goes back to the choice as saved', async () => {
    const user = await caster('arcane');
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { upsert: unknown };
      if (table === 'character_play') query.upsert = () => ({ select: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) });
      return query;
    }) as never);
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await waitFor(() => expect(document.querySelector('.toast')).not.toBeNull());
    expect(rows(sheet)[0]).toEqual(['Glimmer', '2']);
    expect(play().chosen).toBeNull();
  });

  // Purpose 6.
  it('a plus on a full level is grey, and a tap says why and adds nothing', async () => {
    const user = await caster('arcane');
    const sheet = await openMemorise(user);
    const more = sheet.getByRole('button', { name: 'More Reed whisper' });
    expect(more.getAttribute('aria-disabled')).toBe('true');
    expect(more.hasAttribute('disabled')).toBe(false);
    await user.click(more);
    expect(await screen.findByText('Level 1 is full')).toBeTruthy();
    expect(screen.getByText('Wenna Rook has 2 a day at level 1 and both are chosen. Take one out first.')).toBeTruthy();
    expect(play().chosen).toBeNull();
  });

  // Purpose 6.
  it('a class that takes each spell once: the chosen spell’s plus is grey and says why, another’s is not', async () => {
    const user = await caster('arcane', { duplicates: false, prepared: [{ spell: 'glimmer', level: 1 }] });
    const sheet = await openMemorise(user);
    expect(sheet.getByRole('button', { name: 'More Reed whisper' }).getAttribute('aria-disabled')).toBeNull();
    const more = sheet.getByRole('button', { name: 'More Glimmer' });
    expect(more.getAttribute('aria-disabled')).toBe('true');
    await user.click(more);
    expect(await screen.findByText('Glimmer is chosen')).toBeTruthy();
    expect(screen.getByText('Wenna Rook can memorise Glimmer only once.')).toBeTruthy();
    expect(rows(sheet)[0]).toEqual(['Glimmer', '1']);
  });

  // Purpose 7.
  it('a reversible spell memorised its other way: the way picked goes with the next plus, and a chosen copy takes a new way', async () => {
    const user = await caster('arcane', { memoriseWay: true, prepared: [{ spell: 'glimmer', level: 1 }] });
    const sheet = await openMemorise(user);
    // A spell that isn't reversible has no ways; Unmake fear has both, the normal way first.
    expect(sheet.queryByRole('group', { name: 'Memorise Glimmer as' })).toBeNull();
    const ways = within(sheet.getByRole('group', { name: 'Memorise Unmake fear as' }));
    expect(ways.getByRole('button', { name: 'Unmake fear' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(ways.getByRole('button', { name: 'Make fear' }));
    // Nothing of it is chosen yet: nothing to save.
    expect(play().chosen).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }, { spell: 'unmake-fear', level: 1, reversed: true }]));
    await user.click(ways.getByRole('button', { name: 'Unmake fear' }));
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('unmake-fear')));
  });

  // Purpose 7.
  it('a choice holding both ways of a spell shows neither way pressed', async () => {
    const both = [{ spell: 'unmake-fear', level: 1 }, { spell: 'unmake-fear', level: 1, reversed: true as const }];
    const user = await caster('arcane', { memoriseWay: true, chosen: both });
    const sheet = await openMemorise(user);
    const ways = within(sheet.getByRole('group', { name: 'Memorise Unmake fear as' }));
    expect(ways.getByRole('button', { name: 'Unmake fear' }).getAttribute('aria-pressed')).toBe('false');
    expect(ways.getByRole('button', { name: 'Make fear' }).getAttribute('aria-pressed')).toBe('false');
  });

  // Purpose 7.
  it('a spell ready its reversed way: "⇄ memorised as Make fear" on its row, and Cast casts it that way', async () => {
    const user = await caster('arcane', { memoriseWay: true, prepared: [{ spell: 'unmake-fear', level: 1, reversed: true }] });
    const list = within(screen.getByRole('region', { name: 'Spells' }));
    expect(list.getByText(/⇄ memorised as Make fear/)).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'Cast Unmake fear' }));
    await waitFor(() => expect(play().spells_cast).toEqual({ '~1:unmake-fear': 1 }));
  });

  // Purpose 9.
  it('a level the caster cannot cast has no tile, though the book holds a spell of it', async () => {
    const user = await caster('arcane', { slots: [2, 0, 1] });
    expect(tiles(await openMemorise(user))).toEqual(['Level 1, 2 of 2 chosen', 'Level 3, 0 of 1 chosen']);
  });

  // Purposes 1 and 9.
  it('a tile shows its level; one with no spell to choose says so', async () => {
    const user = await caster('arcane', { slots: [2, 1, 1] });
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Level 2, 0 of 1 chosen' }));
    expect(rows(sheet)).toEqual([['Heron hush', '0']]);
    await user.click(sheet.getByRole('button', { name: 'Level 3, 0 of 1 chosen' }));
    expect(rows(sheet)).toEqual([]);
    expect(sheet.getByText('Nothing to choose at level 3.')).toBeTruthy();
  });

  // Purpose 10.
  it('a search looks through every level and says each spell’s level; a tile ends it', async () => {
    const user = await caster('arcane', { slots: [2, 1] });
    const sheet = await openMemorise(user);
    const search = sheet.getByRole('searchbox', { name: 'Search spells' });
    await user.type(search, 'H');
    expect(rows(sheet)).toEqual([['Reed whisper', '0'], ['Heron hush', '0']]);
    expect(sheet.getByRole('button', { name: 'Heron hush, Level 2, Touch' })).toBeTruthy();
    expect(within(sheet.getByRole('group', { name: 'Spell levels' })).queryByRole('button', { pressed: true })).toBeNull();
    // A plus in the list found chooses at the spell's own level.
    await user.click(sheet.getByRole('button', { name: 'More Heron hush' }));
    await waitFor(() => expect(play().chosen).toContainEqual({ spell: 'heron-hush', level: 2 }));
    await user.type(search, 'zz');
    expect(sheet.getByText('No spell by that name.')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Level 2, 1 of 1 chosen' }));
    expect((search as HTMLInputElement).value).toBe('');
    expect(rows(sheet)).toEqual([['Heron hush', '1']]);
  });

  // Purpose 11.
  it('the rule book opens Spellcasting at the memorising section', async () => {
    const user = await caster('arcane');
    const sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Memorising rules' }));
    const rules = await screen.findByRole('dialog', { name: 'Spellcasting' });
    expect(within(rules).getByText('A caster studies at dawn.')).toBeTruthy();
    expect(within(rules).queryByText('A caster speaks the words aloud.')).toBeNull();
  });

  // Purpose 12.
  it('a divine caster’s Pray opens Pray, never Memorise or Prepare', async () => {
    const user = await caster('divine');
    await user.click(today().getByRole('button', { name: 'Pray' }));
    expect(await screen.findByRole('dialog', { name: 'Pray' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Prepare' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Memorise' })).toBeNull();
  });

  // Purpose 13 (#1991, second pass).
  it('while the row read after a save is on its way, the pop-up opens with the choice just saved', async () => {
    const user = await caster('arcane');
    playReadsHeld();
    let sheet = await openMemorise(user);
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
    sheet = await openMemorise(user);
    expect(rows(sheet)).toEqual([['Glimmer', '1'], ['Reed whisper', '1'], ['Unmake fear', '0']]);
  });

  // Purpose 13 (#1991, second pass).
  it('while the row read after a save is on its way, the tab’s Same as today, for a class with no casting kind, knows the choice and drops it', async () => {
    const user = await caster('arcane', { noKind: true });
    playReadsHeld();
    await user.click(screen.getByRole('button', { name: 'Memorise' }));
    const prepare = within(await screen.findByRole('dialog', { name: 'Prepare' }));
    await user.click(prepare.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(prepare.getByRole('button', { name: 'More Reed whisper' }));
    await waitFor(() => expect(play().chosen).toEqual(glimmerAnd('reed-whisper')));
    await user.click(prepare.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(sameAsToday().getAttribute('aria-checked')).toBe('false'));
    await user.click(sameAsToday());
    await waitFor(() => expect(play().chosen).toBeNull());
    await waitFor(() => expect(sameAsToday().getAttribute('aria-checked')).toBe('true'));
  });
});

// Purpose 8.
describe('Memorise and the books', () => {
  it('lists only the spells of the book at hand; a lost book’s spell takes no place, and a tap saves the choice without it', async () => {
    const user = await caster('arcane', { books: [{ name: 'Mossy ledger', spells: ['glimmer', 'reed-whisper'], state: 'lost' }, { name: 'Grey folio', spells: ['reed-whisper', 'unmake-fear'] }] });
    const sheet = await openMemorise(user);
    expect(tiles(sheet)).toEqual(['Level 1, 0 of 2 chosen']);
    expect(rows(sheet)).toEqual([['Reed whisper', '0'], ['Unmake fear', '0']]);
    await user.click(sheet.getByRole('button', { name: 'More Reed whisper' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'reed-whisper', level: 1 }]));
  });

  it('with every book lost or destroyed the list is empty, and no words stand in its place', async () => {
    const user = await caster('arcane', { books: [{ name: 'Mossy ledger', spells: ['glimmer'], state: 'lost' }, { name: 'Grey folio', spells: ['reed-whisper'], state: 'destroyed' }] });
    const sheet = await openMemorise(user);
    expect(tiles(sheet)).toEqual(['Level 1, 0 of 2 chosen']);
    expect(rows(sheet)).toEqual([]);
    expect(document.querySelector('.spell-levels')!.textContent).toBe('Level 1');
  });

  it('a book with no spells yet, and not lost, has its note alone', async () => {
    const user = await caster('arcane', { prepared: [], books: [{ name: 'Mossy ledger', spells: [] }] });
    const sheet = await openMemorise(user);
    expect(sheet.getByText('No spells in your book yet. Your GM adds one when you learn it.')).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Spell levels' })).toBeNull();
  });
});
