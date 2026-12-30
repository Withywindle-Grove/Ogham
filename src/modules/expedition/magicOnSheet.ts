// A magic item of a treasure entry or a held line, as the GM's sheet and lists say it (97-G31; #1674, #2090): one place
// for a place's treasure, what a person holds and an encounter's.
import { plainLinks } from '../library/linkMarks.ts';
import { magicRowsOf, type MagicRows } from '../library/magicRows.ts';
import { magicItemOf } from './placeFromPack.ts';

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** A magic item as the GM reads it on lists and on its own sheet; the pack's `source` is not in it. */
export interface MagicOnSheet {
  /** All it does, as a list's row says it. */
  does: string;
  /** Its rows, each with its eye (97-G31); null for an older pack's, with one text. */
  rows: MagicRows | null;
  /** What stands beside its name: with rows its own words stand in them, so only what the pack says beside them. */
  words: string;
}

/** The magic item a treasure entry or a held line carries, for its sheet; null as `magicItemOf` is. */
export function magicOnSheet(line: Record<string, unknown>): MagicOnSheet | null {
  const does = magicItemOf(line)?.text;
  if (!does) return null;
  const rows = magicRowsOf(line);
  const { text: own, noticed } = line.magicItem as Record<string, unknown>;
  return { does, rows, words: rows ? plainLinks(text(own)) || plainLinks(text(noticed)) : does };
}

/** A held line's magic item (`HeldThing.magic`): its truth, and its own sheet's words; null as `magicItemOf` is. */
export function heldMagicOf(line: Record<string, unknown>) {
  const truth = magicItemOf(line);
  const sheet = magicOnSheet(line);
  return truth && sheet ? { ...truth, sheet } : null;
}

/**
 * Whether the database's rows are this item's (#2090): the campaign may have a table twice, and the sheet reads the one
 * by the campaign's order while the eyes read the place's own pack's. A row shown before keeps the words of then, so
 * only its id counts; a row not shown must have the words the GM reads beside its eye.
 */
export const sameRows = (book: MagicRows, read: readonly { id: string; text: string; shown: boolean }[]): boolean =>
  book.rows.every((row, at) => read[at]?.id === row.id && (read[at].shown || oneSpaced(read[at].text) === oneSpaced(row.text)));

const oneSpaced = (words: string): string => words.replace(/\s+/g, ' ').trim();
