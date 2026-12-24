// The key of the pack creator's trial (spec pack-creator-test-book, TB2): where it lies, its printed units, and the
// squares of its levels.
//   node scripts/pack-trial-key.mjs          reads the test book's PDF again and keeps its printed units with the key
//   node scripts/pack-trial-key.mjs levels   writes the squares of the book's maps into the adventure's levels
//   node scripts/pack-trial-key.mjs pictures cuts the adventure's pictures out of the PDF, for the reviewer's test
// Run them by hand after the book changes: the first and the last need PyMuPDF (the last Pillow too), which the app and
// its tests never do. The units and the pictures carry the book's stamp, so a test finds those of an older book.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBook } from './pack-trial-book.mjs';
import { BOOK_DIR, BOOK_PDF, bookStamp } from './pack-trial-stamp.mjs';
import { pythonCommand } from './python-tests.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const KEY_DIR = join(root, 'scripts', 'fixtures', 'pack-trial', 'key');
export const UNITS_FILE = join(KEY_DIR, 'printed-units.json');
/** The pictures that the adventure names, by the pack's own paths, and pictures.json with the stamp of their book. */
export const PICTURES_DIR = join(KEY_DIR, 'pictures');
export const SKILL_SCRIPTS = join(root, '.claude', 'skills', 'pack-creation', 'scripts');

/** Runs one of the skill's Python tools; its output, or an error with what it said. */
export function skillTool(name, ...args) {
  const { command, args: first } = pythonCommand();
  const run = spawnSync(command, [...first, join(SKILL_SCRIPTS, name), ...args], { encoding: 'utf8', cwd: root, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (run.error || run.status !== 0) throw new Error(`${name} stopped: ${run.error?.message ?? run.stderr}`);
  return run.stdout;
}

const without = (key) => (entry) => Object.fromEntries(Object.entries(entry).filter(([name]) => name !== key));

/**
 * The `vtt` block (07, The squares the app draws a level from) of each level the book draws, by the level's place id.
 * The book's maps are drawn from the same list, so nobody reads a square by eye. What the format has no field for stays
 * out: a room's label, and which door is secret (its way says so).
 */
export function levelSquares() {
  const levels = JSON.parse(readFileSync(join(BOOK_DIR, 'source', 'levels.json'), 'utf8'));
  return new Map(
    levels.map(({ id, columns, rows, squareFeet, rooms, corridors, doors, stairs, features }) => [
      `mill-${id}`,
      { columns, rows, squareFeet, draw: true, rooms: rooms.map(without('label')), corridors, doors: doors.map(without('secret')), stairs, features },
    ]),
  );
}

/** Writes each level's squares into the adventure's pack. */
function keepLevels() {
  const path = join(KEY_DIR, 'sunken-mill.json');
  const pack = JSON.parse(readFileSync(path, 'utf8'));
  const squares = levelSquares();
  for (const place of pack.locations) if (squares.has(place.id)) place.vtt = squares.get(place.id);
  writeFileSync(path, `${JSON.stringify(pack, null, 1)}\n`);
  console.log(`Kept the squares of the levels: ${path}`);
}

/** Reads the PDF's units again. The cover and the contents page (PDF pages 1 and 2) have no printed number. */
function keepUnits() {
  const stamp = bookStamp();
  const folder = mkdtempSync(join(tmpdir(), 'pack-trial-units-'));
  try {
    const out = join(folder, 'units.json');
    skillTool('book_units.py', join(BOOK_DIR, BOOK_PDF), '--offset', '2', '--skip', '1,2', '--book', 'M', '--out', out);
    const { units, pageText, ...about } = JSON.parse(readFileSync(out, 'utf8'));
    const lines = (list) => list.map((item) => `  ${item}`).join(',\n');
    const head = JSON.stringify({ stamp, ...about, file: BOOK_PDF }).slice(0, -1);
    const text = lines(Object.entries(pageText).map(([page, words]) => `${JSON.stringify(page)}: ${JSON.stringify(words)}`));
    writeFileSync(UNITS_FILE, `${head},\n "units": [\n${lines(units.map((unit) => JSON.stringify(unit)))}\n ],\n "pageText": {\n${text}\n }}\n`);
    console.log(`Kept ${units.length} printed units, book stamp ${stamp}: ${UNITS_FILE}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Runs in the browser: where each picture stands in the book, { id, pdfPage, bbox }, in points from the page's top left. */
function pictureBoxes() {
  const pages = [...document.querySelectorAll('.page')];
  const boxOf = (id, elements) => {
    const page = elements[0].closest('.page');
    const at = page.getBoundingClientRect();
    const all = elements.map((element) => element.getBoundingClientRect());
    const edges = [Math.min(...all.map((r) => r.left)) - at.left, Math.min(...all.map((r) => r.top)) - at.top, Math.max(...all.map((r) => r.right)) - at.left, Math.max(...all.map((r) => r.bottom)) - at.top];
    return { id, pdfPage: pages.indexOf(page) + 1, bbox: edges.map((px, i) => Math.round((px * 0.75 + (i < 2 ? -2 : 2)) * 10) / 10) };
  };
  const one = (id, selector) => boxOf(id, [document.querySelector(selector)]);
  const rooms = [...document.querySelectorAll('h2')].filter((heading) => /^\d+\. /.test(heading.textContent));
  const crops = rooms.flatMap((heading) => {
    const parts = [heading];
    while (parts.at(-1).nextElementSibling && parts.at(-1).nextElementSibling.tagName !== 'H2') parts.push(parts.at(-1).nextElementSibling);
    const name = `crops/room-${heading.textContent.split('.')[0].padStart(2, '0')}`;
    const aloud = parts.filter((part) => part.matches('.aloud'));
    return [...(aloud.length > 0 ? [boxOf(name, aloud)] : []), boxOf(`${name}-text`, parts)];
  });
  return {
    map: [one('maps/land', '.land'), one('maps/ground-floor', '[data-level="ground"][data-for="gm"]'), one('maps/cellar', '[data-level="cellar"]'), one('maps/players-map', '[data-for="players"]')],
    art: [one('art/tinker', '.portrait')],
    crop: crops,
  };
}

/** Cuts each picture with the skill's own tool, so it has the size that 07 asks for. */
async function keepPictures() {
  const boxes = await withBook((tab) => tab.evaluate(pictureBoxes));
  const folder = mkdtempSync(join(tmpdir(), 'pack-trial-pictures-'));
  try {
    rmSync(PICTURES_DIR, { recursive: true, force: true });
    for (const [kind, list] of Object.entries(boxes)) {
      writeFileSync(join(folder, 'boxes.json'), JSON.stringify({ boxes: list }));
      skillTool('crop.py', join(BOOK_DIR, BOOK_PDF), '--boxes', join(folder, 'boxes.json'), '--out-dir', PICTURES_DIR, '--kind', kind);
    }
    writeFileSync(join(PICTURES_DIR, 'pictures.json'), `${JSON.stringify({ stamp: bookStamp() })}\n`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  console.log(`Kept ${Object.values(boxes).flat().length} pictures: ${PICTURES_DIR}`);
}

const STEPS = { levels: keepLevels, pictures: keepPictures };
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await (STEPS[process.argv[2]] ?? keepUnits)();
