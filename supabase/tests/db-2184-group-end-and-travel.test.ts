// Issue #2184: the last of a group leaves it while the GM moves that group on its way: no deadlock. The group's end
// closes its travel row as the request commits (private.end_group_number), after the campaign's tick; the GM's move holds
// that row and waits for the tick. Now the last to leave a group takes its open rows at once, before any tick
// (supabase/migrations/20270102002270_db_2184_group_rows_before_tick.sql).
// TEST project or CI's local database; invented names.
//   Purpose (neither answer a deadlock):
//   1. A character and their hireling, two people, leave their group at once for a new one: they go, the group's travel
//      row is closed, and the GM's move reads that there is no day to spend.
//   2. The one character of a group, archived, is deleted: the same.
//   3. A character leaves with their hireling while the GM moves that hireling to another group: both are answered.
//   4. Someone leaves a group that others stay in: its travel row keeps the GM's move.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

type Send = () => PromiseLike<{ error: unknown }>;
const as = (person: Person, type: string) => tagged(person, type, crypto.randomUUID());
type Trail = { campaignId: string; reed: string; bree: string; moss: string; rowId: string };

/**
 * An expedition of Reed and the hireling Bree (player A's), Moss and Wick (player B's). Group 2, with a day's travel of 8
 * points, is Reed and Bree, or Moss alone; the others are group 1.
 */
async function trail(two: 'Reed' | 'Moss' = 'Reed'): Promise<Trail> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Reed Causeway', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, role: 'gm' | 'player') => ({ campaign_id: campaignId, user_id: person.id, base_role: role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  const pc = (name: string, owner: Person, kind = 'pc') => ({ campaign_id: campaignId, kind, name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const made = must(
    await world.admin.from('actors').insert([pc('Reed', world.playerA), pc('Bree', world.playerA, 'hireling'), pc('Moss', world.playerB), pc('Wick', world.playerB)]).select('id, name'),
  ) as { id: string; name: string }[];
  const idOf = (name: string) => made.find((a) => a.name === name)!.id;
  must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id'));
  must(await as(world.gm, 'party.chooseGroup').rpc('choose_party_group', { actor: idOf(two) }));
  const row = must(await as(world.gm, 'travel.dayStart').rpc('start_travel_day', { campaign: campaignId, group_no: 2, day: 0, total: 8 })) as { id: string };
  return { campaignId, reed: idOf('Reed'), bree: idOf('Bree'), moss: idOf('Moss'), rowId: row.id };
}
const move = (t: Trail): Send => () => as(world.gm, 'travel.move').rpc('travel_move', { campaign: t.campaignId, group_no: 2, cost: 3 });
const travelRow = async (t: Trail) => must(await world.admin.from('travel_groups').select('spent, undone').eq('id', t.rowId).single());

/**
 * The one who leaves first, then the GM's move: another session holds the group's travel row until the one who leaves waits
 * (for that row; without the repair, for the tick at their commit), and one more holds the campaign's tick until both
 * wait. Without the repair the move then has the row and asks for the tick, and the other has asked for the tick and still
 * needs the row.
 */
async function leaveWhileMoving(t: Trail, leave: Send): Promise<unknown[]> {
  const tick = await holdWhile(
    `perform 1 from public.campaign_ticks where campaign_id = '${t.campaignId}' and user_id is null for update;`,
    `count(*) filter (where s.wait_event_type = 'Lock') >= 2 and count(*) filter (where s.state = 'active' and s.query like '%send-twice hold%') = 0`,
  );
  const row = await holdWhile(`perform 1 from public.travel_groups where id = '${t.rowId}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock') >= 1`);
  const errors = await oneThenOther(leave, move(t));
  await Promise.all([tick.ended, row.ended]);
  return errors;
}

/** Sends the first request, and the other once the first waits for a row: it would else come first. */
async function oneThenOther(first: Send, other: Send): Promise<unknown[]> {
  const one = Promise.resolve(first());
  await expect
    .poll(
      async () => {
        // runSql blocks: this lets the request leave.
        await new Promise((next) => setTimeout(next, 50));
        return (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`)) as { n: number }[])[0]!.n;
      },
      { timeout: 15_000 },
    )
    .toBe(1);
  return (await Promise.all([one, other()])).map((answer) => answer.error);
}

/** The one who leaves is answered; the group is gone when the move has its turn, and the GM reads why it does nothing. */
const GROUP_ENDED_FIRST = [null, expect.objectContaining({ message: 'Start the day first.' })];

it('a character and their hireling leave their group for a new one while the GM moves it', async () => {
  const t = await trail();
  const leave: Send = () => as(world.playerA, 'party.chooseGroup').rpc('choose_party_group', { actor: t.reed });
  expect(await leaveWhileMoving(t, leave)).toEqual(GROUP_ENDED_FIRST);
  expect(await travelRow(t)).toEqual({ spent: 0, undone: true });
}, 90_000);

it('the one character of a group, archived, is deleted while the GM moves it', async () => {
  const t = await trail('Moss');
  // Only an archived character can be deleted once approved.
  must(await world.admin.from('actors').update({ status: 'archived' }).eq('id', t.moss).select('id'));
  const remove: Send = () => as(world.gm, 'character.delete').from('actors').delete().eq('id', t.moss).select('id').single();
  expect(await leaveWhileMoving(t, remove)).toEqual(GROUP_ENDED_FIRST);
  expect(await travelRow(t)).toEqual({ spent: 0, undone: true });
}, 90_000);

it('a character leaves with their hireling while the GM moves that hireling elsewhere: both go through', async () => {
  const t = await trail();
  const row = await holdWhile(`perform 1 from public.travel_groups where id = '${t.rowId}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock') >= 2`);
  const leave: Send = () => as(world.playerA, 'party.chooseGroup').rpc('choose_party_group', { actor: t.reed });
  const moveBree: Send = () => as(world.gm, 'party.chooseGroup').rpc('choose_party_group', { actor: t.bree, to_group: 1 });
  expect(await oneThenOther(leave, moveBree)).toEqual([null, null]);
  await row.ended;
  const groups = must(await world.admin.from('party_group_members').select('actor_id, group_number').in('actor_id', [t.reed, t.bree])) as { actor_id: string; group_number: number }[];
  expect([t.reed, t.bree].map((id) => groups.find((m) => m.actor_id === id)!.group_number)).toEqual([3, 1]);
}, 90_000);

it('someone leaves a group that others stay in while the GM moves it: the move stands', async () => {
  const t = await trail();
  must(await as(world.gm, 'party.chooseGroup').rpc('choose_party_group', { actor: t.moss, to_group: 2 }));
  const leave: Send = () => as(world.gm, 'party.chooseGroup').rpc('choose_party_group', { actor: t.moss, to_group: 1 });
  expect(await leaveWhileMoving(t, leave)).toEqual([null, null]);
  expect(await travelRow(t)).toEqual({ spent: 3, undone: false });
}, 90_000);
