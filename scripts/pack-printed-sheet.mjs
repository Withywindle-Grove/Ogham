// The pack checker's notes on a setting's printed character sheet (PRS2 of spec print-sheets, G-321; 07, `printed`).
// What the app can't read and leaves out, its own reader says (withPrintedSheets in src/modules/library/printedSheet.ts,
// among the importer's notes). Here is what it keeps and the paper would show wrong: a box off its page, two boxes that
// lie on each other, a `show` that names nothing, a page with no boxes, a list with no title, a page whose picture the
// bundle lacks or the app can't take, a sheet no option tells apart from the one before it, and a map that names a
// sheet's page. Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-printed-sheet.test.mjs
// with the invented pack scripts/fixtures/printed-sheet.fixture.json.
import { MAX_INPUT_BYTES } from '../src/app/image.ts';
import { isPrintedList, PAPERS, readPrintedSheet, sheetPictures, showNames, withPrintedSheets } from '../src/modules/library/printedSheet.ts';
import { optionGateNotes } from './pack-option-gates.mjs';
import { isOverlay } from './pack-sheet-fields.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const words = (value) => (typeof value === 'string' ? value.trim() : '');
const optionOf = (data) => data.option ?? data.onlyWithOption;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What the file names that a `show` may give a key of; a kind it names nothing of is left out, so it is not checked. */
function keysOf(file) {
  const rules = listOf(file.rulesSets);
  const classes = listOf(file.classes);
  const abilities = rules.flatMap((r) => listOf(r.abilities).map((a) => words(a.key)));
  const skills = [
    ...rules.flatMap((r) => listOf(r.skills).map((s) => words(s.id))),
    ...classes.flatMap(({ skills: own }) => (isObject(own) ? [...Object.keys(isObject(own.names) ? own.names : {}), ...listOf(own.byLevel).flatMap(Object.keys)] : [])),
  ];
  const known = {
    scores: abilities,
    abilityModifiers: abilities,
    saves: classes.flatMap((c) => listOf(c.progression).flatMap((row) => (isObject(row.saves) ? Object.keys(row.saves) : []))),
    skills,
    coin: rules.flatMap((r) => listOf(r.currency).map((c) => words(c.key))),
  };
  return Object.fromEntries(Object.entries(known).filter(([, keys]) => keys.length > 0).map(([head, keys]) => [head, new Set(keys)]));
}

/** Why a `show` names nothing, or null when it names something (or the file can't tell). */
function namesNothing(show, fieldKeys, keys) {
  const named = showNames(show, fieldKeys);
  if (named === null) return "which isn't one of the app's words (07, printed) or a field of this layout";
  if (named === 'field' || !named.key) return null;
  if (named.head === 'attackAgainst') return /^-?\d+$/.test(named.key) ? null : 'which needs an armour class after the dot';
  // A modifier's column comes after its score: abilityModifiers.MUS.melee.
  const key = named.head === 'abilityModifiers' ? named.key.split('.')[0] : named.key;
  return !keys[named.head] || keys[named.head].has(key) ? null : `but nothing in this pack has the key "${key}"`;
}

