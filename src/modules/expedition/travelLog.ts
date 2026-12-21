// The expedition module's travel and activity lines (LW7, #1522; spec log-words-rest, "LW6 to LW11"): moved word for
// word from core's describeEntry. Each command names its sentence here on its definition (`describe`). The helpers
// only these lines use moved with them.
import type { LogEntry, LogEvent, LogSentence } from '../../core/events.ts';
import { possessive } from '../../core/nameWords.ts';
import { groupName } from '../../core/partyGroups.ts';
import { TRAVEL_PLACE_WORDS } from '../../core/travelWords.ts';
import { placeFromEntry } from './placeLog.ts';

/** The entry's main change, and its values before and after (an empty object for none). */
const changeOf = (entry: LogEntry) => ({ main: entry.main, before: entry.main.before ?? {}, after: entry.main.after ?? {} });

// Travel (M5b step 1): the group a travel row is for. A change's values don't repeat the group, so the line's own
// group (fm-1) says which it was.
const travelGroup = (row: Record<string, unknown>, event?: LogEvent) => {
  const group = typeof row.group_number === 'number' ? row.group_number : (event?.groupNumber ?? null);
  return group !== null && group !== 1 ? groupName(group) : 'the party';
};

// The place a group is entering, by name (fm-1), as it was `before` or `after` the change. The GM's own name for it
// is in the GM-only part of the travel row (travel_group_secrets), whose line only the GM's log holds; the travel
// row itself holds what the group's players may read: the place's players' name once it has been shown to them, else
// nothing, and the line then says "the next place". (A travel line older than fm-1 is the GM's alone and names the
// place in the travel row.)
const enteringName = (entry: LogEntry, which: 'before' | 'after', row: Record<string, unknown>): string | null => {
  const kept = entry.events.find((e) => e.targetTable === 'travel_group_secrets')?.[which];
  const gmName = typeof kept?.pending_place_name === 'string' && kept.pending_place_name ? kept.pending_place_name : null;
  return gmName ?? (typeof row.pending_place_name === 'string' && row.pending_place_name ? row.pending_place_name : null);
};

// The log doesn't know the pack's unit word: points.
const unitWord = () => 'points';

/** The entry's travel row: the main event when it is one, else the first in the entry, else the main event. */
const travelRow = (entry: LogEntry) => {
  const { main } = entry;
  return main.targetTable === 'travel_groups' ? main : (entry.events.find((e) => e.targetTable === 'travel_groups') ?? main);
};

// Travel (M5b step 1; S1–S4, D4, D7, D8): the group's lines (fm-1: its players when the line was written, and the
// GM). The main event is the group's travel row; a move that arrives also moves the group's place on (its own rows in
// the entry, the GM's alone). The place being entered: enteringName, above.
export const dayStartSentence: LogSentence = (entry, { by }) => {
  const row = travelRow(entry);
  const now = row.after ?? {};
  const was = row.before;
  const group = travelGroup(now, row);
  const dayNo = typeof now.day === 'number' ? now.day + 1 : null;
  const parts = [`started day ${dayNo ?? '?'} for ${group}: ${String(now.total ?? 0)} ${unitWord()}`];
  if (was) {
    const unused = Math.max(0, Number(was.total ?? 0) - Number(was.spent ?? 0));
    if (unused > 0) parts.push(`${unused} unused lost yesterday`);
    // Points were owed and none are now: the group arrived. Some still are: say how many.
    if (typeof was.pending_owed === 'number' && now.pending_owed === null) parts.push(TRAVEL_PLACE_WORDS.arrived(enteringName(entry, 'before', was)));
    else if (typeof now.pending_owed === 'number') parts.push(TRAVEL_PLACE_WORDS.owed(now.pending_owed, enteringName(entry, 'after', now)));
  }
  return by(parts.join(', '));
};

