// A character's spell books (MGT2, #996; hard rule 5): the GM's changes and First spells keep the books and the old list,
// `actors.spell_book`, equal, Undo included; the books' names and states and their log lines are the GM's and the
// character's player's. Another player still reads the old list's spell ids, as before (docs/03): said here, so that a
// change of it is seen.
import { expect } from 'vitest';
import { loadCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { addSpellBook, markSpellBook, putSpellInBook, renameSpellBook, setSpellBook, spellsAtHand, takeSpellFromBook, type SpellBookVolume } from '../../modules/characters/spellBook.ts';
import { loadRestActors } from '../../modules/characters/restLoad.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.books_follow_list, private.list_follows_books and the policy "spell books: the GM and the character\'s player read" (supabase/migrations/20261228000010_mgt2_996_spell_books.sql)',
  test: 'supabase/tests/mgt2-996-spell-books.test.ts',
};

const HOME = 'Reed-bound book';
const FIELD = 'Oilskin book';

interface Mage {
  id: string;
  campaignId: string;
}

/** Player A's character in a fresh campaign; First spells left two spells, so the database made one book of them. */
async function mage(ctx: ScenarioContext): Promise<{ wren: Mage; first: string }> {
  const campaign = await ctx.build.campaign();
  const made = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const wren = { id: made.id, campaignId: campaign.id };
  await setList(ctx, wren, ['glimmer', 'mire-lamp']);
  const [book] = await stored(ctx, wren);
  if (!book) throw new Error(`No book was made (${ctx.side})`);
  return { wren, first: book.id };
}

const setList = (ctx: ScenarioContext, wren: Mage, spellIds: string[]) =>
  ctx.as('gm', setSpellBook, { character: { ...wren, ownerType: 'user', ownerUserId: ctx.who('playerA').userId, approval: 'approved', archived: false }, spellIds });

/** The live books as stored, in their order. */
async function stored(ctx: ScenarioContext, wren: Mage): Promise<SpellBookVolume[]> {
  const rows = (await ctx.stored('spell_books', { actor_id: wren.id, undone: false })) as unknown as (SpellBookVolume & { place: number })[];
  return [...rows].sort((a, b) => a.place - b.place).map(({ id, name, state, spells }) => ({ id, name, state, spells }));
}
const list = async (ctx: ScenarioContext, wren: Mage) => (await ctx.stored('actors', { id: wren.id }))[0]!.spell_book as string[];
/** Each book's spells by name, and the old list. */
async function now(ctx: ScenarioContext, wren: Mage) {
  return { books: Object.fromEntries((await stored(ctx, wren)).map((b) => [b.name, b.spells])), list: await list(ctx, wren) };
}
const undoNewest = async (ctx: ScenarioContext, wren: Mage, on: { table: string; id: string }, type: string) =>
  ctx.undo('gm', { campaignId: wren.campaignId, eventId: await newestLine(ctx, { campaignId: wren.campaignId, ...on }, type) });

const titleMirrors = {
  rule: 'private.first_book_title and private.books_follow_list (supabase/migrations/20270102002170_fix_2649_first_book_title.sql)',
  test: 'supabase/tests/fix-2649-first-book-title.test.ts',
};

/** A campaign whose hedge caster rolls for a whole first book, and Player A's character of that class with no spell yet. */
async function rollsForABook(ctx: ScenarioContext, approval: 'pending' | 'approved'): Promise<Mage> {
  const campaign = await ctx.build.campaign();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Lantern books' },
      classes: [{ id: 'hedge-caster', name: 'Hedge caster', spellcasting: { listId: 'hedge', type: 'book', firstSpells: { rollTable: 'hedge-books' } } }],
      tables: [
        {
          id: 'hedge-books',
          name: 'Hedge books',
          gmOnly: false,
          dice: '1d2',
          rows: [
            { min: 1, max: 1, result: 'The [[spell:glimmer|Glimmer]] Primer', spells: ['glimmer', 'mire-lamp'] },
            { min: 2, max: 2, result: 'Notes on Reeds', spells: ['reed-hum', 'mud-wink'] },
          ],
        },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: read.pack }) });
  const made = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', approval, classes: [{ classRef: 'hedge-caster', level: 1, xp: 0 }] });
  return { id: made.id, campaignId: campaign.id };
}

