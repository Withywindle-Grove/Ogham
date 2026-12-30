// M12 of the Scene build (#1796; migration 20261226021607_m12_1796_trap_state.sql): a trap armed, sprung and disarmed, and
// the caught player's alert. The rules people meet through the app, the leak first, are the shared scenarios'
// (trapAlert.scenario.ts and trapState.scenario.ts in src/testing/scenarios/, run on this database by scenarios.test.ts).
// Here: what only the real database can answer. A local stack; invented names.
//   Purpose:
//   1. The rule that holds a spring's line back until its row is shown is a policy of its own on the log, and restrictive:
//      a later migration that drops it, or makes it one that only adds readers, fails here. Beside it the log's first
//      policy still has the rules for a status's line and a note's.
//   2. That rule is planned once for all the lines of a read (plpgsql), and asked for a spring's lines alone.
//   3. One Undo puts everything back by each line of the request, the toast's door and the GM's other device; asked of the
//      database itself, players and another campaign's GM are refused it.
//   4. Two devices that spring one trap at once: one spring, one harm, one alert. One that puts a spring back by an Undo
//      while the other springs the trap anew: one of the two stands.
//   5. The three tables are written through the functions alone, and read by the campaign's GM alone; another campaign's GM
//      is refused both calls, and can't name this campaign's place in their own.
//   6. The functions are nobody's to call signed out, and the inner ones nobody's at all but the two a call needs.
//   7. A spring, a disarming and an Undo each tick the campaign.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { disarmTrap, loadTrapAlerts, rearmTrap, springTrap, type SpringTrap, type TrapChange } from '../../src/modules/expedition/trapState.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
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
const query = (sql: string) => JSON.parse(runSql(sqlTarget(), sql)) as Row[];

const CELLAR = { id: 'bell-cellar', name: 'The Bell Cellar', type: 'location', hazards: [{ name: 'The swinging bell', row: 'low-beam' }] };
const SINGED = { id: 'singed', name: 'Singed', stacks: true };
const TABLES = ['trap_changes', 'trap_spring_lines', 'trap_alerts'] as const;

interface Table {
  campaignId: string;
  placeId: string;
  /** Player A's. */
  reed: string;
  /** Player B's. */
  moss: string;
}

/** The same person signed in on another device: a connection of its own. */
async function secondDevice(person: Person): Promise<Person> {
  const { session } = (await person.db.auth.getSession()).data;
  const db = createClient(world.project.url, world.project.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await db.auth.setSession({ access_token: session!.access_token, refresh_token: session!.refresh_token });
  if (signedIn.error) throw signedIn.error;
  return { ...person, db };
}

/** A fresh campaign with the pack: the GM, both players and their characters, and the cellar. */
async function freshTable(): Promise<Table> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Bell Cellar road', created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: 1 }).select());
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  const actor = async (name: string, owner: Person) =>
    must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1, hp_current: 30, hp_max: 30 }).select('id').single()).id as string;
  const reed = await actor('Reed the Ferrywarden', world.playerA);
  const moss = await actor('Moss of the Bog Lights', world.playerB);
  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: CELLAR.name, pack_id: packId, pack_entry_id: CELLAR.id }).select('id').single()).id as string;
  return { campaignId, placeId, reed, moss };
}

const at = (t: Table) => ({ campaignId: t.campaignId, placeId: t.placeId, rowId: 'low-beam' });
const input = (t: Table): SpringTrap => ({ ...at(t), people: [{ characterId: t.reed, damage: 5, conditions: [{ id: SINGED.id }] }, { characterId: t.moss, damage: 1, words: ['Mind the beam'] }] });
const sent = (t: Table) => ({ campaign: t.campaignId, place: t.placeId, book_row: 'low-beam' });

