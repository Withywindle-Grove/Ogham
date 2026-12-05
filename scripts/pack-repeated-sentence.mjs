// A sentence pasted into many entries (spec setting-format A-D16, C-R4, ruling lb-26): `npm run pack:check` notes one
// long sentence that appears word for word in several entries of one pack, so a paste the Pack Creator did not mean
// shows. A note only: the exit code stays.

/** The checker's thresholds (technical, A-D16), in this one place: how long a sentence, in how many entries. */
export const REPEATED_SENTENCE = { minWords: 8, minEntries: 3 };
/** How much of the sentence and how many entries the note shows. */
const SHOWN_WORDS = 6;
const SHOWN_ENTRIES = 5;

/**
 * Every text in an entry's data, however deep, but an obstacle's note (a route's `barrier.note`): the book's own words
 * for the GM, repeated on purpose (#596, item 20).
 */
function texts(value, out = [], key = '') {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) texts(item, out);
  else if (value && typeof value === 'object') {
    for (const [k, item] of Object.entries(value)) if (!(key === 'barrier' && k === 'note')) texts(item, out, k);
  }
  return out;
}

/** A text's sentences, each with its spaces made single: a sentence ends at ".", "!" or "?" before a space, or a line. */
const sentences = (text) =>
  text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

/**
 * One note per sentence of `REPEATED_SENTENCE.minWords` words or more found word for word in
 * `REPEATED_SENTENCE.minEntries` entries or more of one pack (the reader's entries): its first words, then the entries
 * by id, the first five and "and <n> more". The note starts with the sentence, so a side file can accept it by its start.
 */
export function repeatedSentenceNotes(entries) {
  /** Each long sentence, and the entries (kind and id) it appears in, in the pack's order. */
  const found = new Map();
  for (const entry of entries) {
    const key = `${entry.kind}:${entry.packEntryId}`;
    for (const sentence of texts(entry.data).flatMap(sentences)) {
      if (sentence.split(' ').length < REPEATED_SENTENCE.minWords) continue;
      const where = found.get(sentence) ?? new Map();
      where.set(key, entry.packEntryId);
      found.set(sentence, where);
    }
  }
  const notes = [];
  for (const [sentence, where] of found) {
    if (where.size < REPEATED_SENTENCE.minEntries) continue;
    const ids = [...where.values()];
    const shown = ids.slice(0, SHOWN_ENTRIES).join(', ');
    const more = ids.length > SHOWN_ENTRIES ? ` and ${ids.length - SHOWN_ENTRIES} more` : '';
    notes.push(`"${sentence.split(' ').slice(0, SHOWN_WORDS).join(' ')} …" appears word for word in ${ids.length} entries: ${shown}${more}.`);
  }
  return notes;
}
