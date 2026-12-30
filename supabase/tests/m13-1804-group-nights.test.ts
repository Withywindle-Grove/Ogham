// M13 of the Scene build (#1804; migration 20261226021555_m13_1804_group_nights.sql): a group's open night and the morning
// that ends it. The rules people meet through the app are the shared scenarios' (src/testing/scenarios/
// groupNights.scenario.ts, run on this database by scenarios.test.ts). Here: the trap first, and then what only the real
// database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. The trap: nobody answered, the night ends, everyone in the group has rested, a light and a timed status are used up
//      on the way, and one Undo puts everything back, by the log's door and by the toast's, on the GM's other device too.
//   2. Two devices at once: two starts leave one night, two ends give one morning.
//   3. The nights are written through the functions alone; the GM of another campaign and a player are refused each of
//      them, the Undo too; the inner functions that see past the access rules are nobody's to call.
//   4. A night's condition from the pack stacks as it says, is not ended by the rest that brings it, nor by the next one,
//      and one that Push on had put on is.
//   5. Healing counts hit points alone; bonus hit points until rest end with the night, and come back with its Undo.
//   6. Next turn's rest is as it was: after a night, whoever did not answer has pushed on.
//   7. A start, a break, a put away and a morning each tick the campaign.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { breakNight, endNight, putNightAway, startNight, type GroupNight, type NightResult } from '../../src/modules/expedition/groupNights.ts';
import { lightLight, type LightOption } from '../../src/modules/expedition/lightPlay.ts';
import { advanceTime, startExpedition, toClock } from '../../src/modules/expedition/play.ts';
import { answerGroupRest, restArg } from '../../src/modules/expedition/restFlow.ts';
import { addStatus } from '../../src/modules/expedition/statusPlay.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
/** A pack holding the rest condition. */
let packId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I, requestId?: string) =>
  runCommand(registry, asDb(person), await userOf(person), command, input, requestId ? { requestId } : {});
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TURN = 600;
const NIGHT = 9 * 3600;
const WEARY = { name: 'Weary', conditionId: 'weary', icon: null, stacks: true, levels: null, note: 'Slow and sore.' };
const LAMP = { spell: 'mire-lamp', level: 1 };

interface Table {
  campaignId: string;
  /** Player A's, the caller. */
  reed: CharacterRef;
  /** Player B's. */
  moss: CharacterRef;
  /** The GM's own. */
  guide: CharacterRef;
}

