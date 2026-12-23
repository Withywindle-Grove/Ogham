// The key of the pack creator's trial (spec pack-creator-test-book, TB2): where it lies, and its printed units.
//   node scripts/pack-trial-key.mjs      reads the test book's PDF again and keeps its printed units with the key
// Run it by hand after the book changes: it needs PyMuPDF, which the app and its tests never do. The units carry the
// book's stamp, so a test finds units that were read from an older book.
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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) keepUnits();
