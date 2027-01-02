// The stand-in's copy of a character's spell books (MGT2, #996; one file per module, arch3-1's split of fakeDb.ts): the
// books and the old list, `actors.spell_book`, kept equal on every logged write of either, and the GM's five commands.
// Proved the same on both databases by src/testing/scenarios/spellBooks.scenario.ts. The copies, checked by the
// function-lineage check (#1546):
// mirrors: private.books_follow_list from 20270102002170_fix_2649_first_book_title.sql
// mirrors: private.first_book_title from 20270102002170_fix_2649_first_book_title.sql
// mirrors: private.list_follows_books from 20261228000010_mgt2_996_spell_books.sql
// mirrors: private.hold_spell_books_of from 20261228000010_mgt2_996_spell_books.sql
// mirrors: private.hold_spell_book from 20261228000010_mgt2_996_spell_books.sql
// mirrors: private.spell_book_name from 20261228000010_mgt2_996_spell_books.sql
// mirrors: private.spell_book_rules from 20261228000010_mgt2_996_spell_books.sql
// mirrors: public.take_spell_from_book from 20261230000110_mgt_2182_closed_patches_and_tables.sql
import { replacesOf } from './library.ts';
import { plainText } from './playerLinks.ts';

type Row = Record<string, unknown>;
type Tag = { type: string; level: string; requestId: string } | null;
type Answer = { data: unknown; error: { message: string; code?: string } | null };

/** What the books need of the stand-in around them. */
export interface BooksHost {
  tables: Record<'actors' | 'spell_books' | 'spell_failures' | 'events' | 'members' | 'campaign_packs' | 'library_entries' | 'library_entry_secrets', Row[]>;
  log: (table: 'actors' | 'spell_books', before: Row | null, after: Row | null, tag: Tag, reverting?: Row) => void;
  newId: (kind: string) => string;
  isGm: (campaign: unknown) => boolean;
  /** Whether this request already changed that row. */
  repeated: (tag: Tag, id: unknown) => boolean;
  /** The line of the row this request already made in that table. */
  madeBy: (table: 'spell_books', tag: Tag) => Row | undefined;
}

const MAX_BOOKS = 8;
const MAX_SPELLS = 200;
const listOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const raised = (message: string): Answer => ({ data: null, error: { message, code: 'P0001' } });
const refused: Answer = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };

// As private.is_rumours_table: such a table is the GM's, whatever its `gmOnly` says.
// mirrors: private.is_rumours_table from 20261114220000_dec_12e_rumours.sql
const isRumoursTable = (data: Row) => [data.uses, data.use].flat().includes('world.rumours') || data.kind === 'rumours';

/**
 * The name of a character's first book: the title of the one book whose every spell it has, from a first spells table of
 * its class that players may read (#2649); else "Spell book".
 */
function firstBookName(tables: BooksHost['tables'], hero: Row): string {
  // As private.entries_named: by its own id, or by an old id that exactly one entry's `replaces` names.
  const named = (kind: string, ref: unknown): Row[] => {
    const known = tables.library_entries.filter((e) => e.kind === kind && tables.campaign_packs.some((cp) => cp.campaign_id === hero.campaign_id && cp.pack_id === e.pack_id));
    const own = known.filter((e) => e.pack_entry_id === ref);
    if (own.length > 0) return own;
    const older = known.filter((e) => replacesOf(tables, e).includes(String(ref)));
    return new Set(older.map((e) => e.pack_entry_id)).size === 1 ? older : [];
  };
  const dataOf = (e: Row) => (e.data ?? {}) as Row;
  const held = listOf(hero.spell_book);
  const titles = (Array.isArray(hero.classes) ? (hero.classes as (Row | null)[]) : [])
    .flatMap((c) => named('class', c?.classRef))
    .flatMap((e) => {
      const casts = dataOf(e).spellcasting as Row | undefined;
      const ids = (casts?.firstSpells as Row | undefined)?.rollTable;
      return casts?.type === 'book' ? (typeof ids === 'string' ? [ids] : listOf(ids)) : [];
    })
    .flatMap((id) => named('table', id.trim()))
    .flatMap((e) => (dataOf(e).gmOnly === false && !isRumoursTable(dataOf(e)) && Array.isArray(dataOf(e).rows) ? (dataOf(e).rows as (Row | null)[]) : []))
    .filter((r) => typeof r?.result === 'string' && Array.isArray(r.spells) && r.spells.length >= 2 && r.spells.every((s) => held.includes(s as string)))
    .map((r) => plainText(r!.result as string).trim())
    .filter((t) => t.length >= 1 && t.length <= 80);
  return new Set(titles).size === 1 ? titles[0]! : 'Spell book';
}

