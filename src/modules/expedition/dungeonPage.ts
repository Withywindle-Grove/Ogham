// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10): what its own tiles say. Pure: the
// page (GmPlacePage.tsx, DungeonPlaceParts.tsx) draws what this returns.
//   * "From the book": the place's read-aloud words (`playerView.text`, 07), shown only where it has them.
//   * The encounter check tile: "Every 2 turns" over "Next on turn 16, 1 on d8" (a comma for the drawn middle dot,
//     words rule 11; the chance in the app's words, so the die's glyph stands before it, la-12).
//   * Start encounter names a room's one creature: "Start encounter: Bog lurker ×3".
import type { TimeUnits } from './clock.ts';
import { toSeconds } from './clock.ts';
import { chanceText } from './checks.ts';
import type { Chance, Check, Mode } from './modes.ts';
import type { Expedition } from './play.ts';
import { checkWhenWords } from './placeRules.ts';
import { stepNowOf } from './playersWays.ts';
import { stepSeconds } from './procedure.ts';
import { nextAfter } from './schedule.ts';

export const DUNGEON_PAGE_WORDS = {
  book: 'From the book',
  readAloud: 'Read aloud.',
  check: 'Encounter check',
  noneHere: 'None here',
  byTerrain: 'by terrain',
  meet: 'Start encounter',
} as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The place's read-aloud words (`playerView.text`), trimmed; null where it has none. */
export function readAloudOf(data: Record<string, unknown> | null | undefined): string | null {
  const view = isRecord(data?.playerView) ? data.playerView : null;
  const text = typeof view?.text === 'string' ? view.text.trim() : '';
  return text || null;
}

/**
 * The step a check next falls due on, as the time strip counts it ("turn 16"): checks run from the expedition's start
 * every `every` (every step where it gives none), and one due at the clock's time now has already run. Null where the
 * clock can't say (a part of the day, an unreadable unit).
 */
export function nextCheckStep(check: Pick<Check, 'every'>, mode: Mode, expedition: Pick<Expedition, 'startedAt' | 'stepsFrom'>, now: number, units: TimeUnits): string | null {
  const interval = check.every ? toSeconds(check.every, units) : stepSeconds(mode, units);
  if (!interval || interval <= 0) return null;
  return stepNowOf(mode, expedition, nextAfter(expedition.startedAt, interval, now), units);
}

/** The encounter check as the tile shows it. */
export interface CheckTileWords {
  figure: string;
  /** "Next on turn 16, 1 on d8"; null where there is nothing to add. */
  line: string | null;
}

/**
 * The tile's words: the place's own check where it stands in (its "none": "None here"), else the setting's encounter
 * check; null where there is neither. `next` is the step the check next falls due on (`nextCheckStep`); a check raised
 * on each move has none.
 */
export function checkTileWords(check: { every: Check['every']; chance: Chance | null; byTerrain?: boolean; eachMove?: boolean; none?: boolean } | null, next: string | null): CheckTileWords | null {
  if (!check) return null;
  if (check.none) return { figure: DUNGEON_PAGE_WORDS.noneHere, line: null };
  const figure = checkWhenWords({ eachMove: check.eachMove ?? false, every: check.every });
  const chance = check.byTerrain ? DUNGEON_PAGE_WORDS.byTerrain : check.chance && check.chance.on.length > 0 ? chanceText(check.chance) : null;
  const when = next && !check.eachMove ? `Next on ${next}` : null;
  const line = [when, chance].filter(Boolean).join(', ');
  return { figure, line: line || null };
}

/** Start encounter's words: the one creature the room holds by name, else the plain words (the picker asks who). */
export function meetWords(meetables: readonly { name: string; count: string | null }[]): string {
  if (meetables.length !== 1) return DUNGEON_PAGE_WORDS.meet;
  const [one] = meetables;
  const named = !one!.count ? one!.name : /\d*d\d/i.test(one!.count) ? `${one!.name}, ${one!.count}` : `${one!.name} ×${one!.count}`;
  return `${DUNGEON_PAGE_WORDS.meet}: ${named}`;
}
