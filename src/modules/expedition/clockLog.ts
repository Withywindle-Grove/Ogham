// The expedition module's clock and party log lines (LW6, #1521; spec log-words-rest, "LW6 to LW11"): moved word for
// word from core's describeEntry. Each command names its sentence here on its definition (`describe`); the kinds no
// command is named for (a light burnt out, a status's timer ended, a rest applied or taken with the clock) are given
// by registerExpedition through `registerKind`. The helpers only these lines use moved with them.
import type { LogEntry, LogEvent, LogSentence, LogWords, TurnLineName } from '../../core/events.ts';
import { moveWords, readRows } from '../../core/marchingRows.ts';
import { METHOD_WORDS } from '../../core/moveWords.ts';
import { possessive } from '../../core/nameWords.ts';
import { groupWords } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { timeWords } from '../../core/timeWords.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { gaveWords } from './nightLog.ts';
import { burntOut, ranOutWords, restedNames, restRecord, timerEnds } from './ranOutLog.ts';
import { endedWords } from './townSwitches.ts';

/** The common player action whose line in the log names its place: the setting's action of this id (07 names the Doors ids the same way). */
const SEARCH_ACTION = 'search';

/** The entry's main change, and its values before and after (an empty object for none). */
const changeOf = (entry: LogEntry) => ({ main: entry.main, before: entry.main.before ?? {}, after: entry.main.after ?? {} });

/** How far a clock row moved, in words ("1 hour 10 minutes"). */
const moved = (entry: LogEntry) => {
  const { before, after } = changeOf(entry);
  return timeWords(Number(after.seconds ?? 0) - Number(before.seconds ?? 0));
};

/** The Player Actions lines among `ids` the reader may read (every member reads every line, sb-2); empty on a failed read. */
export async function loadTurnLineNames(db: Db, ids: readonly string[]): Promise<Map<string, TurnLineName>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await db.from('turn_actions').select('id, actor_id, action_name, words, place_id').in('id', [...ids]);
  if (error || !data) return new Map();
  return new Map(data.map((r) => [r.id, { actorId: r.actor_id, actionName: r.action_name, words: r.words ?? null, placeId: r.place_id ?? null }]));
}

/** The ids of the Player Actions lines a page's clock moves closed ("turn"), for `loadTurnLineNames`. */
export function turnLineIds(events: readonly LogEvent[]): string[] {
  return events.flatMap((e) => (e.targetTable === 'turn_actions' && e.targetId && e.after?.closed === 'turn' ? [e.targetId] : []));
}

// Next turn's Player Actions (#948, DT2): each line the clock closed, as the page read it; one the reader can't read is left out.
function turnWords(entry: LogEntry, { names, named }: LogWords): string {
  const done = entry.events.flatMap((e) => {
    const line = e.targetTable === 'turn_actions' && e.after?.closed === 'turn' && e.targetId ? names.turnLines?.get(e.targetId) : undefined;
    if (!line) return [];
    const what = line.words ? `${line.actionName}: “${line.words}”` : line.actionName;
    const place = line.placeId ? names.placeNames?.get(line.placeId) : undefined;
    return [`${named(names.characters, line.actorId, 'Someone')} (${place ? `${what}, ${place}` : what})`];
  });
  return done.length > 0 ? ` This turn: ${done.join('; ')}.` : '';
}

