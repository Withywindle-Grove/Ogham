// The Magic tab, MM1 (#996; docs/specs/magic-tab.md, MGT2; supabase/migrations/20261228000010_mgt2_996_spell_books.sql).
// TEST project or a local stack only; invented names (the spells Glimmer, Mire lamp and Reed hum; the Oilskin book).
//   Purpose:
//   1. The migration's own statement makes one book, "Spell book", of an old list, with its spells in order, and none
//      of an empty one.
//   2. The old list holds each spell of the books once after each of the GM's commands and its Undo, a level gained and
//      its Undo by the player, First spells and an emptied list, for a character with no book, one, two and eight.
//   3. A level gained while the first book is lost goes into the next book at hand; the level's Undo by its player takes
//      the spell out of that book.
//   4. The Undo of a change stands in the books as they were, also when a spell was in two of them; a book added is
//      undone only while nothing was put in it.
//   5. A player's direct call of each function, and a direct write of either table, is refused: the owner's, another
//      player's and an outsider's; so is the GM's direct write. A draft and an archived character are refused; a dead
//      one is not.
//   6. The GM and the character's player read the books and the failed spells; another player and an outsider read
//      neither, nor their log lines.
//   7. The limits: 8 books, 200 different spells in all, a name of 1 to 80 characters, a spell's id of at most 80.
//   8. A request sent twice, also at the same moment, adds one book and puts one spell; changes sent at once end with
//      the list and the books equal.
//   9. An always-ready spell whose book is lost is cast as before.
//  10. A player's write that the database's books code makes passes the old list's guard (the copy, #2140), and the same
//      write with no such setting is refused.
//  11. A character deleted takes its books and failed spells with it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { confirmLevel } from '../../src/modules/characters/levelUpData.ts';
import { addSpellBook, markSpellBook, putSpellInBook, renameSpellBook, setSpellBook, takeSpellFromBook } from '../../src/modules/characters/spellBook.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261228000010_mgt2_996_spell_books.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

type Book = { id: string; name: string; state: string | null; spells: string[]; place: number };
interface Hero {
  id: string;
  campaignId: string;
  ownerUserId: string;
}

/** A character of Player A's, a level 3 caster, its old list as given (its books made by the database). */
async function hero(spells: string[] = [], values: Record<string, unknown> = {}): Promise<Hero> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 3,
        classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, spell_book: spells, ...values,
      })
      .select('id')
      .single(),
  );
  return { id: row.id as string, campaignId: world.campaignId, ownerUserId: world.playerA.id };
}
const booksOf = async (h: Hero) =>
  must(await world.admin.from('spell_books').select('id, name, state, spells, place').eq('actor_id', h.id).eq('undone', false).order('place')) as Book[];
const listOf = async (h: Hero) => must(await world.admin.from('actors').select('spell_book').eq('id', h.id).single()).spell_book as string[];
/** Each book's spells, by name; checks on the way that the list holds each of them once. */
async function agreed(h: Hero): Promise<Record<string, string[]>> {
  const books = await booksOf(h);
  const list = await listOf(h);
  expect([...list].sort()).toEqual([...new Set(books.flatMap((b) => b.spells))].sort());
  return Object.fromEntries(books.map((b) => [b.name, b.spells]));
}
const newest = async (h: Hero, table: string, id: string, type: string) =>
  must(await world.admin.from('events').select('id, actor_user_id').eq('campaign_id', h.campaignId).eq('target_table', table).eq('target_id', id).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]! as { id: string; actor_user_id: string };
const undo = async (person: Person, h: Hero, line: { id: string; actor_user_id: string }) => as(person, undoChange, { campaignId: h.campaignId, eventId: line.id, authorUserId: line.actor_user_id });
const refOf = (h: Hero) => ({ id: h.id, campaignId: h.campaignId, ownerType: 'user' as const, ownerUserId: h.ownerUserId, approval: 'approved' as const, archived: false });
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Record<string, unknown>[];

