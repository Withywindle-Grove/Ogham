// The import notes a supplement is expected to bring (spec supplement-import, ticket #320; I4, user stories 20 and 21;
// ⚑ B-3 ruled A: the tag, this list and the checker's grouping; the app's folded line waits for its page, 58-7).
// Each note the reader writes is tagged expected or not: expected when a line of the list below matches it, a known
// interim (a part the app reads at a later release) or a need the supplement's base pack meets. Every other note is
// real, so a fault the Pack Creator must fix is never folded away. The checker (scripts/check-pack.mjs) prints "Good to
// know" grouped by this tag: the real notes first, then one line with the count, then the expected ones. Pure.
import { BRAND } from '../../brand.ts';

/**
 * Parts of a pack file that 07 defines and the app's importer doesn't read yet. `sheetFields` (sr-10) is a checker's
 * list, never imported: the checker reads it (scripts/pack-sheet-fields.mjs). `overlays` and `modifications` (M6-13)
 * are read by the app later; the checker reads their shape now (scripts/pack-monster-overlay.mjs, fi-5). The checker
 * leaves the reader's "isn't a part" note on them out (scripts/pack-format.mjs re-exports this list).
 */
export const FORMAT_ONLY_PARTS = ['sheetFields', 'overlays', 'modifications'];

/** One line of the expected list: a kind of note the reader writes, and why it is expected. */
export interface ExpectedNote {
  id: string;
  why: string;
  matches: RegExp;
}

const app = BRAND.appName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The expected list. Each line has a test that the reader can write a note it matches (expectedNotes.test.ts), so a
 * reader's words changed under it fail there. A note this list doesn't name is real.
 */
export const EXPECTED_NOTES: readonly ExpectedNote[] = [
  {
    id: 'format-only-part',
    why: 'a part the format defines and the app reads at a later release; left out until then (07)',
    matches: new RegExp(`^"(${FORMAT_ONLY_PARTS.join('|')})" isn't a part ${app} knows; it was left out\\.$`),
  },
  {
    id: 'race-in-another-pack',
    why: "a class reaching the base pack's races (pg-2): checked alone, each race id is another pack's",
    matches: /^classes: "[^"]+": raceMaxLevels names "[^"]+", which isn't one of this pack's races\. Another attached pack must supply it\b/,
  },
  {
    id: 'races-in-another-pack',
    why: "a creation method needing a race in a pack with no races of its own: the base pack's races serve",
    matches: /: says a race is required, but this pack has no races\. Another attached pack must supply them, or the race step is skipped\.$/,
  },
];

/** Whether the list names this note as expected. */
export const isExpectedNote = (note: string): boolean => EXPECTED_NOTES.some((line) => line.matches.test(note));

/** An import note with its tag. */
export interface ImportNote {
  text: string;
  expected: boolean;
}

/** The reader's notes, each tagged expected or not, in the order read. */
export const tagImportNotes = (notes: readonly string[]): ImportNote[] => notes.map((text) => ({ text, expected: isExpectedNote(text) }));

/** The notes grouped as they are shown: the real ones, then the expected ones, each in the order read. */
export function groupImportNotes(notes: readonly string[], expected: (note: string) => boolean = isExpectedNote): { real: string[]; expected: string[] } {
  return { real: notes.filter((note) => !expected(note)), expected: notes.filter(expected) };
}

/** The one line over the expected notes, with their count (p58-9: "23 expected notes"). */
export const expectedNotesHead = (count: number): string => `${count} expected ${count === 1 ? 'note' : 'notes'}`;
