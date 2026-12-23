// Who the party can meet at a place (the encounter loop, EN5: docs/specs/encounter-loop.md, "EN5. The place"; page 65,
// 65-2 and 65-11 C, approved 2026-12-05). The piece-kind rule, said once for a place and read by the Encounter
// tile's Location (#1678):
//   * a piece counts when it is a person or a creature: its GM facts name one of the packs' people ("NPC: <id>") or a
//     stat block ("<id> ×3"), and it isn't a treasure, a hazard or a description;
//   * the place's own pack entry adds its contents entries that have a stat block, and the packs' people whose place it
//     is (`locationId`), where no piece names them already;
//   * a picture, a piece the GM typed with no stat block, and a name no attached pack has, count for nothing.
// And the card made from them (65-7 C): each picked piece's Detail row and the other side's name. All read on the GM's
// device from the campaign's entries (bookReader), never sent.
import { MEET_DICE_COUNT, type MeetPiece } from '../modules/expedition/encounterPlay.ts';
import type { EncounterPiece } from '../modules/expedition/encounterSequence.ts';
import { countAt } from '../modules/expedition/bookRows.ts';
import { idsInFacts } from '../modules/expedition/pieceNames.ts';
import type { Piece, PieceKind } from '../modules/expedition/placePlay.ts';
import { bookReader, type AtHandPlace, type AtHandRead } from './placeLinesAtHand.ts';

/** One the party can meet at a place: its box in the Encounter tile's Location, what `encounter.meet` is given, and its name for the other side. */
export interface Meetable {
  /** Unique at the place: `<piece id>:<kind>/<id>` for a piece's, else the entry's `<kind>/<id>`. */
  key: string;
  name: string;
  /** How many, as the pack or the piece writes it ("3", "1d4"); null with none. */
  count: string | null;
  meet: MeetPiece;
  other: EncounterPiece;
}

/** The kinds of piece that are never met, whatever their GM facts name. */
const NEVER_MET: ReadonlySet<PieceKind> = new Set(['description', 'treasure', 'hazard']);
// A creature's count after its id in the stored line: "reed-ferryman ×3 (asleep)" → "3"; "×1d4" → "1d4".
const COUNT = /^\S+ ×(\S+)/;

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A count `encounter.meet` keeps: a whole number from 1 to 999, or a dice count as written ("1d4"; C2 "A"); else none. */
function keptCount(count: string | null): number | string | undefined {
  if (count === null) return undefined;
  if (MEET_DICE_COUNT.test(count)) return count;
  if (!/^\d+$/.test(count)) return undefined;
  const n = Number(count);
  return n >= 1 && n <= 999 ? n : undefined;
}

type MeetKind = 'statBlock' | 'npc';
/** A Detail row's whole entry, as the place card's lines build it (the BookDetail of BookDetail.tsx). */
type Detail = NonNullable<NonNullable<ReturnType<ReturnType<typeof bookReader>['lineOf']>>['detail']>;

/**
 * Who the party can meet at a place (the piece-kind rule above), in the card's order: the pieces as drawn, then the
 * pack's creatures and people that no piece names. Empty where none counts: no Start encounter there.
 */
export function meetablesAt(pieces: readonly Piece[], place: AtHandPlace | null, read: AtHandRead): Meetable[] {
  const { byRef } = bookReader(read, place?.packId ?? null);
  const seen = new Set<string>();
  const found: Meetable[] = [];
  const add = (kind: MeetKind, id: string, count: string | null, piece: string | null) => {
    const ref = `${kind}/${id}`;
    const entry = byRef(ref);
    const name = entry?.name.trim() ?? '';
    // A name no attached pack has (or one that is only its id) can't be met: there is no Detail row to show.
    if (!entry || !name || name === id || seen.has(ref)) return;
    seen.add(ref);
    const kept = keptCount(count);
    const meet: MeetPiece = { ...(piece ? { piece } : {}), ...(kind === 'statBlock' ? { statBlockId: id } : { npcId: id }), ...(kept !== undefined ? { count: kept } : {}) };
    found.push({ key: piece ? `${piece}:${ref}` : ref, name, count, meet, other: { kind, id, name, data: entry.data } });
  };
  for (const p of pieces) {
    if (NEVER_MET.has(p.kind)) continue;
    for (const named of idsInFacts(p.gm)) {
      if (named.kind === 'item') continue;
      add(named.kind, named.id, named.kind === 'statBlock' ? (COUNT.exec(p.gm.statLine)?.[1] ?? null) : null, p.id);
    }
  }
  if (place) {
    for (const c of list(place.data.contents)) {
      if (isObject(c) && text(c.statBlockId)) add('statBlock', text(c.statBlockId), text(c.count) || null, null);
    }
    for (const e of read.entries) {
      if (e.kind === 'npc' && e.packId === place.packId && text(e.data.locationId) === place.entryId) add('npc', e.packEntryId, null, null);
    }
  }
  return found;
}

/** Who a Danger box's tap meets (srp-2; `bookRowsOf` gives each foe with its count at the place); one no pack has is left out. */
export function foesToMeet(foes: readonly { statBlockId: string; count: string; entry: { name: string; data: Record<string, unknown> } | null }[]): Meetable[] {
  return foes.flatMap(({ statBlockId: id, count, entry }) => {
    const name = entry?.name.trim() ?? '';
    if (!entry || !name) return [];
    const kept = keptCount(count);
    return [{ key: `statBlock/${id}`, name, count, meet: { statBlockId: id, ...(kept !== undefined ? { count: kept } : {}) }, other: { kind: 'statBlock' as const, id, name, data: entry.data } }];
  });
}

/** Who a creature's or a person's own sheet meets with Fight (#1673): that one, a creature with its count at the place. */
export function entryToMeet(read: AtHandRead, home: string | null, place: Record<string, unknown>, kind: MeetKind, id: string): Meetable[] {
  const entry = bookReader(read, home).byRef(`${kind}/${id}`);
  if (kind === 'statBlock') return foesToMeet([{ statBlockId: id, count: countAt(place, id), entry }]);
  const name = entry?.name.trim() ?? '';
  return entry && name ? [{ key: `npc/${id}`, name, count: null, meet: { npcId: id }, other: { kind, id, name, data: entry.data } }] : [];
}

/**
 * The card made at a place (65-7 C): each piece picked as its Detail row (the creature's block, or the person with the
 * block they use), with its count, and each as the other side's name reads it. A piece whose entry the packs no longer
 * have is left out of both.
 */
export function metCardParts(pieces: readonly MeetPiece[], read: AtHandRead): { details: Detail[]; others: EncounterPiece[] } {
  const { byRef, lineOf } = bookReader(read, null);
  const details: Detail[] = [];
  const others: EncounterPiece[] = [];
  for (const p of pieces) {
    const kind: MeetKind | null = p.statBlockId ? 'statBlock' : p.npcId ? 'npc' : null;
    const id = p.statBlockId ?? p.npcId;
    if (!kind || !id) continue;
    const line = lineOf(`${kind}/${id}`);
    const entry = byRef(`${kind}/${id}`);
    if (!line?.detail || !entry) continue;
    details.push({ ...line.detail, count: typeof p.count === 'string' ? p.count : p.count && p.count > 1 ? String(p.count) : null });
    others.push({ kind, id, name: line.name, data: entry.data });
  }
  return { details, others };
}
