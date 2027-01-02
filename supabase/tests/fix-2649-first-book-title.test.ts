// The first spell book keeps its title (#2649, point 2; supabase/migrations/20270102002170_fix_2649_first_book_title.sql).
// The rule as people meet it stands in src/testing/scenarios/spellBooks.scenario.ts, run here by scenarios.test.ts. Here:
// what only the real database can answer. A local stack; invented names.
//   Purpose:
//   1. A class, a table or a row that is missing, odd, closed to players or in doubt gives "Spell book" and never an
//      error: the character is saved.
//   2. A book the GM named is not renamed by another roll before the approval.
//   3. Nobody signed in can call the title's function.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let packId: string;

const ROW = { result: 'The Glimmer Primer', spells: ['glimmer', 'mire-lamp'] };
const REEDS = { result: 'Notes on Reeds', spells: ['reed-hum', 'mud-wink'] };
const OPEN = { gmOnly: false };

/** Each class, its first spells table and the name its first book gets. */
const CASES: { says: string; id: string; spellcasting: unknown; table?: unknown; name: string }[] = [
  { says: 'a whole book', id: 'whole', spellcasting: { type: 'book', firstSpells: { rollTable: 'whole' } }, table: { ...OPEN, rows: [ROW, REEDS] }, name: 'The Glimmer Primer' },
  { says: 'two tables in a list', id: 'listed', spellcasting: { type: 'book', firstSpells: { rollTable: ['gone', 'listed', 7, null] } }, table: { ...OPEN, rows: [ROW] }, name: 'The Glimmer Primer' },
  { says: 'two rows of one title', id: 'same', spellcasting: { type: 'book', firstSpells: { rollTable: 'same' } }, table: { ...OPEN, rows: [ROW, ROW] }, name: 'The Glimmer Primer' },
  { says: 'two titles that both fit', id: 'two', spellcasting: { type: 'book', firstSpells: { rollTable: 'two' } }, table: { ...OPEN, rows: [ROW, { ...ROW, result: 'A Second Primer' }] }, name: 'Spell book' },
  { says: 'a row that gives one spell', id: 'one', spellcasting: { type: 'book', firstSpells: { rollTable: 'one' } }, table: { ...OPEN, rows: [{ result: 'Glimmer', spells: ['glimmer'] }] }, name: 'Spell book' },
  { says: 'a table not said to be open to players', id: 'kept', spellcasting: { type: 'book', firstSpells: { rollTable: 'kept' } }, table: { rows: [ROW] }, name: 'Spell book' },
  { says: 'a table of rumours', id: 'rumour', spellcasting: { type: 'book', firstSpells: { rollTable: 'rumour' } }, table: { ...OPEN, uses: 'world.rumours', rows: [ROW] }, name: 'Spell book' },
  { says: 'a title of 81 characters', id: 'long', spellcasting: { type: 'book', firstSpells: { rollTable: 'long' } }, table: { ...OPEN, rows: [{ ...ROW, result: 'x'.repeat(81) }] }, name: 'Spell book' },
  { says: 'a blank title', id: 'blank', spellcasting: { type: 'book', firstSpells: { rollTable: 'blank' } }, table: { ...OPEN, rows: [{ ...ROW, result: '  ' }] }, name: 'Spell book' },
  { says: 'rows that are not rows', id: 'odd', spellcasting: { type: 'book', firstSpells: { rollTable: 'odd' } }, table: { ...OPEN, rows: [null, 4, 'x', { result: 3, spells: ['glimmer', 'mire-lamp'] }, { result: 'No list', spells: 'glimmer' }] }, name: 'Spell book' },
  { says: 'a table with no rows', id: 'bare', spellcasting: { type: 'book', firstSpells: { rollTable: 'bare' } }, table: { ...OPEN, rows: 'none' }, name: 'Spell book' },
  { says: 'a table the packs lack', id: 'absent', spellcasting: { type: 'book', firstSpells: { rollTable: 'absent' } }, name: 'Spell book' },
  { says: 'a caster without a book', id: 'prayer', spellcasting: { type: 'divine', firstSpells: { rollTable: 'prayer' } }, table: { ...OPEN, rows: [ROW] }, name: 'Spell book' },
  { says: 'spellcasting that is a word', id: 'word', spellcasting: 'book', name: 'Spell book' },
  { says: 'an odd table id', id: 'number', spellcasting: { type: 'book', firstSpells: { rollTable: { id: 'number' } } }, name: 'Spell book' },
];

async function hero(classes: unknown, approval = 'approved', spells = ['glimmer', 'mire-lamp']): Promise<string> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerA.id, approval, status: 'active', level: 1, classes: classes as never, hp_max: 4, hp_current: 4, spell_book: spells })
      .select('id')
      .single(),
  );
  return row.id as string;
}
const names = async (id: string) => must(await world.admin.from('spell_books').select('name').eq('actor_id', id).eq('undone', false).order('place')).map((b) => b.name as string);

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Lantern books', kind: 'homebrew' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId }).select('id'));
  const entries = CASES.flatMap((c) => [
    { pack_id: packId, kind: 'class', pack_entry_id: c.id, name: c.id, data: { spellcasting: c.spellcasting } },
    ...(c.table ? [{ pack_id: packId, kind: 'table', pack_entry_id: c.id, name: c.id, data: c.table }] : []),
  ]);
  must(await world.admin.from('library_entries').insert(entries as never).select('id'));
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. the name of the first book', () => {
  it.each(CASES)('$says: "$name"', async ({ id, name }) => {
    expect(await names(await hero([{ classRef: id, level: 1, xp: 0 }]))).toEqual([name]);
  });

  it('a class list that is empty, odd or names no class of the packs: "Spell book"', async () => {
    for (const classes of [[], [{}], [{ classRef: 'nowhere' }], [{ classRef: null }], ['whole'], [null]]) {
      expect(await names(await hero(classes)), JSON.stringify(classes)).toEqual(['Spell book']);
    }
  });
});

describe('2. another roll before the approval', () => {
  it('renames the first book, but not one the GM named', async () => {
    const rolled = async (rename: string | null) => {
      const id = await hero([{ classRef: 'whole', level: 1, xp: 0 }], 'pending');
      if (rename) must(await world.admin.from('spell_books').update({ name: rename }).eq('actor_id', id).select('id'));
      must(await world.admin.from('actors').update({ spell_book: REEDS.spells }).eq('id', id).select('id'));
      return names(id);
    };
    expect(await rolled(null)).toEqual(['Notes on Reeds']);
    expect(await rolled('Oilskin book')).toEqual(['Oilskin book']);
    // A draft's book made before the titles.
    expect(await rolled('Spell book')).toEqual(['Notes on Reeds']);
  });
});

describe('3. the function itself', () => {
  it('may be run by nobody signed in or out', () => {
    const [may] = JSON.parse(runSql(sqlTarget(), "select has_function_privilege('authenticated', 'private.first_book_title(public.actors)', 'execute') as authenticated, has_function_privilege('anon', 'private.first_book_title(public.actors)', 'execute') as anon;")) as unknown[];
    expect(may).toEqual({ authenticated: false, anon: false });
  });
});
