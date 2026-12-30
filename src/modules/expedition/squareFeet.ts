// The feet in one square of a level's map, typed by the GM when the pack gives none (tsr-34, #2429): what can be used,
// what − and + do, and the words for what can't. Pure.

/** The most feet one square may have (the database's own limit, `level_grids.feet`). */
export const MOST_SQUARE_FEET = 1000;

/** The feet typed in the box: a whole number from 1 to the most; null for anything else (an empty box, 0, "2.5"). */
export function typedFeet(text: string): number | null {
  const typed = text.trim();
  const feet = /^\d+$/.test(typed) ? Number(typed) : 0;
  return feet >= 1 && feet <= MOST_SQUARE_FEET ? feet : null;
}

/** Why what stands in the box can't be used: the pop-up's title, and what to do. */
export const noFeetWords = (text: string) =>
  text.trim() === ''
    ? { title: 'Type the feet in one square first.', why: 'The pack gives no size.' }
    : { title: `Type a whole number from 1 to ${MOST_SQUARE_FEET}.`, why: '' };

/** The box after a tap on − or +: the new number, or the words for a limit. From an empty box, + gives 1. */
export function stepFeet(text: string, by: 1 | -1): { feet: number } | { limit: string } {
  const feet = (typedFeet(text) ?? 0) + by;
  if (feet < 1) return { limit: '1 at least.' };
  return feet > MOST_SQUARE_FEET ? { limit: `${MOST_SQUARE_FEET} at most.` } : { feet };
}
