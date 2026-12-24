// Who the party can meet at a place (the encounter loop, EN5: docs/specs/encounter-loop.md, "EN5. The place"; page 65,
// 65-2 and 65-11 C, approved 2026-12-05). The piece-kind rule, said once for a place and read by the Encounter
// tile's Location (#1678):
//   * a piece counts when it is a person or a creature: its GM facts name one of the packs' people ("NPC: <id>") or a
//     stat block ("<id> ×3"), and it isn't a treasure, a hazard or a description;
//   * the place's own pack entry adds its contents entries that have a stat block, and the packs' people whose place it
//     is (`locationId`), where no piece names them already;
//   * the entries that name one creature are one to meet, with their sum and each one's hit points (#2010, `creaturesOf`),
//     but for a group the pack marks apart, which is one of its own (#2096);
//   * a picture, a piece the GM typed with no stat block, and a name no attached pack has, count for nothing.
// And the card made from them (65-7 C): each picked piece's Detail row and the other side's name. All read on the GM's
// device from the campaign's entries (bookReader), never sent.
import { keptCount, type MeetPiece } from '../modules/expedition/encounterPlay.ts';
import type { EncounterPiece } from '../modules/expedition/encounterSequence.ts';
import { countInLine, idsInFacts } from '../modules/expedition/pieceNames.ts';
import type { BookFoe } from '../modules/expedition/bookRows.ts';
import { creaturesNamed, creaturesOf, type PlaceCreatures } from '../modules/expedition/placeCreatures.ts';
import { creatureLooksOf, creatureWordsOf, pieceFactOf } from '../modules/expedition/placeFromPack.ts';
import type { Piece, PieceKind } from '../modules/expedition/placePlay.ts';
import { bookReader, type AtHandPlace, type AtHandRead } from './placeLinesAtHand.ts';

/** One the party can meet at a place: its box in the Encounter tile's Location, what `encounter.meet` is given, and its name for the other side. */
export interface Meetable {
  /** Unique at the place: `<piece id>:<kind>/<id>` for a piece's, else the entry's `<kind>/<id>`; a second of one key ends in "#2". */
  key: string;
  name: string;
  /** How many, as the pack or the piece writes it ("3", "1d4"); null with none. */
  count: string | null;
  meet: MeetPiece;
  other: EncounterPiece;
}

/** The kinds of piece that are never met, whatever their GM facts name. */
const NEVER_MET: ReadonlySet<PieceKind> = new Set(['description', 'treasure', 'hazard']);

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

type MeetKind = 'statBlock' | 'npc';
/** A Detail row's whole entry, as the place card's lines build it (the BookDetail of BookDetail.tsx). */
type Detail = NonNullable<NonNullable<ReturnType<ReturnType<typeof bookReader>['lineOf']>>['detail']>;

/** Gives each key once: the second of one key is "<key>#2". */
function oneOfEach(): (key: string) => string {
  const given = new Map<string, number>();
  return (key) => {
    const nth = (given.get(key) ?? 0) + 1;
    given.set(key, nth);
    return nth === 1 ? key : `${key}#${nth}`;
  };
}

/**
 * The place's `contents` line each piece was made from (by the piece's id, its place in the list), and the lines as the
 * pieces have them now: where the GM changed the piece's stat line, the line counts as the piece says, with no hit points
 * of its own. Two lines may read the same, so each goes to one piece, or to one for each part of a long appearance.
 */
