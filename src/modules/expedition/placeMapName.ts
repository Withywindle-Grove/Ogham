// The name a map's copy, or a place's picture, is stored under (#2016; pn-1, rp-11): players may come to read it, so it
// never holds a place's own name where players have another name for that place. The copies: placeMap.ts, placePicture.ts.
import { failed, notAllowed, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { readStoredMap } from '../library/packMaps.ts';
import { entryByRef, idsOfEntry } from '../library/stack.ts';

type PlaceNames = { name: string; playersName?: string };

export const MAP_NOT_SAVED_WORDS = "Couldn't save the map. Try again.";

/** A link's words, never its code (rp-11); what is left of a mark that isn't whole goes too, as private.plain_link_text drops it. */
const plainWords = (value: string): string => plainLinks(value).replace(/\[\[[A-Za-z]+:[^\][\s]*(\]\])?/g, '').trim();

/**
 * A place's name as players read it: its players' name, else its own (pn-1), as plain words. '' with no name. For what
 * a player may come to read under a name taken from the place.
 */
export const nameForPlayers = (place: PlaceNames): string => plainWords(place.playersName ?? '') || plainWords(place.name);

/** The name of a copy whose map has no words of its own that players may read. */
export const PLAIN_MAP_NAME = 'A map';

/** A run of letters and digits with its accents, or "&". What draws nothing (a soft hyphen, an emoji's variant mark) doesn't start or end one. */
const WORD = /(?!\p{DI})[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\p{DI}]*|&/gu;
/** A word whatever its case and accents, and however they are written: upper case first, so "ß" and "SS" are one, and "İ" and "i". */
const foldWord = (word: string) => (word === '&' ? 'and' : word).normalize('NFKD').replace(/[\u0300-\u036f\p{DI}]/gu, '').toUpperCase().toLowerCase();
const wordsOf = (text: string): string[] => (text.match(WORD) ?? []).map(foldWord);
const ARTICLES = new Set(['the', 'a', 'an']);

/**
 * The title with each of these places' own names in it given way to the players' name, where the two differ: whatever
 * its case, its accents and the marks between its words, and with or without its leading article. In one pass, the
 * longest name first ("Mill" in "Mill cellar" is that place's name only where "Mill cellar" isn't one, known to players
 * or not); a name put in is not read again. Of two places with one name, one players know by another counts.
 */
function withPlayersNames(title: string, places: readonly PlaceNames[]): string {
  const named = places.map((place) => ({ own: plainWords(place.name), theirs: nameForPlayers(place) }));
  const hidden = named.filter((place) => place.theirs !== place.own);
  // A name of marks alone has no words to look for: only a title that is that name gives way.
  const marks = hidden.find((place) => place.own === title && wordsOf(place.own).length === 0);
  if (marks) return marks.theirs;
  // By a name's words: what stands in its place, null for a name players know, which stays as written.
  const theirs = new Map<string, string | null>();
  const add = (words: string[], name: string | null) => void (words.length > 0 && !theirs.has(words.join(' ')) && theirs.set(words.join(' '), name));
  for (const place of hidden) add(wordsOf(place.own), place.theirs);
  for (const place of named) add(wordsOf(place.own), null);
  for (const place of hidden) if (ARTICLES.has(wordsOf(place.own)[0] ?? '')) add(wordsOf(place.own).slice(1), place.theirs);
  const names = [...theirs].map(([words, name]) => ({ words: words.split(' '), name })).sort((x, y) => y.words.length - x.words.length);
  const found = [...title.matchAll(WORD)].map((m) => ({ word: foldWord(m[0]), start: m.index, end: m.index + m[0].length }));
  let given = '';
  let from = 0;
  for (let at = 0; at < found.length; ) {
    const name = names.find(({ words }) => words.every((word, i) => found[at + i]?.word === word));
    const next = at + (name ? name.words.length : 1);
    if (name && name.name !== null) {
      given += title.slice(from, found[at]!.start) + name.name;
      from = found[next - 1]!.end;
    }
    at = next;
  }
  return given + title.slice(from);
}

/**
 * The name the campaign's copy of a map is given: the pack map's title, else the place's name as players read it. The
 * own name of the place, or of one of the `others`, is never in it where players have another name for that place.
 */
export function mapCopyName(title: string, place: PlaceNames, others: readonly PlaceNames[] = []): string {
  return (withPlayersNames(plainWords(title), [place, ...others]) || nameForPlayers(place) || PLAIN_MAP_NAME).slice(0, 200);
}

/** What a map copy's name is made from. Read without the hidden part: a players' name kept there is not one they know. */
const NAME_FIELDS = ['title', 'file', 'alt', 'locationIds', 'source', 'playerView', 'replaces'] as const;

/**
 * The name for a copy of this map made at this place now, from the campaign's places as they stand (those of the same
 * pack first) and the places of every pack the campaign uses: one with no row yet has its name for players in its pack
 * (`playerView.name`), and one the GM renamed is found by its pack's name for it too.
 * A map its pack gives no title comes with its id for one (packMaps.ts): no words. It is then called after the one
 * place it is the map of, or, being the map of several, plainly: one group must not read the name of another's place.
 */
export async function loadMapCopyName(db: Db, campaignId: string, placeId: string, title: string): Promise<CommandResult<string>> {
  const rows = await allRows((from, to) => db.from('places').select('id, name, players_name, pack_id, pack_entry_id, undone').eq('campaign_id', campaignId).order('id').range(from, to));
  if (!rows) return failed(MAP_NOT_SAVED_WORDS);
  const at = rows.find((p) => p.id === placeId);
  if (!at) return notAllowed(); // Only the GM reads places.
  const namesOf = (p: (typeof rows)[number]): PlaceNames => ({ name: String(p.name ?? ''), playersName: String(p.players_name ?? '') });
  const packId = at.pack_id ? String(at.pack_id) : null;
  // A place taken back and made again has two rows: the one in use counts.
  const inUseFirst = [...rows].sort((x, y) => Number(x.undone === true) - Number(y.undone === true));
  const inPack = packId ? inUseFirst.filter((p) => p.pack_id === packId) : [];
  const rowOf = new Map([...inUseFirst].reverse().map((p) => [`${p.pack_id} ${p.pack_entry_id}`, p]));
  const used = title ? await db.from('campaign_packs').select('pack_id').eq('campaign_id', campaignId) : { data: [], error: null };
  if (used.error) return failed(MAP_NOT_SAVED_WORDS);
  const packIds = title ? [...new Set([...rows, ...(used.data ?? [])].flatMap((p) => (p.pack_id ? [String(p.pack_id)] : [])))] : [];
  const read = rowsOf(await readEntries(db, { packIds, kinds: ['map', 'location'], fields: NAME_FIELDS }));
  if (!read) return failed(MAP_NOT_SAVED_WORDS);
  // The map, and what it is the map of, are of the place's own pack.
  const entries = read.filter((e) => e.packId === packId);
  // A place keeps the entry id it was made with: an Update that gives the entry a new id names the old one (`replaces`).
  const rowOfEntry = (entry: (typeof read)[number]) => idsOfEntry(entry).map((id) => rowOf.get(`${entry.packId} ${id}`)).find((row) => row !== undefined);
  // No title: its id stands in for one; so too with a title the pack keeps for the GM, which isn't in this read.
  const map = entryByRef(entries, 'map', title) ?? entries.find((e) => e.kind === 'map' && e.name === title && !e.data.title);
  if (map) {
    const { locationIds } = readStoredMap({ packEntryId: map.packEntryId, name: map.name, data: map.data });
    const place = locationIds.length === 1 ? entryByRef(entries, 'location', locationIds[0]) : undefined;
    const only = place ? rowOfEntry(place) : locationIds.length === 1 ? rowOf.get(`${packId} ${locationIds[0]!}`) : undefined;
    return ok(only ? mapCopyName('', namesOf(only)) : PLAIN_MAP_NAME);
  }
  // The title may hold a pack's name of a place the GM has renamed since: it gives way to the name as it is now.
  const ofPacks = [...entries, ...read.filter((e) => e.packId !== packId)].filter((e) => e.kind === 'location').map((e): PlaceNames => {
    const row = rowOfEntry(e);
    const view = (e.data.playerView ?? {}) as { name?: unknown };
    return { name: e.name, playersName: row ? nameForPlayers(namesOf(row)) : typeof view.name === 'string' ? view.name : '' };
  });
  return ok(mapCopyName(title, namesOf(at), [...inPack.map(namesOf), ...ofPacks, ...rows.filter((p) => !inPack.includes(p)).map(namesOf)]));
}

/** The place's names as they stand now, for a name players may read. No row to read is a refusal: only the GM reads places. */
export async function loadPlaceNames(db: Db, placeId: string): Promise<CommandResult<PlaceNames>> {
  const { data, error } = await db.from('places').select('name, players_name').eq('id', placeId).maybeSingle();
  if (error) return failed(error.message);
  return data ? ok({ name: String(data.name ?? ''), playersName: String(data.players_name ?? '') }) : notAllowed();
}
