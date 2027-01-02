// #2270 (docs/specs/town.md, TWN11, L9, L10, L15; the migration …_town_2270_share_room.sql): what the shared scenarios
// (townShare, townShareHidden) can't hold: two devices at the same moment, the campaign's signal, the readers of each line,
// a pack that lowers a room's beds, and the rights on the table and the functions. A local database only; every name is
// invented.
//   Purpose:
//   1. Two devices that send who shares a room at the same moment never fill it past its beds. The same request twice
//      shares once. Two who pay and share one character at the same moment leave that character in one room.
//   2. A share, one taken out, one who leaves and the Undo of each: the campaign hears of the clock alone; those of the
//      room read again, a player outside it hears nothing, and each line has its own readers.
//   3. A pack that lowers a room's beds puts nobody out, and lets nobody new in.
//   4. No person writes the table, nor reads a share of a room that is not theirs; the inner functions are nobody's to call.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Who = 'wren' | 'moss' | 'ash' | 'cy' | 'tern';
let world: World;
let campaignId: string;
let packId: string;
const actors: Record<Who, string> = { wren: '', moss: '', ash: '', cy: '', tern: '' };
const INN = 'place:rest';
const host = (sleeps: number) => ({
  locationId: 'rest',
  services: [{ id: 'attic', name: 'The attic', price: { heron: 1 }, innList: 'lodging', sleeps }, { id: 'barn', name: 'The barn', price: { heron: 1 }, innList: 'lodging', sleeps: 4 }],
});

const take = async (person: Person, who: Who, ref: string): Promise<string> =>
  must(await tagged(person, 'lodging.takeRoom', crypto.randomUUID()).rpc('take_town_room', { campaign: campaignId, actor: actors[who], entry_key: INN, room: `service:host:${ref}`, pay_way: 'byDay', seen_price: { heron: 1 }, nights: 0 })) as string;
const share = async (person: Person, room: string, who: readonly Who[], requestId = crypto.randomUUID() as string) => {
  const { data, error } = await tagged(person, 'lodging.shareRoom', requestId).rpc('share_town_room', { campaign: campaignId, room, sharers: who.map((w) => actors[w]) });
  return { data: data as string | null, error };
};
const leave = async (person: Person, who: Who, room: string) => {
  const { data, error } = await tagged(person, 'lodging.leaveRoom', crypto.randomUUID()).rpc('leave_town_room', { campaign: campaignId, actor: actors[who], room });
  return { data: data as string | null, error };
};
const shares = async () => must(await world.admin.from('town_room_shares').select('id, room_id, actor_id, ended_by, undone').eq('campaign_id', campaignId).order('created_at')) as Row[];
const nameOf = (id: unknown) => (Object.keys(actors) as Who[]).find((who) => actors[who] === id);
/** Who shares that room now. */
const inRoom = async (room: string) => (await shares()).filter((s) => s.room_id === room && s.ended_by === null && !s.undone).map((s) => nameOf(s.actor_id)).sort();
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, target_id, audience, owner_user_id, group_user_ids').eq('campaign_id', campaignId).order('seq')) as Row[];
const undo = (person: Person, eventId: unknown) => tagged(person, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: String(eventId) });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player'), member(world.newcomer, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  const owners = { wren: world.playerA, moss: world.playerA, ash: world.playerB, cy: world.playerB, tern: world.newcomer };
  for (const who of Object.keys(owners) as Who[]) actors[who] = must(await world.admin.from('actors').insert(pc(who, owners[who])).select('id').single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }], betweenAdventures: { lodging: { pay: ['byDay'] } } }),
    entry('location', 'market', {}),
    entry('location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
    entry('shop', 'host', host(2)),
  ]).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: { [INN]: { name: 'rest', kind: 'other', shown: true, open: true } } }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  for (const who of ['wren', 'cy'] as const) must(await tagged(owners[who], 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignId, who: [actors[who]], spot: INN }));
}, 120_000);

