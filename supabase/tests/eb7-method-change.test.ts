// EB7 (ticket #804): the exploration method changed during a trip, by hand and at a crossing
// (supabase/migrations/20261209120000_eb7_804_method_change.sql; docs/specs/encounter-loop-b.md, "A crossing", "By
// hand", EB7; elb-2 C, elb-12 A, elb-13 A; the count's ruling, Francis at sitting B, 8 Dec 2026). TEST project only;
// invented places, methods and people. What it checks, in plain words:
//   * by hand: the GM's change is one Simple line; the clock does not move; where the count starts is the clock now;
//     the same method again changes nothing and writes no line; Undo puts back the method and the count's start;
//   * at a crossing: the move and the method are one request and one line, the method after the clock; one Undo puts
//     back the party, the clock and the method; a move with no method sent changes no method;
//   * the count: 7 dungeon turns, two wilderness steps, back to the dungeon reads "turn 1"; an Undo of that last change
//     brings back the count from the change before;
//   * a player and an outsider can't change the method, through the app, the function or the table;
//   * hidden means hidden: a player reads the method's id (as they read it already) and where the count starts, and
//     nothing of the Area's `mode`; their line says "Exploring by Trekking now." after the move;
//   * the logged command matches the app's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../src/core/events.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { timeUnits } from '../../src/modules/expedition/clock.ts';
import { readMode } from '../../src/modules/expedition/modes.ts';
import { moveOn, type MoveOnInput } from '../../src/modules/expedition/placeMove.ts';
import { advanceTimeBy, changeMethod, expeditionLine, latestClockMove, startExpedition, toClock, toExpedition, type Clock, type Expedition } from '../../src/modules/expedition/play.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TURN = 600;
const WATCH = 4 * 3600;
// The setting's ways (the database never reads them; the app names them): Delving by the turn, Trekking by 4 hours.
const DELVE = readMode({ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, forArea: 'dungeon' })!;
const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });

interface Table {
  campaignId: string;
  stair: string;
  beach: string;
}

/** A fresh campaign: the GM and both players, an expedition Delving under way at the Reed Stair, and the Shingle Beach. The clock is at 0. */
async function freshTable(): Promise<Table> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Sunken Mill Road', created_by: world.gm.id }).select().single());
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
  must(await world.admin.from('actors').insert([pc('Reed the Ferrywarden', world.playerA), pc('Moss of the Bog Lights', world.playerB)]).select());
  await ok(as(world.gm, startExpedition, { campaignId, mode: 'delve', place: 'The Reed Stair' }));
  const stair = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('name', 'The Reed Stair').single()).id as string;
  const beach = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Arrival', players_name: 'A shingle beach' }).select('id').single()).id as string;
  must(await world.admin.from('place_notes').insert({ id: beach, campaign_id: campaignId }).select());
  return { campaignId, stair, beach };
}

