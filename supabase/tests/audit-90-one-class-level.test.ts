// A character with one class has one level (ticket #2003; migration …_audit_90_one_class_level.sql): the next
// level follows the level on the character's row, the one every screen shows, also after the GM changed it by hand. A
// local database; invented characters. What it checks, in plain words:
//   * a character made at level 1, asked by the GM to be level 3 and approved, takes level 4, and both copies of its level
//     read 4 after it; its Undo puts the character back, and the level can be taken again;
//   * the GM gives that character its next level, and the player takes it;
//   * a character whose level the GM lowered takes the level after the lower one;
//   * a level skipped on purpose is still refused, and so is the level after the old copy;
//   * a character with two classes still goes by each class's own level.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { editCharacter, resubmitCharacter, reviewCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { confirmLevel, giveLevel } from '../../src/modules/characters/levelUpData.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Heron Stair', created_by: world.gm.id }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

type Hero = { id: string; campaignId: string; ownerUserId: string };
async function make(approval: 'pending' | 'approved', level: number, classes: { classRef: string; level: number; xp: number }[]): Promise<Hero> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaignId, kind: 'pc', name: 'Wren', owner_type: 'user', owner_user_id: world.playerA.id, approval, status: 'active', level, classes, hp_max: 8, hp_current: 8 })
      .select('id')
      .single(),
  );
  return { id: row.id as string, campaignId, ownerUserId: world.playerA.id };
}
const levels = async (hero: Hero) => {
  const row = must(await world.admin.from('actors').select('level, classes').eq('id', hero.id).single());
  return [row.level, ...(row.classes as { level: number }[]).map((c) => c.level)];
};
const ref = async (hero: Hero) => toCharacterRef(must(await world.admin.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status').eq('id', hero.id).single()) as Parameters<typeof toCharacterRef>[0]);
const take = (hero: Hero, level: number, classIndex = 0) => as(world.playerA, confirmLevel, { character: hero, classIndex, level, hpGain: 3 });

/** A character made at level 1 that the GM asked to be level 3, sent again and approved. */
async function raisedAtReview(): Promise<Hero> {
  const hero = await make('pending', 1, [{ classRef: 'lantern-warden', level: 1, xp: 9000 }]);
  await ok(as(world.gm, reviewCharacter, { character: await ref(hero), decision: 'level', level: 3 }));
  await ok(as(world.playerA, resubmitCharacter, { character: await ref(hero) }));
  await ok(as(world.gm, reviewCharacter, { character: await ref(hero), decision: 'approved', hpMax: 14 }));
  return hero;
}

describe('the next level of a character with one class (#2003)', () => {
  // Purpose: after the GM asked for level 3 at review, the player takes level 4; both copies of the level read 4. The
  // player's Undo puts the character back, and the level can be taken again.
  it('follows the level the GM asked for at review', async () => {
    const hero = await raisedAtReview();
    expect((await levels(hero))[0]).toBe(3);
    const before = await levels(hero);
    expect(said(await take(hero, 4))).toBe('done');
    expect(await levels(hero)).toEqual([4, 4]);
    const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_id', hero.id).eq('type', 'level.confirm').order('seq', { ascending: false }).limit(1))[0]!;
    await ok(as(world.playerA, undoChange, { campaignId, eventId: line.id as string, authorUserId: world.playerA.id }));
    expect(await levels(hero)).toEqual(before);
    expect(said(await take(hero, 4))).toBe('done');
    expect(await levels(hero)).toEqual([4, 4]);
  });

  // Purpose: sending the character again, undone from the log by the GM, puts it back as the GM sent it back, the level
  // the GM asked for kept; sent again and approved, its next level is still the one after that.
  it('still follows that level once the send was undone and done again', async () => {
    const hero = await make('pending', 1, [{ classRef: 'lantern-warden', level: 1, xp: 9000 }]);
    await ok(as(world.gm, reviewCharacter, { character: await ref(hero), decision: 'level', level: 3 }));
    const sentBack = (await ref(hero)).approval;
    await ok(as(world.playerA, resubmitCharacter, { character: await ref(hero) }));
    expect((await ref(hero)).approval).toBe('pending');
    const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_id', hero.id).eq('type', 'character.resubmit').limit(1))[0]!;
    await ok(as(world.gm, undoChange, { campaignId, eventId: line.id as string, authorUserId: world.playerA.id }));
    expect([(await ref(hero)).approval, (await levels(hero))[0]]).toEqual([sentBack, 3]);
    await ok(as(world.playerA, resubmitCharacter, { character: await ref(hero) }));
    await ok(as(world.gm, reviewCharacter, { character: await ref(hero), decision: 'approved', hpMax: 14 }));
    expect(said(await take(hero, 4))).toBe('done');
  });

  // Purpose: the GM gives the same character its next level, and the player takes it.
  it('is given by the GM, and taken', async () => {
    const hero = await raisedAtReview();
    expect(said(await as(world.gm, giveLevel, { character: hero, classIndex: 0, level: 4, reason: 'The stair held', gains: [] }))).toBe('done');
    expect(said(await take(hero, 4))).toBe('done');
    expect(await levels(hero)).toEqual([4, 4]);
  });

  // Purpose: a character whose level the GM lowered by hand, in Edit, takes the level after the lower one.
  it('follows a level the GM lowered in Edit', async () => {
    const hero = await make('approved', 5, [{ classRef: 'lantern-warden', level: 5, xp: 9000 }]);
    await ok(as(world.gm, editCharacter, { character: await ref(hero), changes: { level: 2 } }));
    expect(said(await take(hero, 6))).toBe('A level is taken one at a time: the next is level 3.');
    expect(said(await take(hero, 3))).toBe('done');
    expect(await levels(hero)).toEqual([3, 3]);
  });

  // Purpose: a level skipped on purpose is refused, taken or given, and so is a level the character already has.
  it('refuses a skipped level and one already held', async () => {
    const hero = await raisedAtReview();
    const held = await levels(hero);
    for (const level of [2, 3, 5, 6]) {
      expect(said(await take(hero, level))).toBe('A level is taken one at a time: the next is level 4.');
      expect(said(await as(world.gm, giveLevel, { character: hero, classIndex: 0, level, reason: 'Too far', gains: [] }))).toBe('A level is given one at a time: the next is level 4.');
    }
    expect(await levels(hero)).toEqual(held);
  });

  // Purpose: with two classes, each goes by its own level, not by the character's.
  it('leaves two classes at their own levels', async () => {
    const hero = await make('approved', 5, [
      { classRef: 'lantern-warden', level: 3, xp: 9000 },
      { classRef: 'reed-singer', level: 2, xp: 9000 },
    ]);
    expect(said(await take(hero, 6, 1))).toBe('A level is taken one at a time: the next is level 3.');
    expect(said(await take(hero, 3, 1))).toBe('done');
    expect(await levels(hero)).toEqual([6, 3, 3]);
  });
});