/** The same person signed in on another device: a connection of its own. */
async function secondDevice(person: Person): Promise<Person> {
  const { session } = (await person.db.auth.getSession()).data;
  const db = createClient(world.project.url, world.project.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await db.auth.setSession({ access_token: session!.access_token, refresh_token: session!.refresh_token });
  if (signedIn.error) throw signedIn.error;
  return { ...person, db };
}

/** A fresh campaign under way: the GM, both players, their characters and one of the GM's, all in group 1. */
async function freshTable(): Promise<Table> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Fen Lantern Road', created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: 1 }).select());
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  const one = (name: string, owner: Person | null) => ({
    campaign_id: campaignId, kind: 'pc', name, owner_type: owner ? 'user' : 'gm', owner_user_id: owner?.id ?? null, approval: 'approved', status: 'active', level: 1, hp_current: 3, hp_max: 8,
  });
  const rows = must(await world.admin.from('actors').insert([one('Reed the Ferrywarden', world.playerA), one('Moss of the Bog Lights', world.playerB), one('The Fen Guide', null)]).select());
  const ref = (name: string) => toCharacterRef(rows.find((r) => r.name === name) as Parameters<typeof toCharacterRef>[0]);
  const reed = ref('Reed the Ferrywarden');
  must(await world.admin.from('campaigns').update({ settings: { caller: reed.id } }).eq('id', campaignId).select('id'));
  await ok(run(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
  return { campaignId, reed, moss: ref('Moss of the Bog Lights'), guide: ref('The Fen Guide') };
}

const everyone = (t: Table) => [t.reed, t.moss, t.guide];
const clockOf = async (t: Table) => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', t.campaignId).single()));
const lieDown = async (t: Table) => ok(run(world.gm, startNight, { campaignId: t.campaignId, group: 1, endsAt: (await clockOf(t)).seconds + NIGHT }));
/** The next rest a morning names, as a way of exploring that goes by turns does: the countdown to it starts again there. */
const NEXT_DUE = { at: NIGHT + 3000, unit: 'turn', number: 60 };
const morning = async (t: Table, night: GroupNight, results: NightResult[] = [], requestId?: string) =>
  run(world.gm, endNight, { campaignId: t.campaignId, nightId: night.id, clock: await clockOf(t), results, nextDue: NEXT_DUE }, requestId);
const rowsOf = async (table: 'actors' | 'character_rests' | 'character_statuses' | 'character_lights' | 'inventory_lines' | 'group_nights', t: Table) =>
  must(await (world.admin as unknown as Db).from(table).select('*').eq('campaign_id', t.campaignId).order('id')) as unknown as Row[];
const running = async (t: Table, who: CharacterRef) =>
  (await rowsOf('character_statuses', t)).filter((s) => s.actor_id === who.id && !s.undone && s.ended_at === null).map((s) => [s.name, s.source, s.stacks]);
const lineOf = async (requestId: string, table: string) =>
  String((must(await world.admin.from('events').select('id').eq('request_id', requestId).eq('target_table', table).order('seq').limit(1)) as Row[])[0]?.id);
const takeBack = async (person: Person, t: Table, eventId: string) => run(person, undoChange, { campaignId: t.campaignId, eventId, authorUserId: world.gm.id });

/** What a night may change, as it is kept, without the counts of changes to a row. */
async function kept(t: Table) {
  const plain = (rows: Row[], ...keys: string[]) => rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])));
  const plays = must(await world.admin.from('character_play').select('*').eq('campaign_id', t.campaignId)) as Row[];
  return {
    // Reed, Moss and the guide; an empty row says what no row says.
    play: everyone(t).map((c) => {
      const row = plays.find((p) => p.actor_id === c.id);
      return { prepared: row?.prepared ?? [], chosen: row?.chosen ?? null, spells_cast: row?.spells_cast ?? {}, uses_spent: row?.uses_spent ?? {}, rested_once: row?.rested_once ?? false };
    }),
    clock: (await clockOf(t)).seconds,
    hp: plain(await rowsOf('actors', t), 'id', 'hp_current', 'bonus_hp', 'bonus_hp_until_rest'),
    rests: plain(await rowsOf('character_rests', t), 'id', 'chosen_at', 'rested_at', 'pushing_at', 'pushed_on_at', 'period_from', 'called_at', 'next_due'),
    statuses: plain((await rowsOf('character_statuses', t)).filter((s) => !s.undone), 'id', 'name', 'source', 'stacks', 'ended_at', 'end_reason'),
    lights: plain(await rowsOf('character_lights', t), 'id', 'line_id', 'name', 'lit_at', 'out_at', 'burn_seconds'),
    lines: plain(await rowsOf('inventory_lines', t), 'id', 'name', 'qty', 'actor_id'),
    nights: plain(await rowsOf('group_nights', t), 'id', 'broken', 'closed', 'undone'),
  };
}

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen afflictions' }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary', stacks: true } }).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the morning, and its one Undo', () => {
  it("rests everyone though nobody answered, and one Undo puts everything back, by the log's door, the toast's and the GM's other device", async () => {
    const t = await freshTable();
    const second = await secondDevice(world.gm);
    const line = must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: t.campaignId, actor_id: t.reed.id, name: 'Rushlight', category: 'light', weight_coin: 1, stack: 1, qty: 1, how_got: 'found', item_data: { lightTypeId: 'rushlight' } })
        .select('id, name, qty, version')
        .single(),
    ) as LightOption['line'];
    const option: LightOption = { line, type: { id: 'rushlight', name: 'Rushlight', seconds: 2 * TURN, warnSeconds: TURN, consumed: true, fuel: null }, unit: { name: 'turn', seconds: TURN }, radius: null };
    await ok(run(world.playerA, lightLight, { character: t.reed, light: null, option }));
    await ok(run(world.gm, addStatus, { target: { campaignId: t.campaignId, characters: [t.moss], secret: false }, status: { name: 'Glowing', condition: null, timer: { seconds: 2 * TURN, unit: 'turn' }, secret: false } }));
    // Reed's row of each table is changed twice in the request: the bonus hit points end and hit points come back; the
    // spells are ready and a use comes back. Moss has no play row, and a bad night that brings spells all the same.
    must(await world.admin.from('actors').update({ bonus_hp: 4, bonus_hp_source: { name: 'Marsh song' }, bonus_hp_until_rest: true }).eq('id', t.reed.id).select('id'));
    must(await world.admin.from('character_play').upsert({ actor_id: t.reed.id, campaign_id: t.campaignId, prepared: [LAMP], spells_cast: { '1:mire-lamp': 1 }, uses_spent: { 'Bird friend': 1, 'Fen step': 1 } }).select('actor_id'));
    expect(must(await world.admin.from('character_play').select('actor_id').eq('actor_id', t.moss.id))).toEqual([]);
    const night = await lieDown(t);
    const before = await kept(t);
    expect(before.rests.map((r) => [r.chosen_at, r.rested_at])).toEqual([[null, null], [null, null], [null, null]]);

    const results: NightResult[] = [
      { characterId: t.reed.id, well: true, spells: { ready: [LAMP, LAMP] }, uses: ['Bird friend'], heal: 2 },
      { characterId: t.moss.id, well: false, spells: { ready: [LAMP] }, conditions: [WEARY] },
    ];
    const doors: [string, (request: string) => Promise<{ ok: boolean }>][] = [
      ["the log's", async (request) => takeBack(world.gm, t, await lineOf(request, 'campaign_clocks'))],
      ["the toast's", async () => takeBack(world.gm, t, String(await latestChange(asDb(world.gm), t.campaignId, 'night.end', world.gm.id, { table: 'group_nights', id: night.id })))],
      ["the GM's other device's", async (request) => takeBack(second, t, await lineOf(request, 'campaign_clocks'))],
    ];
    const requests: string[] = [];
    for (const [door, undo] of doors) {
      const request = crypto.randomUUID();
      expect((await ok(morning(t, night, results, request))).seconds, door).toBe(NIGHT);
      const after = await kept(t);
      expect(after.rests.map((r) => [r.rested_at, r.period_from, r.pushed_on_at]), door).toEqual([[NIGHT, NIGHT, null], [NIGHT, NIGHT, null], [NIGHT, NIGHT, null]]);
      expect(after.lines, `the rushlight is burnt up (${door})`).toEqual([]);
      expect(after.hp.find((r) => r.id === t.reed.id), door).toMatchObject({ hp_current: 5, bonus_hp: null, bonus_hp_until_rest: false });
      expect(after.hp.find((r) => r.id === t.moss.id), door).toMatchObject({ hp_current: 3 });
      expect(after.play, door).toEqual([
        { prepared: [LAMP, LAMP], chosen: null, spells_cast: {}, uses_spent: { 'Fen step': 1 }, rested_once: true },
        { prepared: [LAMP], chosen: null, spells_cast: {}, uses_spent: {}, rested_once: true },
        { prepared: [], chosen: null, spells_cast: {}, uses_spent: {}, rested_once: false },
      ]);
      expect(await running(t, t.moss), door).toEqual([['Weary', 'condition', 1]]);
      expect(after.nights, door).toEqual([{ id: night.id, broken: false, closed: 'morning', undone: false }]);
      // The request's own lines, which the Undo from the log takes back with it.
      const types = (must(await world.admin.from('events').select('type').eq('request_id', request)) as { type: string }[]).map((e) => e.type);
      expect(types, door).toEqual(expect.arrayContaining(['night.end', 'night.rested', 'night.slept']));
      // One line of the log for a morning, whoever had no play row: every night line of the campaign is of a morning's own
      // request. The row made empty is a line of its own, and only Moss's player and the GM read it.
      requests.push(request);
      const ofNights = must(await world.admin.from('events').select('request_id').eq('campaign_id', t.campaignId).in('type', ['night.end', 'night.rested', 'night.slept'])) as Row[];
      expect([...new Set(ofNights.map((e) => e.request_id))].sort(), door).toEqual([...requests].sort());
      const madeEmpty = async (person: Person) => (must(await person.db.from('events').select('target_id').eq('campaign_id', t.campaignId).eq('type', 'character_play.insert').eq('target_id', t.moss.id)) as Row[]).length;
      expect([await madeEmpty(world.gm), await madeEmpty(world.playerB), await madeEmpty(world.playerA)], door).toEqual([1, 1, 0]);
      expect(await undo(request), door).toMatchObject({ ok: true });
      expect(await kept(t), door).toEqual(before);
    }
  });

  it('after a night, Next turn counts whoever did not answer as pushing on, as before', async () => {
    const t = await freshTable();
    await ok(morning(t, await lieDown(t)));
    await ok(run(world.gm, advanceTime, { campaignId: t.campaignId, clock: await clockOf(t), seconds: TURN, rest: restArg({ actors: everyone(t).map((c) => c.id), condition: WEARY }) as never }));
    for (const who of everyone(t)) expect(await running(t, who)).toEqual([['Weary', 'rest', 1]]);
    // Counted from the moment the turn began, as every push-on is.
    expect((await rowsOf('character_rests', t)).map((r) => [r.rested_at, r.pushed_on_at])).toEqual(Array(3).fill([NIGHT, NIGHT]));
  });

  it("a bad night's condition outlives its own rest and the next, and Push on's does not", async () => {
    const t = await freshTable();
    const answer = (what: 'rest' | 'push') => ok(run(world.playerA, answerGroupRest, { target: { campaignId: t.campaignId, group: 1, caller: t.reed }, answer: what }));
    const turn = async () => ok(run(world.gm, advanceTime, { campaignId: t.campaignId, clock: await clockOf(t), seconds: TURN, rest: restArg({ actors: everyone(t).map((c) => c.id), condition: WEARY }) as never }));
    await answer('push');
    await turn();
    expect(await running(t, t.moss)).toEqual([['Weary', 'rest', 1]]);
    await ok(morning(t, await lieDown(t), [{ characterId: t.moss.id, well: false, conditions: [WEARY] }]));
    expect(await running(t, t.moss)).toEqual([['Weary', 'condition', 1]]);
    expect(await running(t, t.reed)).toEqual([]);
    await answer('rest');
    await turn();
    expect(await running(t, t.moss), 'the next rest').toEqual([['Weary', 'condition', 1]]);
    // A second bad night adds a stack, and the Undo takes that one off.
    const night = await lieDown(t);
    const request = crypto.randomUUID();
    await ok(morning(t, night, [{ characterId: t.moss.id, well: false, conditions: [WEARY] }], request));
    expect(await running(t, t.moss)).toEqual([['Weary', 'condition', 2]]);
    expect(await takeBack(world.gm, t, await lineOf(request, 'campaign_clocks'))).toMatchObject({ ok: true });
    expect(await running(t, t.moss)).toEqual([['Weary', 'condition', 1]]);
  });
});

