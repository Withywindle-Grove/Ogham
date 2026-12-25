// A pack's top-level `downtime` section (07, Downtime; #1738): read by the importer and kept whole with the pack. It is
// stored in the pack's extra_meta, which every member of a campaign using the pack can read, so an activity that keeps
// something from players is left out, and said (hard rule 5): the database can't yet hide a part of it. Pure.

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether an activity is, in part or whole, the GM's: a `gmOnly` mark, or a track whose unreached steps are secret (dt-47). */
function keepsSecrets(activity: unknown): boolean {
  if (!isRecord(activity)) return false;
  const mark = activity.gmOnly;
  const marked = mark !== undefined && mark !== false && !(Array.isArray(mark) && mark.length === 0);
  const progress = activity.progress;
  return marked || (isRecord(progress) && progress.secret !== undefined && progress.secret !== false);
}

/** The section as kept (absent when the file has none, or one that isn't a section), and what was off, one line each. */
export function readDowntime(value: unknown): { downtime?: Record<string, unknown>; notes: string[] } {
  if (value === undefined) return { notes: [] };
  if (!isRecord(value)) return { notes: ['downtime: should be a section like { "activities": [ … ] }; it was left out.'] };
  const notes: string[] = [];
  if (value.activities === undefined) return { downtime: value, notes };
  if (!Array.isArray(value.activities)) {
    notes.push('downtime: activities should be a list; it was left out.');
    return { downtime: Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'activities')), notes };
  }
  const activities = value.activities.filter((activity, i) => {
    if (!keepsSecrets(activity)) return true;
    const id = isRecord(activity) && typeof activity.id === 'string' && activity.id.trim() ? `"${activity.id.trim()}"` : `${i + 1}`;
    notes.push(`downtime: activity ${id} keeps something from players (gmOnly, or secret steps), which the app can't hide yet; it was left out.`);
    return false;
  });
  return { downtime: { ...value, activities }, notes };
}
