// What the GM's view as the player shows of a hidden magic thing (third delta review of PR 1060, finding 3; MG-4 ⚑ 1,
// #1034; hard rule 5): the database sends a player the face's category while the spark is hidden from players ("ring"
// for "magic-ring"), and the GM's device lays the true one back over it (`withTrueCategories`, inventory.ts). Inside the
// view (pg32-3: the player's numbers exactly) the face goes back on, so the type, the Pack's groups and the load's
// category rules read as the player's own screen does.
import { isAmmunition } from '../../core/useWords.ts';
import { isWeaponCategory } from './equipWarnings.ts';
import type { InventoryLine } from './inventory.ts';
import { sparkShown } from './packView.ts';

const MAGIC_CATEGORY = /(^|-)magic(-|$)/;

/**
 * A category's face, its magic word taken off ("magic-ring" → "ring", "misc-magic" → "misc", "magic" → ""), as
 * private.face_category. A magic thing with attack numbers of its own (a `weapon` block and no `baseId`), filed under
 * another kind ("magic-misc"), shows `weapon`: once told it reads as a weapon (`isWeaponByKind`), so its face says so
 * before, and nothing tells it from a plain one (#2669). `details`: the parts of the item that players may read.
 */
export function faceCategory(category: string, details: Record<string, unknown> = {}): string {
  const word = category
    .split('-')
    .filter((w) => w !== '' && w !== 'magic')
    .join('-');
  const armed = typeof details.weapon === 'object' && details.weapon !== null && !Array.isArray(details.weapon) && typeof details.baseId !== 'string';
  return armed && MAGIC_CATEGORY.test(category) && word !== '' && !isWeaponCategory(word) && !isAmmunition(word) ? 'weapon' : word;
}

/** The line as its player's device holds it: the face's category, on the column and the copy, while a player sees no spark. */
export function asPlayerSees(line: InventoryLine): InventoryLine {
  if (!MAGIC_CATEGORY.test(line.category) || sparkShown(line, false)) return line;
  const category = faceCategory(line.category, line.details);
  return { ...line, category, details: 'category' in line.details ? { ...line.details, category } : line.details };
}
