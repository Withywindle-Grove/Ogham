// Tests for the pack creator's trial command (`npm run pack:trial`; spec pack-creator-test-book, TB1, #1929): its steps,
// and the stamp that ties the test book's PDF to its source. No test here opens a browser.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { BOOK_DIR, BOOK_PDF, bookStamp, stampBook } from './pack-trial-stamp.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const trial = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'pack-trial.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });

describe('the test book in the repository', () => {
  // Purpose: the committed PDF was made from the source as it is now (spec test 13); if this fails, run
  // `npm run pack:trial -- book` and commit the PDF and its stamp with the source.
  it('has a PDF made from its source', () => {
    expect(bookStamp()).toMatch(/^[0-9a-f]{12}$/);
  });

  // Purpose: git takes the test book's PDF and still refuses every other PDF, one beside it and one of the same name
  // elsewhere included, so a real book is never committed by accident.
  it('is the only PDF git does not ignore', () => {
    const ignored = (path) => spawnSync('git', ['check-ignore', '-q', '--no-index', path], { cwd: CHECKOUT, env: withoutGitVariables() }).status === 0;
    const pdf = relative(CHECKOUT, join(BOOK_DIR, BOOK_PDF)).replaceAll('\\', '/');
    expect(ignored(pdf)).toBe(false);
    expect(ignored(pdf.replace(BOOK_PDF, 'other.pdf'))).toBe(true);
    expect(ignored(pdf.replace(BOOK_PDF, `source/${BOOK_PDF}`))).toBe(true);
    expect(ignored(BOOK_PDF)).toBe(true);
    expect(execFileSync('git', ['ls-files', '*.pdf'], { cwd: CHECKOUT, env: withoutGitVariables(), encoding: 'utf8' }).split('\n').filter((file) => file && file !== pdf)).toEqual([]);
  });
});

describe('the stamp of a book', () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'pack-trial-book-'));
    mkdirSync(join(dir, 'source', 'maps'), { recursive: true });
    writeFileSync(join(dir, 'source', '01-fen.html'), '<p>The fen.</p>\n<p>The mire.</p>\n');
    writeFileSync(join(dir, 'source', 'maps', 'squares.json'), '[]\n');
    writeFileSync(join(dir, BOOK_PDF), 'printed once');
    stampBook(dir);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  // Purpose: any change to the source after the print is caught: a file edited, added, renamed or removed, in a
  // folder of its own too, so a later part of the book needs no change here.
  it.each([
    ['edited', () => writeFileSync(join(dir, 'source', '01-fen.html'), '<p>The fens.</p>\n')],
    ['edited in a folder', () => writeFileSync(join(dir, 'source', 'maps', 'squares.json'), '[1]\n')],
    ['added', () => writeFileSync(join(dir, 'source', '06-mill.html'), '')],
    ['renamed', () => renameSync(join(dir, 'source', '01-fen.html'), join(dir, 'source', '02-fen.html'))],
    ['removed', () => rmSync(join(dir, 'source', '01-fen.html'))],
  ])('is refused when a source file was %s and the PDF was not made again', (_what, change) => {
    expect(bookStamp(dir)).toMatch(/^[0-9a-f]{12}$/);
    change();
    expect(() => bookStamp(dir)).toThrow('npm run pack:trial -- book');
  });

  // Purpose: a PDF that is not the one that was stamped is caught, so a stamp cannot vouch for another file.
  it('is refused when the PDF is another file', () => {
    writeFileSync(join(dir, BOOK_PDF), 'printed by hand');
    expect(() => bookStamp(dir)).toThrow('npm run pack:trial -- book');
  });

  // Purpose: a book that was never printed is refused in the same words, not with a missing-file error.
  it('is refused when there is no PDF', () => {
    rmSync(join(dir, BOOK_PDF));
    expect(() => bookStamp(dir)).toThrow('npm run pack:trial -- book');
  });

  // Purpose: a Windows checkout, whose text files end their lines with CR and LF, has the same stamp as a Linux one.
  it('does not depend on the line ends of the checkout', () => {
    const before = bookStamp(dir);
    const file = join(dir, 'source', '01-fen.html');
    writeFileSync(file, readFileSync(file, 'utf8').replaceAll('\n', '\r\n'));
    expect(bookStamp(dir)).toBe(before);
  });
});

describe('npm run pack:trial', () => {
  // Purpose: with no step, or a word that is no step, the command names its three steps and fails.
  it.each([[[]], [['print']], [['constructor']]])('names its steps when given %j', (args) => {
    const run = trial(...args);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('book, prepare, score');
  });
});
