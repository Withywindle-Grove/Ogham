// #2278 (docs/specs/town.md, TWN13, L13; the migration …_town_2278_who_is_in_it.sql): what the shared scenario
// (townFightHidden) can't hold: the signals that players' devices listen to, the call of an app from before, requests that
// arrive twice, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. A fight in a town, its answers, its words, its XP, a gift from it, and the Undo of each, tell the campaign that the
//      clock moved, nothing more, and only the players in it by a signal of their own.
//   2. A call without `who`, as an app from before makes it, gives the encounter of the whole group: its row for the GM's
//      Scene holds what it held, its lines are every member's, and its XP moves the campaign's signal, as before.
//   3. A request that arrives twice makes one encounter, also when both come at one moment; the characters picked never change.
//   4. Nobody's device calls the functions behind it; a player reads no encounter, gives nothing from one, and never reads
//      the XP of one that they are not in.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let campaignId: string;
let townId: string;
let wren: string;
let ash: string;

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        ...[world.playerA, world.playerB].map((p) => ({ campaign_id: campaignId, user_id: p.id, base_role: 'player' })),
      ])
      .select('user_id'),
  );
  const character = async (name: string, owner: string) =>
    must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner, approval: 'approved', hp_current: 6, hp_max: 6 }).select('id').single()).id as string;
  wren = await character('Wren', world.playerA.id);
  ash = await character('Ash', world.playerB.id);
  townId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Moth market', settlement: { size: 'Village' }, created_by: world.gm.id }).select('id').single()).id as string;
}, 60_000);
afterAll(async () => {
  if (world) await tearDownWorld(world);
});

const gm = (type: string, requestId: string = crypto.randomUUID()) => tagged(world.gm, type, requestId);
const THIEF = [{ statBlockId: 'dock-thief', count: 2 }];
const met = async (who?: string[], requestId?: string): Promise<Row> => must(await gm('encounter.meet', requestId).rpc('meet_encounter', { place: townId, pieces: THIEF, ...(who ? { who } : {}) })) as unknown as Row;
const answered = async (card: Row, run = 1): Promise<Row> =>
  must(await gm('encounter.surprise').rpc('answer_encounter', { encounter: String(card.id), run, kind: 'surprise', answer: 'others', other_name: 'Dock thief' })) as unknown as Row;
const xpOf = async (card: Row): Promise<Row> =>
  must(await gm('xp.addToParty').rpc('add_party_xp', { campaign: campaignId, source: 'foes', amount: 871, what: '2 × Dock thief', from_kind: 'encounter', from_ref: String(card.id) })) as unknown as Row;
const undoOf = async (target: unknown) => {
  const [line] = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_id', String(target)).order('seq', { ascending: false }).limit(1)) as Row[];
  expect((await gm('event.undo').rpc('undo_request', { event_id: String(line!.id) })).error).toBeNull();
};
const hit = async (): Promise<Row> =>
  must(await gm('check.record').rpc('record_check', { campaign: campaignId, check_key: `town:${townId}:lamps-out`, name: 'Lamps out', source: 'location', outcome: 'hit', modifiers: [], note: '', secret: true })) as unknown as Row;

