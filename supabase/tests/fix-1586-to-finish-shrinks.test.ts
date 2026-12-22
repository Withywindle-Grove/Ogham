// #1586: once a character is approved, its owner only takes steps off the To finish list of the creation record
// (supabase/migrations/20261222120000_fix_1586_to_finish_shrinks.sql). TEST project only; invented content.
// The players and the GM write the table through their own client, as a changed device could, not through a command.
// In plain words:
//   1. The owner of an approved character can't add a step, whatever the list held, so First spells can't be put on
//      it to open the spell book's guard; nor can an Undo put a finished step back.
//   2. Taking a step off stays theirs, First spells put off at creation can still be finished, and the GM and a
//      character not yet approved are as free as before.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { editCharacter } from '../../src/modules/characters/commands.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}

type Approval = 'draft' | 'pending' | 'approved' | 'rejected';

/** A fresh character of player A's with one spell in the book. `toFinish` undefined: the record holds no list. */
async function hero(toFinish?: unknown, approval: Approval = 'approved') {
  const made = { method: 'rolled', rolled: { STR: 12 } };
  const withList = (list: unknown) => (list === undefined ? made : { ...made, toFinish: list });
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval, status: 'active', level: 1, spell_book: ['glimmer'], creation: withList(toFinish) })
      .select('id')
      .single(),
  );
  const id = row.id as string;
  const write = async (person: Person, patch: Record<string, unknown>) => {
    const { data, error } = await person.db.from('actors').update(patch).eq('id', id).select('id');
    return error ? error.code : data.length === 1 ? 'saved' : 'no row';
  };
  return {
    id,
    withList,
    /** Writes the record with this list ('undefined': with none), all else as it was made; says "saved" or the refusal's code. */
    writeList: (person: Person, list: unknown) => write(person, { creation: withList(list) }),
    writeBook: (person: Person, spells: string[]) => write(person, { spell_book: spells }),
    saved: async () => must(await world.admin.from('actors').select('creation, spell_book').eq('id', id).single()) as { creation: unknown; spell_book: unknown },
    ref: { id, campaignId: world.campaignId, ownerType: 'user' as const, ownerUserId: world.playerA.id, approval, archived: false },
  };
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. the owner of an approved character adds no step', () => {
  // Purpose (#1586; hard rule 3): the owner of an approved character with nothing to finish can't put First spells on
  // the list, and so can't change the spell book afterwards; the record and the book stay as they were.
  it.fails('refuses First spells on a record with no list, and the spell book after it', async () => {
    const sedge = await hero();
    const list = await sedge.writeList(world.playerA, ['spells']);
    const book = await sedge.writeBook(world.playerA, ['glimmer', 'mire-grip']);
    expect({ list, book }).toEqual({ list: '42501', book: '42501' });
    expect(await sedge.saved()).toEqual({ creation: sedge.withList(undefined), spell_book: ['glimmer'] });
  });

  // Purpose (#1586): it is the names that are compared, not how many there are: a step is refused on an empty list,
  // beside the steps still there, in the place of one of them, and where the saved value is no list at all.
  it.fails('refuses a new step beside the old ones, in the place of one, or where the saved value is no list', async () => {
    const said: Record<string, string> = {};
    for (const [name, was, next] of [
      ['on an empty list', [], ['spells']],
      ['beside the old ones', ['languages'], ['languages', 'spells']],
      ['in the place of one', ['languages', 'gear'], ['languages', 'spells']],
      ['where a lone word was saved', 'spells', ['spells']],
      ['where an object was saved', { spells: true }, ['spells']],
    ] as const) {
      const sedge = await hero(was);
      said[name] = await sedge.writeList(world.playerA, next);
    }
    expect(said).toEqual({
      'on an empty list': '42501',
      'beside the old ones': '42501',
      'in the place of one': '42501',
      'where a lone word was saved': '42501',
      'where an object was saved': '42501',
    });
  });

  // Purpose (#1586; hard rule 4): an Undo is held to the same rule as any other change: once approved, the owner can't
  // undo a finished First spells back onto the list, whether it was finished before the approval or after; the GM can.
  it.fails("refuses the owner's Undo of a finished step, and lets the GM's through", async () => {
    const said: unknown[] = [];
    for (const finishedWhile of ['pending', 'approved'] as const) {
      const sedge = await hero(['spells'], finishedWhile);
      const done = await as(world.playerA, editCharacter, { character: sedge.ref, changes: { creation: sedge.withList(undefined) } });
      if (!done.ok) throw new Error(done.message);
      must(await world.admin.from('actors').update({ approval: 'approved' }).eq('id', sedge.id).select('id'));
      const line = must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('target_id', sedge.id).eq('type', 'character.edit').order('seq', { ascending: false }).limit(1))[0]!;
      const undo = (person: Person) => as(person, undoChange, { campaignId: world.campaignId, eventId: line.id as string, authorUserId: world.playerA.id });
      const owner = await undo(world.playerA);
      const afterOwner = (await sedge.saved()).creation;
      const gm = await undo(world.gm);
      said.push({ owner: owner.ok, afterOwner, gm: gm.ok, afterGm: (await sedge.saved()).creation });
    }
    const made = { method: 'rolled', rolled: { STR: 12 } };
    const each = { owner: false, afterOwner: made, gm: true, afterGm: { ...made, toFinish: ['spells'] } };
    expect(said).toEqual([each, each]);
  });
});

