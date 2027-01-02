// A character in play picks a patron when its rule went on after the character was made (#2681;
// design/rulings/pick-a-circle-in-play-2026-12-30.md). character.pickPatron puts the patron on the creation record as
// creation writes it, and its garb in the pack, free, in one request; character.undoPickPatron takes both out again. Each
// is one database function (…_patron_2681_pick_in_play.sql), which checks the patron, the class and the garb.
import { defineCommand, fromError, isGm, isMember, ok, type CurrentUser } from '../../core/commands.ts';
import type { LogEntry } from '../../core/events.ts';
import { entryByRef, type ResolvedEntry } from '../library/stack.ts';
import type { CharacterRef } from './commands.ts';
import { pickPatronSentence, undoPickPatronSentence } from './characterLog.ts';
import { patronFit, type OfferedPatron } from './patrons.ts';

/** The player picks for their own character, or the GM for them (pcp-3); only for one in play. */
const mayPick = (user: CurrentUser, c: CharacterRef) =>
  c.approval === 'approved' && !c.archived && !c.dead && (isGm(user, c.campaignId) || (isMember(user, c.campaignId) && c.ownerType === 'user' && c.ownerUserId === user.id));

export const pickPatron = defineCommand({
  name: 'character.pickPatron',
  describe: pickPatronSentence,
  log: 'simple',
  target: (input: { character: CharacterRef; patronId: string; garb: readonly string[] }) => input.character,
  allowed: mayPick,
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  run: async (db, _user, { character, patronId, garb }) => {
    const { error } = await db.rpc('pick_patron', { campaign: character.campaignId, actor: character.id, patron: patronId, garb: [...garb] });
    return error ? fromError(error) : ok(character);
  },
});

/** Undo (pcp-7): whoever picked it, or the GM; refused once the garb was used or a level was taken. */
export const undoPickPatron = defineCommand({
  name: 'character.undoPickPatron',
  describe: undoPickPatronSentence,
  log: 'simple',
  target: (input: { campaignId: string; characterId: string; authorUserId: string | null }) => input,
  allowed: (user, target) => isGm(user, target.campaignId) || (isMember(user, target.campaignId) && target.authorUserId === user.id),
  run: async (db, _user, { campaignId, characterId }) => {
    const { error } = await db.rpc('undo_pick_patron', { campaign: campaignId, actor: characterId });
    return error ? fromError(error) : ok(null);
  },
});

/** The character whose pick this log line is: its Undo is the pick's own. */
export const patronPickOf = (entry: LogEntry): string | null =>
  entry.main.type === pickPatron.name ? (entry.events.find((e) => e.targetTable === 'actors')?.targetId ?? null) : null;

/** The database's words when it refuses an item of the garb; nothing is written then. */
const GARB_REFUSED = "That garb isn't given with it.";

/** The library entries of these garb items, each once; one this device can't find is left out. `ownIdsOnly`: without the renamed ones. */
export function garbEntries(itemIds: readonly string[], items: readonly ResolvedEntry[], ownIdsOnly = false): string[] {
  const found = itemIds.flatMap((id) => {
    const entry = entryByRef(items, 'item', id);
    return entry?.entryId && (!ownIdsOnly || entry.packEntryId === id) ? [entry.entryId] : [];
  });
  return [...new Set(found)];
}

/** Sends the pick with its garb; once more without the renamed items where the database refuses them (as a level's, #1646). */
export async function sendPick<R extends { ok: true } | { ok: false; message: string }>(
  itemIds: readonly string[],
  items: readonly ResolvedEntry[],
  send: (garb: readonly string[]) => Promise<R>,
): Promise<R> {
  const garb = garbEntries(itemIds, items);
  const done = await send(garb);
  if (done.ok || done.message !== GARB_REFUSED) return done;
  const sure = garbEntries(itemIds, items, true);
  return sure.length < garb.length ? send(sure) : done;
}

/**
 * The patrons as this character finds them (pcp-4): those creation offers its class, closed too where the patron's
 * followers can't have the character's own alignment. A character with no alignment has none closed for it.
 */
export const openToCharacter = (offered: readonly OfferedPatron[], alignment: string, names: readonly string[]): OfferedPatron[] =>
  offered.map((o) => (alignment && patronFit(o.patron, { names: [alignment], soft: false }, names) === 'closed' ? { ...o, fit: 'closed' } : o));