beforeEach(async () => {
  await world.admin.from('town_rooms').delete().eq('campaign_id', campaignId);
  expect(await shares(), 'a share goes with its room').toEqual([]);
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. at the same moment', () => {
  /** Runs both while another session holds these rooms until both wait. */
  const together = async <T>(rooms: readonly string[], both: (() => Promise<T>)[]) => {
    const held = rooms.map((id) => `'${id}'`).join(', ');
    const { ended } = await holdWhile(`perform 1 from public.town_rooms where id in (${held}) for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and (s.query ilike '%share_town_room%' or s.query ilike '%undo_request%')) >= 2`);
    const answers = await Promise.all(both.map((one) => one()));
    await ended;
    return answers;
  };

  it('two devices ask for the last bed: one character has it, and the other’s share is over or was never made', async () => {
    const room = await take(world.playerA, 'wren', 'attic');
    const answers = await together([room], [() => share(world.playerA, room, ['ash']), () => share(world.gm, room, ['moss'])]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect(await inRoom(room)).toHaveLength(1);
    expect((await shares()).map((s) => s.ended_by).sort()).toEqual([null, 'out'].sort());
  }, 60_000);

  it('the same request twice shares once', async () => {
    const room = await take(world.playerA, 'wren', 'barn');
    const id = crypto.randomUUID();
    const both = await together([room], [0, 1].map(() => () => share(world.playerA, room, ['ash', 'moss'], id)));
    expect(both.map((a) => a.error)).toEqual([null, null]);
    expect(both[0]!.data).toBe(both[1]!.data);
    expect((await share(world.playerA, room, ['ash', 'moss'], id)).data, 'and again later').toBe(both[0]!.data);
    expect([await inRoom(room), (await shares()).length]).toEqual([['ash', 'moss'], 2]);
  }, 60_000);

  it('two who pay share one character: that character is in one of the two rooms', async () => {
    const [wrens, cys] = [await take(world.playerA, 'wren', 'barn'), await take(world.playerB, 'cy', 'barn')];
    const answers = await together([wrens, cys], [() => share(world.playerA, wrens, ['ash', 'tern']), () => share(world.playerB, cys, ['tern', 'ash'])]);
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect([await inRoom(wrens), await inRoom(cys)].sort((a, b) => a.length - b.length)).toEqual([[], ['ash', 'tern']]);
  }, 60_000);
});

describe('2. what others learn', () => {
  type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as Tick[];
  const whole = (rows: Tick[]) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
  const own = (rows: Tick[], person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
  const people = () => ({ playerA: world.playerA, playerB: world.playerB, gm: world.gm, newcomer: world.newcomer });

  /** Runs `act`: whose own signal moved, and who reads each line it wrote. */
  const told = async (act: () => PromiseLike<{ error: unknown }>) => {
    const [known, before] = [(await lines()).length, await ticks()];
    expect((await act()).error).toBeNull();
    const after = await ticks();
    expect(whole(after), 'the campaign hears of the clock alone').toEqual(whole(before));
    const wrote = (await lines()).slice(known);
    const read: Record<string, unknown[]> = {};
    for (const [name, person] of Object.entries(people())) {
      const ids = (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).map((r) => r.id);
      read[name] = wrote.filter((l) => ids.includes(l.id)).map((l) => l.type);
    }
    return { heard: [world.playerA, world.playerB, world.newcomer].map((p) => own(after, p) > own(before, p)), read, wrote };
  };

  it('a share, one taken out, and the Undo: the two of each line and the GM read it; those of the room read again', async () => {
    const room = await take(world.playerA, 'wren', 'barn');
    const made = await told(() => share(world.playerA, room, ['ash']));
    const one = ['lodging.shareRoom'];
    expect([made.heard, made.read]).toEqual([[true, true, false], { playerA: one, playerB: one, gm: one, newcomer: [] }]);
    const undone = await told(async () => await undo(world.playerA, made.wrote[0]!.id));
    expect([undone.heard, undone.read]).toEqual([[true, true, false], { playerA: ['event.undo'], playerB: ['event.undo'], gm: ['event.undo'], newcomer: [] }]);
    await share(world.playerA, room, ['ash']);
    // Ash goes and Moss comes: Ash's player reads no line on Moss.
    const swapped = await told(() => share(world.playerA, room, ['moss']));
    expect([swapped.heard, swapped.read]).toEqual([[true, true, false], { playerA: [...one, ...one], playerB: one, gm: [...one, ...one], newcomer: [] }]);
  });

  it('one who leaves, and one whose share ends with another: the line is theirs and the GM’s; the one who pays reads again, with no line', async () => {
    const [wrens, cys] = [await take(world.playerA, 'wren', 'barn'), await take(world.playerB, 'cy', 'barn')];
    await share(world.playerA, wrens, ['ash', 'tern']);
    const left = await told(() => leave(world.playerB, 'ash', wrens));
    const gone = ['lodging.leaveRoom'];
    expect([left.heard, left.read]).toEqual([[true, true, true], { playerA: [], playerB: gone, gm: gone, newcomer: [] }]);
    const back = await told(async () => await undo(world.playerB, left.wrote[0]!.id));
    expect([back.heard, back.read]).toEqual([[true, true, true], { playerA: [], playerB: ['event.undo'], gm: ['event.undo'], newcomer: [] }]);
    const other = await told(() => share(world.playerB, cys, ['ash']));
    expect(other.read).toEqual({ playerA: [], playerB: expect.arrayContaining([...gone, 'lodging.shareRoom']) as unknown, gm: expect.arrayContaining([...gone, 'lodging.shareRoom']) as unknown, newcomer: [] });
    expect([await inRoom(wrens), await inRoom(cys)]).toEqual([['tern'], ['ash']]);
  });
});

describe('3. a pack that lowers the beds', () => {
  it('puts nobody out and lets nobody new in, not by an Undo either', async () => {
    const beds = async (sleeps: number) => must(await world.admin.from('library_entries').update({ data: { id: 'host', name: 'host', ...host(sleeps) } }).eq('pack_id', packId).eq('pack_entry_id', 'host').select('id'));
    await beds(4);
    const room = await take(world.playerA, 'wren', 'attic');
    expect((await share(world.playerA, room, ['ash', 'cy', 'moss'])).error).toBeNull();
    await beds(2);
    try {
      expect(await inRoom(room)).toEqual(['ash', 'cy', 'moss']);
      expect((await share(world.playerA, room, ['ash', 'cy', 'tern'])).error?.message).toBe("There aren't enough beds in that room: it has 2.");
      expect(await share(world.playerA, room, ['ash', 'cy']), 'one fewer, still past the beds').toMatchObject({ error: null });
      const left = await leave(world.playerB, 'ash', room);
      const line = (await lines()).reverse().find((l) => l.target_id === left.data)!;
      expect((await undo(world.playerB, line.id)).error?.message).toContain('There is no free bed in that room now.');
      expect(await inRoom(room)).toEqual(['cy']);
    } finally {
      await beds(2);
    }
  });
});

describe('4. rights', () => {
  it('the one who pays, the one who shares and the GM read a share, and nobody writes one', async () => {
    const [wrens, cys] = [await take(world.playerA, 'wren', 'barn'), await take(world.playerB, 'cy', 'barn')];
    const { data: mine } = await share(world.playerA, wrens, ['ash']);
    await share(world.playerB, cys, ['tern']);
    const read = async (person: Person) => (must(await person.db.from('town_room_shares').select('actor_id').eq('campaign_id', campaignId)) as Row[]).map((r) => nameOf(r.actor_id)).sort();
    expect([await read(world.playerA), await read(world.playerB), await read(world.newcomer), await read(world.gm)]).toEqual([['ash'], ['ash', 'tern'], ['tern'], ['ash', 'tern']]);
    expect(await read(world.outsider)).toEqual([]);
    for (const person of [world.playerA, world.playerB, world.gm]) {
      for (const change of [{ ended_by: 'left', ended_seconds: 0 }, { undone: true }]) await person.db.from('town_room_shares').update(change).eq('id', mine!);
      await person.db.from('town_room_shares').delete().eq('id', mine!);
      expect((await person.db.from('town_room_shares').insert({ campaign_id: campaignId, room_id: wrens, actor_id: actors.moss, began_seconds: 0 })).error).not.toBeNull();
    }
    expect([await inRoom(wrens), (await shares()).length]).toEqual([['ash'], 2]);
  });

  it('only the signed in share a room or leave one, and a request without its own mark does nothing', async () => {
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('share_town_room', 'leave_town_room', 'lock_shares', 'room_sharers', 'room_beds', 'room_has_bed', 'end_share_of', 'end_undone_reopens', 'town_room_share_rules',
           'town_room_share_undone', 'town_room_undone_shares', 'room_share_told', 'log_audience_town_room_shares') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    expect(may).toEqual(['leave_town_room', 'share_town_room'].map((name) => ({ name, role: 'authenticated' })));
    const room = await take(world.playerA, 'wren', 'barn');
    expect((await world.playerA.db.rpc('share_town_room', { campaign: campaignId, room, sharers: [actors.ash] })).error).not.toBeNull();
    expect(await inRoom(room)).toEqual([]);
    await share(world.playerA, room, ['ash']);
    expect((await world.playerB.db.rpc('leave_town_room', { campaign: campaignId, actor: actors.ash, room })).error).not.toBeNull();
    for (const person of [world.playerB, world.newcomer, world.outsider]) expect((await share(person, room, [])).error?.code).toBe('42501');
    for (const person of [world.playerA, world.newcomer, world.outsider]) expect((await leave(person, 'ash', room)).error?.code).toBe('42501');
    expect(await inRoom(room)).toEqual(['ash']);
  });
});
