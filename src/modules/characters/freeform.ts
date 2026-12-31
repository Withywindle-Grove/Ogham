// The Freeform page (#2403; page 106, frame 106-6a; crs-10, crs-11): what it asks for, in the groups of the setting's
// sheet layout. The page draws this list and nothing else, so the printed sheet (#2485) is another source for the same list.
import type { FieldDefinition } from './fields.ts';
import { isMovementFill } from './movement.ts';
import { holdsAbility } from './scores.ts';

/** One thing the page asks for: the character's own, or a field of the campaign. */
export type FreeformBox = { ask: 'name' | 'kindred' | 'class' | 'portrait' | 'hp' | 'level' | 'backstory' } | { ask: 'field'; field: FieldDefinition };

/** One raised tile. */
export interface FreeformGroup {
  /** The layout's group name, for a screen reader only (its heading goes, 106-6a); '' for the character's own boxes. */
  name: string;
  boxes: FreeformBox[];
  /** On a tablet it stands at the right of the group before it. */
  beside: boolean;
}

/** A number: a box with its name under it. Everything else is a line to write on. A speed is typed as words and is a figure. */
export const isFigureBox = (box: FreeformBox): boolean => box.ask === 'hp' || box.ask === 'level' || (box.ask === 'field' && (box.field.type === 'number' || isMovementFill(box.field.fill)));

/** Two tiles of figures share a row while each has this many boxes or fewer. */
const SHORT = 3;
const isShort = (group: FreeformGroup) => group.boxes.length <= SHORT && group.boxes.every(isFigureBox);

/**
 * The groups in order: who they are, the portrait beside it, then the layout's groups by their first field, with the hit
 * points and the level after the scores (first, where no field holds a score), and the backstory last. Fields with no
 * group share one tile, in the place of the first of them.
 */
export function freeformGroups({ fields, abilities, asks }: {
  /** The campaign's fields that this character has, in the GM's order. */
  fields: readonly FieldDefinition[];
  /** The setting's ability keys; none without a pack. */
  abilities: readonly string[];
  /** What the pack and the campaign ask for besides. */
  asks: { kindred: boolean; class: boolean; hp: boolean };
}): FreeformGroup[] {
  const own = (boxes: Exclude<FreeformBox['ask'], 'field'>[], beside = false): FreeformGroup => ({ name: '', boxes: boxes.map((ask) => ({ ask })), beside });
  const layout = new Map<string, FieldDefinition[]>();
  for (const field of fields) {
    if (field.hidden) continue;
    const group = layout.get(field.group);
    if (group) group.push(field);
    else layout.set(field.group, [field]);
  }
  const holdsScores = (group: readonly FieldDefinition[]) => group.some((f) => abilities.some((a) => holdsAbility(f.key, a)));
  const middle: FreeformGroup[] = [...layout].map(([name, group]) => ({ name, boxes: group.map((field) => ({ ask: 'field', field })), beside: false }));
  middle.splice([...layout.values()].findIndex(holdsScores) + 1, 0, own(asks.hp ? ['hp', 'level'] : ['level']));
  for (const [at, group] of middle.entries()) {
    const before = middle[at - 1];
    group.beside = !!before && !before.beside && isShort(before) && isShort(group);
  }
  return [own(['name', ...(asks.kindred ? (['kindred'] as const) : []), ...(asks.class ? (['class'] as const) : [])]), own(['portrait'], true), ...middle, own(['backstory'])];
}

/**
 * Whether a character was typed on the Freeform page. With a class picked there it looks like a guided one, but no rule
 * was checked: nothing asks it for a patron, or offers it the starting shop.
 */
export const madeFreeform = (creation: unknown): boolean => typeof creation === 'object' && creation !== null && 'freeform' in creation && creation.freeform === true;