/** Every call of the five functions on a character's book, as a person sends them. */
const calls = (person: Person, h: Hero, book: string) => [
  person.db.rpc('add_spell_book', { actor: h.id, name: 'Oilskin book' }),
  person.db.rpc('name_spell_book', { book, name: 'Oilskin book' }),
  person.db.rpc('mark_spell_book', { book, state: 'lost' }),
  person.db.rpc('put_spell_in_book', { book, spell: 'reed-hum' }),
  person.db.rpc('take_spell_from_book', { book, spell: 'glimmer' }),
];

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. the books the migration makes', () => {
  it('an old list becomes one book, "Spell book"; an empty one becomes none', async () => {
    const old = await hero(['glimmer', 'mire-lamp']);
    const none = await hero();
    must(await world.admin.from('spell_books').delete().eq('actor_id', old.id).select('id'));
    const [statement] = MIGRATION.match(/insert into public\.spell_books \(campaign_id, actor_id, name, place, spells\)\nselect a\.campaign_id[\s\S]*?;/) ?? [];
    expect(statement).toMatch(/where a\.spell_book <> '\[\]'::jsonb;$/);
    sql(statement!.replace(/;$/, ` and a.id in ('${old.id}', '${none.id}') returning id;`));
    expect(await booksOf(old)).toMatchObject([{ name: 'Spell book', state: null, spells: ['glimmer', 'mire-lamp'], place: 1 }]);
    expect(await booksOf(none)).toEqual([]);
  });
});

describe('2. and 3. the old list and the books', () => {
  it('stay equal after each command and each Undo, from no book to two', async () => {
    const h = await hero();
    expect(await agreed(h)).toEqual({});
    await as(world.gm, setSpellBook, { character: refOf(h), spellIds: ['glimmer', 'mire-lamp'] });
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer', 'mire-lamp'] });
    const first = (await booksOf(h))[0]!.id;
    const second = (await as(world.gm, addSpellBook, { character: h, name: '  Oilskin book ' })).id;
    await as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'glimmer' });
    await as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'reed-hum' });
    const both = { 'Spell book': ['glimmer', 'mire-lamp'], 'Oilskin book': ['glimmer', 'reed-hum'] };
    expect(await agreed(h)).toEqual(both);

    await as(world.gm, takeSpellFromBook, { character: h, bookId: second, spell: 'reed-hum' });
    expect(await agreed(h)).toEqual({ ...both, 'Oilskin book': ['glimmer'] });
    await undo(world.gm, h, await newest(h, 'actors', h.id, 'spellBook.takeSpell'));
    expect(await agreed(h)).toEqual(both);
    await undo(world.gm, h, await newest(h, 'actors', h.id, 'spellBook.putSpell'));
    expect(await agreed(h)).toEqual({ ...both, 'Oilskin book': ['glimmer'] });

    await as(world.gm, renameSpellBook, { character: h, bookId: first, name: 'Reed-bound book' });
    expect(Object.keys(await agreed(h))).toEqual(['Reed-bound book', 'Oilskin book']);
    await undo(world.gm, h, await newest(h, 'spell_books', first, 'spellBook.rename'));
    await as(world.gm, markSpellBook, { character: h, bookId: first, state: 'destroyed' });
    await undo(world.gm, h, await newest(h, 'spell_books', first, 'spellBook.mark'));
    expect((await booksOf(h))[0]).toMatchObject({ name: 'Spell book', state: null });

    // A redo of the class empties the list: the books stay, empty.
    await as(world.gm, setSpellBook, { character: refOf(h), spellIds: [] });
    expect(await agreed(h)).toEqual({ 'Spell book': [], 'Oilskin book': [] });
    await undo(world.gm, h, await newest(h, 'actors', h.id, 'creation.spellBook.set'));
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer', 'mire-lamp'], 'Oilskin book': ['glimmer'] });
  }, 60_000);

  it('First spells of a draft and of a waiting character make the first book', async () => {
    for (const approval of ['draft', 'pending'] as const) {
      const h = await hero([], { approval });
      await as(world.playerA, setSpellBook, { character: { ...refOf(h), approval }, spellIds: ['glimmer'] });
      expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer'] });
      await as(world.playerA, setSpellBook, { character: { ...refOf(h), approval }, spellIds: ['mire-lamp'] });
      expect(await agreed(h)).toEqual({ 'Spell book': ['mire-lamp'] });
    }
  });

  it.each([
    ['no book', 0, false, { 'Spell book': ['reed-hum'] }],
    ['one book', 1, false, { 'Spell book': ['glimmer', 'reed-hum'] }],
    ['the first of two lost', 2, true, { 'Spell book': ['glimmer'], 'Book 2': ['reed-hum'] }],
    ['eight books, the first lost', 8, true, { 'Spell book': ['glimmer'], 'Book 2': ['reed-hum'], 'Book 3': [], 'Book 4': [], 'Book 5': [], 'Book 6': [], 'Book 7': [], 'Book 8': [] }],
    ['the only book lost', 1, true, { 'Spell book': ['glimmer', 'reed-hum'] }],
  ])("a level's spell goes in the right book with %s, and the player's own Undo takes it out", async (_says, count, lost, expected) => {
    const h = await hero(count > 0 ? ['glimmer'] : []);
    for (let n = 2; n <= count; n += 1) await as(world.gm, addSpellBook, { character: h, name: `Book ${n}` });
    if (lost) await as(world.gm, markSpellBook, { character: h, bookId: (await booksOf(h))[0]!.id, state: 'lost' });
    const before = await agreed(h);
    await as(world.playerA, confirmLevel, { character: h, classIndex: 0, level: 4, hpGain: 3, picks: { spells: ['reed-hum'] } });
    expect(await agreed(h)).toEqual(expected);
    await undo(world.playerA, h, await newest(h, 'actors', h.id, 'level.confirm'));
    expect(await agreed(h)).toEqual(before);
  }, 60_000);
});

