// An ability's words for the level-up preview's Read (#2021), as the pack writes them: the blocks of its note, its plain
// words with their styles and links, or the new words of a level just reached (#2641). Pure.
import { rowAtLevel } from '../library/byLevel.ts';
import { readTraitNote, type RuleTextBlocks } from '../library/ruleText.ts';

/** A text as the pack writes it, its styles and links kept; '' for none. */
const written = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The new words an ability's own table writes for a level just reached (`byLevel[].note`, #2641), as written; '' for none. */
export const newWords = (rows: unknown, from: number, to: number): string => {
  const row = rowAtLevel(rows, to);
  return row && row.level > from ? written(row.note) : '';
};

/** What Read sets out: a note in blocks that has words, as the sheet's own entry does (`traitsOf`), else the plain words. */
export function readWords(a: Record<string, unknown>): RuleTextBlocks | string {
  const note = readTraitNote(a.note);
  return (note.words && note.blocks) || note.words || written(a.notes) || written(a.blurb);
}
