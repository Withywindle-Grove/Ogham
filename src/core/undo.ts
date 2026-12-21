// Undo: puts back what a logged change replaced, as a new event linked to it (nothing is erased). The database
// does it in one step (undo_request in supabase/migrations/…_m2_undo.sql), checking that the person made the
// change or is the GM, that nothing changed since, and that it wasn't already undone. Making and deleting
// things can't be undone, except a drop (ruled 2026-10-25): its log keeps a copy, and undo puts the item back; and
// moving part of a stack (ruled 2026-10-26): undo merges the split-off part back. A give the receiver has used some
// of brings back what's left, and says how much was used (5b, ruled 2026-10-26). A thing that joined a same-name stack
// (Q2, sw-4) comes back off it the same way, the stack never going below what it had; a whole line a move merged in
// is made again (sw-9).
import { showUndo, whenQueueEmpty, type StoreChange } from './commandQueue.ts';
import { dropUndo, undoGone } from './tapUndo.ts';
import { defineCommand, failed, isGm, isMember, notAllowed, ok, runCommand, type ChangeTarget, type CommandRegistry, type CommandResult, type CurrentUser, type UndoKinds } from './commands.ts';
import type { Db } from './supabase.ts';

// Core's hand lists below shrink as each module names its commands' undo kind on their definitions (`Command.undo`,
// LW5 of docs/specs/log-words-rest.md; LW6 to LW11 move the rest), and go at LW12. Until then the registry's
// `undoKinds()` answers both together.

/**
 * The deletions that can be undone (ruled 2026-10-25): Drop, Empty… → Drop all, Give to → Other…, and the GM
 * declining a one-off; and (M5 step 7, ruled M5-9) a light used up as the clock moves (any of the clock's moves, and
 * the burnout line itself, which is part of that move) or the last fuel item a Refill used. The database keeps the
 * same list (public.undoable_deletions; a test checks they match).
 */
export const UNDOABLE_DELETIONS: readonly string[] = [
  'inventory.remove',
  // Use one up from At hand (Design on #552): the last one leaves play; Undo puts it back.
  'item.use',
  'inventory.empty',
  'inventory.giveAway',
  'inventory.decline',
  'time.advance',
  'time.advanceBy',
  'time.set',
  'time.start',
  'time.downtime',
  'light.burnOut',
  'light.refill',
  // The GM's answer to a request may move the clock (a Describe… with a cost in turns; M5 step 12).
  'request.answer',
  // M5b step 6e: a sale accepted takes the item out of the pack in the same request.
  'request.reply',
  // A draft's race or class changed from the review (M5b step 0c follow-up C, cf-7): the kit, shop and trait gear
  // leaves the pack (the money refunded on the record); Undo puts it back with the row.
  'creation.redo',
  // M5b step 4 (camp): firewood, ingredients and food used up; Undo puts the line back.
  'camp.fuel',
  'camp.cook',
  'camp.eat',
  // December step 4 (Move on): the move's clock burns lights out as Advance by… does; Undo puts the line back.
  'place.moveOn',
];

/**
 * The move whose split-off part Undo merges back (part of a stack given inside the party or put somewhere; ruled
 * 2026-10-26, a named exception to hard rule 4). The database names the same command in private.undo_body.
 */
export const UNDOABLE_SPLIT: string | null = 'inventory.move';

/**
 * The actions whose made record undo marks undone instead of removing it (M5 step 5; hard rule 4): starting a
 * session or an expedition, making a reminder or recording a check (M5 step 6), checking again (M5 small fixes),
 * entering the weather (M5b), or adding a status (+ Status, and Push on's rest condition; M5 step 9); moving a group
 * to a place, a split or a Join up (which can give a group its place; M5 step 11); a request
 * sent or asked (M5 step 12); the shows a return visit brings back (M5b g2b, place.backAt: Undo hides them all).
 * The database keeps the same list (public.undoable_makings; a test checks they match).
 */
