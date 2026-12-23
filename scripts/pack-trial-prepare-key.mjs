// Finds what a trial folder holds of an answer sheet (spec pack-creator-test-book, TB3, spec test 10). For tests: with
// a small invented key (pack-trial-prepare.test.mjs), and with the real one, whose folder the caller names.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

/** A shorter line is no evidence: an invented name also stands in the pack format's examples. */
const FEWEST_WORDS = 4;
const TEXT = /\.(json|md|mjs|js|html|css|txt|csv|py|svg|uvtt)$/i;
/** Code of the key's side is no evidence either: any two programs share a line such as `for (let i = 0;`. */
const CODE = /\.(mjs|js|css|py)$/i;

const filesOf = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
const hashOf = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
/** The words alone, in lower case with one space around each: quotes, marks, line breaks and JSON's escapes are gone. */
const wordsOf = (text) => ` ${text.replace(/\\[nrt"]/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/** Every key and every text of a JSON value. */
function* stringsIn(value) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') {
    for (const [name, inside] of Object.entries(value)) {
      if (!Array.isArray(value)) yield name;
      yield* stringsIn(inside);
    }
  }
}

/** A file's lines, each as its words: each sentence of each text, when it is long enough to be evidence. */
function linesOf(path) {
  const text = readFileSync(path, 'utf8');
  let texts;
  if (/\.json$/i.test(path)) texts = [...stringsIn(JSON.parse(text))];
  else if (/\.(html|svg)$/i.test(path)) texts = text.replace(/<!--.*?-->/gs, '').split(/<[^>]*>/);
  // A paragraph, a list line, a heading or a table row; a line break inside a paragraph ends nothing.
  else texts = text.split(/\n\s*\n|\n(?=\s*(?:[-*#|]|\d+\.))/);
  return texts
    .flatMap((one) => one.split(/[.!?:;|](?:\s|$)/))
    .map(wordsOf)
    .filter((line) => /\p{L}/u.test(line) && line.trim().split(' ').length >= FEWEST_WORDS);
}

/** What `folder` holds of the files in `keyDir`, one line each; none is an empty list. */
export function keyTraces(folder, keyDir) {
  const keyFiles = filesOf(keyDir);
  if (keyFiles.length === 0) throw new Error(`${keyDir} holds no file, so nothing could be found.`);
  const names = new Set(keyFiles.map((path) => basename(path).toLowerCase()));
  const hashes = new Map(keyFiles.map((path) => [hashOf(path), relative(keyDir, path)]));
  const lines = new Set(keyFiles.filter((path) => TEXT.test(path) && !CODE.test(path)).flatMap(linesOf));
  return filesOf(folder).flatMap((path) => {
    const shown = relative(folder, path).replaceAll('\\', '/');
    const found = [];
    if (names.has(basename(path).toLowerCase())) found.push(`${shown}: has the name of a file of the key`);
    if (hashes.has(hashOf(path))) found.push(`${shown}: is the key's ${hashes.get(hashOf(path))}`);
    if (TEXT.test(path)) {
      const text = wordsOf(readFileSync(path, 'utf8'));
      for (const line of lines) if (text.includes(line)) found.push(`${shown}: holds the key's line "${line.trim()}"`);
    }
    return found;
  });
}
