/**
 * What an entry holds beyond the short line on its row (cef-9, creation-entry-format sitting A, 2026-12-06): its lead,
 * its description's paragraphs, its headings (chips or a ladder ride on a heading), its list, and a part after the
 * headings (`EntryPanel`'s `extra`: a class's level table, a kit's rolls, an item's lines). The source line alone is
 * not more: the empty entry shows it too.
 */
export interface EntryContent {
  lead?: unknown;
  description?: readonly unknown[];
  headings: readonly unknown[];
  list?: readonly unknown[];
  /** A part after the headings; anything React draws (not null, undefined, false or '') is more. */
  part?: unknown;
}

/**
 * Whether an entry has anything beyond its short line (cef-9). False exactly when the entry pop-up says "Your setting
 * says nothing more about …"; the pop-up and the row's ⓘ both read it, so the two never disagree.
 */
export function entryHasMore({ lead, description, headings, list, part }: EntryContent): boolean {
  return headings.length > 0 || !!list?.length || !!lead || !!description?.length || !!part;
}