export const UNDOABLE_MAKINGS: readonly string[] = [
  'session.start', 'expedition.start', 'reminder.add', 'check.record', 'check.again', 'check.now', 'weather.enter', 'status.add', 'rest.pushOn',
  'place.set', 'party.chooseGroup', 'party.joinUp', 'request.send', 'request.ask', 'place.addPiece', 'place.showPiece',
  'place.backAt', 'tables.pin', 'tables.readByHand', 'encounter.queue',
  // M5b step 1 follow-up (ruled B): setting a place's picture makes its picture piece (Undo marks it undone).
  'place.setPicture',
  // M5b g6 (B5): Next turn's applied rest marks the pack's condition on those who pushed on.
  'time.advance', 'time.advanceBy',
  // M5b step 1: a day's first travel row, a move's or forced march's arrival (its place row), and a Lost mark.
  'travel.dayStart', 'travel.move', 'travel.forceMarch', 'travel.lost.set',
  // M5b step 4: a camp and what's done in it (marked undone; a camp with steps done, or eaten portions, refuse).
  'camp.open', 'camp.fuel', 'camp.cook', 'camp.talk', 'camp.eat',
  // M5b step 4, part 2: the watch order and the sleep results (20261103170000 lists them too).
  'camp.watches', 'camp.sleep',
  // M5b step 6c follow-up (review finding 2, ruled B): showing the first place in town shows the town too (its
  // description piece's show row, in the same request).
  'town.showPlace',
  // M5b step 6e: a lodging from the town's list picked (its request row, answered at once).
  'town.stay',
  // M8b slice 0: a place picked from a pack (the place, its notes and its unshown pieces, in one request).
  'place.fromPack',
  // The full sheet revised (B6): a sheet change asked for (Undo marks the request undone).
  'sheet.requestChange',
  // December step 4 (Move on): the visit, the move's record and the shows a return visit brings back.
  'place.moveOn',
  // December dec-7 piece 3: the GM's first switch on a place's rule (its eye, or the stand-in check's toggle) makes
  // its row (Undo marks it undone; a later switch is an update and goes back the usual way).
  'placeRule.eye', 'placeRule.inForce',
  // The players' place card (P4, p4s-2): the GM's first share of a Knowledge section makes its row (Undo marks it
  // undone; sharing again or taking it back is an update and goes back the usual way).
  'placeKnowledge.eye',
  // Calls to adventure (dec-12 piece B): a hook sent to a character or the party (Undo marks the send undone).
  'hook.send',
  // A rumour (dec-12 piece E): a row's words given to a character or the party (Undo marks the give undone).
  'rumour.give',
  // A piece of a place in town shown (W4c, ge-1): its first show on a visit makes the store's row (Undo marks it undone).
  'town.showPiece',
  // A shop's stock (W12): a first answer for a thing that day makes its row (Undo marks it undone; it reads as its default).
  'stock.set',
  // B15 (p2p-29): the GM's eye on a magic item's piece makes the piece's show (as place.showPiece; Undo marks it undone).
  'place.showItemTruth',
  // The encounter loop (EN2): a card made at a place, each step's answer (Back uses the same Undo), and a due check
  // dismissed (G-225); each marked undone, never removed.
  'encounter.meet', 'encounter.surprise', 'encounter.distance', 'encounter.initiative', 'encounter.reaction', 'check.dismiss',
  // EB8 (elb-7 A): Open the way makes the way's state row (Undo marks it undone, and the way closes again). A lock's
  // Yes makes its row inside place.moveOn, listed above.
  'way.open',
  // The dungeon maps (DM-C, #955): a level's grid, a group's move on it and a reveal each make a row (Undo marks it
  // undone: the old grid back, the marker back and only that move's explored squares gone, the reveal hidden).
  'place.addGrid', 'party.step', 'party.place', 'map.reveal',
  // HO-2: map.setView's first tie for a grid and group makes the group's row (Undo marks it undone, the copy held back;
  // a later tie is an update and goes back the usual way).
  'map.setView',
  // The dungeon turn (DT-A, #944): a Player Action, the turn's familiar mark, a hidden way's reveal and a door's first
  // change each make a row (Undo marks it undone; a later change to the same row is put back).
  'turnAction.set', 'turn.setFamiliar', 'way.reveal', 'door.setState',
  // The level-up loop (LU2, #824): a party XP line added, a level or XP given, and a share-out's records (Undo marks
  // each undone; 20261211050000 lists them too).
  'xp.addToParty', 'xp.give', 'xp.shareOut',
  // LU7 (#830): a given level, a training asked (and its request), a mentor marked or shown that was not on the list, and
  // a level's record (Undo marks each undone; 20261211200000 lists them too). A level's garb lines (LU12a, #1329;
  // deletion exception 5) are removed by its Undo while untouched (private.undo_body's level.confirm branch,
  // 20261217180000), and refuse it once used.
  'level.give', 'training.ask', 'mentor.mark', 'mentor.show', 'level.confirm',
];

