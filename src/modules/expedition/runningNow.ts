// Running now (loop 9d, SE-2, #1003; docs/specs/magic-tab-spell-effects.md, The readers; mt-3; 84-A1, 84-B1): every
// spell a caster has running. A status they cast on anyone (its `casterId`, pp-26), a concentration effect named for
// them (effects.ts, `startEffect` with the caster), and their lit spell light; each with its time left, ordered by
// what ends first, those with no end last. Its readers: the Magic tab's Running now tile and its list sheet. Pure.
import { inUnit, type TimeUnits } from './clock.ts';
import type { Effect } from './effects.ts';
import { shownName, timerOf, type CharacterStatus, type StatusSecret } from './statusPlay.ts';

/** One running spell, as the tile and the list show it. */
export interface RunningSpell {
  kind: 'status' | 'concentration' | 'light';
  id: string;
  name: string;
  /** On whom: a status's wearer; null for the caster's own concentration or light. */
  onId: string | null;
  /** Seconds left; null with no end, or a secret timer this viewer doesn't get. */
  secondsLeft: number | null;
  concentrating: boolean;
  /** "3 turns left", "Concentrating", "Until removed", "Until put out", "Time left is the GM's". */
  words: string;
}

/** The caster's lit spell light: its spell's name and when it burns out (seconds null: until put out). */
export interface RunningLight {
  id: string;
  name: string;
  litAt: number;
  seconds: number | null;
}

export interface RunningInput {
  casterId: string;
  statuses: readonly CharacterStatus[];
  effects: readonly Effect[];
  light: RunningLight | null;
  secrets: ReadonlyMap<string, StatusSecret>;
  now: number;
  units: TimeUnits;
  viewer: 'gm' | 'player';
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "3 turns left" in a unit (the status's own, else the turn); null when the unit isn't the campaign's. */
function leftWords(seconds: number, unit: string, units: TimeUnits): string | null {
  const left = inUnit(seconds, unit, units);
  return left ? `${plural(left.value, left.unit)} left` : null;
}

/** The caster's running spells, ordered by what ends first; those with no end (or a hidden one) last, as given. */
export function runningNow(input: RunningInput): RunningSpell[] {
  const { casterId, now, units } = input;
  const rows: RunningSpell[] = [];
  for (const s of input.statuses) {
    if (s.casterId !== casterId || s.endedAt !== null) continue;
    if (s.endsAt !== null && s.endsAt <= now) continue;
    const timer = timerOf(s, input.secrets, now);
    const hidden = timer !== null && (timer.remaining === null || (timer.secret && input.viewer === 'player'));
    const secondsLeft = timer && !hidden ? timer.remaining : null;
    if (secondsLeft !== null && secondsLeft <= 0) continue;
    const words = hidden
      ? "Time left is the GM's"
      : secondsLeft !== null
        ? (leftWords(secondsLeft, timer?.unit ?? 'turn', units) ?? 'Running')
        : s.untilRest
          ? 'Until a rest'
          : 'Until removed';
    rows.push({ kind: 'status', id: s.id, name: shownName(s), onId: s.actorId, secondsLeft, concentrating: false, words });
  }
  for (const e of input.effects) {
    if (e.caster !== casterId || (e.endsAt !== null && e.endsAt <= now)) continue;
    const secondsLeft = e.endsAt !== null && !(e.hidden && input.viewer === 'player') ? e.endsAt - now : null;
    const words = secondsLeft !== null ? (leftWords(secondsLeft, 'turn', units) ?? 'Concentrating') : 'Concentrating';
    rows.push({ kind: 'concentration', id: e.id, name: e.name, onId: null, secondsLeft, concentrating: true, words });
  }
  const light = input.light;
  if (light) {
    const secondsLeft = light.seconds === null ? null : light.litAt + light.seconds - now;
    if (secondsLeft === null || secondsLeft > 0) {
      const words = secondsLeft === null ? 'Until put out' : (leftWords(secondsLeft, 'turn', units) ?? 'Lit');
      rows.push({ kind: 'light', id: light.id, name: light.name, onId: null, secondsLeft, concentrating: false, words });
    }
  }
  // A stable sort: those with no end keep the order above (statuses, then concentration, then the light).
  return rows.map((row, i) => ({ row, i })).sort((a, b) => (a.row.secondsLeft ?? Infinity) - (b.row.secondsLeft ?? Infinity) || a.i - b.i).map(({ row }) => row);
}

/**
 * The Running now tile (84-A1, 84-B1): its value the first running spell's name, its line the rest of that one
 * ("Concentrating. 3 turns left"); "Nothing running" when none is.
 */
export function runningTile(rows: readonly RunningSpell[]): { value: string; line: string | null } {
  const first = rows[0];
  if (!first) return { value: 'Nothing running', line: null };
  const parts = first.concentrating && first.words !== 'Concentrating' ? ['Concentrating', first.words] : [first.words];
  return { value: first.name, line: parts.join('. ') };
}
