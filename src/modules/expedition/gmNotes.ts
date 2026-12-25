// The GM's Notes on a place (scene-build SB6; #1677; page 97, 97-G7): one page of writing over the five headings the
// place's notes are stored under (`place_notes`, GM only by its row-level security). No new storage: the page's words
// fill the first heading, then the next, 4000 characters each, as the place's own save (`editPlace`) takes them.
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { NOTE_HEADINGS, NOTE_WORDS, PLACE_COLUMNS, PLACE_TEXT_MAX, toPlace, type Place, type PlaceNotes } from './placePlay.ts';

/** The most a page holds: every heading full. */
export const GM_NOTES_FULL = PLACE_TEXT_MAX * NOTE_HEADINGS.length;

const NOTE_COLUMNS = 'id, traps, puzzles, encounters, treasure, doors, version, updated_at';

/** The page's words for storage, by whole characters as the database counts them; what is past the last heading stays in it, for the database to refuse, never cut. */
export function splitNotes(page: string): PlaceNotes {
  const chars = [...page];
  const last = NOTE_HEADINGS.length - 1;
  return Object.fromEntries(NOTE_HEADINGS.map((h, i) => [h, chars.slice(i * PLACE_TEXT_MAX, i === last ? undefined : (i + 1) * PLACE_TEXT_MAX).join('')])) as PlaceNotes;
}

/**
 * The stored notes as one page. Notes this page wrote (each heading before the last one used is full) come back exactly.
 * Older ones: a pack's lines run on from heading to heading; notes typed under their headings keep the heading's word.
 */
export function joinNotes(notes: PlaceNotes, fromPack: boolean): string {
  const last = NOTE_HEADINGS.reduce((found, h, i) => (notes[h] === '' ? found : i), -1);
  const used = NOTE_HEADINGS.slice(0, last + 1);
  if (used.slice(0, -1).every((h) => [...notes[h]].length === PLACE_TEXT_MAX)) return used.map((h) => notes[h]).join('');
  const filled = used.filter((h) => notes[h].trim());
  return filled.map((h) => (fromPack ? notes[h] : `${NOTE_WORDS[h]}: ${notes[h]}`)).join('\n');
}

/** A place's page as stored now, with the version its next save names; null when it can't be read. */
export async function loadPlacePage(db: Db, place: Pick<Place, 'id' | 'pack'>): Promise<{ body: string; version: number } | null> {
  const { data, error } = await db.from('place_notes').select(NOTE_COLUMNS).eq('id', place.id).maybeSingle();
  if (error || !data) return null;
  const { notes, notesVersion } = toPlace({ id: place.id }, data as Record<string, unknown>);
  return { body: joinNotes(notes!, !!place.pack), version: notesVersion };
}

/** A place with notes, for the app menu's GM notes. */
export interface NotedPlace {
  place: Place;
  /** The first line written. */
  first: string;
  /** When its notes last changed. */
  at: string;
}

/** Every place of the campaign with notes, the newest first; null when they can't be read. */
export async function loadNotedPlaces(db: Db, campaignId: string): Promise<NotedPlace[] | null> {
  const [places, notes] = await Promise.all([
    allRows<Record<string, unknown>>((from, to) => db.from('places').select(PLACE_COLUMNS).eq('campaign_id', campaignId).eq('undone', false).order('id').range(from, to)),
    allRows<Record<string, unknown>>((from, to) => db.from('place_notes').select(NOTE_COLUMNS).eq('campaign_id', campaignId).eq('undone', false).order('id').range(from, to)),
  ]);
  if (!places || !notes) return null;
  const notesOf = new Map(notes.map((row) => [String(row.id), row]));
  return places
    .flatMap((row) => {
      const written = notesOf.get(String(row.id));
      if (!written) return [];
      const place = toPlace(row, written);
      const first = joinNotes(place.notes!, !!place.pack).split('\n').find((line) => line.trim());
      return first ? [{ place, first: first.trim(), at: String(written.updated_at ?? '') }] : [];
    })
    .sort((a, b) => b.at.localeCompare(a.at) || a.place.name.localeCompare(b.place.name));
}
