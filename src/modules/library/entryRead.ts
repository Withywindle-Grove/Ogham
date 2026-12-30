// The one shared read of library entries (arch2-8; docs/specs/setting-in-play.md, "One shared read of library
// entries"). Every read of `library_entries` goes through it: it casts the rows, pages a long read (the database sends
// at most 1,000 rows a request), answers a failed read the same way everywhere (the three-way answer, arch1-8: here
// they are, nothing there, could not read) and, only when the caller asks (`hidden: true`), lays each entry's hidden
// part (`library_entry_secrets`: an item's gmOnly fields, an entry's provenance, a location's hidden parent…) over it for
// whoever row-level security lets read that part: the pack's owner and the GM of a campaign using it. A player gets
// nothing from that table, so a player's entries stay exactly as the database sent them (hard rule 5: row-level security
// decides, not this read).
//   The two answers have their own types (retro of setting in play, finding 1a; #965): `EntryRow`, the readable part,
// and `WholeEntryRow`, with the hidden part laid over. A path that stores a place or fills words a player gets takes
// only the readable type, so the type check refuses a whole row there; `readableRow` is the one way from whole to
// readable (as `readablePart` cuts it).
//   Writes stay where they are (homebrew.ts, the import function). A database function that returns entries
// (campaign_library) is not a raw read and lays its own part over (campaignPacks.ts).
import type { Db } from '../../core/supabase.ts';
import { allRows } from './allRows.ts';
import type { EntryKind } from './packFile.ts';

/** Marks which part of an entry its data holds (a type only: no value carries it). */
declare const entryPart: unique symbol;
/** An entry's data with nothing of its hidden part: what players may read. A plain record (a test's fixture) is one too. */
export type ReadableData = Record<string, unknown> & { readonly [entryPart]?: 'readable' };
/** An entry's data with the hidden part laid over where this person may read it: never for a players' path. */
export type WholeData = Record<string, unknown> & { readonly [entryPart]?: 'whole' };

/** One library entry as read: its readable part, without the hidden part (the database's library_entries row). */
export interface EntryRow {
  /** The row's own id (library_entries.id). */
  id: string;
  packId: string;
  kind: EntryKind;
  /** The entry's id in its pack. */
  packEntryId: string;
  name: string;
  /** Kept, marked removed (#316): no longer one of the pack's entries, still read by the campaigns using it. */
  removed: boolean;
  /** The entry's data; with `fields`, only those keys (a key the entry lacks is left out). */
  data: ReadableData;
  /** Its pack's version (`packs.content_rev`) in the same moment; only when asked for (`stamp`). */
  contentRev?: number;
}

/** One library entry read with `hidden: true`: its readable part with the hidden part laid over where this person may read it. */
export type WholeEntryRow = Omit<EntryRow, 'data'> & { data: WholeData };

/** Which entries to read. Every filter given must match. */
export interface EntryQuery {
  /** The packs read from. None: nothing is read. */
  packIds: readonly string[];
  /** Only entries of these kinds. */
  kinds?: readonly EntryKind[];
  /** Only entries with these ids in their pack. An empty list reads nothing. */
  entryIds?: readonly string[];
  /** true: only those kept, marked removed; false: only the pack's own; left out: both. */
  removed?: boolean;
  /** Only these keys of the data (a lighter read); left out: the whole data. Plain names only. */
  fields?: readonly string[];
  /**
   * 'id': by row id, always the same. 'packEntryId': by the entry's id in its pack, as the database sorts them (then by
   * row id). Left out: as the database keeps them (a plain read without an order, as the reads before this one were: in
   * practice the pack's own order), and by row id only for a read too long for one page.
   */
  order?: 'id' | 'packEntryId';
  /**
   * true: lay the hidden part over, where this person may read it (the answer is `WholeEntryRow`s). Left out: the
   * readable part only, and the hidden part is never asked for.
   */
  hidden?: boolean;
  /** true: each row says its pack's version too (`contentRev`), read in one request with it, so it is never newer than the data. */
  stamp?: boolean;
}

/** The three-way answer (arch1-8): the entries found, none, or a read that failed. */
export type EntriesRead<Row = EntryRow> = { kind: 'found'; rows: Row[] } | { kind: 'nothing' } | { kind: 'couldNotRead'; message: string };

/** The answer as most callers hold it: the rows (none when nothing was found), or null when the read failed. */
export function rowsOf<Row>(read: EntriesRead<Row>): Row[] | null {
  if (read.kind === 'couldNotRead') return null;
  return read.kind === 'found' ? read.rows : [];
}

/** The most rows the database sends for one request (Supabase's max_rows; allRows.ts). */
const PAGE = 1000;
/** At most this many entries' hidden parts are asked for by their ids; past it, by pack (a long list of ids is too long for one request). */
const BY_ID = 100;
const FIELD = /^[A-Za-z_][A-Za-z0-9_]*$/;
const BASE = 'id, pack_id, kind, pack_entry_id, name, removed';

