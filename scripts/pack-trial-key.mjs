// The key of the pack creator's trial (spec pack-creator-test-book, TB2): where it lies, its printed units, and the
// squares of its levels.
//   node scripts/pack-trial-key.mjs          reads the test book's PDF again and keeps its printed units with the key
//   node scripts/pack-trial-key.mjs levels   writes the squares of the book's maps into the adventure's levels
// Run them by hand after the book changes: the first needs PyMuPDF, which the app and its tests never do. The units
// carry the book's stamp, so a test finds units that were read from an older book.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOK_DIR, BOOK_PDF, bookStamp } from './pack-trial-stamp.mjs';
import { pythonCommand } from './python-tests.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const KEY_DIR = join(root, 'scripts', 'fixtures', 'pack-trial', 'key');
export const UNITS_FILE = join(KEY_DIR, 'printed-units.json');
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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) (process.argv[2] === 'levels' ? keepLevels : keepUnits)();
