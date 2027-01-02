// Issue #2871: the last two people of a group leave it at the same moment. Each request saw the other still in the group,
// so neither ended it, and the next group with that number started with its travel, its turn and its lost mark. Now those
// who leave wait for each other before they look (private.end_group_number,
// supabase/migrations/20270102002420_db_2871_last_two_leave_at_once.sql).
// TEST project or CI's local database; invented names.
//   Purpose (two requests that reach their commit together; neither answer an error):
//   1. Two players take their characters to another group at once: the empty group's travel row, turn state and lost mark
//      are closed, its lost mark on the day of its travel, and the next group with that number has none of them.
//   2. One of the two goes to a new group, so that request has the campaign's tick already: both are answered, no deadlock,
//      and the group is ended.
//   3. One of the two characters is deleted for good while the other leaves: the group is ended.
//   4. Two of three leave at once: the group keeps its open rows.
//   5. The Undo of both requests, the later first, opens the group's rows again.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

type Answer = { error: unknown };
type Trail = { campaignId: string; reed: string; moss: string; wick: string };
const as = (person: Person, type: string) => tagged(person, type, crypto.randomUUID());
const choose = (person: Person, actor: string, group?: number) => as(person, 'party.chooseGroup').rpc('choose_party_group', { actor, ...(group === undefined ? {} : { to_group: group }) });

/**
 * An expedition of Reed (player A's), Moss and Wick (player B's), and Fenn (the GM's), who stays in group 1. Group 2 is
 * Reed and Moss, with Wick or without; it is on day 3 of its travel, lost since day 1, with a turn under way.
 */
async function trail(withWick = false): Promise<Trail> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Heron Causeway', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, role: 'gm' | 'player') => ({ campaign_id: campaignId, user_id: person.id, base_role: role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const made = must(await world.admin.from('actors').insert([pc('Reed', world.playerA), pc('Moss', world.playerB), pc('Wick', world.playerB), pc('Fenn', world.gm)]).select('id, name')) as {
    id: string;
    name: string;
  }[];
  const idOf = (name: string) => made.find((a) => a.name === name)!.id;
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id').single()).id as string;
  must(await choose(world.gm, idOf('Reed')));
  for (const name of withWick ? ['Moss', 'Wick'] : ['Moss']) must(await choose(world.gm, idOf(name), 2));
  must(await as(world.gm, 'travel.dayStart').rpc('start_travel_day', { campaign: campaignId, group_no: 2, day: 3, total: 8 }));
  const group = { campaign_id: campaignId, group_number: 2 };
  must(await world.admin.from('group_lost').insert({ ...group, expedition_id: expedition, since_day: 1 }).select('id'));
  must(await world.admin.from('turn_states').insert({ ...group, clock_seconds: 0, familiar: true }).select('id'));
  return { campaignId, reed: idOf('Reed'), moss: idOf('Moss'), wick: idOf('Wick') };
}

/** Sends both while another session holds the campaign's tick, until both wait: neither is done before the other has begun. */
async function atOnce(t: Trail, one: () => PromiseLike<Answer>, other: () => PromiseLike<Answer>): Promise<unknown[]> {
  const { ended } = await holdWhile(
    `perform 1 from public.campaign_ticks where campaign_id = '${t.campaignId}' and user_id is null for update;`,
    `count(*) filter (where s.wait_event_type = 'Lock') >= 2`,
  );
  const answers = await Promise.all([one(), other()]);
  await ended;
  return answers.map((answer) => answer.error);
}

/** How many rows are open under number 2: travel rows, turn states and lost marks. */
async function open(t: Trail): Promise<{ travel: number; turn: number; lost: number }> {
  const under2 = async (table: 'travel_groups' | 'turn_states' | 'group_lost') =>
    must(await world.admin.from(table).select('*').eq('campaign_id', t.campaignId).eq('group_number', 2).eq('undone', false)) as { closed?: boolean; found_day?: number | null }[];
  const [travel, turn, lost] = [await under2('travel_groups'), await under2('turn_states'), await under2('group_lost')];
  return { travel: travel.length, turn: turn.filter((s) => !s.closed).length, lost: lost.filter((l) => l.found_day === null).length };
}
const ALL_OPEN = { travel: 1, turn: 1, lost: 1 };
const NONE_OPEN = { travel: 0, turn: 0, lost: 0 };

it('the last two leave for another group at once: the next group with that number starts clean', async () => {
  const t = await trail();
  expect(await open(t)).toEqual(ALL_OPEN);
  expect(await atOnce(t, () => choose(world.playerA, t.reed, 1), () => choose(world.playerB, t.moss, 1))).toEqual([null, null]);
  expect(await open(t)).toEqual(NONE_OPEN);
  expect(must(await world.admin.from('group_lost').select('found_day').eq('campaign_id', t.campaignId))).toEqual([{ found_day: 3 }]);
  expect(must(await choose(world.gm, t.wick))).toMatchObject({ group_number: 2 });
  expect(await open(t)).toEqual(NONE_OPEN);
}, 90_000);

it('one of the last two leaves for a new group: no deadlock, and the group is ended', async () => {
  const t = await trail();
  expect(await atOnce(t, () => choose(world.playerA, t.reed), () => choose(world.playerB, t.moss, 1))).toEqual([null, null]);
  expect(await open(t)).toEqual(NONE_OPEN);
}, 90_000);

it('one of the last two is deleted while the other leaves: the group is ended', async () => {
  const t = await trail();
  // Only an archived character can be deleted once approved.
  must(await world.admin.from('actors').update({ status: 'archived' }).eq('id', t.moss).select('id'));
  const remove = () => as(world.gm, 'character.delete').from('actors').delete().eq('id', t.moss).select('id').single();
  expect(await atOnce(t, () => choose(world.playerA, t.reed, 1), remove)).toEqual([null, null]);
  expect(await open(t)).toEqual(NONE_OPEN);
}, 90_000);

it('two of three leave at once: the group keeps its open rows', async () => {
  const t = await trail(true);
  expect(await atOnce(t, () => choose(world.playerA, t.reed, 1), () => choose(world.playerB, t.moss, 1))).toEqual([null, null]);
  expect(await open(t)).toEqual(ALL_OPEN);
}, 90_000);

it('the Undo of both, the later first, opens the rows again', async () => {
  const t = await trail();
  expect(await atOnce(t, () => choose(world.playerA, t.reed, 1), () => choose(world.playerB, t.moss, 1))).toEqual([null, null]);
  const events = must(await world.admin.from('events').select('id, type, actor_user_id, target_id, after').eq('campaign_id', t.campaignId)) as {
    id: string;
    type: string;
    actor_user_id: string;
    after: { group_number?: number } | null;
  }[];
  // The request that came second ended the group.
  const later = events.find((e) => e.type === 'group.ended')?.actor_user_id === world.playerA.id ? world.playerA : world.playerB;
  for (const person of [later, later === world.playerA ? world.playerB : world.playerA]) {
    const move = events.find((e) => e.type === 'party.chooseGroup' && e.actor_user_id === person.id && e.after?.group_number === 1);
    expect((await as(person, 'event.undo').rpc('undo_request', { event_id: move!.id })).error).toBeNull();
  }
  expect(await open(t)).toEqual(ALL_OPEN);
}, 90_000);
