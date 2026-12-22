// M6 of the Scene build (#1662; migration 20261223185000_m6_1662_group_rest.sql): one rest answer for the whole group.
// The rules people meet through the app are the shared scenarios' (src/testing/scenarios/groupRest.scenario.ts, run on
// this database by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project;
// invented names.
//   Purpose:
//   1. The database itself refuses a co-player, an outsider and a signed-out person, whatever a device sends, and reads
//      the answer strictly; the inner functions are not a signed-in person's to call, but for the Undo's own.
//   2. Everyone in play in the group is answered for: the players' characters, a hireling and the GM's own; a dead, a
//      waiting and another group's character are not.
//   3. The GM's Next turn takes the caller's answer as it takes today's: Push on puts the pack's condition on everyone,
//      Rest ends it, each logged as rest.applied; the Undo of the turn gives the answers back.
//   4. A send repeated (a retry) writes one answer, and its Undo from the log is the caller's own: whole, once, and not
//      after somebody has answered again since.
//   5. An answer left from an earlier expedition is never applied (#1517), at the same moment of the clock: a Rest left
//      over rests nobody, and the same answer given again counts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { advanceTime, endExpedition, startExpedition, toClock, type Started } from '../../src/modules/expedition/play.ts';
import { answerGroupRest, answerRest, restArg } from '../../src/modules/expedition/restFlow.ts';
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
const WEARY = { name: 'Weary', conditionId: 'weary', icon: null, stacks: true, levels: null, note: 'Slow and sore.' };

interface Table {
  campaignId: string;
  /** Player A's, the caller. */
  reed: CharacterRef;
  /** Player B's. */
  moss: CharacterRef;
  /** Player A's hireling, and the GM's own. */
  porter: CharacterRef;
  guide: CharacterRef;
  expedition: Started;
}

