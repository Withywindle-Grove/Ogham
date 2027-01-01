// What the log keeps of a character deleted for good (ticket #2007; migration
// …_audit_96_character_delete_copy.sql; deletion exception 2: the deletion keeps a full copy). A local
// database; invented words. What it checks, in plain words:
//   * the coins, the level records, the trainings and the XP shares are each in the log, whole, as the character's own
//     deletion;
//   * the XP shares, which can be many, are one line;
//   * those lines are the GM's alone: neither another player nor the owner reads them;
//   * a character with none of these leaves only the line it always left;
//   * a deleted campaign writes nothing.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { deleteCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
type Line = { type: string; target_table: string; target_id: string; audience: string; owner_user_id: string | null; request_id: string | null; before: Record<string, unknown>; after: unknown };

/** An archived character of player A's. */
async function archived(name: string) {
  const row = { campaign_id: world.campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'archived', level: 2 };
  return must(await world.admin.from('actors').insert(row).select('id').single()).id as string;
}
async function deleteForGood(person: Person, id: string) {
  const row = must(await world.admin.from('actors').select('*').eq('id', id).single());
  const db = asDb(person);
  const done = await runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, deleteCharacter, { character: toCharacterRef(row as Parameters<typeof toCharacterRef>[0]) });
  if (!done.ok) throw new Error(done.message);
}
/** The lines a deletion wrote, newest last. */
const deletionLines = async (actorId: string) => {
  const own = must(await world.admin.from('events').select('request_id').eq('target_table', 'actors').eq('target_id', actorId).is('after', null).single());
  return must(
    await world.admin.from('events').select('type, target_table, target_id, audience, owner_user_id, request_id, before, after').eq('request_id', own.request_id as string).order('seq'),
  ) as Line[];
};

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a character deleted for good (#2007)', () => {
  let id = '';
  let lines: Line[] = [];
  beforeAll(async () => {
    id = await archived('Old Tobin');
    const mine = { campaign_id: world.campaignId, actor_id: id };
    must(await world.admin.from('purses').update({ coins: { heron: 240 } }).eq('actor_id', id).select('id'));
    must(await world.admin.from('level_ups').insert({ ...mine, class_index: 0, level: 2, hp_gain: 5 }).select('id'));
    must(await world.admin.from('earlier_rolls').insert({ ...mine, kind: 'growth', level: 2, picks: { growth: ['Reeds behind the ears'] } }).select('id'));
    must(await world.admin.from('given_levels').insert({ ...mine, class_index: 0, level: 2, reason: 'The bog king owed it' }).select('id'));
    must(await world.admin.from('trainings').insert({ ...mine, level: 2, weeks: 3 }).select('id'));
    must(await world.admin.from('xp_shares').insert([120, 80, 45].map((given) => ({ ...mine, share_out: crypto.randomUUID(), given }))).select('id'));
    await deleteForGood(world.playerA, id);
    lines = await deletionLines(id);
  }, 60_000);
  const of = (table: string) => lines.filter((line) => line.target_table === table);

  // Purpose: the coins are in the log as they were when the character went.
  it('keeps its coins', () => {
    expect(of('purses').map((line) => [line.type, (line.before as { coins: unknown }).coins, line.after])).toEqual([['character.delete', { heron: 240 }, null]]);
  });

  // Purpose: each level taken or given, each roll made later for one (#2569), and each training, is there whole.
  it('keeps its level records, earlier rolls and trainings', () => {
    expect(of('level_ups').map((line) => [line.type, line.before.level, line.before.hp_gain])).toEqual([['character.delete', 2, 5]]);
    expect(of('earlier_rolls').map((line) => [line.type, line.before.level, line.before.picks])).toEqual([['character.delete', 2, { growth: ['Reeds behind the ears'] }]]);
    expect(of('given_levels').map((line) => [line.type, line.before.reason])).toEqual([['character.delete', 'The bog king owed it']]);
    expect(of('trainings').map((line) => [line.type, line.before.weeks])).toEqual([['character.delete', 3]]);
  });

  // Purpose: every XP share is there, in one line however many there are.
  it('keeps its XP shares, in one line', () => {
    expect(of('xp_shares')).toHaveLength(1);
    const [line] = of('xp_shares');
    expect([line!.type, line!.target_id, line!.before.actor_id, line!.after]).toEqual(['character.delete', id, id, null]);
    expect((line!.before.shares as { given: number }[]).map((share) => share.given).sort((a, b) => a - b)).toEqual([45, 80, 120]);
  });

  // Purpose: hard rule 5. The new lines go to the GM alone: a player who could not read the purse still cannot.
  it('shows these lines to the GM alone', async () => {
    const tables = ['purses', 'level_ups', 'earlier_rolls', 'given_levels', 'trainings', 'xp_shares'];
    const read = async (person: Person) =>
      must(await person.db.from('events').select('target_table').eq('request_id', lines[0]!.request_id!).in('target_table', tables)).map((e) => e.target_table as string).sort();
    expect(await read(world.gm)).toEqual([...tables].sort());
    expect(await read(world.playerB)).toEqual([]);
    expect(await read(world.playerA)).toEqual([]);
  });

  // Purpose: a character with an empty purse and no records writes no new line.
  it('writes nothing for what was never there', async () => {
    const plain = await archived('Nobody Much');
    await deleteForGood(world.playerA, plain);
    expect((await deletionLines(plain)).map((line) => line.target_table).filter((t) => ['purses', 'level_ups', 'earlier_rolls', 'given_levels', 'trainings', 'xp_shares'].includes(t))).toEqual([]);
  });
});

describe('a campaign deleted with its characters (#2007)', () => {
  // Purpose: a campaign's deletion takes its log with it: the new lines neither stop it nor outlive it.
  it('goes as before, and leaves no line', async () => {
    const camp = must(await world.admin.from('campaigns').insert({ name: 'The Short Fen', created_by: world.gm.id }).select('id').single()).id as string;
    const pc = must(await world.admin.from('actors').insert({ campaign_id: camp, kind: 'pc', name: 'Brief Wick', owner_type: 'gm', approval: 'approved', status: 'active', level: 1 }).select('id').single()).id as string;
    must(await world.admin.from('purses').update({ coins: { heron: 3 } }).eq('actor_id', pc).select('id'));
    must(await world.admin.from('xp_shares').insert({ campaign_id: camp, actor_id: pc, share_out: crypto.randomUUID(), given: 10 }).select('id'));
    must(await world.admin.from('campaigns').delete().eq('id', camp).select('id'));
    expect(must(await world.admin.from('events').select('id').eq('campaign_id', camp))).toEqual([]);
  });
});
