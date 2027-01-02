// Who the party can meet at a place (the encounter loop, EN5: docs/specs/encounter-loop.md, "EN5. The place"; page 65,
// 65-2 and 65-11 C, approved 2026-12-05). The piece-kind rule, said once for a place and read by the Encounter
// tile's Location (#1678):
//   * a piece counts when it is a person or a creature: its GM facts name one of the packs' people ("NPC: <id>") or a
//     stat block ("<id> ×3"), and it isn't a treasure, a hazard or a description;
//   * the place's own pack entry adds its contents entries that have a stat block, its own pack's or a required pack's
//     (`statBlockRef`, #2126), and the packs' people whose place it is (`locationId`), where no piece names them already;
//   * the entries that name one creature are one to meet, with their sum and each one's hit points (#2010, `creaturesOf`),
//     but for a group the pack marks apart, which is one of its own (#2096), with its line's `note` where two rows would
//     read the same (#2693);
//   * a creature that a contents entry marks as met only by chance (`ifMet`, #2446) is left out, and so is a piece made from
//     that entry; a piece of the GM's own that names the creature stays;
//   * a picture, a piece the GM typed with no stat block, and a name no attached pack has, count for nothing.
// And the card made from them (65-7 C): each picked piece's Detail row and the other side's name. All read on the GM's
// device from the campaign's entries (bookReader), never sent.
import { keptCount, type MeetPiece } from '../modules/expedition/encounterPlay.ts';
import type { EncounterPiece } from '../modules/expedition/encounterSequence.ts';
import { countInLine, idsInFacts, noteInLine, shownLineFirst, UNNAMED_CREATURE } from '../modules/expedition/pieceNames.ts';
import type { BookFoe } from '../modules/expedition/bookRows.ts';
import { creaturesNamed, creaturesOf } from '../modules/expedition/placeCreatures.ts';
import { creatureLooksOf, creatureWordsOf, pieceFactOf } from '../modules/expedition/placeFromPack.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { NEVER_MET } from '../modules/expedition/shownBefore.ts';
import { refWords, settingRefOf, type SettingRef } from '../modules/expedition/settingEntries.ts';
import { bookReader, type AtHandPlace, type AtHandRead } from './placeLinesAtHand.ts';

