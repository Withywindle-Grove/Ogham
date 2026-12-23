// Roll back's own rules (docs/specs/scene-build.md, SB10; #1682). What the moves do to the campaign, on both databases, is
// src/testing/scenarios/rollBack.scenario.ts's. In plain words:
//   1. Only whole moves: which amounts go back, and the words for each that doesn't.
//   2. Which moves stand: one a request, none that is undone, one that an Undo's own Undo brought back, whoever made it.
//   3. A long log is read as far back as the time asked needs, and no undone move is taken for a standing one.
//   4. It stops at the first move that can't go back, and at one whose travel day stays.
// Invented names only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { timeUnits } from './clock.ts';
import type { StepUndo } from './clockUndo.ts';
import { advanceTimeBy, startExpedition, toClock } from './play.ts';
import { loadClockMoves, rollBack, rollBackPlan, rolledBackWords, standingMoves, type ClockLine, type ClockMove } from './rollBack.ts';
import { startTravelDay } from './travelPlay.ts';

const units = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const TURN = 600;
const HOUR = 3600;
const registry = createAppRegistry();

/** Moves this long, in turns, newest first. */
const moves = (...turns: number[]): ClockMove[] => turns.map((n, i) => ({ eventId: `move-${i}`, authorUserId: 'gm', seconds: n * TURN }));
const plan = (of: ClockMove[], value: number, unit = 'turn') => {
  const made = rollBackPlan(of, { value, unit, units });
  return 'refused' in made ? made.refused : [made.moves.length, made.seconds / TURN];
};

describe('which moves go back', () => {
  it.each([
    ['the newest', moves(6, 1), 6, 'turn', [1, 6]],
    ['two of them', moves(6, 1), 7, 'turn', [2, 7]],
    ['named in hours', moves(6, 1), 1, 'hour', [1, 6]],
    ['a day of three parts', moves(48, 48, 48), 1, 'day', [3, 144]],
    ['a morning that moved nothing goes with the night under it', moves(0, 54, 1), 9, 'hour', [2, 54]],
    ['and an older one stays with its own', moves(1, 0, 54), 1, 'turn', [1, 1]],
    ['45 minutes, named as the next whole turn', moves(4.5, 1), 5, 'turn', [1, 4.5]],
    ['past 45 minutes, to the end of the move before', moves(4.5, 1), 6, 'turn', [2, 5.5]],
    ['the exact end before the one that is nearly there', moves(4.5, 0.5, 1), 5, 'turn', [2, 5]],
  ])('%s', (_says, of, value, unit, expected) => {
    expect(plan(of, value, unit)).toEqual(expected);
  });

  it.each([
    ['inside the newest', moves(6, 1), 2, 'turn', 'The last move was 6 turns. Roll back 6 turns or more.'],
    ['the other order', moves(1, 6), 6, 'turn', 'That ends inside a move of 6 turns. Roll back 1 turn, or 7 turns or more.'],
    ['in the unit picked where it fits', moves(12, 1), 1, 'hour', 'The last move was 2 hours. Roll back 2 hours or more.'],
    ['in turns where it does not', moves(8, 1), 1, 'hour', 'The last move was 8 turns. Roll back 8 turns or more.'],
    ['in minutes where no turn fits', moves(4.5), 4, 'turn', 'The last move was 45 minutes. Roll back 5 turns or more.'],
    ['past the first move', moves(6, 1), 8, 'turn', 'The clock can go back 7 turns and no more.'],
    ['past the only move', moves(6), 1, 'day', 'The clock can go back 6 turns and no more.'],
    ['none', [], 1, 'turn', 'There is no move of the clock to roll back.'],
    ['none that moved the clock', moves(0), 1, 'turn', 'There is no move of the clock to roll back.'],
    // An old Set time that set the clock back 5 turns, after a move of 12: the clock stands at 7, and no amount is below zero.
    ['a clock once set back', moves(-5, 12), 3, 'turn', 'The last move was 12 turns. Roll back 7 turns or more.'],
    ['only a clock set back', moves(-5), 1, 'turn', 'There is no move of the clock to roll back.'],
  ])('refuses %s, and says what can be asked', (_says, of, value, unit, words) => {
    expect(plan(of, value, unit)).toBe(words);
  });

  it('says it in the lengths of this campaign', () => {
    const slow = timeUnits({ roundSeconds: 10, turnMinutes: 10, turnsPerHour: 4, dayHours: 20 });
    expect(rollBackPlan(moves(8, 1), { value: 1, unit: 'hour', units: slow })).toEqual({ refused: 'The last move was 2 hours. Roll back 2 hours or more.' });
    expect(rollBackPlan(moves(4, 1), { value: 1, unit: 'hour', units: slow })).toMatchObject({ seconds: 4 * TURN });
  });
});

