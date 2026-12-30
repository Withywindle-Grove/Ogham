// The pack checker's look at one entry's size (#1609; docs/07-content-packs.md, "A pack's limits"): the database refuses
// a pack that holds an entry over 256 KB, a rules set apart, which only the whole pack's 25 MB holds. So an entry of any
// other kind over it is an error (exit 1), and a rules set over it a note: its reference panels may move to the top level.
// The size is the database's own (pg_column_size of the entry as jsonb), worked out here: a number takes it about five
// times its text, so a map drawn with many numbers is far larger there than in the file.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-entry-size.test.mjs.

export const MAX_ENTRY_BYTES = 256 * 1024;

/** Rounds up to the next multiple of 4: numbers, lists and objects start on one. */
const aligned = (at) => (at + 3) & ~3;
/** A number's bytes: 6 of head, then 2 for each group of four digits, counted from the point, zeros at both ends left out. */
function numberBytes(value) {
  const [digits, power = '0'] = Math.abs(value).toString().split('e');
  const [whole, part = ''] = digits.split('.');
  const all = whole + part;
  const point = whole.length + Number(power);
  const first = all.search(/[1-9]/);
  if (first < 0) return 6;
  const last = all.replace(/0+$/, '').length - 1;
  return 6 + 2 * (Math.floor((last - point) / 4) - Math.floor((first - point) / 4) + 1);
}
/** Where a value ends when it is written from `at`: the database's jsonb form. */
function endOf(value, at) {
  if (typeof value === 'string') return at + Buffer.byteLength(value);
  if (typeof value === 'number') return aligned(at) + numberBytes(value);
  if (value === null || typeof value !== 'object') return at; // null, true and false take no bytes of their own
  if (Array.isArray(value)) return value.reduce((end, item) => endOf(item, end), aligned(at) + 4 + 4 * value.length);
  // An object's keys come first, then its values, both by the keys' length and then their bytes.
  const parts = Object.entries(value)
    .filter(([, part]) => part !== undefined)
    .map(([key, part]) => [Buffer.from(key), part])
    .sort(([a], [b]) => a.length - b.length || Buffer.compare(a, b));
  const start = parts.reduce((end, [key]) => end + key.length, aligned(at) + 4 + 8 * parts.length);
  return parts.reduce((end, [, part]) => endOf(part, end), start);
}
/** What the database's pg_column_size says of this value as jsonb. */
export const jsonbBytes = (value) => endOf(value, 4);

const bytesOf = ({ kind, packEntryId, name, data }) => jsonbBytes({ kind, pack_entry_id: packEntryId, name, data });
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