describe('4. Undo', () => {
  it('puts a spell back in every book it was in', async () => {
    const h = await hero(['glimmer', 'mire-lamp']);
    const second = (await as(world.gm, addSpellBook, { character: h, name: 'Oilskin book' })).id;
    await as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'glimmer' });
    await as(world.gm, markSpellBook, { character: h, bookId: second, state: 'lost' });
    await as(world.gm, setSpellBook, { character: refOf(h), spellIds: ['mire-lamp'] });
    expect(await agreed(h)).toEqual({ 'Spell book': ['mire-lamp'], 'Oilskin book': [] });
    await undo(world.gm, h, await newest(h, 'actors', h.id, 'creation.spellBook.set'));
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer', 'mire-lamp'], 'Oilskin book': ['glimmer'] });
  });

  it('takes back a book added while it is empty, not once a spell was put in it', async () => {
    const h = await hero(['glimmer']);
    const second = (await as(world.gm, addSpellBook, { character: h, name: 'Oilskin book' })).id;
    const made = await newest(h, 'spell_books', second, 'spellBook.add');
    await as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'reed-hum' });
    await expect(undo(world.gm, h, made)).rejects.toThrow('changed since');
    await undo(world.gm, h, await newest(h, 'actors', h.id, 'spellBook.putSpell'));
    await undo(world.gm, h, made);
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer'] });
  });

  it('of a spell taken from one of two books, once it is gone from the other too, puts it on the list again', async () => {
    const h = await hero(['glimmer']);
    const first = (await booksOf(h))[0]!.id;
    const second = (await as(world.gm, addSpellBook, { character: h, name: 'Oilskin book' })).id;
    await as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'glimmer' });
    await as(world.gm, takeSpellFromBook, { character: h, bookId: first, spell: 'glimmer' });
    await as(world.gm, takeSpellFromBook, { character: h, bookId: second, spell: 'glimmer' });
    expect(await agreed(h)).toEqual({ 'Spell book': [], 'Oilskin book': [] });
    await undo(world.gm, h, await newest(h, 'spell_books', first, 'spellBook.takeSpell'));
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer'], 'Oilskin book': [] });
  });
});

describe('5. who changes a book', () => {
  it.each([
    ['the owner', () => world.playerA],
    ['another player', () => world.playerB],
    ['an outsider', () => world.outsider],
  ])('refuses %s: each function, and a direct write of either table', async (_who, person) => {
    const h = await hero(['glimmer']);
    const [book] = await booksOf(h);
    for (const answer of await Promise.all(calls(person(), h, book!.id))) expect(answer.error?.code).toBe('42501');
    await person().db.from('spell_books').insert({ actor_id: h.id, campaign_id: h.campaignId, name: 'Oilskin book', place: 2 });
    await person().db.from('spell_books').update({ state: 'lost' }).eq('id', book!.id);
    await person().db.from('spell_books').delete().eq('id', book!.id);
    expect((await person().db.from('spell_failures').insert({ actor_id: h.id, campaign_id: h.campaignId, spell: 'reed-hum' })).error).not.toBeNull();
    expect(await booksOf(h)).toEqual([book]);
    expect(must(await world.admin.from('spell_failures').select('id').eq('actor_id', h.id))).toEqual([]);
  });

  it("refuses the GM's own direct write: the functions alone write the books", async () => {
    const h = await hero(['glimmer']);
    const [book] = await booksOf(h);
    expect((await world.gm.db.from('spell_books').update({ state: 'lost' }).eq('id', book!.id)).error?.code).toBe('42501');
    expect((await booksOf(h))[0]!.state).toBeNull();
  });

  it("refuses the GM on a player's draft and on an archived character, never on a dead one", async () => {
    for (const values of [{ approval: 'draft' }, { status: 'archived' }]) {
      const h = await hero(['glimmer'], values);
      const [book] = await booksOf(h);
      for (const answer of await Promise.all(calls(world.gm, h, book!.id))) expect(answer.error?.code, JSON.stringify(values)).toBe('42501');
    }
    const dead = await hero(['glimmer'], { status: 'dead' });
    await as(world.gm, markSpellBook, { character: dead, bookId: (await booksOf(dead))[0]!.id, state: 'destroyed' });
    expect((await booksOf(dead))[0]!.state).toBe('destroyed');
  });
});