export const travelMoveSentence: LogSentence = (entry, words) => {
  const row = travelRow(entry);
  const now = row.after ?? {};
  const was = row.before ?? {};
  const group = travelGroup(now, row);
  // A new Move… over an owed one at the same cost (review of #628): what's owed doesn't change, so it isn't among
  // the change's values; the place, terrain or route being entered is (or the GM's part of the row, in the GM's log).
  const owedChanged = 'pending_owed' in now || 'pending_owed' in was;
  const enteringChanged =
    entry.events.some((e) => e.targetTable === 'travel_group_secrets') ||
    ['pending_place_name', 'pending_place_id', 'pending_terrain_id', 'pending_route_id'].some((key) => key in now || key in was);
  if (!owedChanged && enteringChanged) return words.by(TRAVEL_PLACE_WORDS.rerouted(group, enteringName(entry, 'before', was), enteringName(entry, 'after', now)));
  const cost = Number(now.spent ?? 0) - Number(was.spent ?? 0) + Number(now.pending_owed ?? 0);
  const parts: string[] = [];
  const place = placeFromEntry(entry, words);
  if (typeof now.pending_owed === 'number') parts.push(TRAVEL_PLACE_WORDS.entering(group, now.pending_owed, enteringName(entry, 'after', now)));
  else parts.push(`moved ${group}${place ? ` into ${place}` : ''}, ${cost} ${unitWord()}`);
  if (typeof was.pending_owed === 'number') parts.push(TRAVEL_PLACE_WORDS.dropped(was.pending_owed, enteringName(entry, 'before', was)));
  return words.by(parts.join(', '));
};

export const setBudgetSentence: LogSentence = (entry, { by }) => {
  const { main, after } = changeOf(entry);
  return by(`set ${travelGroup(after, main)}'s ${unitWord()} to ${String(after.total ?? 0)}${after.pace && after.pace !== 'foot' ? ` (${after.pace === 'riding' ? 'riding' : 'by cart'})` : ''}`);
};

export const forceMarchSentence: LogSentence = (entry, { by }) => {
  const row = travelRow(entry);
  const added = Number(row.after?.total ?? 0) - Number(row.before?.total ?? 0);
  return by(`forced the march with ${travelGroup(row.after ?? {}, row)}: +${added} ${unitWord()}, rest due this evening`);
};

export const spendDaySentence: LogSentence = (entry, { by }) => {
  const { main, before, after } = changeOf(entry);
  const used = Number(after.spent ?? 0) - Number(before.spent ?? 0);
  return by(`spent the day looking with ${travelGroup(after, main)}, ${used} ${unitWord()}`);
};

export const lostSetSentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  return by(`marked ${travelGroup(after)} lost${after.note ? `: ${String(after.note)}` : ''}`);
};

export const lostRollSentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  return by(`entered the recovery roll for ${travelGroup(after)}: ${String(after.roll ?? '')}`);
};

export const lostResolveSentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  return by(after.found_day !== null && after.found_day !== undefined ? `said ${travelGroup(after)} found the way` : `said ${travelGroup(after)} is still lost`);
};

// Activities (M5b step 3, D3, S4-8): one line per activity done, everyone's: who acted, what it cost, what was found
// and by whom (the run row is the main event; the travel row and the yield's line share its request).
// An activity undone (its own undo): the run marked undone, the yield out of the pack, the points back.
export const undoActivitySentence: LogSentence = (entry, { by }) => {
  const { main, after } = changeOf(entry);
  return by(`undid ${String((main.targetTable === 'activity_runs' ? after : (entry.events.find((e) => e.targetTable === 'activity_runs')?.after ?? {})).activity_name ?? 'an activity')}`);
};

export const activitySentence: LogSentence = (entry, { by, names, named }) => {
  const run = entry.events.find((e) => e.targetTable === 'activity_runs' && e.before === null)?.after ?? changeOf(entry).after;
  const actors = Array.isArray(run.actor_ids) ? run.actor_ids.map((id) => named(names.characters, id, 'someone')) : [];
  const parts = [`${String(run.activity_name ?? 'an activity')}${actors.length > 0 ? ` (${actors.join(', ')})` : ''}`];
  if (run.outcome === 'failed') parts.push('it didn’t work');
  const spent = Number(run.spent ?? 0);
  if (spent > 0) parts.push(`${spent} ${unitWord()}`);
  const qty = Number(run.yield_qty ?? 0);
  if (qty > 0) parts.push(`${qty} ${String(run.yield_name ?? 'items')} → ${possessive(named(names.characters, run.finder_id, 'the finder'))} pack`);
  return by(`did ${parts.join(', ')}`);
};