describe('1. what the players’ devices are told', () => {
  /** The campaign's own signal beside "something happened", and each person's. */
  const signals = async () => {
    const rows = must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as Row[];
    const of = (person: string | null) => rows.find((r) => r.user_id === person);
    return { campaign: [of(null)?.place_at, of(null)?.rest_at], wren: of(world.playerA.id)?.tick, ash: of(world.playerB.id)?.tick };
  };
  const moved = async <T,>(act: () => Promise<T>) => {
    const before = await signals();
    const value = await act();
    const after = await signals();
    return { value, told: (['campaign', 'wren', 'ash'] as const).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])) };
  };

  it('a fight that Ash is not in moves no signal but Wren’s: its card, an answer, the words, the XP, and the Undo of each', async () => {
    const quiet = async <T,>(act: () => Promise<T>, says: string): Promise<T> => {
      const { value, told } = await moved(act);
      expect(told.filter((t) => t !== 'wren'), says).toEqual([]);
      return value;
    };
    const card = await quiet(() => met([wren]), 'the card');
    const answer = await quiet(() => answered(card), 'an answer');
    await quiet(() => undoOf(answer.id), 'its Undo');
    const again = await moved(() => xpOf(card));
    expect(again.told, 'the XP').toEqual(['wren']);
    await quiet(() => undoOf(again.value.id), 'its Undo');
    await quiet(() => undoOf(card.id), 'the Undo of the card');
    const rolled = await hit();
    await quiet(async () => must(await gm('encounter.queue').rpc('queue_encounter', { result: String(rolled.id), who: [wren] })), 'a hit');
    const shown = await quiet(async () => must(await gm('check.showWords').rpc('show_check_words', { result: String(rolled.id), words: 'Knives by the water' })) as unknown as Row, 'the words');
    await quiet(async () => must(await gm('check.takeBackWords').rpc('take_back_check_words', { reveal: String(shown.id) })), 'taken back');
  }, 60_000);

  // …_town_last_repairs.sql (after the last review of PR 2354).
  it('a hit shown by hand moves Wren’s alone, and so does its Undo; its line stays one that Wren’s player reads', async () => {
    const rolled = await hit();
    must(await gm('encounter.queue').rpc('queue_encounter', { result: String(rolled.id), who: [wren] }));
    const shown = await moved(async () => must(await gm('check.reveal').rpc('reveal_check', { result: String(rolled.id), seen_version: Number(rolled.version) })));
    expect(shown.told).toEqual(['wren']);
    const line = () => world.playerA.db.from('events').select('id').eq('target_id', String(rolled.id)).eq('type', 'check.reveal');
    expect(must(await line())).toHaveLength(1);
    const back = await moved(() => undoOf(rolled.id));
    expect(back.told).toEqual(['wren']);
  }, 60_000);

  it('the XP of an encounter on the way, with Ash left in the town, moves Wren’s alone; with nobody left behind it moves the campaign’s', async () => {
    const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id').single()).id as string;
    must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
    const together = await moved(async () => xpOf(await met()));
    expect(together.told).toContain('campaign');
    must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
    expect((await gm('expedition.start').rpc('start_expedition_at', { campaign: campaignId, mode_id: 'wilderness', place: townId, who: [wren] })).error).toBeNull();
    const card = await met();
    const { value: xp, told } = await moved(() => xpOf(card));
    expect(told).toEqual(['wren']);
    const theirs = async (person: typeof world.gm) => must(await person.db.from('party_xp_lines').select('id').eq('id', String(xp.id))).length;
    expect([await theirs(world.playerA), await theirs(world.playerB)]).toEqual([1, 0]);
    // As before for the tests that follow.
    expect((await world.admin.from('character_settlements').delete().eq('campaign_id', campaignId)).error).toBeNull();
    expect((await world.admin.from('expeditions').delete().eq('campaign_id', campaignId)).error).toBeNull();
  }, 60_000);

  it('a thing given from it moves Wren’s alone, and so does its Undo; the line that a purse or a pack writes after it in the same way is no longer private', async () => {
    const card = await met([wren]);
    const give = () => gm('find.give').rpc('give_find_in_encounter', { encounter: String(card.id), campaign: campaignId, to_actor: wren, place: townId, things: [{ name: 'Tar lantern', qty: 1 }], coins: {}, rows: [] });
    const { value: sent, told } = await moved(async () => must(await give()) as unknown as string);
    expect(told).toEqual(['wren']);
    const back = await moved(async () => expect((await gm('find.undo').rpc('undo_find', { event_id: sent })).error).toBeNull());
    expect(back.told).toEqual(['wren']);
    // A gift that is from no fight tells everybody, as before.
    const plain = await moved(async () => must(await gm('find.give').rpc('give_find', { campaign: campaignId, to_actor: wren, place: townId, things: [{ name: 'Bog candle', qty: 1 }], coins: {}, rows: [] })));
    expect(plain.told).toContain('campaign');
  }, 60_000);
});

