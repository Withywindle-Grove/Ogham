// What players still see of a pack that the pack no longer has (#2083; "The list", Francis, 23 Dec 2026): a row of a
// place's book text, a picture of such a text, a creature's or a person's picture. An Update dropped it, or its pack was
// taken off the campaign. What was shown stays with the players until the GM hides it, and the card that had its eye
// draws it no more, so the GM gets a list. Data and logic only (src/app/StillShown.tsx draws it). The GM's alone: the two stores
// are, and nothing here is sent to a player (hard rule 5). Hiding is the eyes' own commands: the database hides what its
// pack has lost too.
// And a hazard's old look (#2364): shown before #2346, players read it still, and no card has its eye.
import type { Command, CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { pictureOf } from '../library/packArt.ts';
import { leadWords, readRuleText, type RuleBlock } from '../library/ruleText.ts';
import { ofKindByRef } from '../library/stack.ts';
import { bookCardTable } from './bookCard.ts';
import { hideBookRow, type BookRowInput } from './bookRowShows.ts';
import { bookPicturesOf, bookRowsOf, sheetsOf } from './bookRows.ts';
import { readHazards } from './hazards.ts';
import { hidePicture, loadPictureEye, type PicturedEntry, type PictureInput } from './pictureShows.ts';
import { hidePiece, loadGroupPlaces } from './placePlay.ts';
import { loadPlaceChain, tableEntriesOf, type TableEntry } from './placeRules.ts';

/** One thing that players see, as the GM showed it. */
export interface LiveShow {
  showId: string;
  campaignId: string;
  /** Who sees it; EVERYONE (0): a town's, open to the whole campaign (#2244). */
  group: number;
  /** The pack it came from; null: its place has none any more. */
  packId: string | null;
  /** Its words as players read them; for a creature or a person, the name. */
  words: string;
  /** The place its words are of; for a picture of a place's text, the picture's title, else the place; null: neither is told. */
  of: string | null;
  what: { kind: 'row'; placeId: string; entryId: string | null; rowId: string; tableRow: number | null } | { kind: 'picture'; entry: PicturedEntry } | { kind: 'look'; visitId: string; pieceId: string };
}

/** An entry of the campaign's packs, the GM's: each whole. */
type BookEntry = TableEntry & { packId: string };
/** What the GM's cards are drawn from (`stillShownBook`, src/app/stillShownBook.ts, makes it). */
export interface StillShownBook {
  /**
   * Every pack's own entries, also one that another pack's stands before in the setting rules: a card draws its own
   * pack's. Left out: what an Update dropped and kept only because something uses it (a place that the campaign made is
   * one), and a place whose card never opens.
   */
  entries: readonly BookEntry[];
  /** The entry whose sheet an id in a text of the pack `home` opens; null: none. */
  opens: (home: string, kind: 'npc' | 'statBlock', id: string) => { packId: string; packEntryId: string } | null;
}

/** The words of one shown block, in one line. */
function wordsOf(block: RuleBlock): string {
  switch (block.kind) {
    case 'lead':
      return `${leadWords(block.lead, block.asPrinted) === block.lead ? block.lead : `${block.lead}:`} ${block.text}`;
    case 'list':
      return block.items.join(', ');
    case 'box':
      return [...(block.title ? [block.title] : []), ...block.blocks.map(wordsOf)].join(' ');
    case 'table':
      return `${block.title}: ${block.rows.map((cells) => cells.filter((cell) => cell !== '').join(', ')).join('; ')}`;
    case 'tableRef':
      return '';
    default:
      return block.text;
  }
}
/** The words a row was shown with, in one line. */
function shownWords(stored: unknown): string {
  const text = readRuleText(stored).value;
  if (text === null) return '';
  return plainLinks(typeof text === 'string' ? text : text.blocks.map(wordsOf).join(' ')).trim();
}

/** How many places one request asks for: a longer list of ids makes too long an address. */
const PLACES_AT_ONCE = 100;

/**
 * Everything of the book that players of the campaign see now, by group: place by place its rows, then its pictures, and
 * the creatures' and people's last. Null if it couldn't be read.
 */
export async function loadLiveShows(db: Db, campaignId: string): Promise<LiveShow[] | null> {
  const [rows, pictures] = await Promise.all([
    allRows((from, to) =>
      db
        .from('place_row_shows')
        .select('id, place_id, group_number, row_id, table_row, words')
        .eq('campaign_id', campaignId)
        .eq('shown', true)
        .eq('undone', false)
        .eq('replaced', false)
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) =>
      db
        .from('picture_shows')
        .select('id, group_number, pack_id, entry_kind, entry_id, entry_name, alt')
        .eq('campaign_id', campaignId)
        .eq('shown', true)
        .eq('undone', false)
        .eq('replaced', false)
        .order('id')
        .range(from, to),
    ),
  ]);
  if (!rows || !pictures) return null;
  const ids = [...new Set(rows.map((row) => row.place_id))];
  const parts = Array.from({ length: Math.ceil(ids.length / PLACES_AT_ONCE) }, (_, i) => ids.slice(i * PLACES_AT_ONCE, (i + 1) * PLACES_AT_ONCE));
  const found = await Promise.all(parts.map((some) => db.from('places').select('id, name, pack_id, pack_entry_id, undone').in('id', some)));
  if (found.some((part) => part.error)) return null;
  const places = new Map(found.flatMap((part) => part.data ?? []).map((place) => [place.id, place]));
  const shows = [
    ...rows.flatMap((row): LiveShow[] => {
      const place = places.get(row.place_id);
      // Players read nothing of a place whose making was undone.
      if (!place || place.undone) return [];
      // A merchant's special line (#2244) is no row of the place's text, and its players' read is not this one.
      if (row.row_id.startsWith('service:')) return [];
      const what = { kind: 'row' as const, placeId: row.place_id, entryId: place.pack_entry_id, rowId: row.row_id, tableRow: row.table_row };
      return [{ showId: row.id, campaignId, group: row.group_number, packId: place.pack_id, words: shownWords(row.words), of: place.name, what }];
    }),
    ...pictures.map((picture): LiveShow => {
      const inText = picture.entry_kind === 'image';
      const what = { kind: 'picture' as const, entry: { packId: picture.pack_id, kind: picture.entry_kind as PicturedEntry['kind'], entryId: picture.entry_id } };
      return { showId: picture.id, campaignId, group: picture.group_number, packId: picture.pack_id, words: inText ? picture.alt : picture.entry_name, of: inText ? picture.entry_name : null, what };
    }),
  ];
  return shows.sort(listOrder);
}
const listOrder = (a: LiveShow, b: LiveShow): number => a.group - b.group || Number(a.of === null) - Number(b.of === null) || inOrder(a.of ?? '', b.of ?? '') || b.what.kind.localeCompare(a.what.kind) || inOrder(a.words, b.words);
const inOrder = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

