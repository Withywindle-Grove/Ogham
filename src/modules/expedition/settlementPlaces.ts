// The Settlement tab's Places tile, worked out (STL6, #1144; docs/specs/town-settlement.md SM5; ts-29, ts-31; page 87,
// frames 87-A1, 87-B1 and 87-P1, approved 2026-12-11). Open places first; closed places at the foot, in their folded
// group (ts-29). Each place carries the letters of the characters there (`spot`, a town entry's key, which the database
// keeps with each character's settlement row, STL3) and the reader's own place its pin (ts-31). Reads: the settlement's
// own row for the GM (a player reads no `places` row before it is shown: hard rule 5).
import type { Db } from '../../core/supabase.ts';
import type { Whereabouts } from './play.ts';
import { PLACE_COLUMNS, toPlace, type Place } from './placePlay.ts';

/** Open places first, closed ones apart, each in the order given (ts-29). */
export function openFirst<T>(rows: readonly T[], isOpen: (row: T) => boolean): { open: T[]; closed: T[] } {
  return { open: rows.filter(isOpen), closed: rows.filter((row) => !isOpen(row)) };
}

/** A character at a place in the settlement: its letters in the ring, its name for the row's words, and whether it is the reader's. */
export interface PersonAt {
  id: string;
  name: string;
  letters: string;
  own: boolean;
}

/**
 * Who is at each place of a settlement (87-A1, 87-B1): by the town entry's key, the characters in `placeId` whose spot
 * is that entry, in the order given, with their letters (`lettersOf`, the party circles' rule) and `own` for the
 * reader's characters. A character with no spot, or in another settlement, is at none. Pure.
 */
export function peopleAtPlaces(
  whereabouts: readonly Whereabouts[] | null,
  placeId: string,
  names: ReadonlyMap<string, string>,
  lettersOf: ReadonlyMap<string, string>,
  own: ReadonlySet<string>,
): Map<string, PersonAt[]> {
  const out = new Map<string, PersonAt[]>();
  for (const w of whereabouts ?? []) {
    if (w.placeId !== placeId || !w.spot) continue;
    const name = names.get(w.actorId);
    if (name === undefined) continue;
    const at = out.get(w.spot) ?? [];
    at.push({ id: w.actorId, name, letters: lettersOf.get(w.actorId) ?? '?', own: own.has(w.actorId) });
    out.set(w.spot, at);
  }
  return out;
}

/** Whether any character in the settlement stands at one of its places: only then are the characters' names read. */
export const anyoneAtAPlace = (whereabouts: readonly Whereabouts[] | null, placeId: string): boolean => (whereabouts ?? []).some((w) => w.placeId === placeId && !!w.spot);

/** The words a row says of who is there ("Wenna and Odo here"); '' for nobody. */
export function peopleWords(people: readonly PersonAt[]): string {
  const names = people.map((p) => p.name);
  if (names.length === 0) return '';
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
  return `${list} here`;
}

/** A closed place's pop-up words (ts-29; hard rule 10): the row stays tappable and says why. */
export const closedWords = (name: string): { title: string; why: string } => ({ title: `${name} is closed`, why: 'The GM has closed it for today. It opens again when the GM says so.' });

/** The settlement's own row, as the GM reads it (its town list, its pack link, its size); null if it can't be read. */
export async function loadSettlementPlace(db: Db, placeId: string): Promise<Place | null> {
  const { data, error } = await db.from('places').select(PLACE_COLUMNS).eq('id', placeId).eq('undone', false).maybeSingle();
  if (error || !data) return null;
  return toPlace(data as Record<string, unknown>, null);
}
