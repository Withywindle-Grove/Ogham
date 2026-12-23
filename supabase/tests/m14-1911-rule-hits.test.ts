// M14 of the Scene build (#1911; migration 20261223233000_m14_1911_rule_hits.sql): who a place's rule caught. The rules
// people meet through the app, the leak first, are the shared scenarios' (src/testing/scenarios/ruleHits.scenario.ts, run
// on this database by scenarios.test.ts). Here: what only the real database can answer. A local stack; invented names.
//   Purpose:
//   1. One Undo puts everything back by the log's door (the record's line, and each line of what happened to people), the
//      toast's, and the GM's other device; asked of the database itself, a player and another campaign's GM are refused it.
//   2. Two devices at once: two hits are both taken, one after the other; one request sent twice is one hit.
//   3. The record is written through the function alone: every direct write is refused, the GM's too; another campaign's GM
//      is refused the call, and reads nothing.
//   4. The inner step refuses a player's call by itself, a key it doesn't know, and one status twice; and it gives the
//      request's name back for the caller's own lines. A status may last until a rest, but not beside a timer (#1954;
//      migration 20261226010112_m14_1954_until_rest.sql).
//   5. The functions are nobody's to call signed out, and the two triggers' nobody's at all.
//   6. A hit and its Undo each tick the campaign.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { hitByRule, type HitByRule, type RuleHit } from '../../src/modules/expedition/ruleHits.ts';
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

const LEDGE = { id: 'slick-ledge', name: 'The slick ledge', text: 'Save or slip.', gmOnly: true };
const CELLAR = { id: 'bell-cellar', name: 'The Bell Cellar', type: 'location', rules: [LEDGE] };
const SINGED = { id: 'singed', name: 'Singed', stacks: true };

interface Table {
  campaignId: string;
  placeId: string;
  /** Player A's, with bonus hit points until a rest. */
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
  const actor = async (name: string, owner: Person, more: Row = {}) =>
    must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1, hp_current: 30, hp_max: 30, ...more } as never).select('id').single()).id as string;
  const reed = await actor('Reed the Ferrywarden', world.playerA, { bonus_hp: 2, bonus_hp_source: { name: 'Marsh song' }, bonus_hp_until_rest: true });
  const moss = await actor('Moss of the Bog Lights', world.playerB);
  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: CELLAR.name, pack_id: packId, pack_entry_id: CELLAR.id }).select('id').single()).id as string;
  return { campaignId, placeId, reed, moss };
}

const input = (t: Table, more: Partial<HitByRule> = {}): HitByRule => ({
  campaignId: t.campaignId, group: 1, placeId: t.placeId, entryId: CELLAR.id, ruleId: LEDGE.id,
  people: [{ characterId: t.reed, damage: 5 }, { characterId: t.moss, damage: 1 }], condition: { id: SINGED.id }, ...more,
});
const sent = (t: Table, people: unknown = [{ actor: t.reed, damage: 1 }]) => ({ campaign: t.campaignId, party_group: 1, place: t.placeId, entry_id: CELLAR.id, rule_id: LEDGE.id, people: people as never });

/** What a hit may change, as it is kept. */
async function kept(t: Table) {
  const of = async (table: 'actors' | 'character_statuses' | 'rule_hits', columns: string) =>
    must(await (world.admin as unknown as Db).from(table).select(columns).eq('campaign_id', t.campaignId).order('id')) as unknown as Row[];
  return {
    actors: await of('actors', 'id, hp_current, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at'),
    statuses: (await of('character_statuses', 'id, actor_id, name, stacks, ended_at, undone')).filter((s) => !s.undone),
    records: (await of('rule_hits', 'id, undone')).filter((h) => !h.undone),
  };
}
const hpOf = async (t: Table, id: string) => (await kept(t)).actors.find((a) => a.id === id)!.hp_current;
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