// KG-4: "showed the party what Wren's Restless does": which part of a status was shown or hidden, the status named
// as this reader sees it now (the GM's by its truth).
function statusPartWords(entry: LogEntry, { names }: LogWords, showing: boolean): string {
  const { main } = entry;
  const rows = entry.events.filter((e) => e.targetTable === 'character_statuses');
  const changed = (key: string) => rows.some((e) => e.after && key in e.after);
  const known = typeof main.targetId === 'string' ? names.statuses?.get(main.targetId) : undefined;
  const truth = typeof main.targetId === 'string' ? names.statusTruths?.get(main.targetId) : undefined;
  const whose = (what: string) => (known?.who ? `${possessive(known.who)} ${what}` : what);
  const named = rows.find((e) => e.after && 'name' in e.after);
  if (named) {
    // The name players see, then the true name: both were on the row, so the line is the same for every reader.
    const [seen, real] = showing ? [named.before?.name, named.after?.name] : [named.after?.name, named.before?.name];
    return `${showing ? 'showed the party:' : 'hid from the party that'} ${whose(String(seen ?? 'a status'))} is ${String(real ?? 'something')}`;
  }
  const status = whose(truth || known?.name || 'a status');
  // Nit 2 of the keep-pack-gaps review: a part whose show changes nothing on the status row (a length with no timer,
  // "Until rest") is read from the GM's own record of the parts shown, which only the GM's log holds.
  const record = entry.events.find((e) => e.targetTable === 'status_hidden_parts');
  const listed = (row: Record<string, unknown> | null | undefined) => (Array.isArray(row?.shown) ? row.shown.map(String) : []);
  const before = listed(record?.before);
  const now = listed(record?.after);
  const flipped = [...now.filter((p) => !before.includes(p)), ...before.filter((p) => !now.includes(p))][0] ?? '';
  const part =
    changed('note') || flipped === 'notes'
      ? `what ${status} does`
      : changed('secret') || flipped === 'duration'
        ? `how long ${status} lasts`
        : changed('levels') || flipped.startsWith('level:')
          ? `a level of ${status}`
          : `part of ${status}`;
  return `${showing ? 'showed the party' : 'hid from the party'} ${part}`;
}

/** The rests of an entry's character_rests rows, by name ("someone" for one not loaded). */
const restWhose = (entry: LogEntry, { names }: LogWords) =>
  entry.events.filter((e) => e.targetTable === 'character_rests').map((e) => (typeof e.targetId === 'string' ? names.rests?.get(e.targetId) : undefined) || 'someone');

// The clock (M5 step 7, 9; M5b step 6a, ST1; B13): each move says how far, and what ran out with it.
export const advanceSentence: LogSentence = (entry, words) => `${words.by(`moved the clock on ${moved(entry)}`)}${ranOutWords(entry, words)}${gaveWords(entry, words)}${turnWords(entry, words)}`;

// Next part of day (M5b step 6a, ST1): Simple, a third of the day.
export const partOfDaySentence: LogSentence = (entry, words) => `${words.by(`moved on to the next part of the day (${moved(entry)})`)}${ranOutWords(entry, words)}${gaveWords(entry, words)}`;

export const passDowntimeSentence: LogSentence = (entry, words) => `${words.by(`let ${moved(entry)} pass in downtime`)}${ranOutWords(entry, words)}`;

export const setTimeSentence: LogSentence = (entry, words) => {
  const { before, after } = changeOf(entry);
  const back = Number(after.seconds ?? 0) - Number(before.seconds ?? 0) < 0;
  return `${words.by(`set the clock ${back ? 'back' : 'on'} ${moved(entry)} (a correction)`)}${ranOutWords(entry, words)}`;
};

// The first day's start time (B13, ruled 2026-11-01): the setting and, on a clock that hadn't moved, the clock.
export const startTimeSentence: LogSentence = (entry, words) => {
  const setting = entry.events.find((e) => e.targetTable === 'campaigns')?.after?.settings;
  const start = setting && typeof setting === 'object' && !Array.isArray(setting) ? (setting as Record<string, unknown>).startTime : null;
  const hm = start && typeof start === 'object' && !Array.isArray(start) ? (start as Record<string, unknown>) : null;
  const at = hm && Number.isInteger(hm.hour) && Number.isInteger(hm.minute) ? ` to ${String(hm.hour).padStart(2, '0')}:${String(hm.minute).padStart(2, '0')}` : '';
  const clock = entry.events.find((e) => e.targetTable === 'campaign_clocks');
  return `${words.by(`set the first day's start time${at}${clock ? ', and the clock with it' : ''}`)}${ranOutWords(entry, words)}`;
};

// Lights (M5 step 7): lit, put out, Keep lit, refilled; and burnt out with the clock (in the Simple log, where the
// routine time step that burnt it out isn't shown).
export const lightSentence: LogSentence = (_entry, { by, lightName }) => by(`lit ${lightName()}`);
export const douseSentence: LogSentence = (_entry, { by, lightName }) => by(`put out ${lightName()}`);
export const keepLitSentence: LogSentence = (entry, { by, lightName }) => by(`switched Keep lit ${changeOf(entry).after.keep_lit === true ? 'on' : 'off'} for ${lightName()}`);
export const refillSentence: LogSentence = (_entry, { by, lightName }) => by(`refilled ${lightName()}`);
export const burnOutSentence: LogSentence = (entry, words) => {
  const { lightName, capital } = words;
  const out = burntOut(entry, words);
  const relit = entry.events.filter((e) => e.targetTable === 'character_lights' && e.type === 'light.burnOut' && e.after?.lit_at != null).map((e) => lightName(e));
  const parts = [out.length === 1 ? `${capital(out[0]!)} burnt out` : out.length > 1 ? `Burnt out: ${out.join(', ')}` : '', relit.length > 0 ? `Keep lit lit another: ${relit.join(', ')}` : ''];
  return `${parts.filter(Boolean).join('. ') || 'A light burnt out'}.`;
};

