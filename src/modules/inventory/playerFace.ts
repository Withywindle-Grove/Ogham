// What the GM's view as the player shows of a hidden magic thing (third delta review of PR 1060, finding 3; MG-4 ⚑ 1,
// #1034; hard rule 5): the database sends a player the face's category while the spark is hidden from players ("ring"
// for "magic-ring"), and the GM's device lays the true one back over it (`withTrueCategories`, inventory.ts). Inside the
// view (pg32-3: the player's numbers exactly) the face goes back on, so the type, the Pack's groups and the load's
// category rules read as the player's own screen does.
import type { InventoryLine } from './inventory.ts';
import { sparkShown } from './packView.ts';

const MAGIC_CATEGORY = /(^|-)magic(-|$)/;

/** A category's face, its magic word taken off ("magic-ring" → "ring", "misc-magic" → "misc", "magic" → ""), as private.face_category. */
export function faceCategory(category: string): string {
  return category
    .split('-')
    .filter((w) => w !== '' && w !== 'magic')
    .join('-');
}

/** The line as its player's device holds it: the face's category, on the column and the copy, while a player sees no spark. */
export function asPlayerSees(line: InventoryLine): InventoryLine {
  if (!MAGIC_CATEGORY.test(line.category) || sparkShown(line, false)) return line;
  const category = faceCategory(line.category);
  return { ...line, category, details: 'category' in line.details ? { ...line.details, category } : line.details };
}