describe('one Undo for all of it', () => {
  it("puts everything back by every line of the request, the toast's door and the GM's other device, and is nobody else's", async () => {
    const t = await freshTable();
    const second = await secondDevice(world.gm);
    // Each has the condition once already, so a hit adds a stack.
    await ok(run(world.gm, hitByRule, input(t, { people: [{ characterId: t.reed, damage: 0 }, { characterId: t.moss, damage: 0 }] })));
    const before = await kept(t);
    const lineOf = async (request: string, type: string, table: string) => String((await linesOf(request)).find((l) => l.type === type && l.target_table === table)?.id);
    const doors: [string, Person, (request: string, done: RuleHit) => Promise<string>][] = [
      ["the record's line", world.gm, (request) => lineOf(request, 'rule.hit', 'rule_hits')],
      ["a character's line", world.gm, (request) => lineOf(request, 'character.harmed', 'actors')],
      ["a condition's line", world.gm, (request) => lineOf(request, 'character.harmed', 'character_statuses')],
      ["the toast's", world.gm, async (_request, done) => String(await latestChange(asDb(world.gm), t.campaignId, 'rule.hit', world.gm.id, { table: 'rule_hits', id: done.id }))],
      ["the GM's other device's", second, (request) => lineOf(request, 'rule.hit', 'rule_hits')],
    ];
    for (const [door, person, line] of doors) {
      const request = crypto.randomUUID();
      const done = await ok(run(world.gm, hitByRule, input(t), request));
      const after = await kept(t);
      expect(after.actors.find((a) => a.id === t.reed), door).toMatchObject({ hp_current: 27, bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false });
      expect(after.actors.find((a) => a.id === t.moss), door).toMatchObject({ hp_current: 29 });
      expect(after.statuses.map((s) => s.stacks), door).toEqual([2, 2]);
      const lines = await linesOf(request);
      expect([...new Set(lines.map((l) => `${l.type} ${l.target_table}`))].sort(), door).toEqual(['character.harmed actors', 'character.harmed character_statuses', 'rule.hit rule_hits']);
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
  it('takes both hits, one after the other, and one request sent twice once', async () => {
    const t = await freshTable();
    const second = await secondDevice(world.gm);
    const both = await Promise.all([world.gm, second, world.gm, second].map((device) => ok(run(device, hitByRule, input(t, { people: [{ characterId: t.moss, damage: 2 }] })))));
    expect(new Set(both.map((h) => h.id)).size).toBe(4);
    expect(await hpOf(t, t.moss)).toBe(22);
    expect((await kept(t)).statuses.map((s) => s.stacks)).toEqual([4]);
    const request = crypto.randomUUID();
    const twice = await Promise.all([world.gm, second].map((device) => ok(run(device, hitByRule, input(t, { people: [{ characterId: t.moss, damage: 2 }] }), request))));
    expect(twice[0]).toEqual(twice[1]);
    expect([await hpOf(t, t.moss), (await kept(t)).statuses.map((s) => s.stacks), (await kept(t)).records.length]).toEqual([20, [5], 5]);
  });
});

describe('whose it is, asked of the database itself', () => {
  it("refuses another campaign's GM the call, their own campaign's too with this place, and shows them nothing", async () => {
    const t = await freshTable();
    await ok(run(world.gm, hitByRule, input(t)));
    const theirs = must(await world.admin.from('campaigns').insert({ name: 'The Far Weir', created_by: world.outsider.id }).select('id').single()).id as string;
    must(await world.admin.from('members').insert({ campaign_id: theirs, user_id: world.outsider.id, base_role: 'gm' }).select());
    const own = must(await world.admin.from('actors').insert({ campaign_id: theirs, kind: 'pc', name: 'The Weir Guide', owner_type: 'gm', approval: 'approved', status: 'active', hp_current: 5, hp_max: 5 }).select('id').single()).id as string;
    const before = await kept(t);
    const db = world.outsider.db;
    expect((await db.rpc('hit_by_rule', sent(t))).error?.code).toBe('42501');
    expect((await db.rpc('hit_by_rule', { ...sent(t), campaign: theirs })).error?.message).toBe("Somebody there isn't in play in this campaign. Look at the Scene and try again.");
    expect((await db.rpc('hit_by_rule', { ...sent(t, [{ actor: own, damage: 1 }]), campaign: theirs })).error?.message).toBe("That place isn't there any more.");
    expect((must(await world.admin.from('actors').select('hp_current').eq('id', own).single()) as Row).hp_current).toBe(5);
    expect((await db.from('rule_hits').select('id')).data).toEqual([]);
    expect(await kept(t)).toEqual(before);
  });

  it("refuses every direct write of the record, the GM's too", async () => {
    const t = await freshTable();
    const done = await ok(run(world.gm, hitByRule, input(t)));
    const before = await kept(t);
    for (const person of [world.gm, world.playerA]) {
      const hits = () => (person.db as unknown as Db).from('rule_hits');
      const row = { campaign_id: t.campaignId, group_number: 1, place_id: t.placeId, pack_id: packId, entry_id: 'x', rule_id: 'x', rule_name: 'x', place_name: 'x', hits: [{}] };
      expect((await hits().insert(row as never).select('id')).error?.code).toBe('42501');
      expect((await hits().delete().eq('id', done.id).select('id')).error?.code).toBe('42501');
      // The GM's reaches the row and is refused; a player's reaches none.
      for (const change of [{ undone: true }, { rule_name: 'Another' }]) {
        const { data, error } = await hits().update(change as never).eq('id', done.id).select('id');
        expect(error?.code ?? data).toEqual(person === world.gm ? 'P0001' : []);
      }
    }
    expect(await kept(t)).toEqual(before);
  });
});

describe('the inner step, for the two commands that call it', () => {
  /** Calls the inner step as a person signed in, and always ends in an error, which takes everything back: its own, or "done" with what `then` selects. */
  const harm = (person: Person, t: Table, people: unknown, then = 'null'): string => {
    const sql = `do $$ declare answer text; begin
        perform set_config('request.jwt.claims', '${JSON.stringify({ sub: person.id, role: 'authenticated' })}', true);
        perform set_config('grimoire.event_type', 'trap.sprung', true);
        set local role authenticated;
        perform private.harm_people('${t.campaignId}', '${JSON.stringify(people)}'::jsonb);
        select ${then} into answer;
        raise exception 'done: %', answer;
      end $$`;
    try {
      return runSql(sqlTarget(), sql);
    } catch (error) {
      return String(error);
    }
  };

  it("refuses a player, a key it doesn't know and one status twice, and gives the request's name back", async () => {
    const t = await freshTable();
    const before = await kept(t);
    const cut = [{ actor: t.moss, damage: 1, statuses: [{ name: 'Limping' }] }];
    expect(harm(world.playerB, t, cut)).toContain("You don't have permission to do that.");
    expect(harm(world.gm, t, [{ ...cut[0], trap: 'swinging-bell' }])).toContain("That harm can't be read.");
    expect(harm(world.gm, t, [{ actor: t.moss, damage: 1, statuses: [{ name: 'Limping', source: 'rest' }] }])).toContain("That harm can't be read.");
    expect(harm(world.gm, t, [{ actor: t.moss, damage: 1, statuses: [{ name: 'Limping' }, { name: 'limping' }] }])).toContain('One condition is there twice for the same person. Put it on once.');
    expect(harm(world.gm, t, cut, `current_setting('grimoire.event_type') || ' ' || (select a.hp_current from public.actors a where a.id = '${t.moss}')`)).toContain('done: trap.sprung 29');
    expect(await kept(t)).toEqual(before);
  });

  it("puts a status on until a rest, and refuses one that has a timer as well, or an until rest that isn't true or false", async () => {
    const t = await freshTable();
    const before = await kept(t);
    const lasting = (more: Row) => harm(world.gm, t, [{ actor: t.moss, damage: 0, statuses: [{ name: 'Limping', ...more }] }], `(select concat_ws(' ', s.until_rest, s.total_seconds) from public.character_statuses s where s.actor_id = '${t.moss}')`);
    expect(lasting({ untilRest: true })).toContain('done: t');
    expect(lasting({})).toContain('done: f');
    expect(lasting({ untilRest: false, seconds: 600, unit: 'turn' })).toContain('done: f 600');
    for (const more of [{ untilRest: true, seconds: 600, unit: 'turn' }, { untilRest: 'yes' }]) expect(lasting(more)).toContain("That harm can't be read.");
    expect(await kept(t)).toEqual(before);
  });

  it('keeps every function from a signed-out person, and the triggers from everyone', () => {
    const inner = ['condition_to_put_on', 'harm_part_ok', 'harm_people', 'hit_by_rule', 'keep_rule_hit'];
    const functions = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'private') and p.proname in (${[...inner, 'rule_hit_rules'].map((fn) => `'${fn}'`).join(', ')}) order by 1`,
      ),
    ) as { fn: string; signed_in: boolean; signed_out: boolean }[];
    expect(functions.map((f) => [f.fn, f.signed_in, f.signed_out])).toEqual([...inner, 'rule_hit_rules'].sort().map((fn) => [fn, inner.includes(fn), false]));
  });
});

describe('a second screen hears of it', () => {
  it('ticks the campaign when somebody is caught, with nothing taken too, and when it is undone', async () => {
    const t = await freshTable();
    const tick = async () => Number((must(await world.gm.db.from('campaign_ticks').select('tick').eq('campaign_id', t.campaignId).is('user_id', null)) as { tick: number }[])[0]?.tick ?? 0);
    const start = await tick();
    const request = crypto.randomUUID();
    await ok(run(world.gm, hitByRule, input(t, { people: [{ characterId: t.moss, damage: 0 }], condition: null }), request));
    const lines = await linesOf(request);
    expect(lines.map((l) => l.type)).toEqual(['rule.hit']);
    const caught = await tick();
    expect(caught).toBeGreaterThan(start);
    await ok(run(world.gm, undoChange, { campaignId: t.campaignId, eventId: lines[0]!.id, authorUserId: world.gm.id }));
    expect(await tick()).toBeGreaterThan(caught);
  });
});