// Marching order (M5 step 8): every move, in the Simple log ("Sam moved Ash to the front."); a saved order used or
// saved, and the GM's lock.
export const marchingSentence: LogSentence = (entry, { by, names }) => {
  const { before, after } = changeOf(entry);
  const nameOf = (id: string) => names.characters.get(id) ?? 'someone';
  return 'rows' in after ? by(moveWords(readRows(before.rows), readRows(after.rows), nameOf)) : by('changed the marching order');
};
export const usePresetSentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  return by(`put the party in the saved order “${String(after.last_preset ?? before.last_preset ?? '').trim() || 'saved'}”`);
};
export const savePresetSentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  const saved = Array.isArray(after.presets) ? (after.presets as { name?: unknown }[]) : [];
  const was = new Set((Array.isArray(before.presets) ? (before.presets as { name?: unknown }[]) : []).map((p) => JSON.stringify(p)));
  const named = saved.find((p) => !was.has(JSON.stringify(p)))?.name;
  return by(`saved the marching order as “${typeof named === 'string' ? named : 'a preset'}”`);
};
export const deletePresetSentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  const kept = new Set((Array.isArray(after.presets) ? (after.presets as { name?: unknown }[]) : []).map((p) => JSON.stringify(p)));
  const gone = (Array.isArray(before.presets) ? (before.presets as { name?: unknown }[]) : []).find((p) => !kept.has(JSON.stringify(p)))?.name;
  return by(`deleted the saved order “${typeof gone === 'string' ? gone : 'saved'}”`);
};
export const lockSentence: LogSentence = (entry, { by }) => by(changeOf(entry).after.locked === true ? 'locked the marching order' : 'unlocked the marching order');

// Party groups (M5 step 8, DG14): Split the party and Join up.
export const groupSentence: LogSentence = (entry, { by, names }) => {
  const number = (row: Record<string, unknown> | null) => (row && typeof row.group_number === 'number' ? row.group_number : null);
  const changes = entry.events
    .filter((e) => e.targetTable === 'party_group_members')
    .map((e) => ({ id: e.targetId, before: number(e.before), after: number(e.after) }));
  return by(groupWords(entry.main.type as 'party.chooseGroup' | 'party.joinUp', changes, (id) => names.characters.get(id) ?? 'someone'));
};

// Statuses and rest (M5 step 9): put on, removed, stepped, ended by the clock; Rest this turn, Push on, rested.
export const addStatusSentence: LogSentence = (entry, { by, statusName }) => {
  // pp-17: "Which ward ends?" ends one status in the same request; the line names both ("put Lamp ward on Ada,
  // ending Mist ward on Bram").
  const all = entry.events.filter((e) => e.targetTable === 'character_statuses');
  const endedFor = all.filter((e) => e.before !== null && e.after?.ended_for != null);
  const touched = all.filter((e) => !endedFor.includes(e));
  const ending = endedFor.length > 0 ? `, ending ${endedFor.map((e) => statusName(e)).join(', ')}` : '';
  const stacked = touched.find((e) => e.before !== null && typeof e.after?.stacks === 'number');
  const words = touched.map((e) => statusName(e));
  const what = words.length > 1 ? words.join(', ') : (words[0] ?? statusName());
  if (entry.main.type === 'rest.pushOn') return by(`pushed on without rest: ${what}`);
  if (stacked && touched.length === 1) return by(`put ${what} on again (×${String(stacked.after!.stacks)})`);
  if (touched.length === 1 && touched[0]!.before !== null && 'level' in (touched[0]!.after ?? {})) return by(`stepped up ${what}`);
  return by(`put ${what}${ending}`);
};
export const removeStatusSentence: LogSentence = (entry, { by, statusName }) => by(`removed ${statusName(entry.main, 'from')}`);
export const stepStatusSentence: LogSentence = (entry, { by, statusName }) =>
  changeOf(entry).after.ended_at != null ? by(`stepped down ${statusName()}, which ends it`) : by(`changed the level of ${statusName()}`);
