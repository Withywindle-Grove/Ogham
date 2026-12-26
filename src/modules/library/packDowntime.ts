// A pack's top-level `downtime` section (07, Downtime; #1738): read by the importer and kept whole with the pack. It is
// stored in the pack's extra_meta, which every member of a campaign using the pack can read, so an activity that keeps
// something from players is left out, and said (hard rule 5): the database can't yet hide a part of it. A link mark in it
// is kept as its words alone, so that nobody reads the kind and the id it names. Pure.
import { plainLinks } from './linkMarks.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether an activity is, in part or whole, the GM's: a `gmOnly` mark, or a track whose unreached steps are secret (dt-47). */
function keepsSecrets(activity: unknown): boolean {
  if (!isRecord(activity)) return false;
  const mark = activity.gmOnly;
  const marked = mark !== undefined && mark !== false && !(Array.isArray(mark) && mark.length === 0);
  const progress = activity.progress;
  return marked || (isRecord(progress) && progress.secret !== undefined && progress.secret !== false);
}

/** A text without link marks: each as its words, and what is left of one that never closed cut out (as private.plain_link_text). */
const unmarked = (text: string): string => plainLinks(text).replace(/\[\[[A-Za-z]+:\s*[^\]\s]*(\]\])?/g, '');

/** A value with every text in it unmarked, the names of its fields too. */
function plainWithin(value: unknown): unknown {
  if (typeof value === 'string') return unmarked(value);
  if (Array.isArray(value)) return value.map(plainWithin);
  return isRecord(value) ? plainRecord(value) : value;
}
const plainRecord = (value: Record<string, unknown>) => Object.fromEntries(Object.entries(value).map(([key, inner]) => [unmarked(key), plainWithin(inner)]));

/** The kept part of the section with its marks as words, and the notes, with one more where it had a mark. */
function stored(kept: Record<string, unknown>, notes: string[]) {
  const downtime = plainRecord(kept);
  if (JSON.stringify(downtime) !== JSON.stringify(kept)) notes.push('downtime: its link marks were kept as plain words, because every player can read this section.');
  return { downtime, notes };
}

/** The section as kept (absent when the file has none, or one that isn't a section), and what was off, one line each. */
export function readDowntime(value: unknown): { downtime?: Record<string, unknown>; notes: string[] } {
  if (value === undefined) return { notes: [] };
  if (!isRecord(value)) return { notes: ['downtime: should be a section like { "activities": [ … ] }; it was left out.'] };
  const notes: string[] = [];
  if (value.activities === undefined) return stored(value, notes);
  if (!Array.isArray(value.activities)) {
    notes.push('downtime: activities should be a list; it was left out.');
    return stored(Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'activities')), notes);
  }
  const activities = value.activities.filter((activity, i) => {
    if (!keepsSecrets(activity)) return true;
    const id = isRecord(activity) && typeof activity.id === 'string' && activity.id.trim() ? `"${activity.id.trim()}"` : `${i + 1}`;
    notes.push(`downtime: activity ${id} keeps something from players (gmOnly, or secret steps), which the app can't hide yet; it was left out.`);
    return false;
  });
  return stored({ ...value, activities }, notes);
}