describe('2. a call without `who`', () => {
  it('gives the whole group’s encounter, whose row, lines and XP are what they were', async () => {
    const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id').single()).id as string;
    const card = must(await gm('encounter.meet').rpc('meet_encounter', { place: townId, pieces: THIEF, party_group: undefined })) as unknown as Row;
    const rolled = await hit();
    const queued = must(await gm('encounter.queue').rpc('queue_encounter', { result: String(rolled.id) })) as unknown as Row;
    const scene = (await (world.gm.db.rpc as (name: string, args: object) => PromiseLike<{ data: unknown }>)('scene_for_gm', { campaign: campaignId })).data as { parts: { waiting_encounters: Row[] } };
    const [columns] = JSON.parse(
      runSql(sqlTarget(), `select array_agg(column_name::text order by column_name) as names from information_schema.columns where table_schema = 'public' and table_name = 'waiting_encounters' and column_name <> 'who'`),
    ) as { names: string[] }[];
    const theirs = scene.parts.waiting_encounters.filter((w) => w.id === card.id || w.id === queued.id);
    expect(theirs).toHaveLength(2);
    for (const row of theirs) {
      expect(Object.keys(row).sort()).toEqual([...columns!.names].sort());
      const [stored] = must(await world.admin.from('waiting_encounters').select('*').eq('id', String(row.id))) as Row[];
      expect(stored!.who).toBeNull();
      expect({ ...row, who: null }).toEqual(stored);
    }
    const answer = await answered(card);
    const xp = await xpOf(card);
    const lines = must(await world.admin.from('events').select('audience, group_number, group_user_ids').eq('campaign_id', campaignId).in('target_id', [String(answer.id), String(xp.id)])) as Row[];
    expect(lines).toEqual([1, 2].map(() => ({ audience: 'all', group_number: null, group_user_ids: null })));
    expect(must(await world.playerB.db.from('party_xp_lines').select('id').eq('id', String(xp.id)))).toHaveLength(1);
    await undoOf(xp.id);
    must(await world.admin.from('expeditions').update({ ended_at: Date.now() }).eq('id', expedition).select('id'));
  }, 60_000);
});

describe('3. a request that arrives twice', () => {
  it('makes one encounter, and answers it again, at once and later', async () => {
    const requestId = crypto.randomUUID();
    const send = () => gm('encounter.meet', requestId).rpc('meet_encounter', { place: townId, pieces: THIEF, who: [wren] });
    const [one, two] = (await sendTwiceAtOnce(`public.campaigns where id = '${campaignId}'`, send)) as [Row, Row];
    expect(two.id).toBe(one.id);
    expect(((await send()).data as unknown as Row).id).toBe(one.id);
  }, 60_000);
  it('never changes who was picked', async () => {
    const card = await met([wren]);
    await world.gm.db.from('waiting_encounters').update({ who: [ash] } as never).eq('id', String(card.id));
    expect(must(await world.admin.from('waiting_encounters').select('who').eq('id', String(card.id)).single()).who).toEqual([wren]);
  });
});

describe('4. the rights', () => {
  it('a player reads no encounter, gives nothing from one, and reads no XP of one they are not in', async () => {
    const card = await met([wren]);
    const xp = await xpOf(card);
    const count = async (db: World['admin']) => [(await db.from('waiting_encounters').select('id').eq('id', String(card.id))).data?.length, (await db.from('party_xp_lines').select('id').eq('id', String(xp.id))).data?.length];
    expect(await count(world.playerA.db as World['admin'])).toEqual([0, 1]);
    expect(await count(world.playerB.db as World['admin'])).toEqual([0, 0]);
    expect(await count(world.gm.db as World['admin'])).toEqual([1, 1]);
    const given = await tagged(world.playerA, 'find.give', crypto.randomUUID()).rpc('give_find_in_encounter', { encounter: String(card.id), campaign: campaignId, to_actor: wren, place: townId, things: [{ name: 'Tar lantern', qty: 1 }], coins: {}, rows: [] });
    expect(given.error?.code).toBe('42501');
  });
  it('no device calls what is behind it, and nobody signed out any of the public functions', () => {
    const may = (role: string, fn: string) => (JSON.parse(runSql(sqlTarget(), `select has_function_privilege('${role}', '${fn}', 'execute') as may`)) as { may: boolean }[])[0]!.may;
    for (const fn of ['private.who_is_in_encounter(uuid, integer)', 'private.who_reads_hit(uuid)', 'private.who_reads_party_xp(text, text)', 'private.town_fight_quiet()']) expect(may('authenticated', fn), fn).toBe(false);
    for (const fn of ['public.queue_encounter(uuid, uuid[])', 'public.meet_encounter(uuid, jsonb, integer, uuid[])', 'public.give_find_in_encounter(uuid, uuid, uuid, uuid, jsonb, jsonb, jsonb)']) {
      expect([may('anon', fn), may('authenticated', fn)], fn).toEqual([false, true]);
    }
  }, 60_000);
});