// The GM's time-left stepper (follow-up to the status rings): the time on the status itself, or its secret timer.
export const statusTimeSentence: LogSentence = (_entry, { by, statusName }) => by(`changed the time left of ${statusName()}`);
// KG-4 (spec keep-pack-gaps, page 83; P-6): a part of a secret condition's status shown to the party, or hidden again,
// in the toast's words. The part is read from what changed on the status row (#968): its name, its effect (`note`), its
// length (`secret`) or a level; else, on the GM's line, from the record of the parts shown. A players' line holds only
// what that row held.
export const statusPartSentence: LogSentence = (entry, words) => words.by(statusPartWords(entry, words, entry.main.type === 'status.show'));
export const timerEndSentence: LogSentence = (entry, words) => {
  const ended = timerEnds(entry, words);
  return ended.length > 0 ? `Ended with the clock: ${ended.join(', ')}.` : 'A status ended with the clock.';
};
export const chooseRestSentence: LogSentence = (entry, words) => {
  const list = restWhose(entry, words).join(', ') || 'someone';
  return changeOf(entry).after.chosen_at == null ? words.by(`said ${list} won't rest after all`) : words.by(`chose rest for ${list}`);
};
export const restAppliedSentence: LogSentence = (entry, words) => restRecord(entry, words) ?? 'A rest was applied.';
// "Moss’s group", not the "Moss’" that `possessive` gives: Francis ruled this one line (#1103, 22 Dec 2026).
export const callRestSentence: LogSentence = (entry, { by, named, names }) =>
  by(`called a rest for ${named(names.characters, String(entry.events.find((e) => e.targetTable === 'character_rests')?.after?.called_by ?? ''), 'the group')}’s group`);
export const answerRestSentence: LogSentence = (entry, words) => {
  const { after } = changeOf(entry);
  const list = restWhose(entry, words).join(', ') || 'someone';
  return after.chosen_at != null ? words.by(`answered Rest for ${list}`) : after.pushing_at != null ? words.by(`answered Push on for ${list}`) : words.by(`took back the rest answer for ${list}`);
};
export const restTakenSentence: LogSentence = (entry, words) => {
  const rested = restedNames(entry, words);
  return rested.length > 0 ? `Rested: ${rested.join(', ')}.` : 'They rested.';
};

// Sessions and the calendar. FX2-14 (B29): "set session 4 to session 2".
export const startSessionSentence: LogSentence = (entry, { by }) => by(`started session ${String(changeOf(entry).after.number ?? '')}`.trim());
export const endSessionSentence: LogSentence = (_entry, { by }) => by('ended the session');
export const sessionNumberSentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  return by(`set session ${String(before.number ?? '')} to session ${String(after.number ?? '')}`);
};
export const seasonNotNowSentence: LogSentence = (_entry, { by }) => by('left the season unset until the next session');