describe('6. who reads them', () => {
  it("the GM and the character's player; another player and an outsider read neither table and no line of them", async () => {
    const h = await hero(['glimmer']);
    const [book] = await booksOf(h);
    await as(world.gm, renameSpellBook, { character: h, bookId: book!.id, name: 'Reed-bound book' });
    must(await world.admin.from('spell_failures').insert({ actor_id: h.id, campaign_id: h.campaignId, spell: 'mud-wink', again_at_level: 5 }).select('id'));
    const read = async (person: Person) => ({
      books: (must(await person.db.from('spell_books').select('name').eq('actor_id', h.id)) as { name: string }[]).map((b) => b.name),
      failed: must(await person.db.from('spell_failures').select('spell, again_at_level').eq('actor_id', h.id)),
      embedded: (((await person.db.from('actors').select('id, spell_books(name), spell_failures(spell)').eq('id', h.id).maybeSingle()).data ?? null) as { spell_books: unknown[]; spell_failures: unknown[] } | null),
      lines: (must(await person.db.from('events').select('target_table').eq('campaign_id', h.campaignId).in('target_table', ['spell_books', 'spell_failures'])) as unknown[]).length > 0,
    });
    for (const person of [world.gm, world.playerA]) {
      expect(await read(person)).toEqual({ books: ['Reed-bound book'], failed: [{ spell: 'mud-wink', again_at_level: 5 }], embedded: { id: h.id, spell_books: [{ name: 'Reed-bound book' }], spell_failures: [{ spell: 'mud-wink' }] }, lines: true });
    }
    expect(await read(world.playerB)).toEqual({ books: [], failed: [], embedded: { id: h.id, spell_books: [], spell_failures: [] }, lines: false });
    expect(await read(world.outsider)).toEqual({ books: [], failed: [], embedded: null, lines: false });
  });
});

describe('7. the limits', () => {
  it('8 books, 200 different spells, and the lengths of a name and an id', async () => {
    const h = await hero(['glimmer']);
    const [book] = await booksOf(h);
    for (let n = 2; n <= 8; n += 1) await as(world.gm, addSpellBook, { character: h, name: `Book ${n}` });
    await expect(as(world.gm, addSpellBook, { character: h, name: 'Book 9' })).rejects.toThrow('A character has at most 8 spell books.');
    const direct = (fn: string, args: object) => (world.gm.db as unknown as { rpc: (fn: string, args: object) => PromiseLike<{ error: { message: string } | null }> }).rpc(fn, args);
    for (const name of ['  ', 'x'.repeat(81)]) expect((await direct('name_spell_book', { book: book!.id, name })).error?.message).toBe("A spell book's name is 1 to 80 characters.");
    for (const spell of ['  ', 'x'.repeat(81)]) expect((await direct('put_spell_in_book', { book: book!.id, spell })).error?.message).toBe('Which spell?');
    for (const spell of ['  ', null]) expect((await direct('take_spell_from_book', { book: book!.id, spell })).error?.message).toBe('Which spell?');
    expect((await direct('mark_spell_book', { book: book!.id, state: 'eaten' })).error?.message).toBe('A spell book is lost, destroyed or found.');
    const full = Array.from({ length: 200 }, (_, n) => `spell-${n}`);
    await as(world.gm, setSpellBook, { character: refOf(h), spellIds: full });
    await expect(as(world.gm, putSpellInBook, { character: h, bookId: book!.id, spell: 'reed-hum' })).rejects.toThrow('at most 200 different spells');
    // One it has already may go in a second book: 200 different spells still.
    await as(world.gm, putSpellInBook, { character: h, bookId: (await booksOf(h))[1]!.id, spell: 'spell-7' });
    expect((await agreed(h))['Book 2']).toEqual(['spell-7']);
  }, 60_000);
});

