// #2272 (docs/specs/town.md, TWN11, "Leaving"; L9; twn-48, twn-70, twn-76; the migration …_town_2272_leave.sql): what the shared
// scenarios (townLeaving, townLeavingUndo, townLeavingHidden) can't hold: two devices at the same moment, a request sent
// again, the campaign's signal, the rights, one who stayed behind and the old way to ask to move on, and the speed. A local
// database only; every name is invented.
//   Purpose:
//   1. Two answers at the same moment: the first counts, the other is refused in words and pays nothing. The same request
//      sent again answers once, and gives nothing of the first for another campaign or another character.
//   2. An answer beside the start sent twice, a dawn or the Undo of the start: each goes through or is refused in words, and
//      the coins agree with the room.
//   3. The campaign hears of a start as it does with no room; an answer and its Undo tell one player and the GM.
//   4. No person writes a question or an answer, nor reads one that is not theirs; the inner functions are nobody's to call.
//   5. A caller who stayed in a town asks nothing for the party that left; one who went does.
//   6. A start with eight rooms, and its Undo, stay under the limit.
//   7. The Undo of a start passes over a room that can't be opened again because another is taken, and hides no other fault
//      (…_town_last_repairs.sql).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { encodeEventTag } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { sendRequest } from '../../src/modules/requests/requests.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: { message: string; code?: string } | null };
interface Table { id: string; town: string; hut: string }
let world: World;
let here: Table;
let far: Table;
let packId: string;
const actors = { wren: '', ash: '', moss: '' };
const DAY = 24 * 3600;
const NOON = 2 * DAY + 12 * 3600;
const DAWN = 3 * DAY + 6 * 3600;
const ATTIC = { inn: 'place:rest', room: 'service:host:attic', name: 'The attic', price: { heron: 3 }, pay: 'byDay', taken_seconds: 0 };
const SETTLED = 'That room was settled already. You paid nothing.';
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

const rpc = async (person: Person, type: string, name: string, args: Row, requestId = crypto.randomUUID() as string): Promise<Answer> => {
  const { data, error } = await tagged(person, type, requestId).rpc(name as 'answer_town_leaving', args as never);
  return { data, error };
};
const start = ({ who, id, at = here }: { who?: string[]; id?: string; at?: Table } = {}) =>
  rpc(world.gm, 'expedition.start', 'start_expedition_at', { campaign: at.id, mode_id: 'wilderness', place: at.hut, ...(who ? { who } : {}) }, id);
const answer = (question: string, keep: number, { person = world.playerA, id, campaign = here.id }: { person?: Person; id?: string; campaign?: string } = {}) =>
  rpc(person, 'lodging.answerLeaving', 'answer_town_leaving', { campaign, question, keep, seen_price: { heron: 3 } }, id);
