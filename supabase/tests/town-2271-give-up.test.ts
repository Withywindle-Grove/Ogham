// #2271 (docs/specs/town.md, TWN11, L9; the picture M96; the migration …_town_2271_give_up_room.sql): what the shared
// scenarios (townGiveUp) can't hold: a request without its mark, the same request twice, two answers at one moment, and
// the rights. A local database only; every name is invented.
//   Purpose:
//   1. Only the signed in give up a room, each their own; the inner function is nobody's to call; a request without its own
//      mark changes nothing, and the same request twice gives the room up once.
//   2. Paid and given up at the same moment: one of the two counts and the other is refused in words, so nobody pays for a
//      room that they have just given up.
//   3. Another player's own signal stays as it was when a room is given up, and when that is undone; the campaign's says
//      nothing of the place or a rest.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let campaignId: string;
let townId: string;
let wren: string;
let room: string;

const giveUp = (person: Person, requestId = crypto.randomUUID() as string, id = room) => tagged(person, 'lodging.giveUpRoom', requestId).rpc('give_up_town_room', { campaign: campaignId, actor: wren, room: id });
const pay = (person: Person) => tagged(person, 'lodging.payNight', crypto.randomUUID()).rpc('pay_town_night', { campaign: campaignId, actor: wren, seen_price: { heron: 3 } });
const how = async () => must(await world.admin.from('town_rooms').select('ended_by').eq('id', room).single()).ended_by;
const herons = async () => (must(await world.admin.from('purses').select('coins').eq('actor_id', wren).single()).coins as Record<string, number>).heron ?? 0;
const lines = async () => (must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', 'lodging.giveUpRoom')) as Row[]).length;

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Reed Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  wren = must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Wren', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active' }).select('id').single()).id as string;
  townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Reedmouth', safety: 'safe' }).select('id').single()).id as string;
  // The party's expedition ended there, and Wren is in it.
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  must(await world.admin.from('character_settlements').insert({ campaign_id: campaignId, actor_id: wren, place_id: townId, expedition_id: trip, spot: null, arrived_seconds: 0 }).select('id'));
}, 120_000);
afterAll(() => tearDownWorld(world));

beforeEach(async () => {
  await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
  runSql(sqlTarget(), `with p as (update public.purses set coins = '{"heron": 9}' where actor_id = '${wren}' returning 1) select count(*) as n from p`);
  room = must(await world.admin.from('town_rooms').insert({ campaign_id: campaignId, actor_id: wren, town_id: townId, inn: 'place:rest', room: 'service:host:attic', name: 'The attic', price: { heron: 3 }, pay: 'byDay', taken_seconds: 0 }).select('id').single()).id as string;
  must(await world.admin.from('town_nights').insert({ campaign_id: campaignId, room_id: room, actor_id: wren, at_seconds: 0, what: 'due', price: { heron: 3 } }).select('id'));
});

describe('a room with a night not paid, given up', () => {
  it('is for the signed in alone, each their own; without its mark nothing changes; the same request twice counts once', async () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('give_up_town_room', 'town_room_given_up_undone') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    );
    expect(may).toEqual([{ name: 'give_up_town_room', role: 'authenticated' }]);
    expect((await world.playerA.db.rpc('give_up_town_room', { campaign: campaignId, actor: wren, room })).error).not.toBeNull();
    for (const person of [world.playerB, world.outsider]) expect((await giveUp(person)).error?.code).toBe('42501');
    expect((await giveUp(world.playerA, undefined, crypto.randomUUID())).error?.message).toBe('No night is due for that room now. Nothing changed.');
    expect([await how(), await lines()]).toEqual([null, 0]);
    const request = crypto.randomUUID();
    expect([must(await giveUp(world.playerA, request)), must(await giveUp(world.playerA, request))]).toEqual([room, room]);
    expect([await how(), await lines(), await herons()]).toEqual(['unpaid', 1, 9]);
    // From the log, by its player: another player can't, and the room is open again.
    const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', 'lodging.giveUpRoom').single()).id as string;
    const undo = (person: Person) => tagged(person, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: line });
    expect((await undo(world.playerB)).error).not.toBeNull();
    expect((await undo(world.playerA)).error).toBeNull();
    expect([await how(), await herons()]).toEqual([null, 9]);
  });

  it('tells the device of its own player and nobody else, when given up and when that is undone', async () => {
    type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
    const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as Tick[];
    const of = (rows: Tick[], user: string) => rows.find((r) => r.user_id === user);
    // The campaign's bare count moves with every line of anybody; where and how all are must not (as in town-2270-share).
    const whole = (rows: Tick[]) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
    const line = async () => must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', 'lodging.giveUpRoom').order('seq', { ascending: false }).limit(1).single()).id as string;
    const steps = [() => giveUp(world.playerA), async () => tagged(world.playerA, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: await line() })];
    for (const [at, step] of steps.entries()) {
      const before = await ticks();
      expect((await step()).error, `step ${at}`).toBeNull();
      const after = await ticks();
      expect([whole(after), of(after, world.playerB.id)], `step ${at}`).toEqual([whole(before), of(before, world.playerB.id)]);
      expect(of(after, world.playerA.id)?.tick ?? 0, `step ${at}`).toBeGreaterThan(of(before, world.playerA.id)?.tick ?? 0);
    }
    expect(await how()).toBeNull();
  });

  it('is paid or given up, never both, when two devices answer at the same moment', async () => {
    for (let round = 0; round < 6; round++) {
      const before = { herons: await herons() };
      const [paid, gave] = await Promise.all([pay(world.playerA), giveUp(world.gm)]);
      expect([paid.error, gave.error].filter((error) => error !== null).map((error) => error!.code)).toEqual(['GR427']);
      expect([await how(), await herons()]).toEqual(paid.error ? ['unpaid', before.herons] : [null, before.herons - 3]);
      await world.admin.from('town_rooms').update({ ended_by: null, ended_seconds: null }).eq('id', room);
      await world.admin.from('town_nights').delete().eq('room_id', room);
      await world.admin.from('town_rooms').delete().eq('id', room);
      room = must(await world.admin.from('town_rooms').insert({ campaign_id: campaignId, actor_id: wren, town_id: townId, inn: 'place:rest', room: 'service:host:attic', name: 'The attic', price: { heron: 3 }, pay: 'byDay', taken_seconds: 0 }).select('id').single()).id as string;
      must(await world.admin.from('town_nights').insert({ campaign_id: campaignId, room_id: room, actor_id: wren, at_seconds: 0, what: 'due', price: { heron: 3 } }).select('id'));
      runSql(sqlTarget(), `with p as (update public.purses set coins = '{"heron": 9}' where actor_id = '${wren}' returning 1) select count(*) as n from p`);
    }
  });
});