/** What a spring may change, as it is kept. */
async function kept(t: Table) {
  const of = async (table: 'actors' | 'character_statuses' | 'trap_changes' | 'trap_spring_lines', columns: string) =>
    must(await (world.admin as unknown as Db).from(table).select(columns).eq('campaign_id', t.campaignId).order('id')) as unknown as Row[];
  const standing = (rows: Row[]) => rows.filter((r) => !r.undone);
  return {
    actors: await of('actors', 'id, hp_current'),
    statuses: standing(await of('character_statuses', 'id, actor_id, stacks, undone')),
    changes: standing(await of('trap_changes', 'id, state, undone')),
    lines: standing(await of('trap_spring_lines', 'id, undone')),
    alerts: (await loadTrapAlerts(asDb(world.gm), t.campaignId))!.map((a) => a.characterId).sort(),
  };
}
const linesOf = async (requestId: string) =>
  must(await world.admin.from('events').select('id, type, target_table').eq('request_id', requestId).order('seq')) as { id: string; type: string; target_table: string }[];

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Bell cellar' }).select('id').single()).id as string;
  const entry = (kind: string, data: { id: string; name: string }) => ({ pack_id: packId, kind, pack_entry_id: data.id, name: data.name, data });
  must(await world.admin.from('library_entries').insert([entry('location', CELLAR), entry('condition', SINGED)] as never).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe("the log's read rules", () => {
  const policies = () => query("select policyname as name, permissive, cmd, roles::text as roles, qual from pg_policies where schemaname = 'public' and tablename = 'events' and cmd in ('SELECT', 'ALL') order by policyname") as { name: string; permissive: string; cmd: string; roles: string; qual: string }[];

  it("#1796: a sprung trap's line has a restrictive rule of its own, whatever else is written about the log", () => {
    const ours = policies().find((p) => p.name === 'events: a sprung trap waits for its row');
    expect(ours, 'the policy "events: a sprung trap waits for its row" is gone: every player would read which trap sprang').toBeDefined();
    expect(ours).toMatchObject({ permissive: 'RESTRICTIVE', cmd: 'SELECT', roles: '{authenticated}' });
    expect(ours!.qual).toMatch(/trap_spring_lines.*private\.trap_line_told\(campaign_id, target_id\)/s);
  });

  it("#1796: beside it the log's first rule still asks about a status's line and a note's", () => {
    const first = policies().find((p) => p.name === 'events: read what you may see');
    expect(first).toMatchObject({ permissive: 'PERMISSIVE', cmd: 'SELECT' });
    for (const rule of ['private.event_readable', 'private.status_line_hidden', 'private.note_line_readable']) expect(first!.qual).toContain(rule);
  });

  it('#1796: the rule is planned once for all the lines of a read', () => {
    expect(query("select l.lanname as language from pg_proc p join pg_language l on l.oid = p.prolang where p.oid = 'private.trap_line_told(uuid, uuid)'::regprocedure")).toEqual([{ language: 'plpgsql' }]);
  });
});

describe('one Undo for all of it', () => {
  it("puts everything back by every line of the request, the toast's door and the GM's other device, and is nobody else's", async () => {
    const t = await freshTable();
    const second = await secondDevice(world.gm);
    const before = await kept(t);
    const lineOf = async (request: string, table: string) => String((await linesOf(request)).find((l) => l.target_table === table)?.id);
    const doors: [string, Person, (request: string, done: TrapChange) => Promise<string>][] = [
      ["the change's line", world.gm, (request) => lineOf(request, 'trap_changes')],
      ["the players' line", world.gm, (request) => lineOf(request, 'trap_spring_lines')],
      ["a character's line", world.gm, (request) => lineOf(request, 'actors')],
      ["a condition's line", world.gm, (request) => lineOf(request, 'character_statuses')],
      ["the toast's", world.gm, async (_request, done) => String(await latestChange(asDb(world.gm), t.campaignId, 'trap.spring', world.gm.id, { table: 'trap_changes', id: done.id }))],
      ["the GM's other device's", second, (request) => lineOf(request, 'trap_spring_lines')],
    ];
    for (const [door, person, line] of doors) {
      const request = crypto.randomUUID();
      const done = await ok(run(world.gm, springTrap, input(t), request));
      const after = await kept(t);
      expect([after.actors.map((a) => a.hp_current).sort(), after.statuses.length, after.changes.map((c) => c.state), after.lines.length, after.alerts], door).toEqual([[25, 29], 1, ['sprung'], 1, [t.reed, t.moss].sort()]);
      const lines = await linesOf(request);
      expect([...new Set(lines.map((l) => `${l.type} ${l.target_table}`))].sort(), door).toEqual(['character.harmed actors', 'character.harmed character_statuses', 'trap.spring trap_changes', 'trap.spring trap_spring_lines']);
      for (const { id } of lines) {
        for (const other of [world.playerA, world.playerB, world.outsider]) {
          for (const undo of ['undo_request', 'undo_request_said'] as const) expect((await other.db.rpc(undo, { event_id: id })).error?.code, door).toBe('42501');
        }
      }
      expect(await kept(t), door).toEqual(after);
      expect(await run(person, undoChange, { campaignId: t.campaignId, eventId: await line(request, done), authorUserId: world.gm.id }), door).toMatchObject({ ok: true });
      expect(await kept(t), door).toEqual(before);
    }
  });
});

describe('two devices at once', () => {
  it('springs one trap once: one harm and one alert each, and the others are told', async () => {
    const t = await freshTable();
    const second = await secondDevice(world.gm);
    const answers = await Promise.all([world.gm, second, world.gm, second].map((device) => run(device, springTrap, input(t))));
    expect(answers.map((a) => (a.ok ? 'sprung' : a.message)).sort()).toEqual([...Array(3).fill('That trap is sprung already.'), 'sprung']);
    const now = await kept(t);
    expect([now.actors.map((a) => a.hp_current).sort(), now.changes.length, now.alerts.length]).toEqual([[25, 29], 1, 2]);
  });

  it('never lets a spring put back by an Undo stand beside a new one of the same trap', async () => {
    const t = await freshTable();
    const second = await secondDevice(world.gm);
    const nobody = { ...input(t), people: [] };
    const undo = (device: Person, eventId: string) => run(device, undoChange, { campaignId: t.campaignId, eventId, authorUserId: world.gm.id });
    const newestLine = async () => must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('target_table', 'trap_changes').order('seq', { ascending: false }).limit(1))[0]!.id as string;
    for (let round = 1; round <= 5; round += 1) {
      await ok(run(world.gm, springTrap, nobody));
      await ok(undo(world.gm, await newestLine()));
      const undone = await newestLine();
      const [back, fresh] = await Promise.all([undo(second, undone), run(world.gm, springTrap, nobody)]);
      expect([back.ok, fresh.ok].filter(Boolean), `round ${round}: one of them`).toHaveLength(1);
      if (!back.ok) expect(back.message, `round ${round}`).toMatch(/changed since|being changed right now/);
      if (!fresh.ok) expect(fresh.message, `round ${round}`).toBe('That trap is sprung already.');
      expect((await kept(t)).changes, `round ${round}`).toHaveLength(1);
      await ok(run(world.gm, rearmTrap, at(t)));
      await world.admin.from('trap_changes').delete().eq('campaign_id', t.campaignId);
    }
  });
});