/**
 * Core's lists alone, the default of `mayUndo` and `isJoin` until LW12 (tests that call them with two parts). The app
 * passes the registry's (`registry.undoKinds()`), which hold these too while they last.
 */
const CORE_UNDO_KINDS: UndoKinds = { makings: UNDOABLE_MAKINGS, deletions: UNDOABLE_DELETIONS, split: UNDOABLE_SPLIT };

/**
 * Whether a log line's changes can be undone: nothing made in it and nothing deleted, except in one of those,
 * where a line made and removed at once (part of a stack given away) is fine, and a move's split-off part; and a
 * session or an expedition started (marked undone, never removed). `kinds`: the undo lists (the registry's).
 */
export const mayUndo = (type: string, events: readonly { before: unknown; after: unknown; targetId?: string | null }[], kinds: UndoKinds = CORE_UNDO_KINDS) => {
  const deletion = kinds.deletions.includes(type);
  const removed = new Set(events.filter((e) => e.after === null).map((e) => e.targetId));
  const made = kinds.split === type || kinds.makings.includes(type);
  // A whole line a move merged into a same-name stack (Q2, sw-9): Undo makes it again, with what's left of it.
  const merged = type === kinds.split && events.some((e) => isJoin(type, e, kinds));
  return events.every((e) => (e.before !== null || made || (deletion && removed.has(e.targetId))) && (e.after !== null || deletion || merged));
};

/** Whether the log offers this person an Undo on a line made by `actorUserId`: the GM on anyone's, a player on their own.
 *  A line with no person on it (the database's own, e.g. a deleted account's link emptied) offers none (#77's ⚑ 4). */
export const undoOffered = (actorUserId: string | null, viewer: { gm: boolean; userId: string }) =>
  actorUserId !== null && (viewer.gm || actorUserId === viewer.userId);

/** A join's change (Q2): an add's or a move's raise of a same-name stack's count. `kinds`: the undo lists (the split's). */
export function isJoin(type: string, event: { before: unknown; after: unknown }, kinds: UndoKinds = CORE_UNDO_KINDS): boolean {
  const count = (row: unknown) => (row && typeof row === 'object' && typeof (row as { qty?: unknown }).qty === 'number' ? (row as { qty: number }).qty : null);
  const was = count(event.before);
  const now = count(event.after);
  return (type === 'inventory.add' || type === kinds.split) && was !== null && now !== null && now > was;
}

/** The one row a change is on (commands.ts, where a command answers it). */
export type { ChangeTarget } from './commands.ts';

/**
 * The newest change of a kind this person made in the campaign ("inventory.remove"): what a toast's Undo undoes
 * (B23, ruled 2026-10-25; the same Undo as the log, with the same rules). Null when there's none to find. `on`: only a
 * change to that one row (#711), so Undo on Wren's row never reaches Ash's. Required: a caller that means any row
 * passes `null` and says why at the call.
 */
export async function latestChange(db: Db, campaignId: string, type: string, userId: string, on: ChangeTarget | null): Promise<string | null> {
  const found = await findLatestChange(db, campaignId, type, userId, on);
  return found.kind === 'found' ? found.eventId : null;
}

/**
 * The look-up alone (ub-4): this person's newest change of a kind in the campaign, told apart from none (the read
 * worked and found nothing) and from a read that failed. The module's own small answer (arch1-3).
 */
export type LatestChange = { kind: 'found'; eventId: string } | { kind: 'nothing' } | { kind: 'couldNotCheck'; message: string };

/**
 * Which of a row's changes is this toast's (#847, FX3-14): a row that holds several things at once (a town's list of
 * places) says, from a change's logged fields, whether the change touched this one. The newest that did is undone; a
 * newer change of another thing on the row stays, and the database's own rules then answer (refused while the row has
 * changed since, as the log's Undo of that line is).
 */
