// The pack checker's spread fields (fx2-19, fx2-23; spec fixes-loop-2, FX2-10, #751): a class's or a kindred's `spread`,
// `{ "blocks": [ … ] }`, its spread as the book prints it, and its `afterLevel`, `[{ "level": 8, "text": … }]`, the text
// that holds from that level, which the app shows at the end of the pages under "After reaching level 8"
// (src/modules/library/spread.ts). So:
// - `spread` and each `afterLevel` `text` go through the rule text checks, there (scripts/pack-rule-text.mjs,
//   `spreadTextFields`): what the reader leaves out is an error, the rest a note; their links stay with the town check;
// - a note for an `afterLevel` that isn't a list, an entry that isn't `{ level, text }`, a `level` that isn't a whole
//   number of 1 or more, an entry with no text, and two entries of one level;
// - a note for a `spread` that holds a heading "After reaching level N" while `afterLevel` is also given (the app adds
//   that heading itself, so the text would show twice).
// Used by scripts/pack-format.mjs (notes); tested in scripts/pack-spread.test.mjs.
// Every name in the tests is made up (hard rule 2).

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const AFTER_HEADING = /^after reaching level \d+\b/i;

/** Every class and kindred, as [path, entry]. */
const entriesWithSpread = (file) =>
  ['classes', 'races'].flatMap((part) => list(isObject(file) ? file[part] : undefined).flatMap((entry, i) => (isObject(entry) ? [[`${part}[${i}]`, entry]] : [])));

/** The headings a spread holds, a box's too. */
const headingsIn = (blocks) => list(blocks).flatMap((b) => (!isObject(b) ? [] : typeof b.h === 'string' ? [b.h.trim()] : Array.isArray(b.box) ? headingsIn(b.box) : []));

/** The notes on the fields' shape, for scripts/pack-format.mjs: the after-level list and its levels, and a heading written twice. */
export function spreadNotes(file) {
  const notes = [];
  for (const [path, entry] of entriesWithSpread(file)) {
    if (entry.afterLevel !== undefined && !Array.isArray(entry.afterLevel)) {
      notes.push(`${path}.afterLevel should be a list of { "level", "text" }; the app reads none of it.`);
      continue;
    }
    const seen = new Map();
    list(entry.afterLevel).forEach((after, j) => {
      const at = `${path}.afterLevel[${j}]`;
      if (!isObject(after)) return notes.push(`${at} should be { "level", "text" }; the app reads none of that entry.`);
      if (!Number.isInteger(after.level) || after.level < 1) {
        const why = after.level === undefined ? ' has no level' : `: level ${JSON.stringify(after.level)} isn't a whole number of 1 or more`;
        notes.push(`${at}${why}; the app leaves the entry out.`);
      }
      else if (seen.has(after.level)) notes.push(`${at}: level ${after.level} is given twice (also ${path}.afterLevel[${seen.get(after.level)}]); the pages show both, one after the other.`);
      else seen.set(after.level, j);
      if (after.text === undefined || after.text === null || (typeof after.text === 'string' && !after.text.trim())) notes.push(`${at} has no text; the app leaves the entry out.`);
    });
    if (entry.afterLevel !== undefined && isObject(entry.spread)) {
      const twice = headingsIn(entry.spread.blocks).filter((h) => AFTER_HEADING.test(h));
      if (twice.length > 0) notes.push(`${path}.spread holds the heading "${twice[0]}" while afterLevel is also given; the app adds that heading itself, so leave the after-level text out of the spread.`);
    }
  }
  return notes;
}
