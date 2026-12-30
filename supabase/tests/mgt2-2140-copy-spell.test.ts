// The Magic tab, MM5 (#2140; docs/specs/magic-tab.md, MGT2, "Copy is one change";
// supabase/migrations/20261228000030_mgt2_2140_copy_spell.sql). TEST project or a local stack only; invented names
// (src/testing/scenarios/copyPack.ts). What a copy keeps, uses up and refuses by the pack's rule is proved on both
// databases by src/testing/scenarios/copySpell.scenario.ts; here, what only direct calls and overlapping requests show.
//   Purpose:
//   1. A direct call by another player, an outsider and nobody signed in is refused, and so is one for a draft and for an
//      archived character, the GM's too; a dead character's goes through.
//   2. A thing in the stash, another's, one that isn't there, one not known, one that waits for the GM, one given away a
//      moment ago and one without the spell are refused with the same answer, to the player and to the GM.
//   3. One request sent twice at the same moment makes one copy, and keeps one failure, and uses one scroll; so do two
//      taps on Copied from two devices, the second refused.
//   4. The player's Undo works from the log for a copied and a failed spell, also after the book was marked lost; another
//      player's is refused, and so is one after the scroll's stack changed, whole; the GM undoes a player's copy.
//   5. The owner writes neither the books nor a kept failure directly, also after an own copy and with the Undo's setting
//      naming that copy's other line; no signed-in role may call what reads the pack.
//   6. A copy, the GM's changes of the books and a level gained, sent at once, all end, with the list and the books equal.
//   7. A failure whose level is reached is one failure still after a second Failed, and its Undo puts the first back.
//   8. A rule that the database can't be sure of refuses nothing.
//   9. A closed table of the advanced rule answers as a missing one, whole, to the player and to the GM; the GM's app is
//      still sent the closed table, and the player's is not.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { confirmLevel } from '../../src/modules/characters/levelUpData.ts';
import { addSpellBook, copySpell, markSpellBook, putSpellInBook } from '../../src/modules/characters/spellBook.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { copyPack } from '../../src/testing/scenarios/copyPack.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const NOTHING = 'This character carries nothing that holds that spell.';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Record<string, unknown>[];

interface Hero {
  id: string;
  book: string;
}

/** Player A's level 3 scribe of one class, with one book that holds Glimmer. */
async function hero(classRef = 'next-level', values: Record<string, unknown> = {}): Promise<Hero> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 3,
        classes: [{ classRef, level: 3, xp: 5000 }], fields: { INT: 13 }, hp_max: 8, hp_current: 8, spell_book: ['glimmer'], ...values,
      })
      .select('id')
      .single(),
  );
  const book = must(await world.admin.from('spell_books').select('id').eq('actor_id', row.id).single());
  return { id: row.id as string, book: book.id as string };
}
const lineRow = (h: Hero, values: Record<string, unknown> = {}) => ({
  campaign_id: world.campaignId, actor_id: h.id, name: 'Reed scroll', category: 'scroll', qty: 1, stack: 10, how_got: 'found', item_data: { spells: ['reed-hum'] }, ...values,
});
const scroll = async (h: Hero, values: Record<string, unknown> = {}) => must(await world.admin.from('inventory_lines').insert(lineRow(h, values)).select('id').single()).id as string;
const args = (h: Hero, line: string, more: Record<string, unknown> = {}) => ({ actor: h.id, line, spell: 'reed-hum', book: h.book, copied: true, ...more });
const copy = (h: Hero, line: string, more: Record<string, unknown> = {}, person = world.playerA, request = crypto.randomUUID()) => tagged(person, 'spellBook.copy', request).rpc('copy_spell', args(h, line, more));
const refOf = (h: Hero) => ({ id: h.id, campaignId: world.campaignId, ownerType: 'user' as const, ownerUserId: world.playerA.id, approval: 'approved' as const, archived: false });

