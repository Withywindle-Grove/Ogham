// The night check comes before the camp is applied (M5b gate, SC-5-1; ruled B by Francis, 2026-11-03). When a move
// (Next day, or Advance time into a new day) would apply the evening's camps, it first stops at the camp's night
// check: only those check lines go on the card and the clock doesn't move, so a hit finds the camp still open and its
// Encounter waiting card asks Which watch?. The GM's next Next day moves on: the clock, the camps and the morning in
// one request (one Undo, as before), without the night check again. The night counts as answered once its check is
// recorded at this time on the clock (any GM device, after a reload too), or once this device stopped for it (the GM
// moved on without answering). Pure: the time strip keeps what was asked and reads the results.
import type { CampStep } from './camp.ts';
import type { CardLine } from './card.ts';

/** The night already asked on this device: the move it held back (where it starts) and the camps it would apply. */
export interface NightAsked {
  from: number;
  camps: string[];
}

/** Whether a card line is one of the camp's night checks (the camp's night step names the check). */
export function isNightLine(line: CardLine, nightChecks: ReadonlySet<string>): boolean {
  return !!line.check && nightChecks.has(line.check.checkId);
}

/**
 * The keys of the checks that answer tonight's night check, from those recorded where the move starts on the clock.
 * One recorded with the GM's Encounter check (a "now:" key) counts only when it was recorded after its group's camp
 * was made: in a day mode the clock doesn't move between midday and camp, so a midday Encounter check isn't the
 * night's (#619 review). A split party's key ends "@group<N>" (perGroup); without it, every camp counts.
 */
export function nightAnswers(recorded: readonly { checkKey: string; createdAt?: string }[], camps: readonly { group: number; createdAt?: string }[]): Set<string> {
  const madeAt = (group: number | null) => {
    const times = camps.filter((c) => group === null || c.group === group).map((c) => Date.parse(c.createdAt ?? ''));
    return times.length > 0 ? Math.max(...times) : Number.NaN;
  };
  const counts = (r: { checkKey: string; createdAt?: string }) => {
    if (!r.checkKey.startsWith('now:')) return true;
    const group = /@group(\d+)$/.exec(r.checkKey)?.[1];
    return Date.parse(r.createdAt ?? '') > madeAt(group ? Number(group) : null);
  };
  return new Set(recorded.filter(counts).map((r) => r.checkKey));
}

/** The checks a camp's night step names. */
export const nightChecksOf = (steps: readonly CampStep[]): ReadonlySet<string> => new Set(steps.flatMap((s) => (s.part === 'night' && s.step?.checkId ? [s.step.checkId] : [])));

/** The checks recorded on this expedition. */
export const checksOf = <R extends { expeditionId: string | null }>(results: readonly R[], expeditionId: string): R[] => results.filter((r) => r.expeditionId === expeditionId);

/**
 * Whether this camp's own night check brought an encounter, from the expedition's checks. In a day mode the clock stands
 * still from the day's own checks to the camp, and one check may serve both, so only one recorded after the camp was made
 * is the night's. Where the clock stood does not matter: the GM may move it for the encounter itself (#2793). A
 * quick camp has no Sleep step, so nobody can be marked: its night always counts as quiet (csw-7).
 */
export function nightBroke(recorded: readonly { checkKey: string; outcome: 'hit' | 'miss'; createdAt?: string }[], nightChecks: ReadonlySet<string>, camp: { group: number; quick?: boolean; createdAt?: string }): boolean {
  return !camp.quick && recorded.some((r) => {
    const [, checkId, group] = /^(?:now:)?(?:check|again):[^:]+:([^:@]+).*?(?:@group(\d+))?$/.exec(r.checkKey) ?? [];
    return r.outcome === 'hit' && checkId !== undefined && nightChecks.has(checkId) && (group === undefined || Number(group) === camp.group) && Date.parse(r.createdAt ?? '') > Date.parse(camp.createdAt ?? '');
  });
}

const sameCamps =(a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');

/**
 * What a move does about the night: `stop` puts these night check lines on the card and moves nothing (and `asked`
 * is what to remember); `move` goes ahead with these lines (the night check left out once it was asked or answered).
 */
export function nightPlan(input: {
  /** The move's card lines (after the split into groups, so each group's line has its own key). */
  lines: readonly CardLine[];
  nightChecks: ReadonlySet<string>;
  /** The camps this move would apply. */
  camps: readonly string[];
  /** Where the move starts on the clock. */
  from: number;
  asked: NightAsked | null;
  /**
   * The keys of the checks that answer the night (`nightAnswers`): those recorded at `from` on this expedition (Hit or
   * Miss, not undone), a "now:" one only after the camp was made.
   */
  answered?: ReadonlySet<string>;
}): { stop: CardLine[]; asked: NightAsked } | { move: CardLine[] } {
  const { lines, nightChecks, camps, from, asked, answered = new Set<string>() } = input;
  if (camps.length === 0) return { move: [...lines] };
  const night = lines.filter((l) => isNightLine(l, nightChecks));
  // The GM's Encounter check (⋯) records its line with a "now:" prefix (card.ts); once after the camp was made
  // (nightAnswers), it answers the night just the same.
  const done = new Set([...answered].map((key) => key.replace(/^now:/, '')));
  const open = night.filter((l) => !done.has(l.key));
  const withoutNight = () => lines.filter((l) => !isNightLine(l, nightChecks));
  if (night.length === 0) return { move: [...lines] };
  if (open.length === 0 || (asked && asked.from === from && sameCamps(asked.camps, camps))) return { move: withoutNight() };
  return { stop: open, asked: { from, camps: [...camps] } };
}