/**
 * The looks of hazards that players still read where their group is now, on the expedition under way (#2364): only there
 * does the database hide one. A piece counts while its words are the look of a hazard that the pack has at the place, as
 * for the players' reads (`private.piece_has_eye`). Null if it couldn't be read.
 */
async function loadOldLooks(db: Db, campaignId: string): Promise<LiveShow[] | null> {
  const trip = await db.from('expeditions').select('id').eq('campaign_id', campaignId).is('ended_at', null).eq('undone', false).maybeSingle();
  if (trip.error) return null;
  const visits = trip.data ? await loadGroupPlaces(db, campaignId, String(trip.data.id)) : new Map<never, never>();
  if (!visits) return null;
  const looks = await Promise.all(
    [...visits.values()].map(async ({ id: visitId, group, place, pieces }): Promise<LiveShow[] | null> => {
      const shown = pieces.filter((piece) => piece.kind === 'hazard' && piece.shown);
      if (shown.length === 0 || !place?.pack) return [];
      const { packId, entryId } = place.pack;
      const chain = await loadPlaceChain(db, packId, entryId);
      if (!chain) return null;
      const now = new Set(readHazards(chain[0]?.data ?? {}).map((hazard) => hazard.appearance));
      return shown.flatMap(({ id: pieceId, text }) => (now.has(text) ? [{ showId: `${visitId}|${pieceId}`, campaignId, group, packId, words: text, of: place.name, what: { kind: 'look' as const, visitId, pieceId } }] : []));
    }),
  );
  return looks.includes(null) ? null : looks.flatMap((some) => some ?? []);
}

/**
 * Whether the GM's cards still have what was shown, so that one draws its eye: the place's text has the row (a table's row
 * by its number); a place's text has the picture; a place's text opens the sheet of the creature or the person, and they
 * have a picture. A pack taken off the campaign has no entry here. Pure.
 */
