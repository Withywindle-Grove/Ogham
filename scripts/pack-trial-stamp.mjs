// The test book's stamp (spec pack-creator-test-book, TB1): twelve characters that change with any file of the book's
// source. `npm run pack:trial -- book` keeps it beside the PDF, with the PDF's own hash, so a source that changed
// after the print is found with no browser. Results with different stamps are not comparable.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BOOK_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pack-trial', 'book');
export const BOOK_PDF = 'mire-rules.pdf';
const STAMP_FILE = 'stamp.json';

const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

/** The source's stamp: every file under source/, by its path and its text (line ends evened out, for Windows). */
function sourceStamp(dir) {
  const source = join(dir, 'source');
  const files = readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(source.length + 1).replaceAll('\\', '/'))
    .sort();
  return hashOf(JSON.stringify(files.map((file) => [file, readFileSync(join(source, file), 'utf8').replaceAll('\r\n', '\n')])));
}

/** Keeps the stamp of the source and of the PDF just printed from it. For the `book` step only. */
export function stampBook(dir = BOOK_DIR) {
  const stamp = { source: sourceStamp(dir), pdf: hashOf(readFileSync(join(dir, BOOK_PDF))) };
  writeFileSync(join(dir, STAMP_FILE), `${JSON.stringify(stamp)}\n`);
  return stamp.source;
}

/** The book's stamp. Throws when the PDF was not printed from the source as it is now. */
export function bookStamp(dir = BOOK_DIR) {
  const pdf = join(dir, BOOK_PDF);
  const file = join(dir, STAMP_FILE);
  const kept = existsSync(pdf) && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  const now = sourceStamp(dir);
  if (kept?.source !== now || kept.pdf !== hashOf(readFileSync(pdf))) {
    throw new Error(`The test book's PDF was not made from its source as it is now. Run: npm run pack:trial -- book`);
  }
  return now;
}