export const scenarios: Scenario[] = [
  {
    says: 'a first book rolled whole keeps its title, and another roll before the approval gives it the other title; the Undo brings the first back',
    mirrors: titleMirrors,
    async run(ctx) {
      const wren = await rollsForABook(ctx, 'pending');
      const rolls = (spellIds: string[]) =>
        ctx.as('playerA', setSpellBook, { character: { ...wren, ownerType: 'user', ownerUserId: ctx.who('playerA').userId, approval: 'pending', archived: false }, spellIds });
      await rolls(['glimmer', 'mire-lamp']);
      expect((await now(ctx, wren)).books, ctx.side).toEqual({ 'The Glimmer Primer': ['glimmer', 'mire-lamp'] });
      await rolls(['reed-hum', 'mud-wink']);
      expect((await now(ctx, wren)).books, `rolled again (${ctx.side})`).toEqual({ 'Notes on Reeds': ['reed-hum', 'mud-wink'] });
      await undoNewest(ctx, wren, { table: 'actors', id: wren.id }, 'creation.spellBook.set');
      expect((await now(ctx, wren)).books, `and the Undo (${ctx.side})`).toEqual({ 'The Glimmer Primer': ['glimmer', 'mire-lamp'] });
    },
  },
  {
    says: 'an approved character\'s book keeps its name when its spells change, and spells that fit no rolled book go into a "Spell book"',
    mirrors: titleMirrors,
    async run(ctx) {
      const rolled = await rollsForABook(ctx, 'approved');
      await setList(ctx, rolled, ['glimmer', 'mire-lamp']);
      await setList(ctx, rolled, ['reed-hum', 'mud-wink']);
      expect((await now(ctx, rolled)).books, ctx.side).toEqual({ 'The Glimmer Primer': ['reed-hum', 'mud-wink'] });
      const picked = await rollsForABook(ctx, 'approved');
      await setList(ctx, picked, ['glimmer', 'reed-hum']);
      expect((await now(ctx, picked)).books, `fits none (${ctx.side})`).toEqual({ 'Spell book': ['glimmer', 'reed-hum'] });
    },
  },
  {
    says: 'the old list holds each spell of the books once after every change and its Undo, and a spell in two books leaves the list only with the last of them',
    mirrors,
    async run(ctx) {
      const { wren, first } = await mage(ctx);
      expect(await now(ctx, wren), ctx.side).toEqual({ books: { 'Spell book': ['glimmer', 'mire-lamp'] }, list: ['glimmer', 'mire-lamp'] });
      const second = (await ctx.as('gm', addSpellBook, { character: wren, name: FIELD })).id;
      await ctx.as('gm', putSpellInBook, { character: wren, bookId: second, spell: 'glimmer' });
      await ctx.as('gm', putSpellInBook, { character: wren, bookId: second, spell: 'reed-hum' });
      const both = { books: { 'Spell book': ['glimmer', 'mire-lamp'], [FIELD]: ['glimmer', 'reed-hum'] }, list: ['glimmer', 'mire-lamp', 'reed-hum'] };
      expect(await now(ctx, wren), ctx.side).toEqual(both);

      await ctx.as('gm', takeSpellFromBook, { character: wren, bookId: first, spell: 'glimmer' });
      expect(await now(ctx, wren), `out of one of two (${ctx.side})`).toEqual({ ...both, books: { 'Spell book': ['mire-lamp'], [FIELD]: ['glimmer', 'reed-hum'] } });
      await undoNewest(ctx, wren, { table: 'spell_books', id: first }, 'spellBook.takeSpell');
      expect(await now(ctx, wren), `and back (${ctx.side})`).toEqual(both);

      // The whole list written anew: a spell gone leaves every book, and the Undo puts it back in each.
      await setList(ctx, wren, ['mire-lamp', 'reed-hum']);
      expect(await now(ctx, wren), `gone from the list (${ctx.side})`).toEqual({ books: { 'Spell book': ['mire-lamp'], [FIELD]: ['reed-hum'] }, list: ['mire-lamp', 'reed-hum'] });
      await undoNewest(ctx, wren, { table: 'actors', id: wren.id }, 'creation.spellBook.set');
      expect(await now(ctx, wren), `and the Undo (${ctx.side})`).toEqual(both);
    },
  },
  {
    says: 'a spell is taken out of a book by its id with blanks around it, as it is put in',
    mirrors,
    async run(ctx) {
      const { wren, first } = await mage(ctx);
      await ctx.as('gm', putSpellInBook, { character: wren, bookId: first, spell: ' reed-hum\u00a0' });
      await ctx.as('gm', takeSpellFromBook, { character: wren, bookId: first, spell: '\u00a0glimmer ' });
      expect(await now(ctx, wren), ctx.side).toEqual({ books: { 'Spell book': ['mire-lamp', 'reed-hum'] }, list: ['mire-lamp', 'reed-hum'] });
      await expect(ctx.as('gm', takeSpellFromBook, { character: wren, bookId: first, spell: ' ' }), ctx.side).rejects.toThrow('Which spell?');
    },
  },
  {
    says: 'a new spell goes into the first book neither lost nor destroyed, else into the first book; the spells of a lost book stay known and are not at hand',
    mirrors,
    async run(ctx) {
      const { wren, first } = await mage(ctx);
      const second = (await ctx.as('gm', addSpellBook, { character: wren, name: FIELD })).id;
      await ctx.as('gm', markSpellBook, { character: wren, bookId: first, state: 'lost' });
      await setList(ctx, wren, ['glimmer', 'mire-lamp', 'reed-hum']);
      expect((await now(ctx, wren)).books, ctx.side).toEqual({ 'Spell book': ['glimmer', 'mire-lamp'], [FIELD]: ['reed-hum'] });
      const asRead = await ctx.read('playerA', (db: Db) => loadCharacter(db, wren.id));
      expect(asRead?.spellBook, ctx.side).toEqual(['glimmer', 'mire-lamp', 'reed-hum']);
      expect(spellsAtHand(asRead?.spellBooks), ctx.side).toEqual(['reed-hum']);
      // The GM's rest reads the same books (#2204).
      const [resting] = (await ctx.read('gm', (db: Db) => loadRestActors(db, [wren.id]))) ?? [];
      const atRest = Object.fromEntries((resting?.spellBooks ?? []).map((b) => [b.name, [b.state, b.spells]]));
      expect(atRest, `at a rest (${ctx.side})`).toEqual({ 'Spell book': ['lost', ['glimmer', 'mire-lamp']], [FIELD]: [null, ['reed-hum']] });

      await ctx.as('gm', markSpellBook, { character: wren, bookId: second, state: 'destroyed' });
      await setList(ctx, wren, ['glimmer', 'mire-lamp', 'reed-hum', 'mud-wink']);
      expect((await now(ctx, wren)).books, `none at hand (${ctx.side})`).toEqual({ 'Spell book': ['glimmer', 'mire-lamp', 'mud-wink'], [FIELD]: ['reed-hum'] });
      await ctx.as('gm', markSpellBook, { character: wren, bookId: first, state: null });
      expect((await stored(ctx, wren)).map((b) => b.state), `found (${ctx.side})`).toEqual([null, 'destroyed']);
    },
  },
  {
    says: "the GM and the character's player read the books' names and states and their log lines; another player reads none of them, and the spell ids of the old list as before",
    mirrors,
    async run(ctx) {
      const { wren, first } = await mage(ctx);
      await ctx.as('gm', renameSpellBook, { character: wren, bookId: first, name: HOME });
      const second = (await ctx.as('gm', addSpellBook, { character: wren, name: FIELD })).id;
      await ctx.as('gm', markSpellBook, { character: wren, bookId: second, state: 'lost' });
      const secrets = [HOME, FIELD, 'lost'];
      const reads = async (who: Who) => {
        const character = await ctx.read(who, (db: Db) => loadCharacter(db, wren.id));
        const { events } = await logRead(ctx, who, wren.campaignId);
        return { character: leaksIn(readText(character), secrets), log: leaksIn(readText(events), secrets), ids: character?.spellBook };
      };
      const ids = ['glimmer', 'mire-lamp'];
      for (const who of ['gm', 'playerA'] as Who[]) expect(await reads(who), `${who} (${ctx.side})`).toEqual({ character: secrets, log: secrets, ids });
      expect(await reads('playerB'), `another player (${ctx.side})`).toEqual({ character: [], log: [], ids });
    },
  },
  {
    says: "no player changes a book, their own character's included",
    mirrors,
    async run(ctx) {
      const { wren, first } = await mage(ctx);
      const book = { character: wren, bookId: first };
      for (const who of ['playerA', 'playerB'] as Who[]) {
        await ctx.refused(who, addSpellBook, { character: wren, name: FIELD });
        await ctx.refused(who, renameSpellBook, { ...book, name: FIELD });
        await ctx.refused(who, markSpellBook, { ...book, state: 'lost' });
        await ctx.refused(who, putSpellInBook, { ...book, spell: 'reed-hum' });
        await ctx.refused(who, takeSpellFromBook, { ...book, spell: 'glimmer' });
      }
      expect(await stored(ctx, wren), ctx.side).toEqual([{ id: first, name: 'Spell book', state: null, spells: ['glimmer', 'mire-lamp'] }]);
    },
  },
];