export type ChangeOfOwn = (change: { before: unknown; after: unknown }) => boolean;

/** How far back `which` looks among this person's changes of a kind to the row (a toast's Undo is of a recent one). */
const OWN_CHANGE_LOOK_BACK = 50;

export async function findLatestChange(db: Db, campaignId: string, type: string, userId: string, on: ChangeTarget | null, which?: ChangeOfOwn): Promise<LatestChange> {
  // `on`: only a change to that one row (a character's HP box undoes its own character's change, not the newest of
  // the kind this person made to anyone; review of #651, finding 4). Required, so each caller says which row its change
  // is on, or `null` with its reason where any row is meant (retro of #651, item 3).
  let query = db.from('events').select(which ? 'id, before, after' : 'id').eq('campaign_id', campaignId).eq('type', type).eq('actor_user_id', userId);
  if (on) query = query.eq('target_table', on.table).eq('target_id', on.id);
  const { data, error } = await query.order('seq', { ascending: false }).limit(which ? OWN_CHANGE_LOOK_BACK : 1);
  if (error) return { kind: 'couldNotCheck', message: error.message };
  // The columns are picked at run time (`which` adds before and after), so the client's types can't name them: the
  // rows are read as the select asked for them.
  const rows = (data ?? []) as unknown as { id: string; before?: unknown; after?: unknown }[];
  const newest = which ? rows.find((row) => which({ before: row.before ?? null, after: row.after ?? null })) : rows[0];
  return newest ? { kind: 'found', eventId: newest.id } : { kind: 'nothing' };
}

/**
 * The Undo module's three endings (arch1-1). "Undone" means the undo ran and carries the command's own result: done
 * (with what came back from a partly used give), or refused with its words; a refusal is not a fourth ending (ub-3).
 */
export type UndoLatest =
  | { kind: 'undone'; result: CommandResult<CameBack | null> }
  | { kind: 'nothing' }
  | { kind: 'couldNotCheck'; message: string };

/**
 * A toast's Undo (arch1-4): finds this person's newest change of a kind in the campaign and undoes it through
 * `runCommand` and `undoChange`, as the log's Undo does. It shows nothing and refreshes nothing: the screen does both.
 * The registry and the database come from the caller, as for `runCommand` (hard rule 6). `on` (#711): the row the
 * toast's change was on, so Undo on one row leaves another row's change of the same kind (the encounter run's Back,
 * review of #647 F4, is one such row). Required: `null` (the newest of the kind on any row) only with its reason at the call.
 * `which` (#847): on a row that holds several things, only a change that touched this toast's one (`ChangeOfOwn`).
 */
export async function undoLatest(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  campaignId: string,
  type: string,
  on: ChangeTarget | null,
  which?: ChangeOfOwn,
  /**
   * The Undo shown at once (DC1, #884), when the caller found it itself (`showUndo`, before a read of its own); left
   * out, it is found here by `on`. Null: none.
   */
  shown?: StoreChange | null,
): Promise<UndoLatest> {
  // A tap shown at once is undone at once (DC1): its values go back now, before the look-up below.
  const atOnce = shown !== undefined ? shown : on ? showUndo(db, user.id, campaignId, type, { row: on }) : null;
  // A tap shown at once may still wait for its answer (perf P7b): the newest change is looked for once the queue is empty.
  await whenQueueEmpty(db, campaignId);
  // Its tap went back (refused or no answer): it changed nothing, so its Undo reaches no earlier change.
  if (atOnce && undoGone(atOnce)) {
    dropUndo(atOnce, null);
    return { kind: 'nothing' };
  }
  const found = await findLatestChange(db, campaignId, type, user.id, on, which);
  if (found.kind !== 'found') {
    if (atOnce) dropUndo(atOnce, found.kind === 'nothing' ? NOTHING_TO_UNDO : found.message);
    return found;
  }
  return { kind: 'undone', result: await undoEvent(registry, db, user, campaignId, found.eventId, atOnce) };
}

/** The words of an Undo that found nothing (as src/app/undoWords.ts says it), and of one whose event was not found. */
const NOTHING_TO_UNDO = 'Nothing to undo.';
export const COULD_NOT_UNDO = "Couldn't undo that. Check your connection and try again.";