export function spellBooksIn(host: BooksHost) {
  // The database's settings grimoire.books_settled and grimoire.book_in_hand.
  let settled: unknown = null;
  let inHand: unknown = null;

  const booksOf = (actorId: unknown) => host.tables.spell_books.filter((b) => b.actor_id === actorId && !b.undone).sort((a, b) => Number(a.place) - Number(b.place));
  const nextPlace = (actorId: unknown) => Math.max(0, ...host.tables.spell_books.filter((b) => b.actor_id === actorId).map((b) => Number(b.place))) + 1;
  const makeBook = (actor: Row, name: string, spells: string[]): Row => {
    const book: Row = {
      id: host.newId('spell-book'), campaign_id: actor.campaign_id, actor_id: actor.id, name, state: null, spells, place: nextPlace(actor.id), undone: false,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    host.tables.spell_books.push(book);
    return book;
  };
  type Write = (book: Row, patch: Row) => void;

  /** The books made to hold what the list holds. `changed` and `made` say what is written, so a caller logs it or not. */
  const settle = (actor: Row, list: string[], change: Write, made: (book: Row) => void) => {
    for (const book of booksOf(actor.id)) {
      const kept = listOf(book.spells).filter((s) => list.includes(s));
      if (kept.length < listOf(book.spells).length) change(book, { spells: kept });
    }
    const books = booksOf(actor.id);
    const held = new Set(books.flatMap((b) => listOf(b.spells)));
    const missing = [...new Set(list)].filter((s) => !held.has(s));
    if (missing.length === 0) return;
    const target = books.find((b) => b.id === inHand) ?? books.find((b) => b.state === null) ?? books[0];
    if (target) change(target, { spells: [...listOf(target.spells), ...missing] });
    else made(makeBook(actor, firstBookName(host.tables, actor), missing));
  };

  /** Rows a test put straight in the tables: their books made as the migration makes them, with no log line. */
  const settleQuietly = (actorId: unknown) => {
    const actor = host.tables.actors.find((a) => a.id === actorId);
    if (actor) settle(actor, listOf(actor.spell_book), (book, patch) => void Object.assign(book, patch), () => {});
  };

  /** private.books_follow_list: `line` is the character's logged change; `reverting`, the change an Undo puts back. */
  const booksFollowList = (actor: Row, line: Row, reverting?: Row) => {
    if (settled === actor.id) return;
    const tag: Tag = { type: 'spell_books.follow', level: 'verbose', requestId: String(line.id) };
    const change = (book: Row, patch: Row, back?: Row) => {
      const was = structuredClone(book);
      Object.assign(book, patch);
      host.log('spell_books', was, structuredClone(book), tag, back);
    };
    settled = actor.id;
    if (reverting) {
      const followed = host.tables.events.filter((e) => e.request_id === reverting.id && e.target_table === 'spell_books' && !host.tables.events.some((r) => r.reverts_event_id === e.id));
      for (const e of followed.sort((a, b) => Number(b.seq) - Number(a.seq))) {
        const book = host.tables.spell_books.find((b) => b.id === e.target_id);
        const after = (e.after ?? {}) as Row;
        const before = e.before as Row | null;
        if (!book || ('spells' in after && !same(book.spells, after.spells)) || ('name' in after && book.name !== after.name)) continue;
        if (before) {
          if ((after.undone ?? book.undone) === book.undone) change(book, before, e);
        } else if (!book.undone && book.state === null && book.name === after.name) change(book, { undone: true }, e);
      }
    }
    settle(actor, listOf(actor.spell_book), change, (book) => host.log('spell_books', null, structuredClone(book), tag));
    // Another book rolled before the approval: the first book takes its title, unless the GM named it since ("Spell book"
    // too: a draft's book from before the titles).
    if (line.before && !reverting && actor.approval !== 'approved') {
      const was = firstBookName(host.tables, { ...actor, ...(line.before as Row) });
      const now = firstBookName(host.tables, actor);
      const first = booksOf(actor.id)[0];
      if (first && now !== was && [was, 'Spell book'].includes(String(first.name))) change(first, { name: now });
    }
    settled = null;
  };

  /** private.list_follows_books: a book was written with the list left alone. */
  const listFollowsBooks = (actorId: unknown, tag: Tag, reverting?: Row) => {
    const actor = host.tables.actors.find((a) => a.id === actorId);
    if (!actor || settled === actorId) return;
    const listed = listOf(actor.spell_book);
    const held = [...new Set(booksOf(actorId).flatMap((b) => listOf(b.spells)))];
    const wanted = [...listed.filter((s) => held.includes(s)), ...held.filter((s) => !listed.includes(s))];
    if (wanted.length === listed.length && held.every((s) => listed.includes(s))) return;
    const was = structuredClone(actor);
    actor.spell_book = wanted;
    settled = actorId;
    host.log('actors', was, structuredClone(actor), tag, reverting);
    settled = null;
  };

  const heroOf = (actorId: unknown) => {
    const hero = host.tables.actors.find((a) => a.id === actorId);
    return hero && hero.approval !== 'draft' && hero.status !== 'archived' && host.isGm(hero.campaign_id) ? hero : null;
  };
  const nameOf = (name: unknown) => {
    const said = String(name ?? '').trim();
    return said.length >= 1 && said.length <= 80 ? said : null;
  };
  const NAME_WORDS = "A spell book's name is 1 to 80 characters.";
  const given = (book: Row | undefined): Answer => ({ data: book ? { ...book } : null, error: null });
  /** A command on one book: its character first, then the book, then the command's own part. */
  const onBook = (write: (book: Row, hero: Row, args: Row, tag: Tag) => Answer) => (args: Row, tag: Tag): Answer => {
    const found = host.tables.spell_books.find((b) => b.id === args.book);
    const hero = found && heroOf(found.actor_id);
    if (!found || !hero) return refused;
    settleQuietly(hero.id);
    return found.undone ? raised("That spell book isn't there any more.") : write(found, hero, args, tag);
  };
  const changeBook = (book: Row, patch: Row, tag: Tag) => {
    const was = structuredClone(book);
    Object.assign(book, patch);
    host.log('spell_books', was, structuredClone(book), tag);
    return given(book);
  };
  const changeList = (hero: Row, list: string[], tag: Tag) => {
    const was = structuredClone(hero);
    hero.spell_book = list;
    host.log('actors', was, structuredClone(hero), tag);
  };
  /** A new list written with one book in hand: its new spells go into that book. */
  const listWithBookInHand = (hero: Row, list: string[], book: Row, tag: Tag) => {
    inHand = book.id;
    changeList(hero, list, tag);
    inHand = null;
  };
  const inAnother = (book: Row, spell: unknown) => booksOf(book.actor_id).some((b) => b.id !== book.id && listOf(b.spells).includes(String(spell)));

  const functions = {
    add_spell_book: ({ actor, name }: Row, tag: Tag): Answer => {
      const hero = heroOf(actor);
      if (!hero) return refused;
      const made = host.madeBy('spell_books', tag);
      if (made) return given(host.tables.spell_books.find((b) => b.id === made.target_id));
      settleQuietly(hero.id);
      const said = nameOf(name);
      if (!said) return raised(NAME_WORDS);
      if (booksOf(hero.id).length >= MAX_BOOKS) return raised(`A character has at most ${MAX_BOOKS} spell books.`);
      const book = makeBook(hero, said, []);
      host.log('spell_books', null, structuredClone(book), tag);
      return given(book);
    },
    name_spell_book: onBook((book, _hero, { name }, tag) => {
      if (host.repeated(tag, book.id)) return given(book);
      const said = nameOf(name);
      return said ? changeBook(book, { name: said }, tag) : raised(NAME_WORDS);
    }),
    mark_spell_book: onBook((book, _hero, { state = null }, tag) => {
      if (state !== null && state !== 'lost' && state !== 'destroyed') return raised('A spell book is lost, destroyed or found.');
      return host.repeated(tag, book.id) ? given(book) : changeBook(book, { state }, tag);
    }),
    put_spell_in_book: onBook((book, hero, args, tag) => {
      const spell = String(args.spell ?? '').trim();
      if (spell.length < 1 || spell.length > 80) return raised('Which spell?');
      if (listOf(book.spells).includes(spell) || host.repeated(tag, book.id) || host.repeated(tag, hero.id)) return given(book);
      const listed = listOf(hero.spell_book);
      if (listed.includes(spell)) return changeBook(book, { spells: [...listOf(book.spells), spell] }, tag);
      if (listed.length >= MAX_SPELLS) return raised(`A character's spell books hold at most ${MAX_SPELLS} different spells.`);
      listWithBookInHand(hero, [...listed, spell], book, tag);
      return given(book);
    }),
    take_spell_from_book: onBook((book, hero, args, tag) => {
      const spell = String(args.spell ?? '').trim();
      if (!spell) return raised('Which spell?');
      if (!listOf(book.spells).includes(spell) || host.repeated(tag, book.id) || host.repeated(tag, hero.id)) return given(book);
      if (inAnother(book, spell)) return changeBook(book, { spells: listOf(book.spells).filter((s) => s !== spell) }, tag);
      changeList(hero, listOf(hero.spell_book).filter((s) => s !== spell), tag);
      return given(book);
    }),
  };

  return { settleQuietly, booksFollowList, listFollowsBooks, listWithBookInHand, functions };
}

/** The access rule of both tables: a row not undone, to the GM or the character's player. */
export function bookRowReadable(tables: Pick<BooksHost['tables'], 'actors' | 'members'>, row: Row, me: string | null): boolean {
  const role = tables.members.find((m) => m.campaign_id === row.campaign_id && m.user_id === me)?.base_role;
  const actor = tables.actors.find((a) => a.id === row.actor_id);
  return !row.undone && (role === 'gm' || (role !== undefined && actor?.owner_type === 'user' && actor.owner_user_id === me));
}

/** What a read of `actors` embeds of a character's books and failed spells (BOOK_PARTS, core/myCharacters.ts), as its reader may read them. */
export function bookParts(tables: BooksHost['tables'], actor: Row, me: string | null): Row {
  const mine = (rows: Row[]) => rows.filter((r) => r.actor_id === actor.id && bookRowReadable(tables, r, me));
  return {
    spell_books: mine(tables.spell_books).sort((a, b) => Number(a.place) - Number(b.place)).map(({ id, name, state, spells, place }) => ({ id, name, state, spells, place })),
    spell_failures: mine(tables.spell_failures).map(({ spell, again_at_level }) => ({ spell, again_at_level })).sort((a, b) => String(a.spell).localeCompare(String(b.spell))),
  };
}
