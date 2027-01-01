// Which of the sheet's saved values give way to the rules in force (#2594, #2629). Creation saves what the rules filled in
// the same fields that a person types in, so a saved figure may be nobody's typing, and it must not stand still at the
// next level. The saves, the skills and the title have their own way (typedFigures.ts). Pure.
import { classFiguresTo, showFilled, type Filled } from '../library/fills.ts';
import type { FieldDefinition } from './fields.ts';
import { madeFreeform } from './freeform.ts';
import { literacyFollowsRules } from './literacy.ts';
import { isClassFigureFill } from './typedFigures.ts';

type Data = Record<string, unknown>;
const isRecord = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value);
const empty = (value: unknown) => value === undefined || value === null || value === '';

/** Whose sheet it is, as far as its saved figures go. */
interface SavedBy {
  /** The fields with the mark of a figure typed by hand (`actors.edited_fields`). */
  edited: readonly string[];
  creation: unknown;
  klass: Data | null;
  level: number;
  rulesSets: readonly Data[];
}

/** A figure as it compares: "+1", "1" and 1 are one figure. */
const plain = (value: unknown) => String(value).trim().replace(/^−/, '-').replace(/^\+/, '').toLowerCase();

/**
 * Whether a saved attack figure or hit dice is the class's own, saved by creation: it has no mark, and the class gives it
 * at this level or a lower one, in either armour class style. The mark is newer than some characters: any other figure
 * with no mark, such as one better than the class's, was typed, and stays. So do a Freeform character's figures, which are the player's own (#2403), and a
 * hidden field's, which is the GM's.
 */
function classFigureFollowsRules(field: Pick<FieldDefinition, 'key' | 'fill' | 'hidden'>, saved: unknown, { edited, creation, klass, level }: SavedBy): boolean {
  if (field.hidden || !isClassFigureFill(field.fill) || edited.includes(field.key) || madeFreeform(creation)) return false;
  return classFiguresTo(klass, level, field.fill?.trim() === 'hitDice' ? 'hitDice' : 'attack').some((figure) => plain(figure) === plain(saved));
}

/**
 * The fields' values as the sheet shows them: what is saved, with what the rules fill in an empty field and in one whose
 * saved value gives way to them. `byRules` names the fields of the second kind: nobody typed what they hold.
 */
export function valuesByRules(
  fieldDefs: readonly FieldDefinition[],
  fields: unknown,
  who: SavedBy,
  fills: { filled: Filled; links: ReadonlyMap<string, string> } | null,
  race: string | null,
): { values: Data; byRules: ReadonlySet<string> } {
  const values: Data = { ...(isRecord(fields) ? fields : {}) };
  const byRules = new Set<string>();
  for (const f of fieldDefs) {
    const link = fills?.links.get(f.key);
    const filled = link && fills ? fills.filled[link] : undefined;
    const saved = values[f.key];
    if (!empty(saved)) {
      if (!literacyFollowsRules(f, saved, who.edited, who.klass, who.rulesSets) && (empty(filled) || !classFigureFollowsRules(f, saved, who))) continue;
      byRules.add(f.key);
    }
    if (filled !== undefined && !empty(filled)) values[f.key] = showFilled(filled);
    else if (race && /^race$/i.test(f.key)) values[f.key] = race;
  }
  return { values, byRules };
}

/** The figure a person typed in a field, as words; null with none, or with one that the rules gave. */
export function typedFigureOf(field: Pick<FieldDefinition, 'key'> | undefined, fields: unknown, byRules: ReadonlySet<string>): string | null {
  const saved = field && isRecord(fields) && !byRules.has(field.key) ? fields[field.key] : undefined;
  return typeof saved === 'string' || typeof saved === 'number' ? String(saved) : null;
}