/**
 * Undoes this person's own event (`event.undo`), handing it the Undo shown at once (DC1), if one is. With no event
 * (its look-up failed), or refused before it was sent, the shown values go back (src/core/tapUndo.ts, `dropUndo`).
 */
export async function undoEvent(registry: CommandRegistry, db: Db, user: CurrentUser, campaignId: string, eventId: string | null, shown: StoreChange | null): Promise<CommandResult<CameBack | null>> {
  if (!eventId) {
    dropUndo(shown, COULD_NOT_UNDO);
    return failed(COULD_NOT_UNDO);
  }
  const result = await runCommand(registry, db, user, undoChange, { campaignId, eventId, authorUserId: user.id, ...(shown ? { shown } : {}) });
  dropUndo(shown, result.ok ? null : result.message);
  return result;
}

/** What came back when a give was undone after some of it was used (5b): `left` of `of`, held by `by`. */
export interface CameBack {
  left: number;
  of: number;
  name: string;
  by: string;
}

/** "12 of 17 Reed arrows came back · Ash used 5"; null when all of it came back (nothing to say). */
export function cameBackText(back: CameBack | null, words?: string): string | null {
  if (!back || back.left >= back.of) return null;
  return `${back.left} of ${back.of} ${words ?? back.name} came back, ${back.by || 'Someone'} used ${back.of - back.left}`;
}

const asCameBack = (data: unknown): CameBack | null => {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  return typeof d.left === 'number' && typeof d.of === 'number'
    ? { left: d.left, of: d.of, name: typeof d.name === 'string' ? d.name : '', by: typeof d.by === 'string' ? d.by : '' }
    : null;
};

export const undoChange = defineCommand({
  name: 'event.undo',
  target: (input: { campaignId: string; eventId: string; authorUserId: string | null; shown?: StoreChange }) => ({
    campaignId: input.campaignId,
    authorUserId: input.authorUserId,
  }),
  allowed: (user, target) =>
    isMember(user, target.campaignId) && (isGm(user, target.campaignId) || target.authorUserId === user.id),
  // An Undo shown at once (DC1, #884): it runs as a tap of its own, kept or put back on its answer.
  change: (input) => input.shown ?? null,
  run: async (db, _user, input): Promise<CommandResult<CameBack | null>> => {
    const { data, error } = await db.rpc('undo_request_said', { event_id: input.eventId });
    if (!error) return ok(asCameBack(data));
    if (error.code !== '42501') return failed(error.message);
    // Refusals from the database's checks arrive as permission errors. One has its own words (gp-9, the lead,
    // 2026-11-14): a give whose Undo would hand the character back to a player who has left the campaign.
    const left = await leftPlayerOf(db, input.campaignId, input.eventId);
    return left ? failed(`${left.player} has left the campaign, so ${left.name} can't go back to them.`) : notAllowed();
  },
});

/**
 * When the change being undone is a give (character.reassign) from a player who is no longer a player of the
 * campaign, their name and the character's; otherwise null. Reads only the give's own log line and the members.
 */
async function leftPlayerOf(db: Db, campaignId: string, eventId: string): Promise<{ player: string; name: string } | null> {
  const { data: picked } = await db.from('events').select('request_id, type').eq('id', eventId).maybeSingle();
  if (!picked || picked.type !== 'character.reassign' || !picked.request_id) return null;
  const { data: lines } = await db
    .from('events')
    .select('before, target_id')
    .eq('request_id', picked.request_id)
    .eq('type', 'character.reassign')
    .eq('target_table', 'actors');
  const line = (lines ?? [])[0];
  // The line keeps only what changed: the owner it would go back to, or none (the GM's own).
  const before = (line?.before ?? null) as { owner_user_id?: string | null } | null;
  if (!line || !before?.owner_user_id) return null;
  const { data: still } = await db
    .from('members')
    .select('user_id')
    .eq('campaign_id', campaignId)
    .eq('user_id', before.owner_user_id)
    .eq('base_role', 'player')
    .maybeSingle();
  if (still) return null;
  const { data: profile } = await db.from('profiles').select('display_name').eq('id', before.owner_user_id).maybeSingle();
  const { data: character } = await db.from('actors').select('name').eq('id', line.target_id ?? '').maybeSingle();
  return { player: profile?.display_name || 'That player', name: character?.name || 'This character' };
}
