// The stand-in's copy of a pack's limits (#1609): what public.import_pack asks before it writes anything. Only that part
// of the function is copied here; the rest of the stand-in's import is `importPack` in fakeDb.ts. An import that arrives
// twice (#2031) is not copied: only the database's test shows it (supabase/tests/db-2031-pack-and-find-once.test.ts).
// mirrors: public.import_pack from 20270102001470_db_2206_update_once.sql

type Row = Record<string, unknown>;

export const MAX_PACK_BYTES = 25 * 1024 * 1024;
export const MAX_PACK_ENTRIES = 20_000;
/** One entry's limit; a rules set, which holds the pack's reference panels, has none of its own. */
export const MAX_ENTRY_BYTES = 256 * 1024;
/** What the app adds to `meta` for a save over a stored pack: no part of the file. */
const SAVE_KEYS = ['keep', 'restore_kept', 'places', 'undo_places_of'];

/**
 * A size as the text sent, in bytes. The database measures its own form of the same data (pg_column_size), which differs
 * a little, so only the database's tests land on a limit exactly (supabase/tests/db-1609-pack-size-limit.test.ts).
 */
const bytesOf = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;
const total = (sizes: number[]): number => sizes.reduce((sum, size) => sum + size, 0);

/**
 * The database's refusal of a save over a limit, or of one that names an entry twice (#1966), or null. The entries
 * `restore_kept` names count apart from the file's.
 */
export function packRefused(meta: Row, entries: Row[], replacing: boolean): { message: string; code: string; details?: string } | null {
  const refused = (message: string, details?: string) => ({ message, code: 'GR413', details });
  const keyOf = (entry: Row) => `${String(entry.kind)}/${String(entry.pack_entry_id)}`;
  const restored = new Set((replacing && Array.isArray(meta.restore_kept) ? (meta.restore_kept as Row[]) : []).map(keyOf));
  const sized = entries.map((entry) => ({ key: keyOf(entry), kind: entry.kind, kept: restored.has(keyOf(entry)), bytes: bytesOf(entry) }));
  const file = sized.filter((entry) => !entry.kept).map((entry) => entry.bytes);
  const kept = sized.filter((entry) => entry.kept).map((entry) => entry.bytes);
  if (file.length > MAX_PACK_ENTRIES || kept.length > MAX_PACK_ENTRIES) return refused('A pack can hold at most 20,000 entries.');
  const largest = sized.filter((entry) => entry.kind !== 'rulesSet').sort((a, b) => b.bytes - a.bytes)[0];
  if (largest && largest.bytes > MAX_ENTRY_BYTES) return refused('One entry of a pack can be at most 256 KB.', largest.key);
  const fileMeta = bytesOf(Object.fromEntries(Object.entries(meta).filter(([key]) => !SAVE_KEYS.includes(key))));
  if (total(file) + fileMeta > MAX_PACK_BYTES || total(kept) + bytesOf(meta) - fileMeta > MAX_PACK_BYTES) return refused('A pack can be at most 25 MB.');
  const named = entries.filter((entry) => entry.kind != null && entry.pack_entry_id != null).map(keyOf);
  if (new Set(named).size < named.length) return { message: 'A pack can hold an entry only once.', code: '21000' };
  return null;
}