describe('2. what stays as it was', () => {
  // Purpose (#1586): the owner of an approved character takes steps off, one at a time and the last with the list
  // itself, and the order of those left is free.
  it('lets the owner take steps off, in any order', async () => {
    const sedge = await hero(['languages', 'spells', 'gear']);
    expect(await sedge.writeList(world.playerA, ['gear', 'languages'])).toBe('saved');
    expect((await sedge.saved()).creation).toEqual(sedge.withList(['gear', 'languages']));
    expect(await sedge.writeList(world.playerA, [])).toBe('saved');
    expect((await sedge.saved()).creation).toEqual(sedge.withList([]));
    expect(await sedge.writeList(world.playerA, undefined)).toBe('saved');
    expect((await sedge.saved()).creation).toEqual(sedge.withList(undefined));
  });

  // Purpose (#1586; cr-13): a character approved with First spells put off can still finish it: the owner writes the
  // book, then takes the step off; after that the book is the GM's.
  it('lets the owner finish First spells, and then the book is closed', async () => {
    const sedge = await hero(['spells']);
    expect(await sedge.writeBook(world.playerA, ['glimmer', 'mire-grip'])).toBe('saved');
    expect(await sedge.writeList(world.playerA, undefined)).toBe('saved');
    expect(await sedge.writeBook(world.playerA, ['glimmer'])).toBe('42501');
    expect(await sedge.saved()).toEqual({ creation: sedge.withList(undefined), spell_book: ['glimmer', 'mire-grip'] });
  });

  // Purpose (#1586): the GM adds a step to an approved character's list and changes its book, as before.
  it('lets the GM add a step and change the book', async () => {
    const sedge = await hero();
    expect(await sedge.writeBook(world.gm, ['glimmer', 'reed-hum'])).toBe('saved');
    expect(await sedge.writeList(world.gm, ['languages', 'spells'])).toBe('saved');
    expect(await sedge.saved()).toEqual({ creation: sedge.withList(['languages', 'spells']), spell_book: ['glimmer', 'reed-hum'] });
  });

  // Purpose (#1586; Decide later in guided creation): before approval the owner is free: on a draft, a character that
  // waits and one sent back, they add a step and change the book.
  it('lets the owner add a step and change the book before approval', async () => {
    for (const approval of ['draft', 'pending', 'rejected'] as const) {
      const sedge = await hero(undefined, approval);
      expect(await sedge.writeList(world.playerA, ['languages', 'spells'])).toBe('saved');
      expect(await sedge.writeList(world.playerA, ['languages'])).toBe('saved');
      expect(await sedge.writeBook(world.playerA, ['glimmer', 'mire-grip'])).toBe('saved');
      expect(await sedge.saved()).toEqual({ creation: sedge.withList(['languages']), spell_book: ['glimmer', 'mire-grip'] });
    }
  });
});
