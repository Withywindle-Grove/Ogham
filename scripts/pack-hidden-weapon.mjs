// A magic thing with attack numbers filed under another kind (#2669, part 2; hard rule 5): the app shows it to players as
// a weapon while its magic is hidden, since the pack does not say whether it is a weapon or gear that can be thrown. The
// note names it, so that a weapon gets a weapon category; the format has no way to say "gear" of a magic thing yet (a
// `baseId` reads as a weapon too). Warnings: the exit code stays.
// The rule is the app's own (`faceCategory`): the item's own face differs from the face of its category alone.
import { faceCategory } from '../src/modules/inventory/playerFace.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** One note per item with a `weapon` block and no `baseId`, in a magic category that is no weapon's and no ammunition's. */
export function hiddenWeaponNotes(file) {
  if (!isObject(file) || !Array.isArray(file.items)) return [];
  return file.items.flatMap((item) => {
    if (!isObject(item) || !isText(item.category)) return [];
    const plain = faceCategory(item.category);
    if (faceCategory(item.category, item) === plain) return [];
    const label = isText(item.id) ? item.id : isText(item.name) ? item.name : '(no id)';
    return [
      `items: "${label}": a "weapon" block in the category "${item.category}", with no "baseId". While its magic is hidden, players see it as a weapon, and a plain "${plain}" thing may not look like one, which can tell them it is magic. If it is a weapon, give it a weapon category ("magic-weapon"). If it is gear that can be used as one, leave it: the format can't say so yet.`,
    ];
  });
}