describe('what its toast says', () => {
  it.each([
    [{ seconds: 2 * TURN, stopped: null }, 2 * TURN, 'turn', 'Rolled back 2 turns'],
    [{ seconds: TURN, stopped: null }, TURN, 'hour', 'Rolled back 1 turn'],
    [{ seconds: 4.5 * TURN, stopped: null }, 4.5 * TURN, 'turn', 'Rolled back 45 minutes'],
    [{ seconds: 2 * TURN, stopped: 'The ferry has left.' }, 8 * TURN, 'turn', 'Rolled back 2 turns of 8 turns, then stopped. The ferry has left.'],
    [{ seconds: 0, stopped: 'The ferry has left.' }, 8 * TURN, 'turn', 'Nothing was rolled back. The ferry has left.'],
    [{ seconds: 24 * HOUR, stopped: "Put the clock back, but the party's travel stays." }, 24 * HOUR, 'day', "Rolled back 1 day. Put the clock back, but the party's travel stays."],
  ])('%o of %i seconds', (done, asked, unit, words) => {
    expect(rolledBackWords(done, asked, { unit, units })).toBe(words);
  });
});

/** The log's lines, oldest first: each its type and what it did to the clock, or what it undid. */
let next = 0;
const line = (id: string, more: Partial<ClockLine>): ClockLine => ({ id, seq: ++next, type: 'time.advanceBy', target_table: 'campaign_clocks', request_id: `request-${id}`, actor_user_id: 'gm', before: null, after: null, reverts_event_id: null, ...more });
const moved = (id: string, from: number, to: number, more: Partial<ClockLine> = {}) => line(id, { before: { seconds: from }, after: { seconds: to }, ...more });
const undone = (id: string, of: ClockLine) => line(id, { type: 'event.undo', before: of.after, after: of.before, reverts_event_id: of.id });

describe('which moves stand', () => {
  const ids = (lines: ClockLine[]) => standingMoves(lines).map((m) => `${m.eventId} ${m.seconds}`);

  it('newest first, without the ones undone, and with one an Undo of its Undo brought back', () => {
    const a = moved('a', 0, 600);
    const b = moved('b', 600, 4200);
    const back = undone('back', b);
    expect(ids([b, a])).toEqual(['b 3600', 'a 600']);
    expect(ids([back, b, a])).toEqual(['a 600']);
    const again = undone('again', back);
    expect(ids([again, back, b, a])).toEqual(['again 3600', 'a 600']);
    expect(ids([undone('once more', again), again, back, b, a])).toEqual(['a 600']);
  });

  it('whatever moved the clock, an answer that took time too; a line that moved nothing is no move', () => {
    const lines = [
      moved('a', 0, 600),
      moved('answer', 600, 1800, { type: 'request.answer' }),
      moved('still', 1800, 1800),
      line('broken', { type: 'night.break', target_table: 'group_nights', after: { broken: true } }),
    ];
    expect(ids(lines)).toEqual(['answer 1200', 'a 600']);
  });

  it('one a request, by its clock; a morning that moved no clock counts by its night; the start time is no move', () => {
    const night = { type: 'night.end', target_table: 'group_nights', before: { closed: null }, after: { closed: 'ended' } };
    const first = [moved('clock', 0, 32400, { type: 'night.end', request_id: 'dawn' }), line('night', { ...night, request_id: 'dawn' })];
    const second = line('second', night);
    const start = moved('start', 0, 600, { type: 'time.start' });
    expect(ids([...first, second])).toEqual(['second 0', 'clock 32400']);
    expect(ids([start])).toEqual([]);
    expect(ids([start, undone('start back', start)])).toEqual([]);
    expect(ids([...first, second, line('second back', { type: 'event.undo', target_table: 'group_nights', reverts_event_id: 'second' })])).toEqual(['clock 32400']);
  });
});