const undo = (eventId: string, person = world.gm) => rpc(person, 'event.undo', 'undo_request', { event_id: eventId });
const advance = (by: number) => rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: here.id, by_seconds: by });
const leavings = async (campaign = here.id) => must(await world.admin.from('town_leavings').select('*').eq('campaign_id', campaign).order('created_at')) as Row[];
const questionsOf = async (campaign = here.id) => (await leavings(campaign)).filter((q) => q.answers === null && !q.undone);
const answersOf = async () => (await leavings()).filter((q) => q.answers !== null && !q.undone);
const herons = async (actor = actors.wren) => (must(await world.admin.from('purses').select('coins').eq('actor_id', actor).single()).coins as { heron?: number }).heron ?? 0;
const roomOf = async (actor = actors.wren) => (must(await world.admin.from('town_rooms').select('*').eq('actor_id', actor)) as Row[])[0]!;
const lineOf = async (table: string, target?: string) => {
  const lines = world.admin.from('events').select('id').eq('campaign_id', here.id).eq('target_table', table);
  return String(must(await (target ? lines.eq('target_id', target) : lines).order('seq', { ascending: false }).limit(1).single()).id);
};
const character = async (campaign: string, name: string, owner: Person) =>
  must(await world.admin.from('actors').insert({ campaign_id: campaign, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' }).select('id').single()).id as string;
const roomFor = async (at: Table, actors: string[]) => must(await world.admin.from('town_rooms').insert(actors.map((actor_id) => ({ campaign_id: at.id, actor_id, town_id: at.town, ...ATTIC }))).select('id'));
/** A campaign whose expedition ended in the market, and a hut to leave for. */
const inMarket = async (name: string): Promise<Table> => {
  const id = must(await world.admin.from('campaigns').insert({ name, created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: id, pack_id: packId, created_by: world.gm.id, priority: 1 }).select('id'));
  const town = must(await world.admin.from('places').insert({ campaign_id: id, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: {} }).select('id').single()).id as string;
  const hut = must(await world.admin.from('places').insert({ campaign_id: id, name: 'The hut', safety: 'safe' }).select('id').single()).id as string;
  must(await world.admin.from('members').insert([
    { campaign_id: id, user_id: world.gm.id, base_role: 'gm' }, { campaign_id: id, user_id: world.playerA.id, base_role: 'player' }, { campaign_id: id, user_id: world.playerB.id, base_role: 'player' },
  ]).select('user_id'));
  return { id, town, hut };
};
/** Back in the market, with no expedition since. */
const endThere = async (at: Table) => {
  for (const table of ['town_leavings', 'town_rooms', 'requests', 'character_settlements', 'expeditions'] as const) {
    expect((await world.admin.from(table).delete().eq('campaign_id', at.id)).error, table).toBeNull();
  }
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: at.id, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: at.id, expedition_id: trip, group_number: 1, place_id: at.town }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 99 * DAY }).eq('id', trip).select('id'));
};
const purse = async (campaign: string, actor: string) => {
  await world.admin.from('purses').delete().eq('actor_id', actor);
  must(await world.admin.from('purses').insert({ campaign_id: campaign, actor_id: actor, coins: { heron: 100 } }).select('id'));
};

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 1 }] }), entry('location', 'market', {}), entry('location', 'rest', { parentId: 'market', offers: 'lodging' })] as never).select('id'));
  [here, far] = [await inMarket('The Moth Road'), await inMarket('The Far Road')];
  actors.wren = await character(here.id, 'Wren', world.playerA);
  actors.ash = await character(here.id, 'Ash', world.playerB);
  actors.moss = await character(far.id, 'Moss', world.playerA);
}, 120_000);

/** Noon in the market; Wren has the attic by the day, and a hundred herons. */
beforeEach(async () => {
  for (const at of [here, far]) await endThere(at);
  must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', here.id).select('id'));
  for (const actor of [actors.wren, actors.ash]) await purse(here.id, actor);
  await purse(far.id, actors.moss);
  await roomFor(here, [actors.wren]);
}, 60_000);