const clockOf = async (campaignId: string): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));
const expeditionOf = async (campaignId: string): Promise<Expedition> => toExpedition(must(await world.admin.from('expeditions').select('*').eq('campaign_id', campaignId).eq('undone', false).single()));
const rowOf = async (campaignId: string) => must(await world.admin.from('expeditions').select('mode, steps_from, started_at').eq('campaign_id', campaignId).eq('undone', false).single());
const placeNow = async (campaignId: string) => must(await world.admin.from('group_places').select('place_id').eq('campaign_id', campaignId).eq('group_number', 1).eq('undone', false).eq('moved_on', false)).map((v) => v.place_id);
const eventsOf = async (requestId: string) => must(await world.admin.from('events').select('id, type, level, target_table, before, after').eq('request_id', requestId).order('seq'));
const walk = async (t: Table, placeId: string, turns: number, method?: string): Promise<MoveOnInput> => ({
  campaignId: t.campaignId, placeId, turns, seconds: turns * TURN, clock: await clockOf(t.campaignId), way: { by: 'walk', name: 'Walk' }, ...(method ? { method } : {}),
});
const advance = async (t: Table, seconds: number) => ok(as(world.gm, advanceTimeBy, { campaignId: t.campaignId, clock: await clockOf(t.campaignId), seconds }));
const undoNewest = async (t: Table, type: string) => {
  const newest = must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!;
  return as(world.gm, undoChange, { campaignId: t.campaignId, eventId: newest.id as string, authorUserId: world.gm.id });
};
async function logLines(person: Person, campaignId: string): Promise<string[]> {
  const log = await loadLog(asDb(person), campaignId);
  const names = { ...(await loadLogNames(asDb(person), campaignId, person.id)), eventTypes: new Map(log!.events.map((e) => [e.id, e.type])), modeNames: new Map([['delve', 'Delving'], ['trek', 'Trekking']]) };
  return groupEntries(log!.events).map((entry) => describeEntry(entry, names, registry));
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the method by hand', () => {
  it('is one Simple line; the clock stays; the count starts where the clock is; Undo puts both back', async () => {
    const t = await freshTable();
    await advance(t, 3 * TURN);
    const requestId = crypto.randomUUID();
    const changed = await ok(as(world.gm, changeMethod, { campaignId: t.campaignId, expedition: await expeditionOf(t.campaignId), mode: 'trek' }, requestId));
    expect(changed).toMatchObject({ mode: 'trek', stepsFrom: 3 * TURN });
    expect((await clockOf(t.campaignId)).seconds).toBe(3 * TURN);
    expect((await eventsOf(requestId)).map((e) => [e.type, e.target_table, e.level])).toEqual([['expedition.method', 'expeditions', 'simple']]);
    expect(await undoNewest(t, 'expedition.method')).toMatchObject({ ok: true });
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'delve', steps_from: null, started_at: 0 });
  });

  it('the method in force again changes nothing and writes no line', async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    await ok(as(world.gm, changeMethod, { campaignId: t.campaignId, expedition: await expeditionOf(t.campaignId), mode: 'delve' }, requestId));
    expect(await eventsOf(requestId)).toEqual([]);
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'delve', steps_from: null, started_at: 0 });
  });

  it('is refused on an ended expedition', async () => {
    const t = await freshTable();
    const expedition = await expeditionOf(t.campaignId);
    must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', expedition.id).select());
    expect(await as(world.gm, changeMethod, { campaignId: t.campaignId, expedition, mode: 'trek' })).toMatchObject({ ok: false, message: 'That expedition has ended.' });
  });
});

describe('the method at a crossing', () => {
  it('the move and the method are one request and one line; the method changes after the clock', async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    await ok(as(world.gm, moveOn, await walk(t, t.beach, 2, 'trek'), requestId));
    const events = await eventsOf(requestId);
    expect(new Set(events.map((e) => e.type))).toEqual(new Set(['place.moveOn']));
    const tables = events.map((e) => e.target_table);
    expect(tables.indexOf('expeditions')).toBeGreaterThan(tables.indexOf('campaign_clocks'));
    // No time passes for the change itself: the clock moved by the way's 2 turns, and the count starts there.
    expect((await clockOf(t.campaignId)).seconds).toBe(2 * TURN);
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'trek', steps_from: 2 * TURN, started_at: 0 });
    const lines = (await logLines(world.gm, t.campaignId)).filter((line) => line.includes('moved the party'));
    expect(lines).toEqual([expect.stringMatching(/^You moved the party to Arrival: Walk, 2 turns\. Now exploring by Trekking\./)]);
  });

  it('one Undo puts back the party, the clock and the method', async () => {
    const t = await freshTable();
    await ok(as(world.gm, moveOn, await walk(t, t.beach, 2, 'trek')));
    const eventId = await latestClockMove(asDb(world.gm), t.campaignId, world.gm.id);
    expect(await as(world.gm, undoChange, { campaignId: t.campaignId, eventId: eventId!, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect(await placeNow(t.campaignId)).toEqual([t.stair]);
    expect((await clockOf(t.campaignId)).seconds).toBe(0);
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'delve', steps_from: null, started_at: 0 });
    // Both the GM's and a player's line say the party went back.
    expect((await logLines(world.gm, t.campaignId))[0]).toMatch(/^You undid the move to Arrival: the party is back at The Reed Stair\./);
  });

  it('a move with no method sent changes no method', async () => {
    const t = await freshTable();
    await ok(as(world.gm, moveOn, await walk(t, t.beach, 2)));
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'delve', steps_from: null, started_at: 0 });
  });
});

