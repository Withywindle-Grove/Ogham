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
import { defineCommand, failed, fromError, isGm, isMember, notAllowed, ok, runCommand, type ChangeTarget, type CommandRegistry, type CommandResult, type CurrentUser, type UndoKinds } from './commands.ts';
import type { Db } from './supabase.ts';

// Which kinds Undo may mark undone, put back or merge back is each command's own (`Command.undo`, LW5 to LW11 of
// docs/specs/log-words-rest.md): the registry builds the lists (`registry.undoKinds()`), and core keeps none (LW12).
// The database keeps the same lists (public.undoable_makings, public.undoable_deletions; a test checks they match).

/**
 * Whether a log line's changes can be undone: nothing made in it and nothing deleted, except in one of those,
 * where a line made and removed at once (part of a stack given away) is fine, and a move's split-off part; and a
 * session or an expedition started (marked undone, never removed). `kinds`: the undo lists (the registry's).
 */
export const mayUndo = (type: string, events: readonly { before: unknown; after: unknown; targetId?: string | null }[], kinds: UndoKinds) => {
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

/** A join's change (Q2): an add's, a purchase's (#2259) or a move's raise of a same-name stack's count. `kinds`: the undo lists (the split's). */
export function isJoin(type: string, event: { before: unknown; after: unknown }, kinds: UndoKinds): boolean {
  const count = (row: unknown) => (row && typeof row === 'object' && typeof (row as { qty?: unknown }).qty === 'number' ? (row as { qty: number }).qty : null);
  const was = count(event.before);
  const now = count(event.after);
  return (type === 'inventory.add' || type === 'shop.buy' || type === kinds.split) && was !== null && now !== null && now > was;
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
  const newest = async (request: string | null): Promise<LatestChange> => {
    let query = db.from('events').select(which ? 'id, before, after' : 'id').eq('campaign_id', campaignId).eq('type', type).eq('actor_user_id', userId);
    if (on) query = query.eq('target_table', on.table).eq('target_id', on.id);
    if (request) query = query.eq('request_id', request);
    const { data, error } = await query.order('seq', { ascending: false }).limit(which ? OWN_CHANGE_LOOK_BACK : 1);
    if (error) return { kind: 'couldNotCheck', message: error.message };
    // The columns are picked at run time (`which` adds before and after), so the client's types can't name them: the
    // rows are read as the select asked for them.
    const rows = (data ?? []) as unknown as { id: string; before?: unknown; after?: unknown }[];
    const found = which ? rows.find((row) => which({ before: row.before ?? null, after: row.after ?? null })) : rows[0];
    return found ? { kind: 'found', eventId: found.id } : { kind: 'nothing' };
  };
  // The change its own request made, where the row says which (an older toast's Undo, std-49); a command whose database
  // function logs under another id has none there, and its newest is meant, as before.
  const own = on?.request ? await newest(on.request) : null;
  return own && own.kind !== 'nothing' ? own : newest(null);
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
  /** The Undo of a death (#1870): the things and the coin the stash no longer had, and which characters took them. */
  notBack?: { name: string; qty: number; of: number; who: string[] }[];
  coins?: { coin: string; qty: number; who: string[] }[];
}

/** The most things one toast names. */
const NAMED_AT_MOST = 4;

/** "Reed spear and 12 herons did not come back. Wren took them."; one pair of sentences for each taker. */
function notBackText(back: CameBack, coinAmount: (key: string, n: number) => string): string {
  const missing = [
    ...(back.notBack ?? []).map((t) => ({ what: t.of > 1 ? `${t.name} ×${t.qty}` : t.name, one: t.qty === 1, who: listed(t.who) })),
    ...(back.coins ?? []).map((c) => ({ what: coinAmount(c.coin, c.qty), one: c.qty === 1, who: listed(c.who) })),
  ];
  const named = missing.slice(0, NAMED_AT_MOST);
  const more = missing.length - named.length;
  const said = [...new Set(named.map((m) => m.who))].map((who) => {
    const theirs = named.filter((m) => m.who === who);
    return `${listed(theirs.map((m) => m.what))} did not come back.${who ? ` ${who} took ${theirs.length === 1 && theirs[0]!.one ? 'it' : 'them'}.` : ''}`;
  });
  if (more > 0) said.push(`${more} more ${more === 1 ? 'thing' : 'things'} did not come back.`);
  return said.join(' ');
}

const listed = (words: readonly string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? ''));

/** "12 of 17 Reed arrows came back · Ash used 5"; null when all of it came back (nothing to say). A death's names what did not. */
export function cameBackText(back: CameBack | null, words?: string, coinAmount: (key: string, n: number) => string = (key, n) => `${n} ${key}`): string | null {
  if (back?.notBack || back?.coins) return notBackText(back, coinAmount) || null;
  if (!back || back.left >= back.of) return null;
  return `${back.left} of ${back.of} ${words ?? back.name} came back, ${back.by || 'Someone'} used ${back.of - back.left}`;
}

const asCameBack = (data: unknown): CameBack | null => {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (Array.isArray(d.notBack) && Array.isArray(d.coins)) return { left: 0, of: 0, name: '', by: '', notBack: d.notBack as CameBack['notBack'], coins: d.coins as CameBack['coins'] };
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
    if (error.code !== '42501') return fromError(error);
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
