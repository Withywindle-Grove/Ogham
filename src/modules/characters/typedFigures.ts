// The saves, skills and title somebody typed over the setting's figure in Edit (#1846, #1057; docs/specs/player-tab.md,
// PLT11). Creation stores what the rules filled in the same fields, so a value counts as typed only with its mark in the
// character's edited fields, as a speed's does (mv-2): one with no mark follows the rules in force.
import type { Filled } from '../library/fills.ts';

/** What is typed, by the fill it stands over ("saves.mire", "skills.hark", "title"). */
export type TypedFigures = Readonly<Record<string, string | number>>;

/** Whether a field's fill is a save, a skill or the title. */
export const isTypedOverFill = (fill: string | null | undefined): boolean => /^(saves|skills)\..|^title$/.test(fill?.trim() ?? '');

/** Whether a field's fill is the attack figure or the hit dice, which the class gives at each level (savedFigures.ts). */
export const isClassFigureFill = (fill: string | null | undefined): boolean => /^(attack|hitDice)$/.test(fill?.trim() ?? '');

/** What the character's sheet has typed over its figures. A hidden field gives nothing: its value is the GM's alone. */
export function typedFigures(fieldDefs: readonly { key: string; fill: string | null; hidden: boolean }[], fields: unknown, edited: readonly string[]): TypedFigures {
  const values = typeof fields === 'object' && fields !== null ? (fields as Record<string, unknown>) : {};
  const typed: Record<string, string | number> = {};
  for (const { key, fill, hidden } of fieldDefs) {
    const name = fill?.trim() ?? '';
    const value = values[key];
    if (hidden || !isTypedOverFill(name) || !edited.includes(key) || Object.hasOwn(typed, name)) continue;
    if (typeof value === 'number') typed[name] = value;
    // A figure kept in a text field is still a number: a skill's chance is worked out from it.
    else if (typeof value === 'string' && value.trim()) typed[name] = /^-?\d+$/.test(value.trim()) ? Number(value) : value.trim();
  }
  return typed;
}

/** The figures as the sheet shows them: the setting's, with what is typed over them. */
export const withTyped = (filled: Filled, typed: TypedFigures = {}): Filled => ({ ...filled, ...typed });