/** A campaign with two GMs and an expedition under way. */
async function table() {
  const world = createFakeDb();
  const [gmId, otherId] = [world.addPerson('priya@heron.example', 'Priya'), world.addPerson('tomas@heron.example', 'Tomas')];
  const campaign = world.addCampaign('The Heron Quay', gmId);
  world.addMember(campaign, otherId, 'gm');
  const as = (id: string): CurrentUser => ({ id, roles: { [campaign]: 'gm' } });
  const [gm, other] = [as(gmId), as(otherId)];
  const clock = () => toClock(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!);
  world.signInAs(gmId);
  const trip = await runCommand(registry, world.db, gm, startExpedition, { campaignId: campaign, mode: 'dungeon', place: 'The Reed Stair' });
  if (!trip.ok) throw new Error(trip.message);
  const by = async (seconds: number, user = gm) => {
    world.signInAs(user.id);
    const done = await runCommand(registry, world.db, user, advanceTimeBy, { campaignId: campaign, clock: clock(), seconds });
    if (!done.ok) throw new Error(done.message);
    world.signInAs(gmId);
  };
  /** `refuse`: the words an Undo is refused with; null lets it run. */
  const back = async (seconds: number, refuse?: (undo: StepUndo) => string | null) => {
    const asked = rollBackPlan((await loadClockMoves(world.db, campaign, seconds))!, { value: seconds / TURN, unit: 'turn', units });
    if ('refused' in asked) throw new Error(asked.refused);
    return rollBack({
      moves: asked.moves,
      db: world.db,
      campaignId: campaign,
      userId: gmId,
      expeditionId: String(world.tables.expeditions[0]!.id),
      split: false,
      run: async (undo) => {
        const message = refuse?.(undo);
        return message ? { ok: false, reason: 'failed', message } : runCommand(registry, world.db, gm, undoChange, undo.input);
      },
    });
  };
  return { world, campaign, gm, other, clock, by, back };
}

describe('reading and taking back', () => {
  it("takes the campaign's newest moves, another GM's too", async () => {
    const t = await table();
    await t.by(TURN);
    await t.by(HOUR, t.other);
    expect((await loadClockMoves(t.world.db, t.campaign, HOUR))?.map((m) => [m.seconds, m.authorUserId])).toEqual([[HOUR, t.other.id], [TURN, t.gm.id]]);
    expect(await t.back(HOUR + TURN)).toEqual({ seconds: HOUR + TURN, stopped: null });
    expect(t.clock().seconds).toBe(0);
  });

  it('reads on past a long log of moves undone, and says when the log cannot be read', async () => {
    const t = await table();
    await t.by(TURN);
    await t.by(HOUR);
    // 600 moves undone since, each a line and its Undo: more than two reads.
    const at = Math.max(...t.world.tables.events.map((e) => Number(e.seq)));
    const base = { campaign_id: t.campaign, target_table: 'campaign_clocks', target_id: 'clock', actor_user_id: t.gm.id, level: 'simple' };
    for (let i = 0; i < 600; i += 1) {
      const [was, now] = [{ seconds: HOUR + TURN }, { seconds: HOUR + 2 * TURN }];
      t.world.tables.events.push(
        { ...base, id: `far-${i}`, seq: at + 2 * i + 1, type: 'time.advance', request_id: `far-${i}`, before: was, after: now, reverts_event_id: null },
        { ...base, id: `far-back-${i}`, seq: at + 2 * i + 2, type: 'event.undo', request_id: `far-back-${i}`, before: now, after: was, reverts_event_id: `far-${i}` },
      );
    }
    expect((await loadClockMoves(t.world.db, t.campaign, HOUR))?.map((m) => m.seconds)).toEqual([HOUR, TURN]);
    t.world.failTable('events', 'The log is away.');
    expect(await loadClockMoves(t.world.db, t.campaign, HOUR)).toBeNull();
  });

  it('stops at the first move that cannot go back: the newer are back, the older stay', async () => {
    const t = await table();
    for (const turns of [1, 2, 3]) await t.by(turns * TURN);
    let sent = 0;
    // The middle one is refused; the pair to it, the newest refused, takes nothing back.
    const refuse = (nth: number) => () => ((sent += 1) === nth ? 'The ferry has left.' : null);
    expect(await t.back(6 * TURN, refuse(2))).toEqual({ seconds: 3 * TURN, stopped: 'The ferry has left.' });
    expect([sent, t.clock().seconds]).toEqual([2, 3 * TURN]);
    sent = 0;
    expect(await t.back(3 * TURN, refuse(1))).toEqual({ seconds: 0, stopped: 'The ferry has left.' });
    expect([sent, t.clock().seconds]).toEqual([1, 3 * TURN]);
  });

  it('stops at a move whose travel day stays, so no older move goes back under that day', async () => {
    const t = await table();
    const day = (n: number) => runCommand(registry, t.world.db, t.gm, startTravelDay, { campaignId: t.campaign, group: 1, day: n, total: 12, pace: 'foot', gmPerDay: null });
    await day(0);
    await t.by(TURN);
    await t.by(24 * HOUR);
    expect((await day(1)).ok).toBe(true);
    const parts: string[] = [];
    const done = await t.back(24 * HOUR + TURN, ({ part }) => {
      parts.push(part);
      return part === 'day' ? 'The party has moved since.' : null;
    });
    expect(done).toEqual({ seconds: 24 * HOUR, stopped: "Put the clock back, but the party's travel stays: The party has moved since." });
    expect([parts, t.clock().seconds]).toEqual([['clock', 'day'], TURN]);
  });
});
