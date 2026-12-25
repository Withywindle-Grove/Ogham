// A group number used again starts clean (ticket #2008; migration …_audit_92_group_number_again.sql). A
// local database; invented words. What it checks, in plain words:
//   * a group that was lost, owed points for a place and had a familiar turn is joined up; the next group with its
//     number is not lost, has no travel row or turn state of the old group's, and stays where it is on the next day;
//   * the Undo of the join gives the group its lost mark, its travel row and its turn state back, a player's Undo too,
//     and the player reads none of the GM's lines;
//   * the same when a lone member picks another group, when the split itself is undone, and when the last character is
//     deleted; nothing but the end of a group ends a travel row;
//   * an old join undone late never takes the place of a new group's rows;
//   * a group keeps its rows while someone is in it: a move in several steps closes nothing early, and when everyone is
//     the party (group 1) again, group 1 keeps its own;
//   * the evening's camp stays.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { openCamp } from '../../src/modules/expedition/campPlay.ts';
import { setTurnFamiliar } from '../../src/modules/expedition/dungeonTurn.ts';
import { chooseGroup, joinUp } from '../../src/modules/expedition/groupPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { loadLost, loadTravelGroups, setLost, startTravelDay, travelMove } from '../../src/modules/expedition/travelPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

type Pc = { id: string; campaignId: string; ownerUserId: string };
type Trail = { campaignId: string; expeditionId: string; reed: Pc; bree: Pc; moss: Pc; wick: Pc };

/** An expedition with Reed and his hireling Bree (player A), Moss and Wick (player B), all in group 1, whose day is started. */
async function freshTrail(): Promise<Trail> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Reed Causeway', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, role: 'gm' | 'player') => ({ campaign_id: campaignId, user_id: person.id, base_role: role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  const pc = (name: string, owner: Person, kind = 'pc') => ({ campaign_id: campaignId, kind, name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const made = must(
    await world.admin.from('actors').insert([pc('Reed', world.playerA), pc('Bree', world.playerA, 'hireling'), pc('Moss', world.playerB), pc('Wick', world.playerB)]).select('id, name, owner_user_id'),
  );
  const ref = (name: string): Pc => {
    const row = made.find((a) => a.name === name)!;
    return { id: row.id as string, campaignId, ownerUserId: row.owner_user_id as string };
  };
  const trip = await as(world.gm, startExpedition, { campaignId, mode: 'wilderness', place: 'The Reed Jetty' });
  const t = { campaignId, expeditionId: trip.id, reed: ref('Reed'), bree: ref('Bree'), moss: ref('Moss'), wick: ref('Wick') };
  await day(t, 1, 0, 8);
  return t;
}
const day = (t: Trail, group: number, n: number, total: number) => as(world.gm, startTravelDay, { campaignId: t.campaignId, group, day: n, total, pace: 'foot' as const, gmPerDay: null });
/** The group is lost, owes 2 points for the Sunken Causeway, and has a familiar turn. */
async function trouble(t: Trail, group: number) {
  const row = await day(t, group, 0, 5);
  await as(world.gm, travelMove, { campaignId: t.campaignId, row, cost: 7, terrainId: 'bog', routeId: null, placeName: 'The Sunken Causeway', placeId: null });
  await as(world.gm, setLost, { campaignId: t.campaignId, group, day: 0 });
  await as(world.gm, setTurnFamiliar, { campaignId: t.campaignId, group, familiar: true });
}
/** A group's open rows, as the GM's screens read them: lost, the travel row's [day, total, owed], a live turn state. */
async function open(t: Trail, group: number) {
  const travel = (await loadTravelGroups(asDb(world.gm), t.campaignId, t.expeditionId))?.get(group);
  const turn = must(await world.gm.db.from('turn_states').select('id').eq('campaign_id', t.campaignId).eq('group_number', group).eq('closed', false).eq('undone', false));
  return { lost: !!(await loadLost(asDb(world.gm), t.campaignId, t.expeditionId))?.get(group), travel: travel ? [travel.day, travel.total, travel.pending?.owed ?? null] : null, turn: turn.length };
}
const TROUBLE = { lost: true, travel: [0, 5, 2], turn: 1 };
const CLEAN = { lost: false, travel: null, turn: 0 };
const split = (person: Person, character: Pc, group: number | null = null) => as(person, chooseGroup, { character, group });
const join = (t: Trail, person: Person, from: number, into: number) => as(person, joinUp, { campaignId: t.campaignId, together: true, from, into });
/** Undo of the newest change of a kind, by the person who made it. */
async function undoLast(t: Trail, person: Person, type: string) {
  const line = must(
    await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', type).eq('actor_user_id', person.id).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1),
  )[0]!;
  await as(person, undoChange, { campaignId: t.campaignId, eventId: line.id as string, authorUserId: person.id });
}