describe('8. sent twice, and sent at once', () => {
  it('a request sent twice at the same moment adds one book, and puts one spell', async () => {
    const h = await hero(['glimmer']);
    const held = `public.actors where id = '${h.id}'`;
    const add = crypto.randomUUID();
    const [one, two] = await sendTwiceAtOnce(held, () => tagged(world.gm, 'spellBook.add', add).rpc('add_spell_book', { actor: h.id, name: 'Oilskin book' }));
    expect((one as Book).id).toBe((two as Book).id);
    const put = crypto.randomUUID();
    await sendTwiceAtOnce(held, () => tagged(world.gm, 'spellBook.putSpell', put).rpc('put_spell_in_book', { book: (one as Book).id, spell: 'reed-hum' }));
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer'], 'Oilskin book': ['reed-hum'] });
  }, 60_000);

  it('a late repeat of a request changes nothing that was changed since', async () => {
    const h = await hero(['glimmer']);
    const [book] = await booksOf(h);
    const request = crypto.randomUUID();
    const mark = () => tagged(world.gm, 'spellBook.mark', request).rpc('mark_spell_book', { book: book!.id, state: 'lost' });
    must(await mark());
    await as(world.gm, markSpellBook, { character: h, bookId: book!.id, state: null });
    must(await mark());
    expect((await booksOf(h))[0]!.state).toBeNull();
  });

  it('changes of the books and of the list sent at once all end, with the two equal', async () => {
    const h = await hero(['glimmer']);
    const [book] = await booksOf(h);
    const second = (await as(world.gm, addSpellBook, { character: h, name: 'Oilskin book' })).id;
    await Promise.all([
      as(world.gm, putSpellInBook, { character: h, bookId: book!.id, spell: 'reed-hum' }),
      as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'reed-hum' }),
      as(world.gm, putSpellInBook, { character: h, bookId: second, spell: 'mud-wink' }),
      as(world.gm, takeSpellFromBook, { character: h, bookId: book!.id, spell: 'glimmer' }),
      as(world.gm, markSpellBook, { character: h, bookId: second, state: 'lost' }),
      as(world.playerA, confirmLevel, { character: h, classIndex: 0, level: 4, hpGain: 3, picks: { spells: ['mire-lamp'] } }),
    ]);
    await agreed(h);
    expect([...(await listOf(h))].sort()).toEqual(['mire-lamp', 'mud-wink', 'reed-hum']);
  }, 60_000);
});

describe('9. to 11. around the books', () => {
  it('an always-ready spell whose book is lost is cast as before', async () => {
    const h = await hero(['reed-hum']);
    await as(world.gm, markSpellBook, { character: h, bookId: (await booksOf(h))[0]!.id, state: 'lost' });
    expect(must(await world.playerA.db.rpc('cast_spell', { actor: h.id, spell: 'reed-hum', spell_level: 0, change: 1 }))).toEqual({ '0:reed-hum': 1 });
  });

  it("a player's write passes the guard only with the character's own book in hand", async () => {
    const h = await hero(['glimmer']);
    const other = await hero(['glimmer']);
    const [book] = await booksOf(h);
    const [others] = await booksOf(other);
    const write = (hand: string) =>
      runSql(sqlTarget(), `do $$ begin
        perform set_config('request.jwt.claims', '${JSON.stringify({ sub: world.playerA.id, role: 'authenticated' })}', true);
        perform set_config('grimoire.book_in_hand', '${hand}', true);
        update public.actors set spell_book = spell_book || '"reed-hum"' where id = '${h.id}';
      end $$`);
    expect(() => write('')).toThrow(/Only the GM can change the spell book/);
    expect(() => write(others!.id)).toThrow(/Only the GM can change the spell book/);
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer'] });
    write(book!.id);
    expect(await agreed(h)).toEqual({ 'Spell book': ['glimmer', 'reed-hum'] });
  });

  it('a deleted character takes its books and failed spells with it', async () => {
    const h = await hero(['glimmer'], { approval: 'pending' });
    must(await world.admin.from('spell_failures').insert({ actor_id: h.id, campaign_id: h.campaignId, spell: 'mud-wink' }).select('id'));
    must(await world.gm.db.from('actors').delete().eq('id', h.id).select('id'));
    expect(await booksOf(h)).toEqual([]);
    expect(must(await world.admin.from('spell_failures').select('id').eq('actor_id', h.id))).toEqual([]);
  });
});