/** The notes on one layout's boxes and pages, as the app reads them. */
function layoutNotes(layout, where, keys) {
  const { pages, boxes } = readPrintedSheet(layout.data);
  const fieldKeys = new Set(listOf(layout.data.fields).map((field) => words(field.key)).filter(Boolean));
  const nameOf = (box) => `the box for ${box.mark ? `the mark "${box.mark}"` : box.things.map((thing) => `"${thing.show}"`).join(', ')} at [${[box.left, box.top, box.width, box.height].join(', ')}] on page ${box.page}`;
  const notes = [];
  for (const [i, page] of pages.entries()) if (!boxes.some((box) => box.page === i + 1)) notes.push(`${where} page ${i + 1} ("${page.imageId}") has no boxes, so it prints empty.`);
  const titled = new Set();
  for (const [i, box] of boxes.entries()) {
    const paper = pages[box.page - 1].paper;
    const { width, height } = PAPERS[paper];
    if (box.left < 0 || box.top < 0 || box.left + box.width > width || box.top + box.height > height) notes.push(`${where} ${nameOf(box)} runs off the page (${paper}: ${width} by ${height} tenths of a point).`);
    if (box.mark && box.option === undefined && !box.loadBy) notes.push(`${where} ${nameOf(box)} has no option and no loadBy, so it prints on every character's sheet.`);
    // The app's letters are 8 points or more, and each takes about 6 points of the box's width.
    if (box.mark && (box.height < 80 || box.width < 60 * [...box.mark].length)) notes.push(`${where} ${nameOf(box)} is too small for its mark, which stands out of it: 8 points high, and 6 wide for each letter.`);
    for (const { show } of box.things) {
      const nothing = namesNothing(show, fieldKeys, keys);
      if (nothing) notes.push(`${where} ${nameOf(box)} shows "${show}", ${nothing}; it prints nothing.`);
    }
    // Boxes that show the same share the title of the first one, so only that one needs it.
    const lists = box.things.filter(({ show }) => isPrintedList(show) && !titled.has(show)).map(({ show }) => show);
    for (const show of lists) titled.add(show);
    if (lists.length > 0 && !box.title) notes.push(`${where} ${nameOf(box)} has no title, the heading on the extra page when its list runs on.`);
    for (const other of boxes.slice(i + 1)) {
      const apart = (box.option !== undefined && other.option !== undefined && !same(box.option, other.option)) || (box.loadBy && other.loadBy && !box.loadBy.some((way) => other.loadBy.includes(way)));
      if (box.page !== other.page || apart) continue;
      if (box.left < other.left + other.width && other.left < box.left + box.width && box.top < other.top + other.height && other.top < box.top + box.height) notes.push(`${where} ${nameOf(box)} lies on ${nameOf(other)}.`);
    }
  }
  return notes;
}

/** One file's notes on its printed sheets; `picture` is the bundle's reader (null for a plain file). */
export function printedSheetNotes(file, { picture = null } = {}) {
  if (!isObject(file)) return [];
  const layouts = listOf(file.fieldTemplates).map((data) => ({ kind: 'fieldTemplate', packEntryId: words(data.id), name: '', data }));
  // The importer says what it leaves out; these are the sheets it keeps.
  const kept = withPrintedSheets(layouts, file).entries.filter((layout) => layout.data.printed !== undefined);
  // An overlay's keys may be its base's, which one file can't show.
  const keys = isOverlay(file) ? {} : keysOf(file);
  const notes = kept.flatMap((layout) => layoutNotes(layout, `fieldTemplates: "${layout.packEntryId}": printed:`, keys));
  // The first sheet whose option is on is the one used, so one after a sheet that is always on is never seen.
  for (const [i, layout] of kept.entries()) {
    const before = kept.slice(0, i).find(({ data }) => optionOf(data) === undefined || same(optionOf(data), optionOf(layout.data)));
    if (before) notes.push(`fieldTemplates: "${layout.packEntryId}": printed: no option tells it apart from the sheet of "${before.packEntryId}", which comes first, so it is never used.`);
  }
  // A box's option reads like a layout field's (of-3); an overlay's may be its base's, which one file can't show.
  if (!isOverlay(file)) {
    const options = listOf(file.options).map((data) => ({ kind: 'option', packEntryId: words(data.id), data }));
    const gated = kept.flatMap((layout) => readPrintedSheet(layout.data).boxes.filter((box) => box.option !== undefined).map((box) => ({ kind: 'printed', packEntryId: `${layout.packEntryId}, ${box.mark || box.things[0].show}`, data: { option: box.option } })));
    notes.push(...optionGateNotes([...options, ...gated]).filter((note) => note.startsWith('printed:')));
  }
  const sheets = new Set(listOf(file.images).filter((image) => image.type === 'sheet').map((image) => words(image.id)));
  for (const image of listOf(file.images)) if (sheets.has(words(image.playerVersionId))) notes.push(`images: "${words(image.id)}": playerVersionId names "${words(image.playerVersionId)}", a printed sheet's page; nothing shows it there.`);
  if (!picture) return notes;
  for (const { id, file: path } of sheetPictures(kept)) {
    const found = picture(path);
    if (!found) notes.push(`images: "${id}": the bundle has no picture at ${path}, so the printed sheet has no such page.`);
    else if (found.size > MAX_INPUT_BYTES) notes.push(`images: "${id}": the picture at ${path} is over ${MAX_INPUT_BYTES / 1024 / 1024} MB, which the app can't take, so the printed sheet has no such page.`);
  }
  return notes;
}