describe('two devices at once', () => {
  it('two starts leave one night, and two ends give one morning', async () => {
    const t = await freshTable();
    const starts = await Promise.all([1, 2, 3].map(() => run(world.gm, startNight, { campaignId: t.campaignId, group: 1, endsAt: NIGHT })));
    expect(starts.filter((s) => s.ok)).toHaveLength(1);
    for (const s of starts) if (!s.ok) expect(s.message).toContain('The party rests until morning already.');
    const nights = await rowsOf('group_nights', t);
    expect(nights).toHaveLength(1);
    const night: GroupNight = { id: String(nights[0]!.id), group: 1, beganAt: 0, endsAt: NIGHT, broken: false };

    const clock = await clockOf(t);
    const input = { campaignId: t.campaignId, nightId: night.id, clock, results: [{ characterId: t.reed.id, well: true, heal: 2 }] };
    const ends = await Promise.all([1, 2, 3].map(() => run(world.gm, endNight, input)));
    expect(ends.filter((e) => e.ok)).toHaveLength(1);
    expect((await clockOf(t)).seconds).toBe(NIGHT);
    expect((await rowsOf('actors', t)).find((a) => a.id === t.reed.id)!.hp_current).toBe(5);
  });

  it('a request sent again while the first is on its way makes one start and one morning, and both are answered', async () => {
    const t = await freshTable();
    const start = crypto.randomUUID();
    const both = await Promise.all([1, 2].map(() => ok(run(world.gm, startNight, { campaignId: t.campaignId, group: 1, endsAt: NIGHT }, start))));
    expect(both[0]!.id).toBe(both[1]!.id);
    expect(await rowsOf('group_nights', t)).toHaveLength(1);
    const end = crypto.randomUUID();
    const clock = await clockOf(t);
    const input = { campaignId: t.campaignId, nightId: both[0]!.id, clock, results: [{ characterId: t.reed.id, well: true, heal: 2 }] };
    const ends = await Promise.all([1, 2].map(() => ok(run(world.gm, endNight, input, end))));
    expect(ends[0]).toEqual(ends[1]);
    expect((await rowsOf('actors', t)).find((a) => a.id === t.reed.id)!.hp_current).toBe(5);
  });
});