afterAll(async () => {
  await world.admin.from('campaigns').delete().in('id', [here.id, far.id]);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

/** Runs all while another session holds that table's rows of the campaign, until all of them wait, or `waiting` of them. */
const together = async (all: (() => Promise<Answer>)[], held: string, waiting = all.length): Promise<Answer[]> => {
  const { ended } = await holdWhile(`perform 1 from public.${held} where campaign_id = '${here.id}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.usename = 'authenticator') >= ${waiting}`);
  const answers = await Promise.all(all.map((one) => one()));
  await ended;
  return answers;
};
const errorsOf = (answers: Answer[]) => answers.map((a) => a.error?.message ?? null);
/** Wren has left; the question's id. */
const left = async () => {
  must(await start());
  const [question] = await questionsOf();
  return String(question!.id);
};

describe('1. two answers, and one sent again', () => {
  it("the player's and the GM's at the same moment: one counts, and only its coins are gone", async () => {
    const question = await left();
    const answers = await together([() => answer(question, 4), () => answer(question, 0, { person: world.gm })], 'purses');
    expect(errorsOf(answers).sort()).toEqual([SETTLED, null].sort());
    expect(answers.find((a) => a.error)!.error!.code).toBe('GR427');
    const [given] = await answersOf();
    expect([(await answersOf()).length, await herons(), (await roomOf()).ended_by]).toEqual([1, given!.nights === 4 ? 88 : 100, given!.nights === 4 ? null : 'left']);
  }, 60_000);

  it('the same answer sent twice at once, and again later, is one answer and one payment', async () => {
    const question = await left();
    const id = crypto.randomUUID();
    const answers = await together([0, 1].map(() => () => answer(question, 4, { id })), 'purses');
    expect([errorsOf(answers), answers[0]!.data === answers[1]!.data]).toEqual([[null, null], true]);
    expect((await answer(question, 4, { id })).data).toBe(answers[0]!.data);
    expect([(await answersOf()).length, await herons()]).toEqual([1, 88]);
  }, 60_000);

  it('a request sent again for another question, of another campaign or character, gives nothing of the first', async () => {
    const question = await left();
    const id = crypto.randomUUID();
    must(await answer(question, 4, { id }));
    await roomFor(far, [actors.moss]);
    must(await start({ at: far }));
    const other = String((await questionsOf(far.id))[0]!.id);
    for (const again of [await answer(other, 4, { id, campaign: far.id }), await answer(question, 4, { id, campaign: far.id }), await answer(question, 4, { id, person: world.playerB }), await answer(crypto.randomUUID(), 4, { id })]) {
      expect([again.data, again.error?.code]).toEqual([null, '42501']);
    }
    expect([await herons(actors.moss), (await leavings(far.id)).length]).toEqual([100, 1]);
  }, 60_000);
});

describe('2. beside the start, a dawn and an Undo', () => {
  it('the start sent twice at once, and two starts of two devices, make one expedition and one question', async () => {
    const id = crypto.randomUUID();
    expect(errorsOf(await together([0, 1].map(() => () => start({ id })), 'actors'))).toEqual([null, null]);
    expect((await questionsOf()).length).toBe(1);
    await endThere(here);
    await roomFor(here, [actors.wren]);
    const two = errorsOf(await together([() => start(), () => start()], 'actors'));
    expect(two.filter((e) => e === null).length).toBe(1);
    expect(two.find((e) => e !== null)).toBe('An expedition is already under way. End it first.');
    expect((await questionsOf()).length).toBe(1);
  }, 60_000);

  it('a dawn and an answer that keeps the room for that night alone: the room is kept until its end, whichever is first', async () => {
    const question = await left();
    // The dawn asks for no purse of one who is away, so the answer alone waits, and the dawn is done first or beside it.
    const [clock, given] = await together([() => advance(DAWN - NOON), () => answer(question, 1)], 'purses', 1);
    expect(clock!.error).toBeNull();
    // After the dawn, one night is past already, so it must be more.
    if (given!.error) expect([given!.error.message, await herons(), (await roomOf()).ended_by]).toEqual(['Nights since you left: 1. Keep the room for more than that, or give it up.', 100, null]);
    else expect(await herons()).toBe(97);
    // An answer that the dawn did not see yet ends the room at the next one.
    must(await advance(DAY));
    expect((await roomOf()).ended_by).toBe(given!.error ? null : 'over');
  }, 60_000);

  it('the Undo of the start and an answer at the same moment: no coin is lost and the room is open', async () => {
    const question = await left();
    const line = await lineOf('expeditions');
    const [undone, given] = await together([() => undo(line), () => answer(question, 4)], 'town_leavings');
    expect(undone!.error).toBeNull();
    // The answer was first and went with the start, or it came after and found no question.
    if (given!.error) expect(given!.error.message).toBe('That room is over. You paid nothing.');
    expect([await herons(), (await roomOf()).ended_by, await questionsOf(), await answersOf()]).toEqual([100, null, [], []]);
  }, 60_000);
});

describe('7. the Undo of a start, and a room that can not be opened again', () => {
  it('goes on when they have another room by now, and stops with the words of any other fault', async () => {
    must(await answer(await left(), 0));
    const line = await lineOf('expeditions');
    const headers = JSON.stringify({ 'x-grimoire-command': encodeEventTag({ type: 'event.undo', level: 'simple', requestId: crypto.randomUUID(), part: 0 }) });
    const undone = (words: string) => () => runSql(sqlTarget(), `do $body$ begin
      create function pg_temp.broken() returns trigger language plpgsql as $f$ begin raise exception '${words}'; end $f$;
      create trigger broken before update on public.town_rooms for each row execute function pg_temp.broken();
      perform set_config('request.headers', '${headers}', true);
      perform set_config('request.jwt.claims', '{"sub":"${world.gm.id}","role":"authenticated"}', true);
      perform public.undo_request('${line}');
      raise exception 'IT WENT ON';
    end $body$`);
    expect(undone('That\'\'s changed since. Undo the later change first.')).toThrow('IT WENT ON');
    expect(undone('The room is broken.')).toThrow('The room is broken.');
  }, 60_000);
});

describe('3. what others learn', () => {
  type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', here.id)) as Tick[];
  const lines = async () => (must(await world.admin.from('events').select('id').eq('campaign_id', here.id).order('seq')) as Row[]).map((e) => String(e.id));
  const told = async (act: () => Promise<Answer>) => {
    const [known, before] = [(await lines()).length, await ticks()];
    expect((await act()).error).toBeNull();
    const after = await ticks();
    const whole = (rows: Tick[]) => rows.filter((r) => r.user_id === null).map((r) => [r.tick, r.place_at, r.rest_at])[0]!;
    const own = (rows: Tick[], person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const wrote = (await lines()).slice(known);
    const read = async (person: Person) => [...new Set((must(await person.db.from('events').select('type').in('id', wrote)) as Row[]).map((r) => r.type))].sort();
    // One step of the whole campaign's count; whether the place and the rest are marked with it.
    const [now, was] = [whole(after), whole(before)];
    return { campaign: [now[0]! - was[0]!, Number(now[1]! > was[1]!), Number(now[2]! > was[2]!)], heard: [world.playerA, world.playerB].map((p) => own(after, p) > own(before, p)), read: [await read(world.playerA), await read(world.playerB)] };
  };

  it('a start and its Undo are the same news to the others with a room and without; an answer and its Undo are one private signal each', async () => {
    const withRoom = await told(() => start());
    const question = String((await questionsOf())[0]!.id);
    const own = (type: string) => ({ campaign: [1, 0, 0], heard: [true, false], read: [[type], []] });
    expect(await told(() => answer(question, 4))).toEqual(own('lodging.answerLeaving'));
    const line = await lineOf('town_leavings');
    expect(await told(() => undo(line, world.playerA))).toEqual(own('event.undo'));
    must(await answer(question, 4));
    const startLine = await lineOf('expeditions');
    const undoWith = await told(() => undo(startLine));

    await endThere(here);
    const without = await told(() => start());
    const bareLine = await lineOf('expeditions');
    const undoWithout = await told(() => undo(bareLine));
    expect([withRoom.campaign, withRoom.read[1], undoWith.campaign, undoWith.read[1]]).toEqual([without.campaign, without.read[1], undoWithout.campaign, undoWithout.read[1]]);
    expect([withRoom.heard[1], undoWith.heard[1]]).toEqual([without.heard[1], undoWithout.heard[1]]);
    expect([withRoom.read[0], without.read[0]]).toEqual([['expedition.start', 'town.leave'], ['expedition.start']]);
  }, 60_000);
});

describe('4. rights', () => {
  it('the GM and the character’s player read a question and its answer, and nobody writes one', async () => {
    const question = await left();
    must(await answer(question, 4));
    const was = await leavings();
    const read = async (person: Person) => (must(await person.db.from('town_leavings').select('id').eq('campaign_id', here.id)) as Row[]).length;
    expect([await read(world.playerA), await read(world.gm), await read(world.playerB), await read(world.outsider)]).toEqual([2, 2, 0, 0]);
    for (const person of [world.playerA, world.gm]) {
      for (const row of was) {
        for (const change of [{ undone: true }, { nights: 99 }, { until_seconds: 5 }, { paid: null }]) await person.db.from('town_leavings').update(change as never).eq('id', String(row.id));
        await person.db.from('town_leavings').delete().eq('id', String(row.id));
        expect((await person.db.from('town_leavings').insert({ ...row, id: crypto.randomUUID() } as never)).error).not.toBeNull();
      }
    }
    expect(await leavings()).toEqual(was);
  }, 60_000);

  it('only the signed in ask the two functions, and an answer without its own mark does nothing; only the GM leaves a town', async () => {
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where p.proname in ('nights_owed', 'leave_towns', 'leaving_terms', 'town_rooms_left', 'answer_town_leaving', 'room_left', 'start_undone', 'town_leaving_rules', 'log_audience_town_leavings', 'dawn_lodging')
         and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    expect(may).toEqual(['answer_town_leaving', 'leave_towns', 'town_rooms_left'].map((name) => ({ name, role: 'authenticated' })));
    const question = await left();
    expect((await world.playerA.db.rpc('answer_town_leaving', { campaign: here.id, question, keep: 0, seen_price: { heron: 3 } })).error).not.toBeNull();
    for (const person of [world.playerB, world.outsider]) expect((await answer(question, 0, { person })).error?.code).toBe('42501');
    expect((await rpc(world.playerA, 'expedition.start', 'start_expedition_at', { campaign: here.id, mode_id: 'wilderness', place: here.hut })).error).not.toBeNull();
    expect([(await questionsOf()).length, (await answersOf()).length]).toEqual([1, 0]);
  }, 60_000);
});

describe('5. a caller who stayed behind', () => {
  it('asks nothing for the party that left, and one who went asks', async () => {
    const registry = createAppRegistry();
    const db = world.playerA.db as unknown as Db;
    must(await world.admin.from('campaigns').update({ settings: { caller: actors.wren } }).eq('id', here.id).select('id'));
    const wren = toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', actors.wren).single()) as Parameters<typeof toCharacterRef>[0]);
    const prompt = { to: 'route-mill', place: 'The mill', way: 'route-mill:foot', word: 'Walking', time: '1 turn', by: 'foot' };
    const ask = async () => runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, sendRequest, { character: wren, kind: 'moveOn' as const, text: 'The mill', prompt, callerId: actors.wren });
    must(await start({ who: [actors.ash] }));
    const refused = await ask();
    expect([refused.ok, (await questionsOf()).length]).toEqual([false, 0]);
    expect((must(await world.admin.from('requests').select('id').eq('campaign_id', here.id).eq('kind', 'moveOn')) as Row[]).length).toBe(0);
    await endThere(here);
    must(await start());
    expect((await ask()).ok).toBe(true);
  }, 60_000);
});

describe('6. speed', () => {
  it('a start with eight rooms, and its Undo, take under two seconds each', async () => {
    const more = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => character(here.id, name, world.playerA)));
    try {
      await roomFor(here, more);
      const began = performance.now();
      must(await start());
      const took = performance.now() - began;
      expect((await questionsOf()).length).toBe(8);
      const line = await lineOf('expeditions');
      const back = performance.now();
      expect((await undo(line)).error).toBeNull();
      const undone =performance.now() - back;
      console.info(`eight rooms: start ${Math.round(took)} ms, its Undo ${Math.round(undone)} ms`);
      expect([took < 2000, undone < 2000, (await questionsOf()).length]).toEqual([true, true, 0]);
    } finally {
      await world.admin.from('town_leavings').delete().eq('campaign_id', here.id);
      await world.admin.from('actors').delete().in('id', more);
    }
  }, 60_000);
});