/** The select for the data: whole, or one aliased column per key (`f_key:data->key`). */
function dataColumns(fields: readonly string[] | undefined): string {
  if (!fields) return 'data';
  for (const field of fields) if (!FIELD.test(field)) throw new Error(`readEntries: "${field}" is not a plain field name.`);
  return fields.map((field) => `f_${field}:data->${field}`).join(', ');
}

/** The data a row carries: whole, or put back together from its aliased keys (a key the entry lacks comes back null and is left out). */
function dataOf(row: Record<string, unknown>, fields: readonly string[] | undefined): Record<string, unknown> {
  if (!fields) return row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? (row.data as Record<string, unknown>) : {};
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    const value = row[`f_${field}`];
    if (value !== null && value !== undefined) data[field] = value;
  }
  return data;
}

type Rows = { data: Record<string, unknown>[] | null; error: { message?: string } | null };

/** Library entries as this person may read them (see the top of this file): the readable part, or whole when asked. */
export function readEntries(db: Db, query: EntryQuery & { hidden: true }): Promise<EntriesRead<WholeEntryRow>>;
export function readEntries(db: Db, query: EntryQuery & { hidden?: false }): Promise<EntriesRead>;
export function readEntries(db: Db, query: EntryQuery): Promise<EntriesRead | EntriesRead<WholeEntryRow>>;
export async function readEntries(db: Db, query: EntryQuery): Promise<EntriesRead | EntriesRead<WholeEntryRow>> {
  if (query.packIds.length === 0 || query.entryIds?.length === 0 || query.kinds?.length === 0) return { kind: 'nothing' };
  const columns = `${BASE}${query.fields?.length === 0 ? '' : `, ${dataColumns(query.fields)}`}${query.stamp ? ', packs(content_rev)' : ''}`;
  let failure = 'The setting rules could not be read.';
  const page = (from: number, to: number, ordered: boolean) => {
    let read = db.from('library_entries').select(columns).in('pack_id', [...query.packIds]);
    if (query.kinds) read = read.in('kind', [...query.kinds]);
    if (query.entryIds) read = read.in('pack_entry_id', [...query.entryIds]);
    if (ordered && query.order === 'packEntryId') read = read.order('pack_entry_id');
    // The select string is built at run time, so the client cannot type its rows: each is an object of the columns named.
    return ((ordered ? read.order('id') : read).range(from, to) as unknown as PromiseLike<Rows>).then((answer) => {
      if (answer.error) failure = answer.error.message ?? failure;
      return answer;
    });
  };
  let raw: Record<string, unknown>[] | null;
  if (query.order) raw = await allRows((from, to) => page(from, to, true));
  else {
    // One page without an order is whole when it is short; a full one is read again by row id, a page at a time
    // (pages without an order may overlap or miss rows).
    const first = await page(0, PAGE - 1, false);
    raw = first.error || !first.data ? null : first.data.length < PAGE ? first.data : await allRows((from, to) => page(from, to, true));
  }
  if (!raw) return { kind: 'couldNotRead', message: failure };
  // Kept entries are told apart here, not in the query: a row seeded without the column reads as the pack's own.
  const wanted = query.removed === undefined ? raw : raw.filter((row) => (row.removed === true) === query.removed);
  if (wanted.length === 0) return { kind: 'nothing' };
  const rows = wanted.map(
    (row): EntryRow => ({
      id: String(row.id),
      packId: String(row.pack_id),
      // The column's check constraint holds it to the pack format's kinds (the import writes only those).
      kind: row.kind as EntryKind,
      packEntryId: String(row.pack_entry_id),
      name: String(row.name ?? ''),
      removed: row.removed === true,
      data: dataOf(row, query.fields),
      ...(query.stamp && typeof (row.packs as { content_rev?: unknown } | null)?.content_rev === 'number' ? { contentRev: (row.packs as { content_rev: number }).content_rev } : {}),
    }),
  );
  if (!query.hidden || query.fields?.length === 0) return { kind: 'found', rows };
  const hidden = await hiddenParts(db, rows, query.fields);
  if (hidden.kind === 'couldNotRead') return hidden;
  return { kind: 'found', rows: laidOver(rows, hidden.parts) };
}

/**
 * An entry's data as players may read it: without the fields its `gmOnly` list names, or the list (as the database
 * keeps an entry's readable part apart, private.hidden_keys, …_m3_cleanup.sql). The one rule for what `gmOnly` hides:
 * a place made from a location, its read-ahead and an Update's refresh (placeFromPack.ts, placeRefresh.ts), and a
 * hook's send words (callsToAdventure.ts) follow it; the GM's place page and place card read the whole entry.
 */
export function readablePart(data: Record<string, unknown>): ReadableData {
  const hidden = new Set(['gmOnly', ...(Array.isArray(data.gmOnly) ? data.gmOnly : [])]);
  return Object.fromEntries(Object.entries(data).filter(([key]) => !hidden.has(key)));
}

/** A whole row as players may read it (`readablePart` of its data): the one way from `WholeEntryRow` to `EntryRow`. */
export function readableRow(row: WholeEntryRow): EntryRow {
  return { ...row, data: readablePart(row.data) };
}

