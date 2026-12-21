// SL1 (#909): the caller's ask (supabase/migrations/20261210230000_sl1_909_caller_ask.sql; docs/specs/scene-loop.md SC1
// and Testing seam 2; ruling sl-1). TEST project only; invented people and places ("Wenna Rook", "The Sunken Mill").
// What it checks, in plain words:
//   * only the caller's own player asks the GM to move on: another player is refused, the GM is refused, and a direct
//     insert into the table is refused too (not only the function);
//   * every player of the caller's group reads the ask, and a player in another group (a split party) does not;
//   * the ask's prompt holds only what the player's own ways list holds: anything else sent with it is not stored;
//   * another player can neither withdraw nor change the caller's ask; the caller can withdraw it;
//   * a new ask replaces the one waiting, a new caller's too: the group never has two waiting; Undo of the new ask
//     puts the old one back to waiting;
//   * a GM move closes every waiting ask of the group: Where now? answers it No, as a step of its own (the caller's log
//     gains the GM's answer, never a line of the move); Move on by the ask answers it Yes inside the move, whose one
//     Undo reopens it, and the caller's line of the move is the players' own.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../src/core/events.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestClockMove, startExpedition, toClock, type Clock } from '../../src/modules/expedition/play.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { moveOn } from '../../src/modules/expedition/placeMove.ts';
import { setPlace } from '../../src/modules/expedition/placePlay.ts';
import { moveOnPromptOf, type MoveOnPrompt } from '../../src/modules/requests/moveOnAsk.ts';
import { loadRequests, sendRequest, withdrawRequest, type Request } from '../../src/modules/requests/requests.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TURN = 600;
const MILL: MoveOnPrompt = { to: 'route-sunken-mill', place: '3. Unexplored', way: 'route-sunken-mill:boat', word: 'Rowing', time: '2 turns', by: 'boat' };
const FEN: MoveOnPrompt = { to: 'route-saltmere-fen', place: 'Saltmere Fen', way: 'route-saltmere-fen:foot', word: 'Wading', time: '1 turn', by: 'foot' };

/**
 * A fresh campaign: the GM, Player A with Wenna Rook (the caller) and Player B with Tam of the Reeds, an expedition
 * under way at the Reed Stair, and a second place, the Sunken Mill.
 */
async function freshTable() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Saltmere Road', created_by: world.gm.id }).select().single());
  const campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const made = must(await world.admin.from('actors').insert([pc('Wenna Rook', world.playerA), pc('Tam of the Reeds', world.playerB)]).select());
  const refOf = (name: string) => toCharacterRef(made.find((row) => row.name === name) as Parameters<typeof toCharacterRef>[0]);
  const wenna = refOf('Wenna Rook');
  const tam = refOf('Tam of the Reeds');
  must(await world.admin.from('campaigns').update({ settings: { caller: wenna.id } }).eq('id', campaignId).select());
  await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', place: 'The Reed Stair' }));
  const mill = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The Sunken Mill' }).select('id').single()).id as string;
  must(await world.admin.from('place_notes').insert({ id: mill, campaign_id: campaignId }).select());
  return { campaignId, wenna, tam, mill };
}
type Table = Awaited<ReturnType<typeof freshTable>>;

const ask = (t: Table, who: Person, character: Table['wenna'], prompt: MoveOnPrompt | Record<string, unknown> = MILL, callerId: string = t.wenna.id) =>
  as(who, sendRequest, { character, kind: 'moveOn' as const, text: String(prompt.place ?? 'Move on'), prompt, callerId });
const statusOf = async (id: string) => String(must(await world.admin.from('requests').select('status').eq('id', id).single()).status);
const waitingAsks = async (campaignId: string) =>
  must(await world.admin.from('requests').select('id').eq('campaign_id', campaignId).eq('kind', 'moveOn').eq('status', 'waiting').eq('undone', false)).map((r) => String(r.id));