// Expeditions.
export const startExpeditionSentence: LogSentence = (entry, { by }) => {
  const made = entry.events.find((e) => e.targetTable === 'expeditions' && e.before === null)?.after ?? changeOf(entry).after;
  const went = Array.isArray(made.who_went) ? made.who_went.length : 0;
  // Where it started (DG1): only the GM's device gets the place's line (hidden means hidden), so only the GM reads it.
  const place = entry.events.find((e) => e.targetTable === 'expedition_places' && e.before === null)?.after?.name;
  return by(`started an expedition${typeof place === 'string' && place ? ` at ${place}` : ''}${went > 0 ? ` (${went === 1 ? '1 character' : `${went} characters`} went)` : ''}`);
};
// Fast travel (#2255): Start's own line, then the time on the road, from the clock's change in the same request.
export const fastTravelSentence: LogSentence = (entry, told) => {
  const clock = entry.events.find((e) => e.targetTable === 'campaign_clocks');
  const seconds = Number(clock?.after?.seconds ?? 0) - Number(clock?.before?.seconds ?? 0);
  const started = startExpeditionSentence(entry, told);
  return started && seconds > 0 ? started.replace(/\.$/, `, after ${timeWords(seconds)} on the road.`) : started;
};
const endedSentence = (entry: LogEntry, { by, names }: Parameters<LogSentence>[1], at = '') => {
  const change = entry.events.find((e) => e.targetTable === 'expeditions');
  const ended = change?.after ?? changeOf(entry).after;
  const summary = ended.summary && typeof ended.summary === 'object' ? (ended.summary as Record<string, unknown>) : {};
  // The party stays in Adventure (dt-2, M5b step 6a): Start downtime is its own line. A Yes to In a safe place?
  // (m8b-0 delivery 5) is folded in as the line is read, from the expedition as it is now (the events stay), and
  // only into an End that wasn't undone: after End, Undo, End again and Yes, the first End says nothing of safety.
  const undone = change ? names.undoneExpeditionChanges?.has(change.id) : false;
  const safe = change?.targetId && !undone && names.safeEnds?.has(change.targetId) ? ' in a safe place' : '';
  return typeof summary.seconds === 'number' ? by(`ended the expedition${at}${safe} after ${timeWords(summary.seconds)}`) : by(`ended the expedition${at}${safe}`);
};
export const endExpeditionSentence: LogSentence = (entry, told) => endedSentence(entry, told);
// End expedition at a place (#2251): End's own line, then the place, for a reader who may read it (names.placeNames; hidden means hidden).
export const endExpeditionAtSentence: LogSentence = (entry, told) => {
  const visit = entry.events.find((e) => e.targetTable === 'group_places' && e.before === null)?.after?.place_id;
  const place = typeof visit === 'string' ? told.names.placeNames?.get(visit) : undefined;
  return endedSentence(entry, told, place ? ` at ${place}` : '');
};
export const fullRestSentence: LogSentence = (_entry, { by }) => by('gave the party a full rest');
// Leave the dungeon's Use safe paths (of-5, sq-2).
export const safePathsSentence: LogSentence = (_entry, { by }) => by('led the party out by safe paths');
// The method by hand (EB7, elb-13 A): "changed the exploration method to Dungeon".
export const methodSentence: LogSentence = (entry, { by, names }) => {
  const { after } = changeOf(entry);
  return by(METHOD_WORDS.gmChanged(typeof after.mode === 'string' ? (names.modeNames?.get(after.mode) ?? null) : null));
};
// In a safe place? (m8b-0 delivery 5): the GM's answer, its own Verbose line.
export const safePlaceSentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  return by(after.ended_safe === true ? 'said the party ended in a safe place' : after.ended_safe === false ? 'said the party ended somewhere not safe' : 'took back the answer to In a safe place?');
};

// Start and End downtime (M5b step 6a; ST10, ST11 as split by dt-2).
export const startDowntimeSentence: LogSentence = (entry, { by }) => {
  // The town switches turn off with the move into Downtime (sw-3; the database does it in the same change).
  const town = entry.events.find((e) => e.targetTable === 'campaigns' && e.before && (e.before.out_day === true || e.before.active_night === true));
  const reset = town?.before ? endedWords({ outDay: town.before.out_day === true, activeNight: town.before.active_night === true }) : null;
  const rested = entry.events.filter((e) => e.targetTable === 'character_play').length;
  const line = by(`started downtime with a full rest${rested > 0 ? ` (${rested === 1 ? '1 character' : `${rested} characters`} got abilities back)` : ''}`);
  return reset ? `${line} ${reset}, downtime.` : line;
};
export const endDowntimeSentence: LogSentence = (_entry, { by }) => by('ended downtime');

// The town switches (M5b step 6.0; sw-1 … sw-4): the GM's flips, and the morning's reset. One or the other (sm-1): a
// turn-on that also put the other half out says both.
export const outDaySentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  const alsoOff = after.out_day === true && before.active_night === true && after.active_night === false ? ', and Active tonight off' : '';
  return by(`switched Out and about today ${after.out_day === true ? 'on' : 'off'}${alsoOff}`);
};
export const activeNightSentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  const alsoOff = after.active_night === true && before.out_day === true && after.out_day === false ? ', and Out and about today off' : '';
  return by(`switched Active tonight ${after.active_night === true ? 'on' : 'off'}${alsoOff}`);
};
export const townResetSentence: LogSentence = (entry) => {
  const { before } = changeOf(entry);
  const words = endedWords({ outDay: before.out_day === true, activeNight: before.active_night === true });
  return `${words ?? 'The town switches ended'}, morning.`;
};

// A due encounter check dismissed (G-225, enc-10; 65-9): the GM's line alone, by the check's shown name.
export const dismissCheckSentence: LogSentence = (entry, { by }) => by(`dismissed an encounter check (${String(changeOf(entry).after.name ?? 'Encounter check')})`);

