// Roll back (docs/specs/scene-build.md, SB10; #1682): Advance time below zero. It takes back whole moves of the clock,
// newest first, each as its own Undo (`undoClockMove`, clockUndo.ts), so each takes back everything it did and nothing
// that people did in that time. A move is never cut: `rollBackPlan` says which moves go, or why none does, before
// anything is sent; `rollBack` then sends them and stops at the first that can't go back. Nothing drawn, no React state.
import type { Db } from '../../core/supabase.ts';
import { timeWords as minutesWords } from './activities.ts';
import type { TimeUnits } from './clock.ts';
import { undoClockMove, type ClockUndo } from './clockUndo.ts';
import { timeWords } from './moveOn.ts';

/** One move of the clock that still stands: its log line, who made it, and how far it moved the clock. */
export interface ClockMove {
  eventId: string;
  authorUserId: string | null;
  /** 0 for the morning of a second group, whose clock was there already (#1804); below 0 for a clock set back. */
  seconds: number;
}

/** A log line of the clock, or of a night (a morning whose clock did not move has no clock line). */
export interface ClockLine {
  id: string;
  seq: number;
  type: string;
  target_table: string;
  request_id: string | null;
  actor_user_id: string | null;
  before: unknown;
  after: unknown;
  reverts_event_id: string | null;
}

const CLOCK = 'campaign_clocks';
const START_TIME = 'time.start';
const MORNING = 'night.end';
const LINE_COLUMNS = 'id, seq, type, target_table, request_id, actor_user_id, before, after, reverts_event_id';
const LINES_A_READ = 500;

const secondsIn = (row: unknown) => Number((row as { seconds?: unknown } | null)?.seconds ?? 0);

/** How far a line moved the clock; 0 for one of anything else. */
const movedBy = (line: ClockLine) => (line.target_table === CLOCK ? secondsIn(line.after) - secondsIn(line.before) : 0);

/**
 * The moves that stand, newest first: every line that moved the clock, whatever made it (a step, Move on, a night, an
 * answer that took time), and a morning. The campaign's start time is no move. The log may undo an Undo, and the clock then moves on again: that line stands as
 * a move of its own, and the move it brought back can't be undone twice.
 */
export function standingMoves(lines: readonly ClockLine[]): ClockMove[] {
  const requestOf = (line: ClockLine) => (line.request_id ? `${line.request_id}:${line.actor_user_id}` : line.id);
  const withClock = new Set(lines.filter((l) => movedBy(l) !== 0).map(requestOf));
  const standing = new Map<string, ClockMove>();
  const takenBack = new Map<string, boolean>();
  for (const line of [...lines].sort((a, b) => a.seq - b.seq)) {
    // One move a request: its clock's line, and the night's only where the clock stood still.
    if (line.target_table !== CLOCK && withClock.has(requestOf(line))) continue;
    const undone = line.reverts_event_id;
    const moves = undone === null ? (movedBy(line) !== 0 && line.type !== START_TIME) || line.type === MORNING : (takenBack.get(undone) ?? false);
    if (undone !== null) {
      // Whether an Undo of this line would move the clock again: only where it takes a move back.
      takenBack.set(line.id, standing.delete(undone));
    }
    if (moves) standing.set(line.id, { eventId: line.id, authorUserId: line.actor_user_id, seconds: movedBy(line) });
  }
  return [...standing.values()].reverse();
}

/**
 * The clock's moves that stand, newest first, whoever made them: as many as `seconds` needs, or all there are. Null:
 * the log couldn't be read.
 */
export async function loadClockMoves(db: Db, campaignId: string, seconds: number): Promise<ClockMove[] | null> {
  const lines: ClockLine[] = [];
  for (;;) {
    let query = db.from('events').select(LINE_COLUMNS).eq('campaign_id', campaignId).in('target_table', [CLOCK, 'group_nights']);
    const oldest = lines.at(-1);
    if (oldest) query = query.lt('seq', oldest.seq);
    const { data, error } = await query.order('seq', { ascending: false }).limit(LINES_A_READ);
    if (error) return null;
    const read = (data ?? []) as ClockLine[];
    lines.push(...read);
    const moves = standingMoves(lines);
    if (read.length < LINES_A_READ) return moves;
    // An Undo whose own line is further back is not judged yet.
    const known = new Set(lines.map((l) => l.id));
    const whole = lines.every((l) => l.target_table !== CLOCK || l.reverts_event_id === null || known.has(l.reverts_event_id));
    if (whole && moves.reduce((sum, m) => sum + m.seconds, 0) > seconds) return moves;
  }
}