const latestEvent = async (campaignId: string, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (person: Person, campaignId: string, eventId: string) => as(person, undoChange, { campaignId, eventId, authorUserId: person.id });
/** The log as this person's device reads it (the Simple view), one line per action, in plain words. */
async function logLines(person: Person, campaignId: string): Promise<string[]> {
  const log = await loadLog(asDb(person), campaignId);
  const names = { ...(await loadLogNames(asDb(person), campaignId, person.id)), eventTypes: new Map(log!.events.map((e) => [e.id, e.type])) };
  return groupEntries(log!.events).map((entry) => describeEntry(entry, names, registry));
}
const clockOf = async (campaignId: string): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('who may ask the GM to move on (sl-1)', () => {
  it("only the caller's own player asks: another player, the GM and a direct insert are refused", async () => {
    const t = await freshTable();
    const sent = await ok(ask(t, world.playerA, t.wenna));
    expect([sent.kind, sent.status, sent.requesterId, sent.actorId, sent.group]).toEqual(['moveOn', 'waiting', world.playerA.id, t.wenna.id, 1]);
    // Another player, for their own character (not the caller): the app refuses, and so does the database.
    expect((await ask(t, world.playerB, t.tam)).ok).toBe(false);
    const fromTam = await world.playerB.db.rpc('send_request', { campaign: t.campaignId, actor: t.tam.id, kind: 'moveOn', body: 'Saltmere Fen' });
    expect(fromTam.error?.code).toBe('42501');
    // The GM, for the caller.
    const fromGm = await world.gm.db.rpc('send_request', { campaign: t.campaignId, actor: t.wenna.id, kind: 'moveOn', body: 'Saltmere Fen' });
    expect(fromGm.error).not.toBeNull();
    // Straight into the table, round the function.
    const direct = await world.playerB.db.from('requests').insert({ campaign_id: t.campaignId, requester_id: world.playerB.id, actor_id: t.tam.id, kind: 'moveOn', direction: 'playerAsks', text: 'Saltmere Fen' }).select();
    expect(direct.error?.code).toBe('42501');
    // With no caller set, nobody asks.
    must(await world.admin.from('campaigns').update({ settings: {} }).eq('id', t.campaignId).select());
    const noCaller = await world.playerA.db.rpc('send_request', { campaign: t.campaignId, actor: t.wenna.id, kind: 'moveOn', body: '3. Unexplored' });
    expect(noCaller.error?.code).toBe('42501');
    expect(await waitingAsks(t.campaignId)).toEqual([sent.id]);
  });
});

describe("the caller's ask is in the caller's own group", () => {
  // Purpose: a caller inserting straight into the table can't file the ask in another group (where that group's
  // players would read it, and a second could wait): it lands in the caller's own group and replaces the one waiting.
  it('a direct insert naming another group lands in the caller’s own group', async () => {
    const t = await freshTable();
    const first = await ok(ask(t, world.playerA, t.wenna));
    const forged = must(
      await world.playerA.db
        .from('requests')
        .insert({ campaign_id: t.campaignId, requester_id: world.playerA.id, actor_id: t.wenna.id, kind: 'moveOn', direction: 'playerAsks', text: 'Saltmere Fen', group_number: 2 })
        .select('id, group_number')
        .single(),
    );
    expect(forged.group_number).toBe(1);
    expect(await statusOf(first.id)).toBe('withdrawn');
    expect(await waitingAsks(t.campaignId)).toEqual([forged.id]);
  });
});

describe("the group reads the caller's ask, and nothing hidden is in it", () => {
  it('every player of the group reads it; a player in another group does not', async () => {
    const t = await freshTable();
    const sent = await ok(ask(t, world.playerA, t.wenna));
    for (const person of [world.gm, world.playerA, world.playerB]) {
      expect((await loadRequests(asDb(person), t.campaignId))?.map((r) => r.id)).toEqual([sent.id]);
    }
    // Tam goes off on his own (a split party): the next ask is group 1's, and he doesn't read it.
    await ok(as(world.gm, chooseGroup, { character: t.tam, group: null }));
    const next = await ok(ask(t, world.playerA, t.wenna, FEN));
    expect(must(await world.playerB.db.from('requests').select('id').eq('id', next.id))).toEqual([]);
    expect(must(await world.playerA.db.from('requests').select('id').eq('id', next.id))).toEqual([{ id: next.id }]);
  });

  it("keeps only what the player's ways list holds: anything else sent with it is not stored", async () => {
    const t = await freshTable();
    const wider = { ...MILL, lock: 'the strongroom door', gmNote: 'A trap waits.', time: '2 turns', extra: { deep: 'nested' }, word: 7 };
    const sent = await ok(ask(t, world.playerA, t.wenna, wider));
    const read = (await loadRequests(asDb(world.playerB), t.campaignId))?.[0] as Request;
    expect(read.id).toBe(sent.id);
    expect(read.prompt).toEqual({ to: MILL.to, place: MILL.place, way: MILL.way, time: MILL.time, by: MILL.by });
    expect(JSON.stringify(read.prompt)).not.toMatch(/strongroom|trap|nested/);
    // The app's own builder sends exactly the six fields.
    expect(moveOnPromptOf({ ...MILL, ...{ lock: 'x' } })).toEqual(MILL);
  });
});

describe("withdrawing the caller's ask", () => {
  it('another player can neither withdraw nor change it; the caller can withdraw it', async () => {
    const t = await freshTable();
    const sent = await ok(ask(t, world.playerA, t.wenna));
    expect((await as(world.playerB, withdrawRequest, { request: sent })).ok).toBe(false);
    // The function reads the ask (the group reads it) but its update finds nothing Player B may change.
    const viaFunction = await world.playerB.db.rpc('withdraw_request', { request: sent.id });
    expect((viaFunction.data as { status?: string | null } | null)?.status ?? null).not.toBe('withdrawn');
    const viaTable = must(await world.playerB.db.from('requests').update({ status: 'withdrawn' }).eq('id', sent.id).select('id'));
    expect(viaTable).toEqual([]);
    must(await world.playerB.db.from('requests').update({ text: 'Somewhere else' }).eq('id', sent.id).select('id'));
    expect(await statusOf(sent.id)).toBe('waiting');
    expect(String(must(await world.admin.from('requests').select('text').eq('id', sent.id).single()).text)).toBe(MILL.place);
    const gone = await ok(as(world.playerA, withdrawRequest, { request: sent }));
    expect(gone.status).toBe('withdrawn');
    expect(await waitingAsks(t.campaignId)).toEqual([]);
  });
});

describe('one ask waits at a time', () => {
  it('a new ask replaces the one waiting, and Undo of the new ask puts the old one back', async () => {
    const t = await freshTable();
    const first = await ok(ask(t, world.playerA, t.wenna, MILL));
    const second = await ok(ask(t, world.playerA, t.wenna, FEN));
    expect(await statusOf(first.id)).toBe('withdrawn');
    expect(await waitingAsks(t.campaignId)).toEqual([second.id]);
    await ok(undo(world.playerA, t.campaignId, await latestEvent(t.campaignId, 'request.send')));
    expect(await waitingAsks(t.campaignId)).toEqual([first.id]);
  });

  it("a new caller's ask replaces the old caller's", async () => {
    const t = await freshTable();
    const fromWenna = await ok(ask(t, world.playerA, t.wenna, MILL));
    must(await world.admin.from('campaigns').update({ settings: { caller: t.tam.id } }).eq('id', t.campaignId).select());
    const fromTam = await ok(ask(t, world.playerB, t.tam, FEN, t.tam.id));
    expect(await statusOf(fromWenna.id)).toBe('withdrawn');
    expect(await waitingAsks(t.campaignId)).toEqual([fromTam.id]);
  });
});

describe("a GM move closes the group's waiting asks", () => {
  it("Where now? answers the waiting ask No (the database lets the GM answer it, not withdraw it), in a line of the GM's answer", async () => {
    const t = await freshTable();
    const sent = await ok(ask(t, world.playerA, t.wenna));
    const before = await logLines(world.playerA, t.campaignId);
    await ok(as(world.gm, setPlace, { campaignId: t.campaignId, group: 1, name: '', placeId: t.mill }));
    const closed = (await loadRequests(asDb(world.playerA), t.campaignId))?.find((r) => r.id === sent.id);
    expect([closed?.status, closed?.answer]).toEqual(['answered', { kind: 'yesNo', yes: false, turns: 0, note: '' }]);
    expect(await waitingAsks(t.campaignId)).toEqual([]);
    // The caller's log gains the GM's answer only: no line of the move itself, which a player's device never reads
    // (a part of the move's own request would read "put the party somewhere unnamed").
    const after = await logLines(world.playerA, t.campaignId);
    expect(after.length).toBe(before.length + 1);
    expect(after.join('\n')).not.toMatch(/somewhere unnamed/);
    // The move's Undo leaves the answer: the answer is its own step (its own Undo, the GM's).
    await ok(undo(world.gm, t.campaignId, await latestEvent(t.campaignId, 'place.set')));
    expect(await statusOf(sent.id)).toBe('answered');
  });

  it("Move on by the ask answers it Yes, and the move's one Undo puts it back to waiting", async () => {
    const t = await freshTable();
    const sent = await ok(ask(t, world.playerA, t.wenna));
    await ok(as(world.gm, moveOn, { campaignId: t.campaignId, placeId: t.mill, turns: 2, seconds: 2 * TURN, clock: await clockOf(t.campaignId), way: { by: 'boat', name: 'Rowing' }, ask: sent.id }));
    const answered = (await loadRequests(asDb(world.playerB), t.campaignId))?.find((r) => r.id === sent.id);
    expect([answered?.status, answered?.answer]).toEqual(['answered', { kind: 'yesNo', yes: true, turns: 0, note: '' }]);
    // The caller's line of the move is the players' own ("The party moved on: 2 turns."), as the other player's.
    const callerLines = await logLines(world.playerA, t.campaignId);
    expect(callerLines[0]).toBe((await logLines(world.playerB, t.campaignId))[0]);
    expect(callerLines[0]).toMatch(/^The party moved on/);
    const eventId = await latestClockMove(asDb(world.gm), t.campaignId, world.gm.id);
    await ok(undo(world.gm, t.campaignId, eventId!));
    expect(await statusOf(sent.id)).toBe('waiting');
  });
});