/** Each row with its hidden part (by row id) laid over its data; a row with none is kept as it is. */
function laidOver<T extends { id: string; data: Record<string, unknown> }>(rows: T[], parts: ReadonlyMap<string, Record<string, unknown>>): (Omit<T, 'data'> & { data: WholeData })[] {
  return rows.map((row) => {
    const part = parts.get(row.id);
    return part ? { ...row, data: { ...row.data, ...part } } : row;
  });
}

/**
 * The hidden parts of these rows, by row id: what row-level security lets this person read of `library_entry_secrets`
 * (nothing for a player). Few rows are asked for by id, many by pack.
 */
async function hiddenParts(
  db: Db,
  rows: readonly { id: string; packId: string }[],
  fields: readonly string[] | undefined,
): Promise<{ kind: 'read'; parts: Map<string, Record<string, unknown>> } | { kind: 'couldNotRead'; message: string }> {
  const columns = `id, ${dataColumns(fields)}`;
  let failure = 'The setting rules could not be read.';
  const page = (from: number, to: number, ids?: string[]) => {
    const read = db.from('library_entry_secrets').select(columns);
    // As in readEntries: a select built at run time gives untyped rows.
    return ((ids ? read.in('id', ids) : read.in('pack_id', [...new Set(rows.map((row) => row.packId))])).order('id').range(from, to) as unknown as PromiseLike<Rows>).then((answer) => {
      if (answer.error) failure = answer.error.message ?? failure;
      return answer;
    });
  };
  const found = rows.length <= BY_ID ? await allRows((from, to) => page(from, to, rows.map((row) => row.id))) : await allRows((from, to) => page(from, to));
  if (!found) return { kind: 'couldNotRead', message: failure };
  const parts = new Map<string, Record<string, unknown>>();
  for (const row of found) {
    const part = dataOf(row, fields);
    if (Object.keys(part).length > 0) parts.set(String(row.id), part);
  }
  return { kind: 'read', parts };
}

/**
 * Entries a database function sent (campaign_library) with their hidden part laid over, as `readEntries` does for its
 * own rows. Null if the hidden parts could not be read. For a reader who plays in the campaign read for (`asPlayer`),
 * the hidden part is not asked for (#969): a player holds none, so the rows are whole as they came and the second
 * request is skipped.
 */
export async function withHiddenParts<T extends { id: string; packId: string; data: Record<string, unknown> }>(
  db: Db,
  rows: T[],
  { asPlayer = false }: { asPlayer?: boolean } = {},
): Promise<(Omit<T, 'data'> & { data: WholeData })[] | null> {
  if (rows.length === 0 || asPlayer) return rows;
  const hidden = await hiddenParts(db, rows, undefined);
  if (hidden.kind === 'couldNotRead') return null;
  return laidOver(rows, hidden.parts);
}

/**
 * Entries a database function sent with the hidden parts it sent beside them (`campaign_rules`, SB-2: the parts this
 * person may read of `library_entry_secrets`, by row id), laid over as `withHiddenParts` lays over the parts it reads.
 */
export function withSentHiddenParts<T extends { id: string; data: Record<string, unknown> }>(rows: T[], parts: ReadonlyMap<string, Record<string, unknown>>): (Omit<T, 'data'> & { data: WholeData })[] {
  return laidOver(rows, new Map([...parts].filter(([, part]) => Object.keys(part).length > 0)));
}

/** One entry by its kind, id in its pack, and which of its parts (`EntryQuery`'s fields and hidden). */
type OneEntryQuery = { packId: string; kind: EntryKind; entryId: string; fields?: readonly string[]; hidden?: boolean; stamp?: boolean };
/** The three-way answer for one entry. */
export type EntryRead<Row = EntryRow> = { kind: 'found'; row: Row } | { kind: 'nothing' } | { kind: 'couldNotRead'; message: string };

/** One entry by its kind and id in its pack: the three-way answer, with the entry when found (whole when asked). */
export function readEntry(db: Db, query: OneEntryQuery & { hidden: true }): Promise<EntryRead<WholeEntryRow>>;
export function readEntry(db: Db, query: OneEntryQuery & { hidden?: false }): Promise<EntryRead>;
export async function readEntry(db: Db, query: OneEntryQuery): Promise<EntryRead | EntryRead<WholeEntryRow>> {
  const read = await readEntries(db, { packIds: [query.packId], kinds: [query.kind], entryIds: [query.entryId], ...(query.fields ? { fields: query.fields } : {}), ...(query.hidden ? { hidden: true } : {}), ...(query.stamp ? { stamp: true } : {}) });
  if (read.kind !== 'found') return read;
  // The row is of the kind asked for (the overloads say which); the union of the two answers is not narrowed here.
  const [row] = read.rows as (EntryRow | WholeEntryRow)[];
  return row ? ({ kind: 'found', row } as EntryRead | EntryRead<WholeEntryRow>) : { kind: 'nothing' };
}
