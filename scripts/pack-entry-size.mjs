// The pack checker's look at one entry's size (#1609; docs/07-content-packs.md, "A pack's limits"): the database refuses
// a pack that holds an entry over 256 KB, a rules set apart, which only the whole pack's 25 MB holds. So an entry of any
// other kind over it is an error (exit 1), and a rules set over it a note: its reference panels may move to the top level.
// The size is the entry's JSON text as the import sends it, close to the database's own (pg_column_size), not equal.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-entry-size.test.mjs.

export const MAX_ENTRY_BYTES = 256 * 1024;

const bytesOf = ({ kind, packEntryId, name, data }) => Buffer.byteLength(JSON.stringify({ kind, pack_entry_id: packEntryId, name, data }));
/** The entries over the limit, each with its size in words, rounded up so it never reads as the limit itself. */
const over = (entries) =>
  entries.flatMap((entry) => {
    const bytes = bytesOf(entry);
    return bytes > MAX_ENTRY_BYTES ? [{ entry, size: `${Math.ceil(bytes / 1024)} KB` }] : [];
  });

/** The entries the database would refuse, as the reader made them of the file. */
export const entrySizeErrors = (entries) =>
  over(entries)
    .filter(({ entry }) => entry.kind !== 'rulesSet')
    .map(({ entry, size }) => `${entry.kind} "${entry.packEntryId}": ${size}; one entry can be at most 256 KB, so the app can't import this pack.`);

/** The rules sets over the limit: they import. */
export const entrySizeNotes = (entries) =>
  over(entries)
    .filter(({ entry }) => entry.kind === 'rulesSet')
    .map(({ entry, size }) => `rulesSet "${entry.packEntryId}": ${size}, more than any other entry may be (256 KB); it imports, and its gmReference panels may move to the top level, each an entry of its own.`);
