// What a gallery specimen's Option row passes as its entry (cef-9, #709): the entry the row's ⓘ opens has something
// beyond its short line (a heading), so the specimen draws the ⓘ, as the app's rows with a full entry do. A specimen of
// the row without an ⓘ passes `{ headings: [] }` instead. Invented content only.
import type { EntryContent } from '../ui/entryHasMore.ts';

export const SPECIMEN_ENTRY: EntryContent = { headings: [{ title: 'Advantages', lines: ['A line the entry says.'] }] };