describe('whose it is, asked of the database itself', () => {
  it("refuses another campaign's GM both calls, their own campaign's too with this place, and shows them nothing", async () => {
    const t = await freshTable();
    await ok(run(world.gm, springTrap, input(t)));
    const theirs = must(await world.admin.from('campaigns').insert({ name: 'The Far Weir', created_by: world.outsider.id }).select('id').single()).id as string;
    must(await world.admin.from('members').insert({ campaign_id: theirs, user_id: world.outsider.id, base_role: 'gm' }).select());
    must(await world.admin.from('campaign_packs').insert({ campaign_id: theirs, pack_id: packId, option_choices: {}, priority: 1 }).select());
    const before = await kept(t);
    const db = world.outsider.db;
    const gone = "That trap isn't in that place any more.";
    expect((await db.rpc('spring_trap', { ...sent(t), people: [] })).error?.code).toBe('42501');
    expect((await db.rpc('change_trap', { ...sent(t), to_state: 'armed' })).error?.code).toBe('42501');
    expect((await db.rpc('spring_trap', { ...sent(t), campaign: theirs, people: [] })).error?.message).toBe(gone);
    expect((await db.rpc('change_trap', { ...sent(t), campaign: theirs, to_state: 'disarmed' })).error?.message).toBe(gone);
    for (const table of TABLES) expect((await db.from(table).select('id')).data, table).toEqual([]);
    expect((await db.rpc('trap_alerts_for_me', { campaign: t.campaignId })).data).toEqual([]);
    expect(await kept(t)).toEqual(before);
  });

  it("refuses every direct write of the three tables, the GM's too, and gives players none of their rows", async () => {
    const t = await freshTable();
    const done = await ok(run(world.gm, springTrap, input(t)));
    const before = await kept(t);
    const rows = {
      trap_changes: { campaign_id: t.campaignId, place_id: t.placeId, row_id: 'low-beam', state: 'armed', trap_name: 'x' },
      trap_spring_lines: { campaign_id: t.campaignId, change_id: done.id, caught: [] },
      trap_alerts: { campaign_id: t.campaignId, change_id: done.id, actor_id: t.reed, player_user_id: world.playerA.id, damage: 1, effects: [] },
    };
    for (const table of TABLES) {
      const ids = (must(await world.admin.from(table).select('id').eq('campaign_id', t.campaignId)) as { id: string }[]).map((r) => r.id);
      expect(ids.length, table).toBeGreaterThan(0);
      for (const person of [world.gm, world.playerA]) {
        const theTable = () => (person.db as unknown as Db).from(table);
        const who = `${table}, ${person === world.gm ? 'the GM' : 'Player A'}`;
        expect((await theTable().select('id').eq('campaign_id', t.campaignId)).data?.length, who).toBe(person === world.gm ? ids.length : 0);
        expect((await theTable().insert(rows[table] as never).select('id')).error?.code, who).toBe('42501');
        expect((await theTable().delete().in('id', ids).select('id')).error?.code, who).toBe('42501');
        // The GM's update reaches the row, whose first guard refuses it (a change's: "That can't be changed."); a player's
        // reaches none; the alerts take none at all.
        const change = table === 'trap_alerts' ? { damage: 9 } : { undone: true };
        const { data, error } = await theTable().update(change as never).in('id', ids).select('id');
        const refused = { trap_changes: 'P0001', trap_spring_lines: '42501', trap_alerts: '42501' }[table];
        expect(error?.code ?? data, who).toEqual(table === 'trap_alerts' || person === world.gm ? refused : []);
      }
    }
    expect(await kept(t)).toEqual(before);
  });

  it('keeps every function from a signed-out person, and the inner ones from everyone but the calls that need them', () => {
    const callable = ['change_trap', 'gm_scene_part_trap_states', 'keep_trap_change', 'spring_trap', 'tell_caught', 'trap_alerts_for_me', 'trap_line_told'];
    const inner = ['log_audience_trap_spring_lines', 'trap_change_rules', 'trap_in_place', 'trap_rows_by_functions', 'trap_spring_line_rules', 'trap_state_now', 'trap_step_ok', 'trap_words'];
    const functions = query(
      `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.proname in (${[...callable, ...inner].map((fn) => `'${fn}'`).join(', ')}) order by 1`,
    );
    expect(functions.map((f) => [f.fn, f.signed_in, f.signed_out])).toEqual([...callable, ...inner].sort().map((fn) => [fn, callable.includes(fn), false]));
  });
});

describe('a second screen hears of it', () => {
  it('ticks the campaign when a trap springs on nobody, when it is disarmed, and when that is undone', async () => {
    const t = await freshTable();
    const tick = async () => Number((must(await world.gm.db.from('campaign_ticks').select('tick').eq('campaign_id', t.campaignId).is('user_id', null)) as { tick: number }[])[0]?.tick ?? 0);
    const ticks = [await tick()];
    await ok(run(world.gm, springTrap, { ...at(t), people: [] }));
    ticks.push(await tick());
    const request = crypto.randomUUID();
    await ok(run(world.gm, disarmTrap, at(t), request));
    ticks.push(await tick());
    await ok(run(world.gm, undoChange, { campaignId: t.campaignId, eventId: (await linesOf(request))[0]!.id, authorUserId: world.gm.id }));
    ticks.push(await tick());
    expect(ticks.every((n, i) => i === 0 || n > ticks[i - 1]!), String(ticks)).toBe(true);
  });
});
