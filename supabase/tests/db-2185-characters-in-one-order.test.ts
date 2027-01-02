// Issue #2185, part 2: two requests that change several characters lock them in one order, by their ids, so neither holds a
// character that the other waits for ("deadlock detected", 40P01). Before, each took them in the order in which it was
// asked, and an Undo in the order in which the log held them
// (supabase/migrations/20270102002260_db_2185_characters_in_one_order.sql).
// TEST project or CI's local database; invented names.
// Each case names three characters in turn, the other request the same three from the other end, and another session holds
// the middle one until both wait. So each has its first character, whatever the ids are.
//   Purpose (each with no deadlock, both answers good, and every character's XP right):
//   1. Two gifts of XP.
//   2. A share-out of party XP and a gift of XP.
//   3. The Undo of a gift, and another gift.
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
/** Wren, Moss and Ash. */
let three: string[];

beforeAll(async () => {
  world = await buildWorld();
  const moss = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Moss', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active' })
      .select('id')
      .single(),
  ).id as string;
  three = [world.wrenId, moss, world.ashId];
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  must(await world.admin.from('actors').update({ classes: [{ classRef: 'lantern-warden', level: 1, xp: 100 }] }).in('id', three).select('id'));
});

const xp = async () => {
  const rows = must(await world.admin.from('actors').select('id, classes').in('id', three)) as { id: string; classes: { xp: number }[] }[];
  return three.map((id) => rows.find((row) => row.id === id)!.classes[0]!.xp);
};
const gives = (actors: string[], gain: number) => actors.map((actor) => ({ actor, gains: [gain] }));
const give = (actors: string[], gain: number) => tagged(world.gm, 'xp.give', crypto.randomUUID()).rpc('give_xp', { campaign: world.campaignId, gives: gives(actors, gain) });
const waiting = `count(*) filter (where s.wait_event_type = 'Lock')`;

/** Sends the first request, and the second once the first waits; the middle character is held until both wait. */
async function cross(first: () => PromiseLike<{ error: unknown }>, second: () => PromiseLike<{ error: unknown }>): Promise<unknown[]> {
  const held = await holdWhile(`perform 1 from public.actors where id = '${three[1]}' for update;`, `${waiting} >= 2`);
  const one = Promise.resolve(first());
  await expect
    .poll(
      async () => {
        // runSql blocks: this lets the request leave.
        await new Promise((next) => setTimeout(next, 50));
        return (JSON.parse(runSql(sqlTarget(), `select (${waiting})::int as n from pg_stat_activity s`)) as { n: number }[])[0]!.n;
      },
      { timeout: 15_000 },
    )
    .toBe(1);
  const answers = await Promise.all([one, second()]);
  await held.ended;
  return answers.map((answer) => answer.error);
}

it('two gifts of XP that name the same characters from either end both go through', async () => {
  expect(await cross(() => give(three, 10), () => give([...three].reverse(), 5))).toEqual([null, null]);
  expect(await xp()).toEqual([115, 115, 115]);
}, 90_000);

it('a share-out of party XP and a gift that name them from either end both go through', async () => {
  const line = must(await world.gm.db.rpc('add_party_xp', { campaign: world.campaignId, source: 'gm', amount: 60, what: 'The ford held' })) as { id: string };
  const share = () => tagged(world.gm, 'xp.shareOut', crypto.randomUUID()).rpc('share_out_party_xp', { campaign: world.campaignId, lines: [line.id], shares: gives(three, 20) });
  expect(await cross(share, () => give([...three].reverse(), 5))).toEqual([null, null]);
  expect(await xp()).toEqual([125, 125, 125]);
}, 90_000);

// From either end: which one crossed hung on the order in which the log gave the gift's lines.
it.each(['first', 'last'])('the Undo of a gift and another gift that names the %s of them first both go through', async (from) => {
  must(await give(three, 10));
  const [line] = must(
    await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'xp.give').is('reverts_event_id', null).order('seq', { ascending: false }).limit(1),
  ) as { id: string }[];
  const undo = () => tagged(world.gm, 'undo', crypto.randomUUID()).rpc('undo_request_said', { event_id: line!.id });
  expect(await cross(undo, () => give(from === 'first' ? three : [...three].reverse(), 5))).toEqual([null, null]);
  expect(await xp()).toEqual([105, 105, 105]);
}, 90_000);
