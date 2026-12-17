// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10): what its own tiles say. Pure: the
// page (GmPlacePage.tsx, DungeonPlaceParts.tsx) draws what this returns.
//   * "From the book": the place's read-aloud words (`playerView.text`, 07), shown only where it has them.
//   * The encounter check tile: "Every 2 turns" over "1 in 8" (the chance alone, #1133 B, G6; the die's glyph stands
//     before it, la-12).
//   * Start encounter names a room's one creature: "Start encounter: Bog lurker ×3".
import { chanceText } from './checks.ts';
import type { Chance, Check } from './modes.ts';
import { checkChanceWords, checkWhenWords } from './placeRules.ts';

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

/** The encounter check as the tile shows it. */
export interface CheckTileWords {
  figure: string;
  /** "1 in 8" (the die's glyph drawn before it), or "by terrain"; null where there is nothing to add. */
  line: string | null;
}

/**
 * The tile's words: the place's own check where it stands in (its "none": "None here"), else the setting's encounter
 * check; null where there is neither. The line is the chance alone, "1 in 8" (#1133 B, G6; Francis, 2026-12-17: keep
 * only "[die icon] x in y"), in the words of the check's line on Checks here; faces on a die that isn't "dN" read as
 * the pack gives them ("1 on d8" where the die can't be counted).
 */
export function checkTileWords(check: { every: Check['every']; chance: Chance | null; byTerrain?: boolean; eachMove?: boolean; none?: boolean } | null): CheckTileWords | null {
  if (!check) return null;
  if (check.none) return { figure: DUNGEON_PAGE_WORDS.noneHere, line: null };
  const figure = checkWhenWords({ eachMove: check.eachMove ?? false, every: check.every });
  const chance = check.byTerrain ? DUNGEON_PAGE_WORDS.byTerrain : check.chance && check.chance.on.length > 0 ? (inWords(check.chance) ?? chanceText(check.chance)) : null;
  return { figure, line: chance };
}

/** "x in y" where the die is "dN", else null. */
const inWords = (chance: Chance): string | null => {
  const words = checkChanceWords(chance);
  return words && !words.startsWith('on ') ? words : null;
};

/** Start encounter's words: the one creature the room holds by name, else the plain words (the picker asks who). */
export function meetWords(meetables: readonly { name: string; count: string | null }[]): string {
  if (meetables.length !== 1) return DUNGEON_PAGE_WORDS.meet;
  const [one] = meetables;
  const named = !one!.count ? one!.name : /\d*d\d/i.test(one!.count) ? `${one!.name}, ${one!.count}` : `${one!.name} ×${one!.count}`;
  return `${DUNGEON_PAGE_WORDS.meet}: ${named}`;
}