export type RollBackPlan = { moves: ClockMove[]; seconds: number } | { refused: string };

/** The unit the GM picked, and the campaign's lengths. */
export interface RollBackUnit {
  unit: string;
  units: TimeUnits;
}

export interface RollBackAsked extends RollBackUnit {
  value: number;
}

export const ROLL_BACK_WORDS = {
  unread: "The log couldn't be read, so nothing was rolled back. Try again.",
  saving: 'The last change is still being saved. Try again.',
};

/** A length in the unit picked where it fits, else in turns, else in minutes. */
function wordsIn(seconds: number, { unit, units }: RollBackUnit): string {
  const fits = [unit, 'turn'].find((u) => seconds % units[u]! === 0);
  return fits ? timeWords(seconds / units[fits]!, fits) : minutesWords(seconds);
}

/**
 * Which moves go back for the time asked: the newest ones that add up to it. A time that ends inside a move, or past the
 * first one, is refused with what can be asked. A move that is no whole number of turns (45 minutes) can't be named in
 * the sheet's units, so the next whole turn stands for it.
 */
export function rollBackPlan(moves: readonly ClockMove[], { value, unit, units }: RollBackAsked): RollBackPlan {
  const asked = value * units[unit]!;
  const turn = units.turn!;
  const words = (seconds: number) => wordsIn(seconds, { unit, units });
  /** The amount to ask for it. */
  const askFor = (seconds: number) => words(Math.ceil(seconds / turn) * turn);

  // Where a roll back can end: after each move that moved the clock on, with how far back that is. An old line may have
  // set the clock back (Set time, before #1682): nothing ends there.
  const ends: { count: number; last: number; seconds: number }[] = [];
  let sum = 0;
  moves.forEach((move, i) => {
    sum += move.seconds;
    if (sum > (ends.at(-1)?.seconds ?? 0)) ends.push({ count: i + 1, last: move.seconds, seconds: sum });
  });
  const end = ends.find((e) => e.seconds === asked) ?? ends.find((e) => e.seconds % turn !== 0 && e.seconds < asked && asked - e.seconds < turn);
  if (end) return { moves: moves.slice(0, end.count), seconds: end.seconds };

  const past = ends.findIndex((e) => e.seconds > asked);
  const before = past === -1 ? ends.at(-1) : ends[past - 1];
  if (past === -1) return { refused: before ? `The clock can go back ${askFor(before.seconds)} and no more.` : 'There is no move of the clock to roll back.' };
  const inside = ends[past]!;
  if (!before) return { refused: `The last move was ${words(inside.last)}. Roll back ${askFor(inside.seconds)} or more.` };
  return { refused: `That ends inside a move of ${words(inside.last)}. Roll back ${askFor(before.seconds)}, or ${askFor(inside.seconds)} or more.` };
}

/** What came of a roll back. */
export interface RolledBack {
  /** How far the clock went back. */
  seconds: number;
  /** Why it stopped, or what stays; null: all of it went back. */
  stopped: string | null;
}

/** Takes the planned moves back, one Undo each, newest first; the first that can't go back whole ends it. */
export async function rollBack({ moves, ...undo }: Omit<ClockUndo, 'move'> & { moves: readonly ClockMove[] }): Promise<RolledBack> {
  let seconds = 0;
  for (const move of moves) {
    const back = await undoClockMove({ ...undo, move });
    if (back.result !== 'undone') return { seconds, stopped: back.words };
    seconds += move.seconds;
    // A travel day that stays belongs to this move: an older one would go back under it.
    if (back.stays) return { seconds, stopped: back.words };
  }
  return { seconds, stopped: null };
}

/** The toast of a roll back of `asked` seconds: how far it went and, where it stopped, why. It offers no Undo (SB10). */
export function rolledBackWords({ seconds, stopped }: RolledBack, asked: number, of: RollBackUnit): string {
  if (stopped === null) return `Rolled back ${wordsIn(seconds, of)}`;
  if (seconds === 0) return `Nothing was rolled back. ${stopped}`;
  return `Rolled back ${wordsIn(seconds, of)}${seconds < asked ? ` of ${wordsIn(asked, of)}, then stopped` : ''}. ${stopped}`;
}