/** A fresh campaign under way: the GM, both players, a character each, a hireling and one of the GM's, all in group 1. */
async function freshTable(): Promise<Table> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Fen Lantern Road', created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: 1 }).select());
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  const one = (name: string, kind: string, owner: Person | null) => ({
    campaign_id: campaignId, kind, name, owner_type: owner ? 'user' : 'gm', owner_user_id: owner?.id ?? null, approval: 'approved', status: 'active', level: 1,
  });
  const rows = must(
    await world.admin
      .from('actors')
      .insert([one('Reed the Ferrywarden', 'pc', world.playerA), one('Moss of the Bog Lights', 'pc', world.playerB), one('The Porter', 'hireling', world.playerA), one('The Fen Guide', 'pc', null)])
      .select(),
  );
  const ref = (name: string) => toCharacterRef(rows.find((r) => r.name === name) as Parameters<typeof toCharacterRef>[0]);
  const reed = ref('Reed the Ferrywarden');
  must(await world.admin.from('campaigns').update({ settings: { caller: reed.id } }).eq('id', campaignId).select('id'));
  const expedition = await ok(run(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
  return { campaignId, reed, moss: ref('Moss of the Bog Lights'), porter: ref('The Porter'), guide: ref('The Fen Guide'), expedition };
}

const everyone = (t: Table) => [t.reed, t.moss, t.porter, t.guide];
const restsOf = async (t: Table) => {
  const rows = must(await world.admin.from('character_rests').select('*').eq('campaign_id', t.campaignId)) as Row[];
  return everyone(t).map((c) => rows.find((r) => r.actor_id === c.id)!);
};
/** Each one's answer now: Reed, Moss, the porter, the guide. */
const answersOf = async (t: Table) => (await restsOf(t)).map((r) => (r.chosen_at !== null ? 'rest' : r.pushing_at !== null ? 'push' : null));
const allOf = (answer: 'rest' | 'push' | null) => [answer, answer, answer, answer];
/** Asks the database's own function, past the app. */
const ask = (person: Person, t: Table, answer: unknown = 'rest', group: unknown = 1) =>
  person.db.rpc('answer_group_rest', { campaign: t.campaignId, group_no: group as number, answer: answer as string });
const answerAll = (t: Table, answer: 'rest' | 'push', requestId?: string) =>
  ok(run(world.playerA, answerGroupRest, { target: { campaignId: t.campaignId, group: 1, caller: t.reed }, answer }, requestId));
/** The GM's Next turn with the rest of everyone in play, as the app sends it. */
const nextTurn = async (t: Table, requestId?: string) => {
  const clock = toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', t.campaignId).single()));
  return ok(run(world.gm, advanceTime, { campaignId: t.campaignId, clock, seconds: TURN, rest: restArg({ actors: everyone(t).map((c) => c.id), condition: WEARY }) as never }, requestId));
};
/** How many Weary each has now: Reed, Moss, the porter, the guide. */
const wearyOn = async (t: Table) => {
  const rows = must(await world.admin.from('character_statuses').select('actor_id, stacks').eq('campaign_id', t.campaignId).eq('condition_id', 'weary').eq('undone', false).is('ended_at', null)) as Row[];
  return everyone(t).map((c) => Number(rows.find((r) => r.actor_id === c.id)?.stacks ?? 0));
};
const linesOf = async (requestId: string) => must(await world.admin.from('events').select('id, type, level, target_table').eq('request_id', requestId).order('seq')) as Row[];
const undoAs = async (person: Person, t: Table, requestId: string, author: Person) => {
  const [line] = await linesOf(requestId);
  return run(person, undoChange, { campaignId: t.campaignId, eventId: String(line?.id), authorUserId: author.id });
};

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen afflictions' }).select('id').single()).id as string;
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary', stacks: true } }).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('who answers, asked of the database itself', () => {
  it('refuses a co-player, an outsider and another group, and takes only Rest or Push on', async () => {
    const t = await freshTable();
    for (const person of [world.playerB, world.outsider]) expect((await ask(person, t)).error?.code).toBe('42501');
    expect((await ask(world.playerA, t, 'rest', 2)).error?.code).toBe('42501');
    expect((await ask(world.playerA, t, 'rest', null)).error?.code).toBe('42501');
    for (const odd of ['wait', 'REST', '', null]) expect((await ask(world.playerA, t, odd)).error?.message).toBe('Rest, or push on?');
    expect(await answersOf(t)).toEqual(allOf(null));
    expect((await ask(world.playerA, t)).data).toHaveLength(4);
    expect(await answersOf(t)).toEqual(allOf('rest'));
  });

  it('keeps its functions from a signed-out person, and the clearing from everyone signed in', () => {
    const functions = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'private') and p.proname in ('answer_group_rest', 'clear_rest_answers', 'undo_group_rest') order by 1`,
      ),
    ) as { fn: string; signed_in: boolean; signed_out: boolean }[];
    expect(functions).toEqual([
      { fn: 'answer_group_rest', signed_in: true, signed_out: false },
      { fn: 'clear_rest_answers', signed_in: false, signed_out: false },
      { fn: 'undo_group_rest', signed_in: true, signed_out: false },
    ]);
  });

  it('leaves out who is not in play in the group: the dead, one waiting for approval, and another group', async () => {
    const t = await freshTable();
    must(await world.admin.from('actors').update({ status: 'dead' }).eq('id', t.porter.id).select('id'));
    must(await world.admin.from('actors').update({ approval: 'pending' }).eq('id', t.guide.id).select('id'));
    await answerAll(t, 'rest');
    expect(await answersOf(t)).toEqual(['rest', 'rest', null, null]);
    must(await world.admin.from('party_group_members').upsert({ actor_id: t.moss.id, campaign_id: t.campaignId, group_number: 2 }, { onConflict: 'actor_id' }).select());
    await answerAll(t, 'push');
    expect(await answersOf(t)).toEqual(['push', 'rest', null, null]);
  });
});

describe('Next turn takes the answer as it does today', () => {
  it('Push on puts the condition on everyone and Rest ends it, each logged; the Undo of the turn gives the answers back', async () => {
    const t = await freshTable();
    await answerAll(t, 'push');
    await nextTurn(t);
    expect(await wearyOn(t)).toEqual([1, 1, 1, 1]);
    expect(await answersOf(t)).toEqual(allOf(null));

    await answerAll(t, 'rest');
    const turn = crypto.randomUUID();
    await nextTurn(t, turn);
    expect(await wearyOn(t)).toEqual([0, 0, 0, 0]);
    expect((await restsOf(t)).map((r) => [r.rested_at, r.pushed_on_at])).toEqual([[TURN, null], [TURN, null], [TURN, null], [TURN, null]]);
    expect((await linesOf(turn)).filter((e) => e.type === 'rest.applied' && e.target_table === 'character_rests')).toHaveLength(4);

    expect(await undoAs(world.gm, t, turn, world.gm)).toMatchObject({ ok: true });
    expect(await answersOf(t)).toEqual(allOf('rest'));
    expect(await wearyOn(t)).toEqual([1, 1, 1, 1]);
  });
});

describe('one answer, one Undo', () => {
  it("a send repeated answers the same rows and writes one answer; the caller's Undo from the log puts all four back, once", async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    const first = await answerAll(t, 'rest', requestId);
    const again = await answerAll(t, 'rest', requestId);
    expect(again.map((r) => r.id).sort()).toEqual(first.map((r) => r.id).sort());
    const lines = await linesOf(requestId);
    expect(lines.map((e) => [e.type, e.level, e.target_table])).toEqual(Array(4).fill(['rest.answerGroup', 'verbose', 'character_rests']));

    // Past the app's own check: a co-player asks the database for the Undo.
    const theirs = await world.playerB.db.rpc('undo_request', { event_id: String(lines[0]!.id) });
    expect(theirs.error?.code).toBe('42501');
    expect(await answersOf(t)).toEqual(allOf('rest'));
    expect(await undoAs(world.playerA, t, requestId, world.playerA)).toMatchObject({ ok: true });
    expect(await answersOf(t)).toEqual(allOf(null));
    expect(await undoAs(world.playerA, t, requestId, world.playerA)).toMatchObject({ ok: false });
  });

  it('is refused whole when a player has changed their own answer since', async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    await answerAll(t, 'rest', requestId);
    await ok(run(world.playerB, answerRest, { target: { campaignId: t.campaignId, characters: [t.moss] }, answer: 'push' }));
    expect(await undoAs(world.playerA, t, requestId, world.playerA)).toMatchObject({ ok: false });
    expect(await answersOf(t)).toEqual(['rest', 'push', 'rest', 'rest']);
  });
});

describe('an earlier expedition (#1517)', () => {
  it("never applies its answers, at the same moment of the clock, and the same answer given again counts", async () => {
    const t = await freshTable();
    await answerAll(t, 'rest');
    await ok(run(world.gm, endExpedition, { campaignId: t.campaignId, expedition: t.expedition }));
    const second = await ok(run(world.gm, startExpedition, { campaignId: t.campaignId, mode: 'dungeon' }));
    // Nobody has answered on this one, so Next turn takes everyone as pushing on: the Rest left over rests nobody.
    await nextTurn(t);
    expect((await restsOf(t)).map((r) => r.rested_at)).toEqual([null, null, null, null]);
    expect(await wearyOn(t)).toEqual([1, 1, 1, 1]);

    await answerAll(t, 'rest');
    await ok(run(world.gm, endExpedition, { campaignId: t.campaignId, expedition: second }));
    await ok(run(world.gm, startExpedition, { campaignId: t.campaignId, mode: 'dungeon' }));
    expect(await answerAll(t, 'rest')).toHaveLength(4);
    await nextTurn(t);
    expect((await restsOf(t)).map((r) => r.rested_at)).toEqual([TURN, TURN, TURN, TURN]);
    expect(await wearyOn(t)).toEqual([0, 0, 0, 0]);
  });
});