describe('a group number used again (#2008)', () => {
  // Purpose: after the join, the next group 2 takes over nothing: not lost, no points or shortfall, no turn state; its
  // own day starts at its own number, and the day after it has not been moved to the place the old group was entering.
  it('starts clean after a Join up', async () => {
    const t = await freshTrail();
    expect(await split(world.playerB, t.moss)).toBe(2);
    await trouble(t, 2);
    expect(await open(t, 2)).toEqual(TROUBLE);
    await join(t, world.gm, 2, 1);
    expect(await split(world.playerA, t.reed)).toBe(2);
    expect(await open(t, 2)).toEqual(CLEAN);
    await day(t, 2, 0, 6);
    expect(await open(t, 2)).toEqual({ lost: false, travel: [0, 6, null], turn: 0 });
    await day(t, 2, 1, 6);
    const at = must(await world.admin.from('group_places').select('places(name)').eq('campaign_id', t.campaignId).eq('group_number', 2).eq('moved_on', false).eq('undone', false));
    expect(JSON.stringify(at)).not.toContain('Sunken Causeway');
  });

  // Purpose: the GM's Undo of the join puts the group back as it was, and group 1 is not touched by any of it.
  it("gets it all back with the join's Undo", async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    const party = await open(t, 1);
    await join(t, world.gm, 2, 1);
    expect(await open(t, 2)).toEqual(CLEAN);
    await undoLast(t, world.gm, 'party.joinUp');
    expect(await open(t, 2)).toEqual(TROUBLE);
    expect(await open(t, 1)).toEqual(party);
  });

  // Purpose: hard rule 5. A player's own join and its Undo work the same with a lost mark they may not read, and the log
  // lines a player reads name neither the mark nor the turn state.
  it("the same with a player's join, which tells the player nothing", async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    await join(t, world.playerB, 2, 1);
    expect(await open(t, 2)).toEqual(CLEAN);
    await undoLast(t, world.playerB, 'party.joinUp');
    expect(await open(t, 2)).toEqual(TROUBLE);
    for (const person of [world.playerA, world.playerB]) {
      expect(must(await person.db.from('events').select('target_table').eq('campaign_id', t.campaignId).in('target_table', ['group_lost', 'turn_states']))).toEqual([]);
    }
  });

  // Purpose: the number empties the same way when its one member picks another group, and Undo gives the rows back.
  it('starts clean when a lone member picks another group', async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    await split(world.playerB, t.moss, 1);
    expect(await open(t, 2)).toEqual(CLEAN);
    await undoLast(t, world.playerB, 'party.chooseGroup');
    expect(await open(t, 2)).toEqual(TROUBLE);
  });

  // Purpose: the Undo of the split empties the number too, so the next split starts clean.
  it('starts clean when the split is undone', async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    await undoLast(t, world.playerB, 'party.chooseGroup');
    expect(await open(t, 2)).toEqual(CLEAN);
    expect(await split(world.playerA, t.reed)).toBe(2);
    expect(await open(t, 2)).toEqual(CLEAN);
  });

  // Purpose: a group with someone left in it keeps its rows, also while a character and their hireling move in two steps.
  it('keeps a group that still has someone', async () => {
    const t = await freshTrail();
    await split(world.playerA, t.reed);
    await split(world.playerB, t.moss, 2);
    await trouble(t, 2);
    await split(world.playerA, t.reed, 1);
    expect(await open(t, 2)).toEqual(TROUBLE);
    // Reed and Bree go into a group of their own, in two steps: group 1 still has Wick.
    const party = await open(t, 1);
    expect(await split(world.playerA, t.reed)).toBe(3);
    expect(await open(t, 1)).toEqual(party);
  });

  // Purpose: when the last of group 1 joins group 2, everyone is group 1 again in the same action: group 1 empties and
  // fills, and keeps its own day; group 2 is the number that ended.
  it('leaves group 1 its own rows when everyone is the party again', async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    const party = await open(t, 1);
    expect(party).toEqual({ lost: false, travel: [0, 8, null], turn: 0 });
    await join(t, world.gm, 1, 2);
    expect(await open(t, 1)).toEqual(party);
    expect(await open(t, 2)).toEqual(CLEAN);
  });

  // Purpose: the Undo puts a row back only while its number has no new one: after the join, a new group 2 with a day of
  // its own keeps that day when the old join is undone.
  it("keeps the new group's own rows when an old join is undone", async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    await join(t, world.gm, 2, 1);
    await split(world.playerA, t.reed);
    await day(t, 2, 0, 6);
    await undoLast(t, world.gm, 'party.joinUp');
    expect((await open(t, 2)).travel).toEqual([0, 6, null]);
  });

  // Purpose: the number empties too when its last character is deleted for good.
  it('starts clean when its last character is deleted', async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    await trouble(t, 2);
    must(await world.admin.from('actors').delete().eq('id', t.moss.id).select('id'));
    expect(await open(t, 2)).toEqual(CLEAN);
  });

  // Purpose: only the end of a group ends a travel row: the GM's direct write reaches the row and does not end it.
  it('leaves a travel row open when it is written to directly', async () => {
    const t = await freshTrail();
    expect(must(await world.gm.db.from('travel_groups').update({ undone: true }).eq('campaign_id', t.campaignId).eq('group_number', 1).select('undone'))).toEqual([{ undone: false }]);
    expect(must(await world.admin.from('travel_groups').select('undone').eq('campaign_id', t.campaignId).eq('group_number', 1))).toEqual([{ undone: false }]);
  });

  // Purpose: the evening's camp of the group that joined stays: the night still counts what was eaten and burnt there.
  it('leaves the camp as it is', async () => {
    const t = await freshTrail();
    await split(world.playerB, t.moss);
    const camp = await as(world.playerB, openCamp, { target: { campaignId: t.campaignId, group: 2, mine: true }, day: 0 });
    await join(t, world.gm, 2, 1);
    expect(must(await world.admin.from('camps').select('undone').eq('id', camp.id).single()).undone).toBe(false);
  });
});