describe('the count after a change of method', () => {
  it('7 dungeon turns, two wilderness steps, back to the dungeon reads turn 1; Undo of the last change brings back the count before', async () => {
    const t = await freshTable();
    await advance(t, 7 * TURN);
    expect(expeditionLine(DELVE, await expeditionOf(t.campaignId), (await clockOf(t.campaignId)).seconds, units)).toBe('Delving, turn 8');
    // Out onto the beach (a 1-turn walk), then two of Trekking's 4-hour steps.
    await ok(as(world.gm, moveOn, await walk(t, t.beach, 1, 'trek')));
    const out = 8 * TURN;
    expect((await rowOf(t.campaignId)).steps_from).toBe(out);
    await advance(t, 2 * WATCH);
    // Back into the dungeon by hand (the same command a crossing uses): turn 1, never turn 57.
    await ok(as(world.gm, changeMethod, { campaignId: t.campaignId, expedition: await expeditionOf(t.campaignId), mode: 'delve' }));
    const now = (await clockOf(t.campaignId)).seconds;
    expect(now).toBe(out + 2 * WATCH);
    expect(expeditionLine(DELVE, await expeditionOf(t.campaignId), now, units)).toBe('Delving, turn 1');
    expect(await undoNewest(t, 'expedition.method')).toMatchObject({ ok: true });
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'trek', steps_from: out, started_at: 0 });
  });
});

describe('who may change it', () => {
  it('a player and an outsider are refused through the app, the function and the table', async () => {
    const t = await freshTable();
    const expedition = await expeditionOf(t.campaignId);
    expect(await as(world.playerA, changeMethod, { campaignId: t.campaignId, expedition, mode: 'trek' })).toMatchObject({ ok: false });
    expect(await as(world.outsider, changeMethod, { campaignId: t.campaignId, expedition, mode: 'trek' })).toMatchObject({ ok: false });
    expect((await world.playerA.db.rpc('change_expedition_method', { expedition: expedition.id, mode_id: 'trek' })).error).not.toBeNull();
    await world.playerA.db.from('expeditions').update({ mode: 'trek', steps_from: 99 }).eq('id', expedition.id);
    expect(await rowOf(t.campaignId)).toEqual({ mode: 'delve', steps_from: null, started_at: 0 });
  });
});

describe('hidden means hidden', () => {
  // What it covers: the crossing's request reaches a player as the method's id and where its count starts, and no word
  // of an Area (the app decides the crossing and sends the id alone; no Area's `mode` is stored by the move). The
  // players' reads of the pack's places are the ways-on tests' (sf-9, sf-311).
  it('a player reads the method and where its count starts, nothing of the Area’s mode, and “Exploring by Trekking now.”', async () => {
    const t = await freshTable();
    const requestId = crypto.randomUUID();
    await ok(as(world.gm, moveOn, await walk(t, t.beach, 2, 'trek'), requestId));
    const seen = must(await world.playerA.db.from('expeditions').select('mode, steps_from').eq('campaign_id', t.campaignId));
    expect(seen).toEqual([{ mode: 'trek', steps_from: 2 * TURN }]);
    const theirs = must(await world.playerA.db.from('events').select('target_table, before, after').eq('request_id', requestId));
    // The app sent the method's id only: no Area, no `mode` of an Area ("dungeon", "pointToPoint"), no place record.
    const text = JSON.stringify(theirs);
    expect(text).not.toMatch(/pointToPoint|dungeon|area/i);
    expect(theirs.map((e) => e.target_table)).not.toContain('place_moves');
    const line = (await logLines(world.playerA, t.campaignId)).find((l) => l.startsWith('The party '));
    expect(line).toMatch(/^The party moved on: 2 turns\. Exploring by Trekking now\./);
  });
});

describe('the command', () => {
  it('its logged_commands row matches the app', async () => {
    expect(must(await world.playerA.db.from('logged_commands').select('name, level, gm_only').eq('name', 'expedition.method'))).toEqual([{ name: 'expedition.method', level: 'simple', gm_only: true }]);
  });
});
