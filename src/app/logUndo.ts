// Whom the Log offers an Undo, line by line (#2152; Francis, 2026-12-30): only where the database accepts it.
import type { LogEntry } from '../core/events.ts';
import type { UndoKinds } from '../core/commands.ts';
import { mayUndo, undoOffered } from '../core/undo.ts';
import { takeBackAdded } from '../modules/inventory/addedNotes.ts';
import { patronPickOf, undoPickPatron } from '../modules/characters/patronPick.ts';
import { runOfEntry } from '../modules/expedition/activityPlay.ts';

/**
 * The lines only the GM undoes from here; a player's own line offers none. A level taken (LU12b, #834; lu-32): the
 * player's one undo is its toast. A character removed: only the GM restores one. An activity's Undo: only the GM brings
 * the activity back.
 */
const GM_UNDOES_ONLY: ReadonlySet<string> = new Set(['level.confirm', 'character.archive', 'activity.undo']);

/**
 * The lines the log offers no one an Undo on. A new character's first sending to the GM (Francis, 2026-12-24): the
 * database refuses the player's (#2127), and the GM's would take the character out of the GM's own sight (#2167). What
 * the GM took back of a player's adds (#1825): coin can't be put back by an Undo, so none of it is. The starting coin
 * (#2628): the database writes it with the approval, and only the approval's own Undo takes it back. A pick
 * in play taken back (#2681): one picks again. A company's
 * invitation answered or taken back, and a message read, stay so.
 */
const NO_UNDO: ReadonlySet<string> = new Set(['character.send', 'character.startingCoin', undoPickPatron.name, takeBackAdded.name, 'company.answer', 'company.cancel', 'message.read']);

/**
 * Whether this line's Undo would start one of the GM's old reminders: it stopped one, by hand or by undoing its start,
 * or undid its making. The new Scene has no screen that can stop one, so the log offers no Undo here (Francis,
 * 2026-12-24, #2176).
 */
const undoStartsReminder = (entry: LogEntry): boolean =>
  entry.events.some((e) => e.targetTable === 'reminders' && (e.after?.active === false || e.after?.undone === true));

/**
 * What only the player who did it undoes, by the line's own table: their marks and Notes (M7, #1658; #1689, #1692),
 * their suggestions (#1661, #1690), a request to switch characters, a vote, a picture put away and a message. The
 * database refuses the GM, so the GM's log offers none on a player's line, nor on the line of its Undo.
 */
const PLAYER_UNDOES_ONLY: ReadonlySet<string> = new Set([
  'player_marks', 'player_notes', 'scene_suggestions', 'scene_suggestions_put_away', 'character_switches', 'scene_votes', 'picture_put_aways', 'messages',
]);

/**
 * The tables whose rows the database never brings back once their making is undone ("That place was undone."), so an
 * Undo of that Undo is always refused.
 */
const UNDONE_FOR_GOOD: ReadonlySet<string> = new Set([
  'sessions', 'expeditions', 'expedition_places', 'places', 'place_notes', 'group_places', 'place_moves', 'place_rule_switches', 'place_units_gone',
  'piece_shows', 'town_piece_shows', 'knowledge_shares', 'hook_send_ends', 'weather_rolls', 'messages', 'message_recipients',
  'scene_votes', 'scene_suggestions', 'scene_suggestions_put_away', 'character_switches', 'removed_players',
]);

/**
 * The tables of a town's nights, days of living, rests, rooms left behind and items left at a service: an Undo of a
 * change there is never undone itself (#2280). The night is paid, or the item left, again instead.
 */
const TOWN_UNDO_STAYS: ReadonlySet<string> = new Set([
  'town_nights', 'lifestyle_days', 'town_rest_gains', 'town_leavings', 'town_left_items', 'town_left_answers',
]);

/**
 * Whether the line is an Undo that the database never undoes: of such a making, in such a table of a town, of coin moved
 * (the coin is moved again) or of a death (the GM marks it again).
 */
const undoStays = (entry: LogEntry): boolean =>
  entry.main.type === 'event.undo' &&
  entry.events.some(
    (e) => e.targetTable === 'purses' || TOWN_UNDO_STAYS.has(e.targetTable) || (UNDONE_FOR_GOOD.has(e.targetTable) && e.after?.undone === true) || (e.targetTable === 'actors' && e.before?.status === 'dead'),
  );

/** A character's line that took spells or powers out of the book, or the spell list off. */
const takesPickBack = ({ targetTable, before, after }: LogEntry['events'][number]): boolean => {
  if (targetTable !== 'actors') return false;
  const listIn = (row: typeof before) => !!(row?.creation as { spellList?: unknown } | null | undefined)?.spellList;
  return (!!after && 'spell_book' in after) || (listIn(before) && !listIn(after));
};

/**
 * Whether the database refuses a player this Undo of their own line, though the GM may do it: a first roll of charges
 * (Francis, 2026-11-21); the Undo of a forced march; and a rest called, or its answer's Undo, that wrote a group's
 * rests (#1895: when a player's Undo of a called rest works, 'rest.call' leaves this rule); and the Undo of a pick that
 * was owed (#2803): whether it still is, only a new pick asks.
 */
function refusedToPlayer({ main, events }: LogEntry): boolean {
  if (main.type === 'inventory.setCharges') return events.some((e) => e.before !== null && e.before.charges_left === null);
  const undo = main.type === 'event.undo';
  if (undo && events.some((e) => e.targetTable === 'travel_groups')) return true;
  if (undo && takesPickBack(main)) return true;
  return (undo || main.type === 'rest.call') && events.filter((e) => e.targetTable === 'character_rests').length > 1;
}

/** The run an activity's line made (M5b step 3), not yet undone: its Undo is the activity's own. */
export const activityRunOf = (entry: LogEntry): string | null =>
  entry.main.type === 'activity.apply' ? runOfEntry(entry.events) : null;

/** Whether the Log offers this person an Undo on the line; none in a retired campaign, where nothing can change. */
export const logOffersUndo = (entry: LogEntry, viewer: { gm: boolean; userId: string; retired: boolean }, kinds: UndoKinds): boolean =>
  !viewer.retired &&
  undoOffered(entry.main.actorUserId, viewer) &&
  (viewer.gm || !(GM_UNDOES_ONLY.has(entry.main.type) || refusedToPlayer(entry))) &&
  (!viewer.gm || entry.main.actorUserId === viewer.userId || !PLAYER_UNDOES_ONLY.has(entry.main.targetTable)) &&
  !NO_UNDO.has(entry.main.type) &&
  !undoStartsReminder(entry) &&
  !undoStays(entry) &&
  (mayUndo(entry.main.type, entry.events, kinds) || activityRunOf(entry) !== null || patronPickOf(entry) !== null);