export function stillIn({ entries, opens }: StillShownBook): (show: LiveShow) => boolean {
  const placesOf = kept((packId: string) => entries.filter((e) => e.packId === packId && e.kind === 'location'));
  const tables = kept((packId: string) => tableEntriesOf(entries, packId));
  const pictures = kept((packId: string) => new Set(placesOf(packId).flatMap((e) => bookPicturesOf(e.data).map(({ id }) => id))));
  const people = entries.filter((e) => e.kind === 'npc');
  /** The creatures and people whose sheet some place's text opens. */
  const opened = kept(
    () =>
      new Set(
        entries.flatMap((place) =>
          place.kind !== 'location'
            ? []
            : sheetsOf(bookRowsOf(place.data, people)).flatMap(({ kind, id }) => {
                const entry = opens(place.packId, kind, id);
                return entry ? [`${kind}|${entry.packId}|${entry.packEntryId}`] : [];
              }),
        ),
      ),
  );
  const rowsOf = kept((key: string) => {
    const [packId = '', entryId = ''] = key.split('|');
    const place = ofKindByRef(placesOf(packId), 'location', entryId);
    return new Map(place ? bookRowsOf(place.data, []).flatMap((row) => (row.id === null ? [] : [[row.id, row.block] as const])) : []);
  });
  return ({ packId, what }) => {
    if (packId === null || what.kind === 'look') return false;
    if (what.kind === 'picture') {
      const { kind, entryId } = what.entry;
      if (kind === 'image') return pictures(packId).has(entryId);
      return entries.some((e) => e.packId === packId && e.kind === kind && e.packEntryId === entryId && pictureOf({ kind, data: e.data }, packId) !== null) && opened('').has(`${kind}|${packId}|${entryId}`);
    }
    const block = what.entryId === null ? undefined : rowsOf(`${packId}|${what.entryId}`).get(what.rowId);
    if (!block) return false;
    if (block.kind !== 'table' && block.kind !== 'tableRef') return what.tableRow === null;
    return !!bookCardTable(block, tables(packId))?.rows.some(({ at }) => at === what.tableRow);
  };
}

/**
 * What players still see and no card of the GM's draws any more, hazards' old looks too. `book` is asked for only when something is shown at all.
 * `fromPack`: what that pack lost alone, so no look. Null if it couldn't be read. A show counts by its stored row alone: one of a visit that
 * was undone since is told too, though players read it only once they are back there.
 */
export async function loadStillShown(db: Db, campaignId: string, book: () => Promise<StillShownBook | null>, fromPack?: string): Promise<LiveShow[] | null> {
  const [live, looks] = await Promise.all([loadLiveShows(db, campaignId), fromPack === undefined ? loadOldLooks(db, campaignId) : []]);
  if (!live || !looks) return null;
  const shows = fromPack === undefined ? live : live.filter((show) => show.packId === fromPack);
  if (shows.length === 0) return looks;
  const read = await book();
  if (!read) return null;
  const has = stillIn(read);
  // The sheet of a creature or a person has an eye only where the database has a picture to show: its file is in. The
  // answer is the same for every group, so each is asked for once.
  const inFile = kept(async (key: string): Promise<boolean | null> => {
    const [packId = '', kind = '', entryId = ''] = key.split('|');
    const eye = await loadPictureEye(db, { campaignId, group: shows[0]!.group, entry: { packId, kind: kind as PicturedEntry['kind'], entryId } });
    return eye && eye.picture !== null;
  });
  const judged = await Promise.all(
    shows.map((show): boolean | null | Promise<boolean | null> => {
      if (!has(show)) return false;
      if (show.what.kind !== 'picture' || show.what.entry.kind === 'image') return true;
      const { packId, kind, entryId } = show.what.entry;
      return inFile(`${packId}|${kind}|${entryId}`);
    }),
  );
  return judged.includes(null) ? null : [...shows.filter((_, i) => judged[i] === false), ...looks].sort(listOrder);
}

/** Hides it from its group: the command its eye had, and what that asks. */
export function hideStillShown(run: <I>(command: Command<I, unknown, string | null>, input: I) => Promise<CommandResult<string | null>>, show: LiveShow): Promise<CommandResult<string | null>> {
  const { campaignId, group, what } = show;
  if (what.kind === 'look') return run(hidePiece, { campaignId, row: { id: what.visitId }, piece: { id: what.pieceId } });
  if (what.kind === 'picture') return run<PictureInput>(hidePicture, { campaignId, group, entry: what.entry });
  return run<BookRowInput>(hideBookRow, { campaignId, group, placeId: what.placeId, rowId: what.rowId, ...(what.tableRow === null ? {} : { tableRow: what.tableRow }) });
}

/** `make`, asked once for each key. */
function kept<T>(make: (key: string) => T): (key: string) => T {
  const made = new Map<string, T>();
  return (key) => {
    const was = made.get(key);
    if (was !== undefined) return was;
    const now = make(key);
    made.set(key, now);
    return now;
  };
}
