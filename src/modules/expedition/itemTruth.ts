// B15 of docs/plans/scene-point-to-point.md: a magic item's truth as a piece (p2p-29; page 30, HM3 and HM4, approved
// 2026-11-20; pg30-4). The GM taps the eye of a magic item's piece: the piece is shown to the group and the item,
// wherever it is held, carries its real name and what it does. Both in one request, so one Undo takes both back
// (pg30-4); a later hide is the piece's own hide and leaves the item as the players now know it.
// The database's side: supabase/migrations/20261120210000_p2p_b15_item_truth.sql (public.show_item_truth writes the
// piece's show and a pointer to the piece on each line; public.item_truths is what a reader learns of an item).
// A name revealed is revealed to everyone (Francis, 2026-11-21, replacing b15f-6): the eye names the item on every
// line it went to, whoever holds it and whichever group they are in.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult } from '../../core/commands.ts';
import type { LogEvent } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { findOf, rowKey } from './findSend.ts';
import type { HoardRow } from './hoard.ts';
import { pieceShowOf } from './placePlay.ts';
import { itemTruthSentence } from './placeLog.ts';

/**
 * place.showItemTruth: show the magic item's piece to the group's visit, and name the item on these lines. Answers how
 * many lines it named, and the piece's show row on the visit (FX3-15, #938; #711: its toast's Undo is on it, so Undo on
 * one item's toast leaves another item's show), read just after; null when it couldn't be read.
 */
export const showItemTruth = defineCommand({
  name: 'place.showItemTruth',
  describe: itemTruthSentence,
  // Undo marks the piece's show undone, as place.showPiece (B15, p2p-29); the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { campaignId: string; row: { id: string }; piece: { id: string }; lines: readonly string[] }) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isMember(user, target.campaignId) && isGm(user, target.campaignId),
  wrote: (_input, shown: { named: number; row: string | null }) => (shown.row ? { table: 'piece_shows', id: shown.row } : null),
  run: async (db, _user, input): Promise<CommandResult<{ named: number; row: string | null }>> => {
    const { data, error } = await db.rpc('show_item_truth', { visit: input.row.id, piece: input.piece.id, lines: [...input.lines] });
    if (error) return fromError(error);
    return ok({ named: typeof data === 'number' ? data : 0, row: await pieceShowOf(db, input.row.id, input.piece.id) });
  },
});

export const ITEM_TRUTH_COMMANDS = [showItemTruth] as const;

/**
 * The things of each send that stands, and the line each became, read from the GM's log (B15). A send's things are made
 * in the order of its thing rows (public.give_find makes one new line per thing, in order), so a row's line is the made
 * line at the row's place among them. A line moved since keeps its id. Only the GM reads the send's rows (rp-4), so for
 * anyone else this is empty. Lines since dropped are still listed: the database names only lines that are there. A send
 * that made more or fewer lines than it named things tells nothing: which is which would be a guess.
 */
function sentLinesOf(events: readonly LogEvent[]): { placeId: string; itemKey: string; sentAt: string; sentSeq: number; recorded: boolean; line: LogEvent & { targetId: string } }[] {
  const reverted = new Set(events.flatMap((e) => (e.revertsEventId ? [e.revertsEventId] : [])));
  const byRequest = new Map<string, LogEvent[]>();
  for (const e of events) {
    if (e.type !== 'find.give' || e.revertsEventId || !e.requestId) continue;
    byRequest.set(e.requestId, [...(byRequest.get(e.requestId) ?? []), e]);
  }
  return [...byRequest.values()].flatMap((lines) => {
    if (lines.some((e) => reverted.has(e.id))) return [];
    const said = lines.find((e) => (findOf(e)?.placeId ?? null) !== null);
    const find = said && findOf(said);
    if (!find || find.placeId === null) return [];
    const { placeId } = find;
    const made = lines.filter((e): e is LogEvent & { targetId: string } => e.targetTable === 'inventory_lines' && e.before === null && e.targetId !== null).sort((a, b) => a.seq - b.seq);
    // Coin makes no line: a hoard's coin says so in its key, a person's in its units.
    const coin = new Set(find.units.flatMap((u) => (u.coin === undefined ? [] : [u.key])));
    const things = find.rows.filter((key) => !key.endsWith(':coin') && !coin.has(key));
    return things.length === made.length ? things.map((itemKey, at) => ({ placeId, itemKey, sentAt: said.createdAt, sentSeq: said.seq, recorded: Array.isArray(said.after?.items), line: made[at]! })) : [];
  });
}

/** The lines a hoard's thing went to (B15: "wherever it is held"): `entry`'s thing row, sent from this place. */
export function heldLinesOf(events: readonly LogEvent[], placeId: string, entry: number): string[] {
  const wanted = rowKey({ entry, kind: 'thing' } as Pick<HoardRow, 'entry' | 'kind'>);
  return sentLinesOf(events).flatMap((sent) => (sent.placeId === placeId && sent.itemKey === wanted ? [sent.line.targetId] : []));
}

/** A thing the GM's send found: where, and what the line was made as. */
export interface FoundThing {
  placeId: string;
  itemKey: string;
  name: string;
  /** The setting's item it was made from, by its id in the pack; null for one that went by its words. */
  entryId: string | null;
  /** The pack that item is in. */
  packId: string | null;
  /** When it was sent, and where in the log. */
  sentAt: string;
  sentSeq: number;
  /** The send wrote down which magic item each thing was (`after.items`, #2113). */
  recorded: boolean;
}

/** Where the GM's send found the thing that became this line; null when no send that stands made it. */
export function foundAtOf(events: readonly LogEvent[], lineId: string): FoundThing | null {
  const sent = sentLinesOf(events).find((s) => s.line.targetId === lineId);
  if (!sent) return null;
  const { name, source_entry_id: entryId, source_pack_id: packId } = sent.line.after ?? {};
  return { placeId: sent.placeId, itemKey: sent.itemKey, name: typeof name === 'string' ? name : '', entryId: typeof entryId === 'string' ? entryId : null, packId: typeof packId === 'string' ? packId : null, sentAt: sent.sentAt, sentSeq: sent.sentSeq, recorded: sent.recorded };
}

/**
 * Which of these pieces are revealed (a thing sent after the reveal arrives named, the local review of #10): shown to
 * some group by a show not undone, hidden since or not. The GM's read (players read no piece_shows of other groups).
 * Null if it couldn't be read.
 */
export async function loadRevealed(db: Db, pieces: readonly string[]): Promise<Set<string> | null> {
  if (pieces.length === 0) return new Set();
  const found = await db.from('piece_shows').select('piece_id').in('piece_id', [...pieces]).eq('undone', false);
  if (found.error) return null;
  return new Set((found.data as { piece_id: string }[]).map((s) => s.piece_id));
}

/**
 * Who holds each of these lines now (the eye's toast, HM3): the character's or hireling's id, or null for the party
 * stash; a line no longer there is left out. Null if it couldn't be read.
 */
export async function loadHolders(db: Db, lines: readonly string[]): Promise<Map<string, string | null> | null> {
  if (lines.length === 0) return new Map();
  const found = await db.from('inventory_lines').select('id, actor_id').in('id', [...lines]);
  if (found.error) return null;
  return new Map((found.data as { id: string; actor_id: string | null }[]).map((l) => [l.id, l.actor_id]));
}
