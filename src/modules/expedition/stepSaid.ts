// What a step of time says in its toasts (docs/specs/scene-advance.md, SA2; #1640; ap6-4): the step's
// own toasts in order, and the "nothing due" rule. The rules moved here unchanged from the Scene screen
// (`src/app/SceneTime.tsx`), which shows them. Pure: no database, nothing drawn.
import { METHOD_WORDS } from '../../core/moveWords.ts';
import type { CardLine } from './card.ts';
import type { TimeUnits } from './clock.ts';
import { lightDueIn, type PartyLight } from './lightPlay.ts';
import type { Mode } from './modes.ts';
import { expeditionLine, stepOfLine, type Expedition } from './play.ts';
import { stepSeconds } from './procedure.ts';
import { stepsLeft } from './sceneReading.ts';
import { lengthWords } from './travelRows.ts';

/** One toast of the step. `undo`: it carries the step's one Undo. */
export interface StepToast {
  text: string;
  detail?: string;
  /** Something that didn't happen. */
  error?: true;
  undo: boolean;
}

export const TRAVEL_UNREAD = "The day's travel didn't start: the travel couldn't be read.";
/** After how much time passed (#1706; Francis, 2027-01-02). */
const DAY_UNREAD = "The day's travel couldn't be read.";

/**
 * When "Which season?" has just set the calendar's start for this step, its toast ("Today is …") would be replaced at
 * once: the step's toast says it first and its one Undo takes back both.
 */
const withSeason = (season: string | null, text: string) => (season ? `${season}. ${text}` : text);

/**
 * Nothing due (sf-3, ⚑ 4): the step brought nothing and nothing else waits on the card. `popUps`: the GM's two doors
 * hold the waiting items (not in a town, nor on the compact strip). With them, a light's running-low line is no item
 * (its time left makes the item): it counts only once the light goes out this turn or next.
 */
export function nothingDue(on: { popUps: boolean; fresh: readonly CardLine[]; card: readonly CardLine[]; lights: readonly PartyLight[]; at: number; perStep: number | null }): boolean {
  const counted = (lines: readonly CardLine[]) => (on.popUps ? lines.filter((l) => !l.key.startsWith('light-low:')) : lines);
  const lightDue = on.popUps && on.lights.some((l) => lightDueIn(stepsLeft(l, on.at, on.perStep)) !== null);
  return counted(on.fresh).length === 0 && counted(on.card).length === 0 && !lightDue;
}

export interface StepSaid {
  title: string;
  /** The time at the tap. */
  from: number;
  /** The time reached. */
  at: number;
  /** The card's lines the step brought. */
  fresh: readonly CardLine[];
  /** The card as it stood at the tap. */
  card: readonly CardLine[];
  lights: readonly PartyLight[];
  /** The compact time strip on the GM's other screens (DG2): it has no card of its own. */
  compact: boolean;
  popUps: boolean;
  season: string | null;
  travelUnread: boolean;
  /** What the morning brought each group, one toast each; null: it couldn't be read once the clock had moved (#1706). */
  dayWords: readonly string[] | null;
  /** Move on's own words: the way and its time under the toast, the door it opened, the new way of exploring. */
  moving: { line: string; opens: string | null; method: string | null } | null;
  mode: Mode | null;
  units: TimeUnits;
  expedition: Pick<Expedition, 'startedAt' | 'stepsFrom'>;
  /** The Scene's Next turn (pts-14): the screen shows the step and the log undoes it, so only a failure is said. */
  quiet: boolean;
}

/**
 * The step's toasts, in the order to show them (the last one stays up). A light that burnt out with the move is an
 * urgent item behind the "!" (notices-for-the-gm, "The light's item"): the toast does not name it.
 */
export function stepToasts(s: StepSaid): StepToast[] {
  if (s.quiet) return s.travelUnread ? [{ text: TRAVEL_UNREAD, error: true, undo: false }] : [];
  const said = (text: string) => [withSeason(s.season, text), ...(s.travelUnread ? [TRAVEL_UNREAD] : [])].join(' ');
  // The compact strip: a toast says what came due, with Undo for the move.
  if (s.compact) {
    const due = s.fresh.filter((l) => l.decision !== 'info').length;
    return [{ text: said(`${s.title}, ${due === 0 ? 'nothing due' : due === 1 ? '1 thing on the card' : `${due} things on the card`}`), undo: true }];
  }
  const { dayWords } = s;
  if (dayWords === null) return [{ text: said(`${lengthWords(s.at - s.from, s.units)} passed. ${DAY_UNREAD}`), undo: true }];
  // sf-3, ⚑ 4 (page 44, PS2 C): no "<title>, nothing due" line stands on the Scene during an expedition, so the step's
  // toast says it.
  const none = nothingDue({ ...s, perStep: s.mode ? stepSeconds(s.mode, s.units) : null });
  const quiet = (text: string) => (none ? `${text.replace(/\.$/, '')}, nothing due.` : text);
  // One toast a group, as when each group's travel card started its own day. Next turn's Undo is in the toast (mc-57):
  // on the last day's, else on the one that names the step reached or where the party moved ("Moved to 1. The jetty.").
  if (dayWords.length > 0) return dayWords.map((text, i) => (i === dayWords.length - 1 ? { text: said(quiet(text)), undo: true } : { text, undo: false }));
  if (s.moving) {
    // A crossing (EB7; 69-17, 69-18 B): "Moved to 0. Arrival. Now exploring by Wilderness."
    // A lock's Yes (EB8; 69-11 D): "Moved to 7. The Strongroom. The strongroom door is open."
    // Under it, the way, its time and what follows (SL2b, #1055; 81-4 T): "Rowing, 1 turn. Then Lurkers, 1 in 6."
    const { line, opens, method } = s.moving;
    return [{ text: said(`${quiet(`${s.title}.`)}${opens ? ` ${opens}` : ''}${method ? ` ${METHOD_WORDS.now(method)}` : ''}`), detail: line, undo: true }];
  }
  if (!s.mode) return [];
  const reached = stepOfLine(expeditionLine(s.mode, s.expedition, s.at, s.units), s.mode.name);
  return [{ text: said(quiet(`${reached.charAt(0).toUpperCase()}${reached.slice(1)}.`)), undo: true }];
}
