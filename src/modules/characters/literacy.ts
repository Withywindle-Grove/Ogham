// A class's own literacy (#2594): a class whose book says that it cannot read, whatever the score, says so in
// `classes[].literacy: { value, toLevel? }` (07, Creation rules as data). `value` is the literacy in the words the
// score's table uses, `toLevel` the last level it holds at; after it the score decides again. Pure.
import { possessive } from '../../core/nameWords.ts';
import type { Filled } from '../library/fills.ts';
import { plainTrimmed } from '../library/linkMarks.ts';
import { filledAt } from './whoTheyAre.ts';

type Data = Record<string, unknown>;
const isRecord = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value);
const ofRow = (row: unknown): string => (isRecord(row) ? plainTrimmed(row.literacy) : '');

const FILL = /^abilityModifiers\.([^.]+)\.literacy$/;

/** Whether a field's fill is the literacy a score gives. */
export const isLiteracyFill = (fill: string | null | undefined): boolean => FILL.test(fill?.trim() ?? '');

/** The class's own literacy, or null when the pack gives none the app can read. */
function ownLiteracy(klass: Data | null): { value: string; toLevel: number | null } | null {
  const own = klass?.literacy;
  const value = ofRow({ literacy: isRecord(own) ? own.value : undefined });
  if (!isRecord(own) || !value) return null;
  return { value, toLevel: typeof own.toLevel === 'number' ? own.toLevel : null };
}

/** The class's own literacy in force at a level; null where the score decides. */
export function classLiteracyAt(klass: Data | null, level: number): string | null {
  const own = ownLiteracy(klass);
  return own && (own.toLevel === null || level <= own.toLevel) ? own.value : null;
}

/** Whose a class's own literacy is, for the Breakdown and the score's pop-up: "Mire Reaver’s own at level 1". */
export const ownLiteracyWords = (className: string | null | undefined, level: number): string => `${possessive(className || 'your class')} own at level ${level}`;

/**
 * The literacy the fields show, by fill name, for a class with a literacy of its own: the class's while it holds, else
 * the score's. Empty for any other class, whose literacy is read from the score's row as before.
 */
export function literacyFills(fields: readonly { fill: string | null }[], filled: Filled, klass: Data | null, level: number): Filled {
  if (!ownLiteracy(klass)) return {};
  const out: Filled = {};
  for (const { fill } of fields) {
    const name = fill?.trim() ?? '';
    if (!isLiteracyFill(name)) continue;
    const value = classLiteracyAt(klass, level) ?? filledAt(filled, name);
    if (value !== undefined) out[name] = value;
  }
  return out;
}

/**
 * Whether a literacy field's saved value gives way to the rules, for a class with a literacy of its own. Creation saves
 * what the rules filled in the same field, so only a value with its mark (`edited`) was surely typed. The mark is newer
 * than some characters: an unmarked word that neither the class nor the score's table gives was typed too, and stays.
 * A hidden field's value is the GM's own.
 */
export function literacyFollowsRules(field: { key: string; fill: string | null; hidden: boolean }, saved: unknown, edited: readonly string[], klass: Data | null, rulesSets: readonly Data[]): boolean {
  const own = ownLiteracy(klass);
  const ability = FILL.exec(field.fill?.trim() ?? '')?.[1];
  if (!own || !ability || field.hidden) return false;
  const word = plainTrimmed(saved).toLowerCase();
  if (!word) return true;
  if (edited.includes(field.key)) return false;
  const rows = rulesSets.flatMap((rules) => {
    const table = isRecord(rules.abilityModifiers) ? rules.abilityModifiers[ability] : undefined;
    return Array.isArray(table) ? table.map(ofRow) : [];
  });
  return [own.value, ...rows].some((given) => given.toLowerCase() === word);
}