function linesOfPieces(pieces: readonly Piece[], contents: readonly unknown[]): { lineOf: ReadonlyMap<string, number>; lines: unknown[] } {
  const lines = [...contents];
  const lineOf = new Map<string, number>();
  const taken = new Set<string>();
  const looks = contents.map((c) => (isObject(c) ? creatureLooksOf(c) : []));
  const marked = new Set(creaturesOf(contents).flatMap((c) => (c.group === null ? [] : c.lines)));
  type Line = Record<string, unknown>;
  /** Which part of the line's look the piece says, of those no piece has yet; -1 for none. */
  const partOf = (p: Piece, at: number) => looks[at]!.findIndex((look, part) => look === p.text.trim() && !taken.has(`${at}/${part}`));
  const sameWords = (p: Piece, at: number) => partOf(p, at) >= 0;
  const sameStatLine = (p: Piece, c: Line) => pieceFactOf(creatureWordsOf(c)) === p.gm.statLine.trim();
  const sameCreature = (p: Piece, c: Line) => idsInFacts(p.gm).some((n) => n.kind === 'statBlock' && n.id === text(c.statBlockId));
  /** Whether a part of the line's look still waits for its piece. */
  const waits = (at: number) => [...lineOf.values()].filter((line) => line === at).length < looks[at]!.length;
  // The surest first: a piece as it was made, then one with its stat line changed, then one with its words changed, then
  // one with both changed, where the pack marks the line a group apart (#2096): the group would be listed a second time.
  const passes: ((p: Piece, c: Line, at: number) => boolean)[] = [
    (p, c, at) => sameStatLine(p, c) && sameWords(p, at),
    (p, c, at) => sameCreature(p, c) && sameWords(p, at),
    (p, c, at) => sameCreature(p, c) && sameStatLine(p, c) && waits(at),
    (p, c, at) => marked.has(at) && sameCreature(p, c) && waits(at),
  ];
  for (const madeFrom of passes) {
    for (const p of pieces) {
      if (NEVER_MET.has(p.kind) || lineOf.has(p.id)) continue;
      const at = contents.findIndex((c, i) => isObject(c) && madeFrom(p, c, i));
      const line = contents[at];
      if (!isObject(line)) continue;
      taken.add(`${at}/${partOf(p, at)}`);
      lineOf.set(p.id, at);
      if (!sameStatLine(p, line)) lines[at] = { ...line, count: countInLine(p.gm.statLine), hp: null };
    }
  }
  return { lineOf, lines };
}

/**
 * Who the party can meet at a place (the piece-kind rule above), in the card's order: the pieces as drawn, then the
 * pack's creatures and people that no piece names. Empty where none counts: no Start encounter there.
 */
export function meetablesAt(pieces: readonly Piece[], place: AtHandPlace | null, read: AtHandRead): Meetable[] {
  const { byRef } = bookReader(read, place?.packId ?? null);
  const keyOf = oneOfEach();
  const found: Meetable[] = [];
  const add = (kind: MeetKind, id: string, count: string | null, piece: string | null, hp?: MeetPiece['hp']) => {
    const ref = `${kind}/${id}`;
    const entry = byRef(ref);
    const name = entry?.name.trim() ?? '';
    // A name no attached pack has (or one that is only its id) can't be met: there is no Detail row to show.
    if (!entry || !name || name === id) return;
    const kept = keptCount(count);
    const meet: MeetPiece = { ...(piece ? { piece } : {}), ...(kind === 'statBlock' ? { statBlockId: id } : { npcId: id }), ...(kept !== undefined ? { count: kept } : {}), ...(hp && { hp }) };
    found.push({ key: keyOf(piece ? `${piece}:${ref}` : ref), name, count, meet, other: { kind, id, name, data: entry.data } });
  };
  // A person, and a creature on a piece that no line of the place made: once each.
  const named = new Set<string>();
  const addNamed = (kind: MeetKind, id: string, count: string | null, piece: string | null) => {
    if (named.has(`${kind}/${id}`)) return;
    named.add(`${kind}/${id}`);
    add(kind, id, count, piece);
  };
  // The creatures of the place's lines: once each, and not beside a piece of the GM's own that names the creature, unless
  // the pack marks them a group apart.
  const { lineOf, lines } = linesOfPieces(pieces, list(place?.data.contents));
  const creatures = creaturesOf(lines);
  const met = new Set<PlaceCreatures>();
  const addCreatures = (c: PlaceCreatures, piece: string | null) => {
    if (c.ownId === null || met.has(c) || (c.group === null && named.has(`statBlock/${c.ownId}`))) return;
    met.add(c);
    add('statBlock', c.ownId, c.count, piece, c.hp);
  };
  for (const p of pieces) {
    if (NEVER_MET.has(p.kind)) continue;
    for (const who of idsInFacts(p.gm)) {
      if (who.kind === 'item') continue;
      if (who.kind === 'npc') {
        addNamed('npc', who.id, null, p.id);
        continue;
      }
      const made = creatures.find((c) => c.ownId === who.id && c.lines.some((at) => at === lineOf.get(p.id)));
      if (made) addCreatures(made, p.id);
      else if (![...met].some((c) => c.group === null && c.ownId === who.id)) addNamed('statBlock', who.id, countInLine(p.gm.statLine), p.id);
    }
  }
  if (place) {
    for (const c of creatures) addCreatures(c, null);
    for (const e of read.entries) {
      if (e.kind === 'npc' && e.packId === place.packId && text(e.data.locationId) === place.entryId) addNamed('npc', e.packEntryId, null, null);
    }
  }
  return found;
}