/** The list, the first book, the kept failures and the count of each carried thing, as stored. */
async function now(h: Hero) {
  const [actor, books, failed, lines] = await Promise.all([
    world.admin.from('actors').select('spell_book').eq('id', h.id).single(),
    world.admin.from('spell_books').select('spells, state').eq('actor_id', h.id).eq('undone', false).order('place'),
    world.admin.from('spell_failures').select('spell, again_at_level').eq('actor_id', h.id).eq('undone', false),
    world.admin.from('inventory_lines').select('qty').eq('actor_id', h.id),
  ]);
  return { list: must(actor).spell_book as string[], books: must(books) as { spells: string[]; state: string | null }[], failed: must(failed), qty: (must(lines) as { qty: number }[]).map((l) => l.qty) };
}
const lineOf = async (h: Hero, table: string) => {
  const ids = table === 'actors' ? [h.id] : (must(await world.admin.from(table).select('id').eq('actor_id', h.id)) as { id: string }[]).map((r) => r.id);
  return must(await world.admin.from('events').select('id').eq('type', 'spellBook.copy').eq('target_table', table).in('target_id', ids).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
};
const undo = async (person: Person, h: Hero, table = 'actors') => as(person, undoChange, { campaignId: world.campaignId, eventId: await lineOf(h, table), authorUserId: world.playerA.id });

/** The error of one statement (plpgsql) run as this person's own role; null when it went through. Taken back either way. */
function sqlAs(person: Person, steps: string): string | null {
  const claims = JSON.stringify({ sub: person.id, role: 'authenticated' });
  try {
    runSql(sqlTarget(), `do $$ begin perform set_config('request.jwt.claims', '${claims}', true); set local role authenticated; ${steps} raise exception 'it went through'; end $$`);
  } catch (error) {
    const said = (error as Error).message;
    return said.includes('it went through') ? null : said;
  }
  throw new Error('The statement was kept.');
}

beforeAll(async () => {
  world = await buildWorld();
  const packId = await as(world.gm, importPack, { pack: copyPack('advanced-books') });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. who copies', () => {
  it("refuses another player, an outsider and nobody signed in; nothing changes", async () => {
    const h = await hero();
    const line = await scroll(h);
    const before = await now(h);
    for (const person of [world.playerB, world.outsider]) expect((await copy(h, line, {}, person)).error).toMatchObject({ code: '42501' });
    const nobody = createClient(world.project.url, world.project.publishableKey, { auth: { persistSession: false } });
    expect((await nobody.rpc('copy_spell', args(h, line))).error).toMatchObject({ code: '42501' });
    expect(await now(h)).toEqual(before);
  });

  it('refuses a draft and an archived character, for the player and the GM; a dead one is not refused', async () => {
    for (const values of [{ approval: 'draft' }, { status: 'archived' }]) {
      const h = await hero('next-level', values);
      const line = await scroll(h);
      for (const person of [world.playerA, world.gm]) expect((await copy(h, line, {}, person)).error, JSON.stringify(values)).toMatchObject({ code: '42501' });
    }
    const dead = await hero('next-level', { status: 'dead' });
    expect((await copy(dead, await scroll(dead))).error).toBeNull();
    expect((await now(dead)).list).toEqual(['glimmer', 'reed-hum']);
  });
});

describe('2. what holds the spell', () => {
  it('refuses every other thing with one answer, to the player and to the GM', async () => {
    const h = await hero();
    const other = await hero();
    const stash = must(await world.admin.from('locations').select('id').eq('campaign_id', world.campaignId).eq('kind', 'stash').single()).id as string;
    const given = await scroll(h);
    must(await world.admin.from('inventory_lines').update({ actor_id: other.id }).eq('id', given).select('id'));
    const things = {
      'in the stash': await scroll(h, { actor_id: null, location_id: stash }),
      "another's": await scroll(other),
      'given away': given,
      'not there': crypto.randomUUID(),
      'not known': await scroll(h, { identified: false }),
      'waits for the GM': await scroll(h, { approval: 'pending' }),
      'without the spell': await scroll(h, { item_data: { spells: ['mud-wink'] } }),
      'no spells': await scroll(h, { item_data: {} }),
      'spells in another shape': await scroll(h, { item_data: { spells: 'reed-hum' } }),
    };
    const before = await now(h);
    for (const person of [world.playerA, world.gm]) {
      const answers = await Promise.all(Object.entries(things).map(async ([says, line]) => [says, (await copy(h, line, {}, person)).error] as const));
      for (const [says, error] of answers) expect(error, says).toEqual({ ...answers[0]![1], message: NOTHING });
    }
    expect(await now(h)).toEqual(before);
  });

  it("refuses another character's book, an empty spell and no word at all", async () => {
    const h = await hero();
    const line = await scroll(h);
    expect((await copy(h, line, { book: (await hero()).book })).error?.message).toBe("That spell book isn't there any more.");
    expect((await copy(h, line, { spell: '  ' })).error?.message).toBe(NOTHING);
    expect((await copy(h, line, { copied: null })).error?.message).toBe('Copied or Failed?');
  });
});

describe('3. sent twice', () => {
  it.each([
    ['Copied', true, { list: ['glimmer', 'reed-hum'], failed: [] }],
    ['Failed', false, { list: ['glimmer'], failed: [{ spell: 'reed-hum', again_at_level: 4 }] }],
  ])('one request of %s, twice at the same moment, is one change and one scroll', async (_says, copied, after) => {
    const h = await hero();
    const line = await scroll(h, { qty: 3 });
    const request = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.actors where id = '${h.id}'`, () => copy(h, line, { copied }, world.playerA, request));
    expect(answers).toEqual([true, true]);
    expect(await now(h)).toMatchObject({ ...after, qty: [2] });
  }, 60_000);

  it('two taps on Copied from two devices make one copy: the second is refused', async () => {
    const h = await hero();
    const line = await scroll(h, { qty: 3 });
    const answers = await Promise.all([copy(h, line), copy(h, line)]);
    expect(answers.map((a) => a.error?.message ?? 'copied').sort()).toEqual(['That spell is in a spell book already.', 'copied']);
    expect(await now(h)).toMatchObject({ list: ['glimmer', 'reed-hum'], qty: [2] });
  });
});

describe('4. Undo', () => {
  it('by its player, from the log: a copied spell and a failed one, with the last scroll; not twice', async () => {
    for (const [copied, table] of [[true, 'actors'], [false, 'spell_failures']] as const) {
      const h = await hero();
      const line = await scroll(h);
      const before = await now(h);
      await as(world.playerA, copySpell, { character: refOf(h), lineId: line, spell: 'reed-hum', bookId: h.book, copied });
      expect((await now(h)).qty).toEqual([]);
      await expect(undo(world.playerB, h, table)).rejects.toThrow();
      await undo(world.playerA, h, table);
      expect(await now(h), table).toEqual(before);
      await expect(undo(world.playerA, h, table)).rejects.toThrow();
      expect(await now(h), table).toEqual(before);
    }
  }, 60_000);

  it('takes the spell out of a book that was marked lost since, and by the GM too', async () => {
    for (const person of [world.playerA, world.gm]) {
      const h = await hero();
      must(await copy(h, await scroll(h)));
      await as(world.gm, markSpellBook, { character: { id: h.id, campaignId: world.campaignId }, bookId: h.book, state: 'lost' });
      await undo(person, h);
      expect(await now(h)).toEqual({ list: ['glimmer'], books: [{ spells: ['glimmer'], state: 'lost' }], failed: [], qty: [1] });
    }
  }, 60_000);

  it("is refused whole once the scroll's stack changed", async () => {
    const h = await hero();
    const line = await scroll(h, { qty: 3 });
    must(await copy(h, line));
    must(await world.gm.db.from('inventory_lines').update({ qty: 7 }).eq('id', line).select('id'));
    const before = await now(h);
    await expect(undo(world.playerA, h)).rejects.toThrow('changed since');
    expect(await now(h)).toEqual(before);
  });
});

describe('5. no direct write', () => {
  it('of a book or a kept failure by the owner, also after an own copy and with the setting of an Undo', async () => {
    const h = await hero();
    const line = await scroll(h, { qty: 3, item_data: { spells: ['reed-hum', 'mud-wink'] } });
    must(await copy(h, line));
    must(await copy(h, line, { spell: 'mud-wink', copied: false }));
    // Glimmer, known from a lost book alone, copied into a second one: the copy's line is of that book itself.
    const character = { id: h.id, campaignId: world.campaignId };
    await as(world.gm, markSpellBook, { character, bookId: h.book, state: 'lost' });
    const second = (await as(world.gm, addSpellBook, { character, name: 'Oilskin book' })).id;
    must(await copy(h, await scroll(h, { item_data: { spells: ['glimmer'] } }), { spell: 'glimmer', book: second }));
    const before = await now(h);
    const db = world.playerA.db;
    expect((await db.from('spell_books').update({ spells: ['heron-eye'] }).eq('id', second).select('id')).error?.code).toBe('42501');
    // The first book has no line of a copy of its own: no row to write.
    expect((await db.from('spell_books').update({ spells: ['heron-eye'] }).eq('id', h.book).select('id')).data).toEqual([]);
    expect((await db.from('spell_failures').update({ undone: true }).eq('actor_id', h.id).select('id')).error?.code).toBe('42501');
    expect((await db.from('spell_failures').update({ again_at_level: 1 }).eq('actor_id', h.id).select('id')).error?.code).toBe('42501');
    expect((await db.from('actors').update({ spell_book: ['heron-eye'] }).eq('id', h.id).select('id')).error).not.toBeNull();
    // The setting names the line of the character's list, or another's copy: it opens neither the failure nor the book.
    const other = await hero();
    must(await copy(other, await scroll(other)));
    for (const id of [await lineOf(h, 'actors'), await lineOf(other, 'actors')]) {
      const set = `perform set_config('grimoire.reverting', '${id}', true); `;
      expect(sqlAs(world.playerA, `${set} update public.spell_failures set undone = true where actor_id = '${h.id}';`)).toContain("You don't have permission to do that.");
      expect(sqlAs(world.playerA, `${set} update public.spell_books set spells = '[]' where id = '${second}';`)).toContain("You don't have permission to do that.");
    }
    expect(await now(h)).toEqual(before);
  });

  it('and no signed-in role calls what reads the pack', () => {
    const rights = sql(`select p.proname as name, r.role, has_function_privilege(r.role, p.oid, 'execute') as may
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace, (values ('anon'), ('authenticated')) r(role)
      where n.nspname = 'private' and p.proname in ('entry_now', 'choice_key_on', 'table_range', 'spell_level_of', 'copy_rules', 'score_of', 'is_spell_book')`);
    expect(rights).toHaveLength(14);
    expect(rights.filter((r) => r.may)).toEqual([]);
  });
});

describe('6. at the same moment', () => {
  it("a copy, the GM's changes and a level all end, with the list and the books equal", async () => {
    const h = await hero();
    const line = await scroll(h, { qty: 3 });
    const character = { id: h.id, campaignId: world.campaignId };
    const [copied] = await Promise.all([
      copy(h, line),
      as(world.gm, putSpellInBook, { character, bookId: h.book, spell: 'mud-wink' }),
      as(world.playerA, confirmLevel, { character: { ...refOf(h) }, classIndex: 0, level: 4, hpGain: 3, picks: { spells: ['moth-word'] } }),
      world.gm.db.from('inventory_lines').update({ note: 'Damp at one end' }).eq('id', line).select('id'),
    ]);
    expect(copied.error).toBeNull();
    const after = await now(h);
    expect([...after.list].sort()).toEqual(['glimmer', 'moth-word', 'mud-wink', 'reed-hum']);
    expect([...after.books[0]!.spells].sort()).toEqual([...after.list].sort());
    expect(after.qty).toEqual([2]);
  }, 60_000);
});

describe('7. a second failure', () => {
  it('once the level is reached moves the first one on, and its Undo puts it back', async () => {
    const h = await hero();
    const line = await scroll(h, { qty: 3 });
    must(await copy(h, line, { copied: false }));
    must(await world.admin.from('actors').update({ level: 4 }).eq('id', h.id).select('id'));
    must(await copy(h, line, { copied: false }));
    expect((await now(h)).failed).toEqual([{ spell: 'reed-hum', again_at_level: 5 }]);
    await undo(world.playerA, h, 'spell_failures');
    expect(await now(h)).toMatchObject({ failed: [{ spell: 'reed-hum', again_at_level: 4 }], qty: [2] });
  });
});

describe('9. a table that players are not sent', () => {
  it('answers as a missing one, whole; only the GM is sent it', async () => {
    const [table] = must(await world.admin.from('library_entries').select('id, pack_id, pack_entry_id, data').eq('kind', 'table').eq('pack_entry_id', 'book-learning')) as { id: string; pack_id: string; pack_entry_id: string; data: object }[];
    const put = async (change: Record<string, unknown>) => must(await world.admin.from('library_entries').update(change).eq('id', table!.id).select('id'));
    const tries = async () => {
      const said = [];
      for (const person of [world.playerA, world.gm]) {
        const h = await hero('next-level', { fields: { INT: 8 } });
        const line = await scroll(h, { qty: 3, item_data: { spells: ['reed-hum', 'mud-wink'] } });
        for (const more of [{}, { spell: 'mud-wink', copied: false }]) {
          const { data, error, status } = await copy(h, line, more, person);
          said.push({ data, error, status });
        }
        said.push(await now(h));
      }
      return said;
    };
    const sent = async (person: Person) => (must(await person.db.rpc('campaign_library', { campaign: world.campaignId, page_size: 1000 })) as { pack_entry_id: string }[]).some((e) => e.pack_entry_id === 'book-learning');
    try {
      await put({ data: { ...table!.data, gmOnly: true } });
      const closed = await tries();
      expect([await sent(world.gm), await sent(world.playerA)]).toEqual([true, false]);
      await put({ pack_entry_id: 'another-table' });
      expect(closed).toEqual(await tries());
      expect(closed[0]).toMatchObject({ data: true, error: null });
      expect(closed[1]).toMatchObject({ data: true, error: null });
    } finally {
      await put({ data: table!.data, pack_entry_id: table!.pack_entry_id });
    }
  }, 60_000);
});

describe('8. a rule the database cannot be sure of', () => {
  it('refuses nothing: an option for spell books that hangs on another choice', async () => {
    const tries = async () => {
      const h = await hero('next-level', { fields: { INT: 8 } });
      const line = await scroll(h, { qty: 3, item_data: { spells: ['reed-hum', 'mud-wink'] } });
      const said = [await copy(h, line), await copy(h, line, { spell: 'mud-wink', copied: false })];
      return said.map((answer) => answer.error?.message ?? null);
    };
    // INT 8 holds one spell a level, and Glimmer is there: full while the rule is sure.
    const full = "That spell book is full at this spell's level.";
    expect(await tries()).toEqual([full, full]);
    const [option] = must(await world.admin.from('library_entries').select('id, data').eq('kind', 'option').eq('pack_entry_id', 'fen-books')) as { id: string; data: object }[];
    must(await world.admin.from('library_entries').update({ data: { ...option!.data, requires: 'kind-ink=on' } }).eq('id', option!.id).select('id'));
    try {
      expect(await tries()).toEqual([null, null]);
    } finally {
      must(await world.admin.from('library_entries').update({ data: option!.data }).eq('id', option!.id).select('id'));
    }
  }, 60_000);
});
