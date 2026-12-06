// A kit's added lines in the pack checker (cl-5, spec creation-loop, #610; 07 startingKits `added`): `added: true` on
// a line of a kit's `items`, or of a roll row's `items`, marks a line the pack wrote where the book prints none. No
// screen reads it; the checker counts and lists each kit's added lines for reviewers, and notes an `added` that is not
// a plain `true` (that line reads as the book's own). Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-kit-added.test.mjs with invented packs.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const kitsOf = (file) => (isObject(file) && Array.isArray(file.startingKits) ? file.startingKits.filter(isObject) : []);
const linesOf = (holder) => (Array.isArray(holder?.items) ? holder.items : []);

/** A line in words: its item id (or name), with "×2" past one. */
function lineWords(line) {
  const what = isText(line.itemId) ? line.itemId.trim() : isText(line.name) ? line.name.trim() : '(no item)';
  return typeof line.qty === 'number' && line.qty > 1 ? `${what} ×${line.qty}` : what;
}

/** Every line of a kit, with where it sits: its own items first, then each roll's rows in order. */
function kitLines(kit) {
  const lines = linesOf(kit).map((line, n) => ({ line, at: `line ${n + 1}`, place: '' }));
  (Array.isArray(kit.rolls) ? kit.rolls : []).filter(isObject).forEach((roll, r) => {
    const rollName = isText(roll.name) ? `roll "${roll.name.trim()}"` : `roll ${r + 1}`;
    (Array.isArray(roll.rows) ? roll.rows : []).filter(isObject).forEach((row, w) => {
      const range = row.min === row.max ? `${row.min}` : `${row.min}–${row.max}`;
      linesOf(row).forEach((line, n) => lines.push({ line, at: `${rollName}, row ${w + 1}, line ${n + 1}`, place: ` (${rollName}, ${range})` }));
    });
  });
  return lines.filter((l) => isObject(l.line));
}

/** The notes on a file's kit `added` marks: one per `added` that is not a plain true. Never throws. */
export function kitAddedNotes(file) {
  return kitsOf(file).flatMap((kit) =>
    kitLines(kit)
      .filter(({ line }) => line.added !== undefined && line.added !== true)
      .map(({ line, at }) => `startingKits: "${label(kit)}", ${at} (${lineWords(line)}): added should be true (a line the book doesn't print) or left out; ${JSON.stringify(line.added)} is read as the book's own line.`),
  );
}

/** Each kit with added lines, one line a kit: "<kit>: 2 added lines: eel-hooks ×2, waxed-coat (roll "Armour", 4–6)". */
export function kitAddedLines(file) {
  return kitsOf(file).flatMap((kit) => {
    const added = kitLines(kit).filter(({ line }) => line.added === true);
    if (added.length === 0) return [];
    const name = isText(kit.name) ? kit.name.trim() : label(kit);
    return [`${name}: ${added.length} added ${added.length === 1 ? 'line' : 'lines'}: ${added.map(({ line, place }) => `${lineWords(line)}${place}`).join(', ')}`];
  });
}

/** How many added lines the file's kits hold, in all. */
export function kitAddedCount(file) {
  return kitsOf(file).reduce((n, kit) => n + kitLines(kit).filter(({ line }) => line.added === true).length, 0);
}