/** One the party can meet at a place: its box in the Encounter tile's Location, what `encounter.meet` is given, and its name for the other side. */
export interface Meetable {
  /** Unique at the place: `<piece id>:<kind>/<id>` for a creature's piece, else the entry's `<kind>/<id>`; a second of one key ends in "#2". */
  key: string;
  name: string;
  /** How many, as the pack or the piece writes it ("3", "1d4"); null with none. */
  count: string | null;
  /** The pack's words that tell it from a row of the same name and count, "at night" (ssc-8, #2693). The GM's alone, so never in `meet`; left out where no other row reads the same. */
  note?: string;
  meet: MeetPiece;
  other: EncounterPiece;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

type MeetKind = 'statBlock' | 'npc';
type AtHandEntry = AtHandRead['entries'][number];
type ByRef = ReturnType<typeof bookReader>['byRef'];
/** A Detail row's whole entry, as the place card's lines build it (the BookDetail of BookDetail.tsx). */
type Detail = NonNullable<NonNullable<ReturnType<ReturnType<typeof bookReader>['lineOf']>>['detail']>;

/** The id other packs name a pack by. */
const refIdOf = (read: AtHandRead, packId: string | null): string | null => read.packs.find((p) => p.packId === packId)?.refId ?? null;

/** A creature's piece that names nobody: "a creature", with its count or its note. */
const UNNAMED = new RegExp(`^${UNNAMED_CREATURE}(?=$| ×| \\()`);

/** Gives each key once: the second of one key is "<key>#2". */
function oneOfEach(): (key: string) => string {
  const given = new Map<string, number>();
  return (key) => {
    const nth = (given.get(key) ?? 0) + 1;
    given.set(key, nth);
    return nth === 1 ? key : `${key}#${nth}`;
  };
}

/** A creature that a line of the place names: its entry (null: none attached), and the id an encounter keeps for it. */
interface LineCreature {
  entry: AtHandEntry | null;
  keptId: string;
}

/**
 * The creature a line names (#2126). An encounter keeps its bare id, as a danger box sends it: the stack says whose copy
 * the card opens. But where the place's own pack (`home`) has another creature by that id, a bare id is that one's: this
 * one is kept with its pack, "<meta.id>:<id>".
 */
function lineCreatureOf(ref: SettingRef, home: string | null, byRef: ByRef): LineCreature {
  const entry = byRef(`statBlock/${refWords(ref)}`);
  const own = byRef(`statBlock/${ref.id}`);
  return { entry, keptId: own !== entry && own?.packId === home ? refWords(ref) : ref.id };
}

/** Whether an id on a piece names the line's creature: the id kept for it, or an old one of its entry. */
const names = (c: LineCreature, id: string, byRef: ByRef): boolean => c.entry !== null && (c.keptId === id || c.entry === byRef(`statBlock/${id}`));

/**
 * The place's `contents` line each piece was made from (by the piece's id, its place in the list), and the lines as the
 * pieces have them now: where the GM changed the piece's stat line, the line has the piece's count and note, and no hit
 * points of its own. Two lines may read the same, so each goes to one piece, or to one for each part of a long appearance.
 */
function linesOfPieces(pieces: readonly Piece[], contents: readonly unknown[], home: string | null, byRef: ByRef): { lineOf: ReadonlyMap<string, number>; lines: unknown[] } {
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
  /** Whether the piece still says the line's creature: by the line's own id, or a required pack's by its ref (#2126). */
  const namesIt = (p: Piece, c: Line) =>
    idsInFacts(p.gm).some((n) => {
      if (n.kind !== 'statBlock') return false;
      if (text(c.statBlockId)) return n.id === text(c.statBlockId);
      const ref = settingRefOf(c, 'statBlock');
      return ref !== null && names(lineCreatureOf(ref, home, byRef), n.id, byRef);
    });
  /** Whether neither the line nor the piece has an id to compare: a required pack's creature, "a creature" on its piece. */
  const unnamedLine = (c: unknown) => isObject(c) && !text(c.statBlockId) && settingRefOf(c, 'statBlock') !== null;
  const unnamed = (p: Piece, c: Line) => unnamedLine(c) && UNNAMED.test(p.gm.statLine.trim());
  const sameCreature = (p: Piece, c: Line) => namesIt(p, c) || unnamed(p, c);
  /** Whether a part of the line's look still waits for its piece. */
  const waits = (at: number) => [...lineOf.values()].filter((line) => line === at).length < looks[at]!.length;
  // The surest first: a piece as it was made, then one with its stat line changed, then one with its words changed, then
  // one with both changed, where the pack marks the line a group apart (#2096): the group would be listed a second time;
  // or where the piece names nobody and only one such line still waits, so its new count is that line's (#2126).
  // A creature met only by chance keeps only the pieces with its line's own words (#2446): a piece with other words that names
  // it may be one the GM typed, which is there now.
  const passes: ((p: Piece, c: Line, at: number) => boolean)[] = [
    (p, c, at) => sameStatLine(p, c) && sameWords(p, at),
    (p, c, at) => sameCreature(p, c) && sameWords(p, at),
    (p, c, at) => c.ifMet !== true && sameCreature(p, c) && sameStatLine(p, c) && waits(at),
    (p, c, at) => c.ifMet !== true && marked.has(at) && namesIt(p, c) && waits(at),
    (p, c, at) => unnamed(p, c) && waits(at) && contents.filter((other, i) => unnamedLine(other) && waits(i)).length === 1,
  ];
  for (const madeFrom of passes) {
    for (const p of pieces) {
      if (NEVER_MET.has(p.kind) || lineOf.has(p.id)) continue;
      const at = contents.findIndex((c, i) => isObject(c) && madeFrom(p, c, i));
      const line = contents[at];
      if (!isObject(line)) continue;
      taken.add(`${at}/${partOf(p, at)}`);
      lineOf.set(p.id, at);
      if (!sameStatLine(p, line)) lines[at] = { ...line, count: countInLine(p.gm.statLine), note: noteInLine(p.gm.statLine), hp: null };
    }
  }
  return { lineOf, lines };
}

/**
 * Who the party can meet at a place (the piece-kind rule above), in the card's order: the pieces as drawn, then the
 * pack's creatures and people that no piece names. Empty where none counts: no Start encounter there. `shownBefore`: the
 * lines ever shown, where that was read (#2672).
 */
export function meetablesAt(pieces: readonly Piece[], place: AtHandPlace | null, read: AtHandRead, shownBefore?: ReadonlySet<string>): Meetable[] {
  const { byRef } = bookReader(read, place?.packId ?? null);
  const keyOf = oneOfEach();
  const found: Meetable[] = [];
  const add = (kind: MeetKind, entry: AtHandEntry | null, id: string, count: string | null, piece: string | null, hp?: MeetPiece['hp'], keptId = id, note?: string) => {
    const name = entry?.name.trim() ?? '';
    // A name no attached pack has (or one that is only its id) can't be met: there is no Detail row to show.
    if (!entry || !name || name === id) return;
    const ref = `${kind}/${keptId}`;
    const kept = keptCount(count);
    const meet: MeetPiece = { ...(piece ? { piece } : {}), ...(kind === 'statBlock' ? { statBlockId: keptId } : { npcId: id }), ...(kept !== undefined ? { count: kept } : {}), ...(hp && { hp }) };
    found.push({ key: keyOf(piece && kind === 'statBlock' ? `${piece}:${ref}` : ref), name, count, ...(note && { note }), meet, other: { kind, id: keptId, name, data: entry.data } });
  };
  // A person, and a creature on a piece that no line of the place made: once each.
  const named = new Set<string>();
  const addNamed = (kind: MeetKind, id: string, count: string | null, piece: string | null) => {
    if (named.has(`${kind}/${id}`)) return;
    named.add(`${kind}/${id}`);
    add(kind, byRef(`${kind}/${id}`), id, count, piece);
  };
  // The creatures of the place's lines: once each, and not beside a piece of the GM's own that names the creature, unless
  // the pack marks them a group apart. One met only by chance is not there now: neither its line nor its piece is listed (#2446).
  const { lineOf, lines } = linesOfPieces(pieces, list(place?.data.contents), place?.packId ?? null, byRef);
  const creatures = creaturesOf(lines, refIdOf(read, place?.packId ?? null)).map((c) => ({ ...c, ...lineCreatureOf({ kind: 'statBlock', id: c.id, pack: c.pack }, place?.packId ?? null, byRef) }));
  type Creatures = (typeof creatures)[number];
  const met = new Set<Creatures>();
  /** The ids of the creatures the GM's own pieces name. */
  const typed: string[] = [];
  const addCreatures = (c: Creatures, piece: string | null) => {
    if (c.ifMet || met.has(c) || (c.group === null && typed.some((id) => names(c, id, byRef)))) return;
    met.add(c);
    add('statBlock', c.entry, c.id, c.count, piece, c.hp, c.keptId, c.note);
  };
  /** The line a person is met by, of all that name them here, whatever kind the GM gave it since (their sheet edits only one of kind person). */
  const personLine = (id: string) => shownLineFirst(pieces.filter((p) => !NEVER_MET.has(p.kind) && idsInFacts(p.gm).some((who) => who.kind === 'npc' && who.id === id)), shownBefore);
  for (const p of pieces) {
    if (NEVER_MET.has(p.kind)) continue;
    const made = creatures.find((c) => c.lines.some((at) => at === lineOf.get(p.id)));
    const facts = idsInFacts(p.gm);
    for (const who of facts) {
      if (who.kind === 'item') continue;
      if (who.kind === 'npc') {
        addNamed('npc', who.id, null, personLine(who.id)!.id);
        continue;
      }
      if (made && (made.ownId === who.id || names(made, who.id, byRef))) addCreatures(made, p.id);
      else if (![...met].some((c) => c.group === null && names(c, who.id, byRef))) {
        typed.push(who.id);
        addNamed('statBlock', who.id, countInLine(p.gm.statLine), p.id);
      }
    }
    // A required pack's creature: its piece names nobody (#2126).
    if (made && !facts.some((who) => who.kind === 'statBlock')) addCreatures(made, p.id);
  }
  if (place) {
    for (const c of creatures) addCreatures(c, null);
    for (const e of read.entries) {
      if (e.kind === 'npc' && e.packId === place.packId && text(e.data.locationId) === place.entryId) addNamed('npc', e.packEntryId, null, null);
    }
  }
  // A note stands only where two rows would read the same (ssc-8).
  return found.map(({ note, ...m }) => (note && found.some((other) => other.key !== m.key && other.name === m.name && other.count === m.count) ? { ...m, note } : m));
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
  if (kind === 'statBlock') return foesToMeet(creaturesNamed(place.contents, [id], refIdOf(read, home)).map((met) => ({ ...met, entry })));
  const name = entry?.name.trim() ?? '';
  return entry && name ? [{ key: `npc/${id}`, name, count: null, meet: { npcId: id }, other: { kind, id, name, data: entry.data } }] : [];
}

/** An encounter's stored hit points (`MeetPiece.hp`), without what the app can't read; none: the stat block's own stand. */
function storedHp(hp: unknown): (number | null)[] {
  const read = list(hp).filter((n): n is number | null => n === null || (typeof n === 'number' && Number.isInteger(n) && n >= 0));
  return read.some((n) => n !== null) ? read : [];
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