describe('whose it is, asked of the database itself', () => {
  it("refuses a GM another campaign's night, by its id, and its Undo", async () => {
    const t = await freshTable();
    const theirs = must(await world.admin.from('campaigns').insert({ name: 'The Far Weir', created_by: world.outsider.id }).select('id').single()).id as string;
    must(await world.admin.from('members').insert({ campaign_id: theirs, user_id: world.outsider.id, base_role: 'gm' }).select());
    const request = crypto.randomUUID();
    const night = await ok(run(world.gm, startNight, { campaignId: t.campaignId, group: 1, endsAt: NIGHT }, request));
    const before = await kept(t);
    const version = must(await world.admin.from('campaign_clocks').select('version').eq('campaign_id', theirs).single()).version as number;
    const db = world.outsider.db;
    for (const [campaign, code] of [[t.campaignId, '42501'], [theirs, 'P0001']] as const) {
      expect((await db.rpc('break_night', { campaign, night: night.id })).error?.code).toBe(code);
      expect((await db.rpc('put_night_away', { campaign, night: night.id })).error?.code).toBe(code);
      expect((await db.rpc('end_night', { campaign, night: night.id, seen_version: version, results: [] })).error?.code).toBe(code);
    }
    // The Undo asked of the database itself, past the app's own check: of a start, and of a morning with results.
    const refusedUndo = async (eventId: string) => {
      const was = await kept(t);
      for (const person of [world.outsider, world.playerA]) {
        expect((await person.db.rpc('undo_request', { event_id: eventId })).error?.code).toBe('42501');
        expect((await person.db.rpc('undo_request_said', { event_id: eventId })).error?.code).toBe('42501');
      }
      expect(await kept(t)).toEqual(was);
    };
    await refusedUndo(await lineOf(request, 'group_nights'));
    expect((await db.rpc('group_nights_now', { campaign: t.campaignId })).data).toEqual([]);
    expect(await kept(t)).toEqual(before);
    const end = crypto.randomUUID();
    await ok(morning(t, night, [{ characterId: t.reed.id, well: true, spells: { ready: [LAMP] }, heal: 2 }], end));
    // The clock's line, the night's own, and Reed's result, which its player reads.
    for (const table of ['campaign_clocks', 'group_nights', 'actors', 'character_play']) await refusedUndo(await lineOf(end, table));
  });

  it("refuses every direct write of a night, the GM's too", async () => {
    const t = await freshTable();
    const night = await lieDown(t);
    const before = await rowsOf('group_nights', t);
    const trip = String(before[0]!.expedition_id);
    for (const person of [world.gm, world.playerA]) {
      const nights = () => (person.db as unknown as Db).from('group_nights');
      expect((await nights().insert({ campaign_id: t.campaignId, expedition_id: trip, group_number: 2, began_at: 0, ends_at: 60 } as never).select('id')).error?.code).toBe('42501');
      expect((await nights().delete().eq('id', night.id).select('id')).error?.code).toBe('42501');
      // The GM's reaches the row and is refused (its end by the rule that nobody changes it); a player's reaches none.
      for (const [change, code] of [[{ broken: true }, '42501'], [{ closed: 'putAway' }, '42501'], [{ ends_at: 60 }, 'P0001']] as const) {
        const { data, error } = await nights().update(change as never).eq('id', night.id).select('id');
        expect(error?.code ?? data).toEqual(person === world.gm ? code : []);
      }
    }
    expect(await rowsOf('group_nights', t)).toEqual(before);
  });

  it('keeps its functions from a signed-out person, and those that see past the access rules from everyone', () => {
    const functions = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'private') and p.proname in ('start_night', 'break_night', 'put_night_away', 'end_night', 'group_nights_now', 'is_night_result', 'undo_check_night', 'group_night_rules', 'log_audience') order by 1`,
      ),
    ) as { fn: string; signed_in: boolean; signed_out: boolean }[];
    const outer = ['break_night', 'end_night', 'group_nights_now', 'put_night_away', 'start_night'];
    expect(functions.map((f) => [f.fn, f.signed_in, f.signed_out])).toEqual(
      [...outer, 'group_night_rules', 'is_night_result', 'log_audience', 'undo_check_night'].sort().map((fn) => [fn, outer.includes(fn), false]),
    );
  });
});

describe('a second screen hears of it', () => {
  it('ticks the campaign when a night is started, broken, put away or ended', async () => {
    const t = await freshTable();
    const tick = async () => Number((must(await world.gm.db.from('campaign_ticks').select('tick').eq('campaign_id', t.campaignId).is('user_id', null)) as { tick: number }[])[0]?.tick ?? 0);
    let night = await lieDown(t);
    const steps: [string, () => Promise<unknown>][] = [
      ['broken', () => ok(run(world.gm, breakNight, { campaignId: t.campaignId, nightId: night.id }))],
      ['put away', () => ok(run(world.gm, putNightAway, { campaignId: t.campaignId, nightId: night.id }))],
      ['started', async () => { night = await lieDown(t); }],
      ['ended', () => ok(morning(t, night))],
    ];
    for (const [what, step] of steps) {
      const before = await tick();
      await step();
      expect(await tick(), what).toBeGreaterThan(before);
    }
  });
});