type Foe = BookFoe<{ name: string; data: Record<string, unknown> }>;

/** Who a Danger box's tap meets (srp-2; `bookRowsOf` gives each foe with its count at the place); one no pack has is left out. */
export function foesToMeet(foes: readonly Foe[]): Meetable[] {
  const keyOf = oneOfEach();
  return foes.flatMap(({ statBlockId: id, count, hp, entry }) => {
    const name = entry?.name.trim() ?? '';
    if (!entry || !name) return [];
    const kept = keptCount(count);
    const meet: MeetPiece = { statBlockId: id, ...(kept !== undefined ? { count: kept } : {}), ...(hp && { hp }) };
    return [{ key: keyOf(`statBlock/${id}`), name, count, meet, other: { kind: 'statBlock' as const, id, name, data: entry.data } }];
  });
}

/**
 * Who a creature's or a person's own sheet meets with Fight (#1673): that one, a creature with its count at the place. A
 * creature opened from a Danger box is met as the box (`box`, its foes) meets it, so the night's box starts the night's
 * group (#2096).
 */
export function entryToMeet(read: AtHandRead, home: string | null, place: Record<string, unknown>, kind: MeetKind, id: string, box: readonly Foe[] = []): Meetable[] {
  const entry = bookReader(read, home).byRef(`${kind}/${id}`);
  const boxed = kind === 'statBlock' ? box.filter((foe) => foe.statBlockId === id) : [];
  if (boxed.length > 0) return foesToMeet(boxed);
  if (kind === 'statBlock') return foesToMeet(creaturesNamed(place.contents, [id]).map((met) => ({ ...met, entry })));
  const name = entry?.name.trim() ?? '';
  return entry && name ? [{ key: `npc/${id}`, name, count: null, meet: { npcId: id }, other: { kind, id, name, data: entry.data } }] : [];
}

/** An encounter's stored hit points (`MeetPiece.hp`), without what the app can't read; null: the stat block's own stand. */
function storedHp(hp: unknown): (number | null)[] | null {
  const read = list(hp).filter((n): n is number | null => n === null || (typeof n === 'number' && Number.isInteger(n) && n >= 0));
  return read.some((n) => n !== null) ? read : null;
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
    const line = lineOf(`${kind}/${id}`, storedHp(p.hp));
    const entry = byRef(`${kind}/${id}`);
    if (!line?.detail || !entry) continue;
    details.push({ ...line.detail, count: typeof p.count === 'string' ? p.count : p.count && p.count > 1 ? String(p.count) : null });
    others.push({ kind, id, name: line.name, data: entry.data });
  }
  return { details, others };
}
