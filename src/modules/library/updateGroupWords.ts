// The grouped Update preview's words (spec update-at-scale D4, ticket #384; frames 58-4 and 58-5 of december/58,
// approved 2026-12-02; C-I1, A-I2, A-F7, p58-10, p58-12). The groups are `changesByKind`'s (#380), the places
// `placesRefreshed`'s (#381), the changelog `changelogBetween`'s (#383); this file only words them. Pure.
import type { KindChanges } from './changesByKind.ts';
import type { ChangelogEntry } from './keptParts.ts';

/** 9999 → "9,999". */
const count = (n: number): string => n.toLocaleString('en-GB');
const listWords = (names: readonly string[]): string => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** A kind's row: its many word, its first letter capital ("Optional rules", "XP tables"). */
export const kindTitleWords = (words: KindChanges['words']): string => words[1].charAt(0).toUpperCase() + words[1].slice(1);

/** A kind's find field (critique 3): "Find an item", "Find a spell". */
export const findKindWords = (words: KindChanges['words']): string => `Find ${/^[aeiou]/i.test(words[0]) ? 'an' : 'a'} ${words[0]}`;

/** A kind's find that matches nothing (sdq-3, frame 74-B1): "No item matches “quill”.". */
export const noKindMatchWords = (words: KindChanges['words'], typed: string): string => `No ${words[0]} matches “${typed.trim()}”.`;

/** A kind's counts in a fixed order, 0 left out: "1 removed, 14 new, 40 reworded". */
export function kindCountWords(counts: KindChanges['counts']): string {
  return (['renamed', 'removed', 'new', 'reworded'] as const)
    .filter((key) => counts[key] > 0)
    .map((key) => `${count(counts[key])} ${key}`)
    .join(', ');
}

/** A rename's line under its new name: "was Lamp-bearer. Wren uses it." (a rename that kept its name, the users alone). */
export function renamedLineWords(from: string, to: string, users: readonly string[]): string {
  const uses = users.length === 0 ? '' : `${listWords(users)} ${users.length === 1 ? 'uses' : 'use'} it.`;
  if (from === to) return uses;
  return uses ? `was ${from}. ${uses}` : `was ${from}`;
}

/** "14 take the book’s new words". */
export const refreshedCountWords = (n: number): string => `${count(n)} ${n === 1 ? 'takes' : 'take'} the book’s new words`;

/** Where they are: up to three campaigns by name, more counted. */
export const refreshedWhereWords = (campaigns: readonly string[]): string => (campaigns.length > 3 ? `In ${count(campaigns.length)} campaigns` : `In ${listWords(campaigns)}`);

/** "Old notes emptied in 2" (#2472; 134-5), and its pop-up's title and ⓘ (134-6). */
export const emptiedCountWords = (n: number): string => `${EMPTIED_TITLE} in ${count(n)}`;
export const EMPTIED_TITLE = 'Old notes emptied';
export const EMPTIED_WHY = 'An older import copied lines of the book into your notes. The place’s page shows those lines itself now, so the copies go. A note with a word of yours in it stays.';

/** "2 keep your words". */
export const keptCountWords = (n: number): string => `${count(n)} ${n === 1 ? 'keeps' : 'keep'} your words`;

/** A kept place's line: its campaign, "Book’s words changed.", the parts players saw that keep theirs (p58-10), and its old notes emptied (#2472). */
export function keptLineWords(campaignName: string, shownKept: number, notesEmptied = false): string {
  const seen = shownKept > 0 ? ` ${count(shownKept)} ${shownKept === 1 ? 'part' : 'parts'} players saw kept.` : '';
  return `${campaignName}. Book’s words changed.${seen}${notesEmptied ? ` ${EMPTIED_TITLE}.` : ''}`;
}

/** A campaign whose GM is someone else (story 25). */
export const otherGmWords = (campaignName: string, gmName: string | null): string => `${campaignName} is run by ${gmName ?? 'another GM'}: its places stay as they are.`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The file's date (2026-11-28) as day and month, read as written (never through a time zone); null if unreadable. */
function dayMonth(date: string): { day: number; month: string } | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const month = parts ? MONTHS[Number(parts[2]) - 1] : undefined;
  return parts && month ? { day: Number(parts[3]), month } : null;
}

/** A changelog line's head: "28 November", or "Version 3.1" when it has no date. */
export function changelogDateWords(entry: ChangelogEntry): string {
  const at = dayMonth(entry.date);
  return at ? `${at.day} ${at.month}` : `Version ${entry.version}`;
}

/** The fold under the first three lines (p58-12): "4 more" and, where dated, "2 to 10 November". Newest first in. */
export function moreNotesWords(rest: readonly ChangelogEntry[]): { label: string; note?: string } {
  const label = `${count(rest.length)} more`;
  const dates = rest.map((e) => dayMonth(e.date)).filter((d) => d !== null);
  const newest = dates[0];
  const oldest = dates.at(-1);
  if (!newest || !oldest) return { label };
  if (dates.length === 1 || (newest.day === oldest.day && newest.month === oldest.month)) return { label, note: `${newest.day} ${newest.month}` };
  return { label, note: oldest.month === newest.month ? `${oldest.day} to ${newest.day} ${newest.month}` : `${oldest.day} ${oldest.month} to ${newest.day} ${newest.month}` };
}