// Encounter tables, full screen (M5b step g3): pins for the session, and a row read without a hit. The log has no
// table names, so a pin reads its table's id in words ("lower-abbey" → "Lower abbey").
export const pinSentence: LogSentence = (entry, { by }) => {
  const { main, before, after } = changeOf(entry);
  const id = String(after.table_id ?? before.table_id ?? '').replace(/[-_]+/g, ' ').trim();
  const name = id ? `${id.charAt(0).toUpperCase()}${id.slice(1)}` : 'a table';
  return by(main.type === 'tables.pin' ? `pinned ${name} for the session` : `unpinned ${name}`);
};
export const readByHandSentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  return by(`rolled ${String(after.roll ?? '')} by hand: ${plainLinks(String(after.row_text ?? ''))}`);
};

// Encounter waiting (M5b step 2): a hit's card queued, started or dismissed (the GM's lines only).
export const queueEncounterSentence: LogSentence = (_entry, { by }) => by('queued an encounter from a hit');
export const startEncounterSentence: LogSentence = (_entry, { by }) => by('started a waiting encounter');
export const dismissEncounterSentence: LogSentence = (_entry, { by }) => by('dismissed a waiting encounter');
// The encounter loop (EN2; spec encounter-loop, the EN2 table; 65-8): a card made at a place, in the queued hit's voice
// (the GM's, Verbose, SB-5); each step's line from the event alone, the other side's short name in brackets. The three
// open steps are every member's (a split party: the encounter's group's), the reaction the GM's alone.
export const meetEncounterSentence: LogSentence = (_entry, { by }) => by('queued an encounter from a place');
export const encounterAnswerSentence: LogSentence = (entry) => encounterAnswerLine(entry.main.type, changeOf(entry).after) ?? entry.main.type;

/**
 * An encounter step's line (EN2; spec encounter-loop, the EN2 table), from its event's after alone: the log's line, and
 * the run's closing toast (EN3b) with the brackets taken off. Null for any other type.
 */
export function encounterAnswerLine(type: string, after: Record<string, unknown>): string | null {
  switch (type) {
    case 'encounter.surprise': {
      const side = String(after.other_name ?? '');
      if (after.answer === 'others') return `The other side was surprised (${side}).`;
      if (after.answer === 'party') return 'The party was surprised.';
      if (after.answer === 'both') return 'Both sides were surprised.';
      return 'No one was surprised.';
    }
    case 'encounter.distance':
      return `They met at ${String(after.distance ?? 0)} ${String(after.unit ?? '')}.`;
    case 'encounter.initiative': {
      if (after.answer === 'party') return 'The party won initiative.';
      if (after.answer === 'others') return `The other side won initiative (${String(after.other_name ?? '')}).`;
      return 'Initiative was tied.';
    }
    case 'encounter.reaction':
      return `The reaction was ${String(after.answer ?? '')} (${String(after.other_name ?? '')}).`;
    default:
      return null;
  }
}

// The dungeon turn (DT-A, #944): a Player Action chosen or cleared (every member's line, sb-2), and the GM's familiar
// mark (the GM's line alone). The words of the screens' own tickets may refine these.
export const turnActionSentence: LogSentence = (entry, { by, names, named }) => {
  const made = entry.events.find((e) => e.targetTable === 'turn_actions' && e.before === null)?.after ?? changeOf(entry).after;
  const said = typeof made.words === 'string' && made.words ? `: “${made.words}”` : '';
  // A Search says where (#2364; Francis, 28 Dec 2026), for a reader who may read the place's name; else nothing is missed.
  const place = made.action_id === SEARCH_ACTION && typeof made.place_id === 'string' ? names.placeNames?.get(made.place_id) : undefined;
  return by(`chose ${String(made.action_name ?? 'an action')} for ${named(names.characters, made.actor_id, 'a character')} this turn${place ? `, ${place}` : ''}${said}`);
};
// A change logs only what changed (`closed`), so the line can't name the character.
export const clearTurnActionSentence: LogSentence = (_entry, { by }) => by('cleared a choice for the turn');
export const familiarSentence: LogSentence = (entry, { by }) =>
  by(changeOf(entry).after.familiar === false ? 'took off the familiar ground mark for this turn' : 'marked this turn as familiar ground');
