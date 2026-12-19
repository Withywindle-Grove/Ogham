// The gate reader (the level-up loop, LU9, #831; docs/specs/level-up-loop.md, "The readers", `levelGateOf`; rulings
// lu-13 to lu-15, lu-29; page 75, 75-C1 to C3, G4). Pure: whether a character's next level is ready, and the needs in
// order (the XP, then each gate from the pack that holds taking a level), each met or not, with its gate's words and
// source. The place gate holds the award, not the level (lu-14), so it is never a need here; a gate with an option
// holds only while that option is on; the campaign's switch (05, `levelUpWhen`) drops the time gate or adds one. A
// level the GM gave (lu-29) has no needs.
import type { LevelGate, RequirementGate, TimeGate } from '../library/levelUpRules.ts';
import { optionSpecOn, type Choices } from '../library/optionGate.ts';

/** The campaign's mode as the gate reads it: an adventure, or downtime. */
export type LevelPhase = 'adventure' | 'downtime';

/** A training as the reader needs it (levelUpData.ts `Training`). */
export interface GateTraining {
  level: number;
  state: 'asked' | 'allowed' | 'done';
  weeks: number;
  /** The campaign clock (seconds) when the GM allowed it; null while asked. */
  startedClock: number | null;
  undone: boolean;
}

/** A level the GM gave, as the reader needs it (levelUpData.ts `GivenLevel`). */
export interface GateGiven {
  level: number;
  reason: string;
  undone: boolean;
}

export interface LevelGateInput {
  /** The character's level now (of the class that levels). */
  level: number;
  xp: number;
  /** The class's XP table's rows; null without one. */
  xpLevels: readonly { level: number; xp: number }[] | null;
  /** The setting's gates (`levelGatesOf`), in the pack's order. */
  gates: readonly LevelGate[];
  /** The campaign's option choices. */
  choices: Choices;
  /** The campaign's switch for the time gate (04 `levelUpWhen`); null or absent: the pack's. */
  levelUpWhen?: 'downtime' | 'anyTime' | null;
  phase: LevelPhase;
  /** The character's trainings. */
  trainings: readonly GateTraining[];
  /** The levels the GM gave the character. */
  given: readonly GateGiven[];
  /** The campaign clock now (seconds), and a week's length, to tell when an allowed training's weeks have run. */
  now?: number | null;
  weekSeconds?: number | null;
}

/** One need: the XP, downtime (a time gate) or a requirement (training). */
export interface LevelNeed {
  kind: 'xp' | 'time' | 'requirement';
  met: boolean;
  /** The gate it comes from (its words and source); null for the XP. */
  gate: TimeGate | RequirementGate | null;
  /** A requirement's training for this level, where one was asked: its state, and the week it is in while it runs. */
  training: { state: GateTraining['state']; week: number | null; of: number } | null;
}

export interface LevelGateRead {
  /** The level that waits. */
  level: number;
  /** Every need is met. */
  ready: boolean;
  /** The GM gave this level (lu-29): no needs. */
  given: { reason: string } | null;
  needs: LevelNeed[];
  xp: number;
  /** The XP the level starts at. */
  xpFor: number;
  /** The campaign's mode now (training is planned in downtime, lu-17). */
  phase: LevelPhase;
}

const DEFAULT_TIME: TimeGate = { kind: 'time', option: null, note: null, source: null };

/** The gates that hold taking a level in this campaign: no place gate, options applied, the campaign's switch. */
function gatesInForce(input: LevelGateInput): (TimeGate | RequirementGate)[] {
  const held = input.gates.filter((g): g is TimeGate | RequirementGate => g.kind !== 'place' && (g.option === null || optionSpecOn(g.option, input.choices)));
  if (input.levelUpWhen === 'anyTime') return held.filter((g) => g.kind !== 'time');
  if (input.levelUpWhen === 'downtime' && !held.some((g) => g.kind === 'time')) return [DEFAULT_TIME, ...held];
  return held;
}

/** A training's week while it runs (1 from its start), or null when it isn't running or the clock isn't known. */
function weekOf(t: GateTraining, now: number | null | undefined, week: number | null | undefined): number | null {
  if (t.state !== 'allowed' || t.startedClock === null || now === null || now === undefined || !week) return null;
  return Math.floor(Math.max(0, now - t.startedClock) / week) + 1;
}

export function levelGateOf(input: LevelGateInput): LevelGateRead | null {
  const next = input.level + 1;
  const given = input.given.find((g) => g.level === next && !g.undone) ?? null;
  const xpFor = input.xpLevels?.find((r) => r.level === next)?.xp ?? null;
  if (given) return { level: next, ready: true, given: { reason: given.reason }, needs: [], xp: input.xp, xpFor: xpFor ?? input.xp, phase: input.phase };
  if (xpFor === null || input.xp < xpFor) return null;
  const needs: LevelNeed[] = [{ kind: 'xp', met: true, gate: null, training: null }];
  for (const gate of gatesInForce(input)) {
    if (gate.kind === 'time') {
      needs.push({ kind: 'time', met: input.phase === 'downtime', gate, training: null });
      continue;
    }
    const mine = input.trainings.filter((t) => t.level === next && !t.undone);
    const t = mine.find((x) => x.state === 'done') ?? mine.find((x) => x.state === 'allowed') ?? mine.find((x) => x.state === 'asked') ?? null;
    const week = t ? weekOf(t, input.now, input.weekSeconds) : null;
    const met = t !== null && (t.state === 'done' || (week !== null && week > t.weeks));
    needs.push({ kind: 'requirement', met, gate, training: t ? { state: met ? 'done' : t.state, week: met ? null : week, of: t.weeks } : null });
  }
  return { level: next, ready: needs.every((n) => n.met), given: null, needs, xp: input.xp, xpFor, phase: input.phase };
}
