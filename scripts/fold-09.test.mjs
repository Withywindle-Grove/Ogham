// Tests for the fold of new decision lines (scripts/fold-09.mjs) and the stamp docs:check reads, on invented logs.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fold, loggedLines, logSum, main, newFileProblems, stampLine, stampProblems, strayEntries } from './fold-09.mjs';

const HEAD = ['# Decisions log', '', '## Standing rulings', '- [core] A standing ruling — 2026-10-01', '', '## 2026-10-02', ''];
const LOG_LINES = ['- 2026-11-02 — [process] An older line — a reason', '- 2026-11-01 — [ui] Appended out of date order — a reason'];
/** The part above the dated log, and a dated log as 09 is kept: newest first, one heading per date. */
const STANDING = HEAD.slice(0, 5);
const NEWEST_FIRST = [
  '## 2026-12-05',
  '- 2026-12-05 — [ui] Already there — why',
  '',
  '## 2026-12-03',
  '- 2026-12-03 — [ui] Three, first — why',
  '- 2026-12-03 — [ui] Three, second — why',
  '',
  '## 2026-11-27',
  '- 2026-11-27 — [ui] The oldest kept — why',
];

/** An invented 09 with a valid stamp, in LF or CRLF. */
function log(eol = '\n', lines = LOG_LINES, head = HEAD) {
  const body = [...head, ...lines];
  return [...body, stampLine(logSum(body))].join(eol) + eol;
}

const quiet = { log: () => {}, error: () => {} };
let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

describe('the stamp at the end of the decisions log', () => {
  // A log as the last fold left it passes.
  it('passes a log whose stamp matches', () => {
    expect(stampProblems(log())).toEqual([]);
  });

  // A line appended at the end of the log, below the stamp, fails and the message names the folder to use instead.
  it('fails a line appended below the stamp, naming docs/09-new', () => {
    const problems = stampProblems(`${log()}- 2026-12-03 — [process] Written straight in — a reason\n`);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/lines after its stamp.*docs\/09-new\/<branch-name>\.md/);
  });

  // A line slipped into the dated log above the stamp fails too: the checksum no longer matches.
  it('fails a line inserted above the stamp', () => {
    const text = log().replace(LOG_LINES[1], `${LOG_LINES[1]}\n- 2026-12-03 — [process] Slipped in — a reason`);
    expect(stampProblems(text)[0]).toMatch(/changed outside the fold.*docs\/09-new/);
  });

  // The Standing rulings above the dated log stay free to edit: the stamp covers only the log below them.
  it('ignores an edit to the Standing rulings', () => {
    expect(stampProblems(log().replace('A standing ruling', 'A standing ruling, reworded'))).toEqual([]);
  });

  // A Windows checkout (CRLF) and GitHub's (LF) give the same checksum, so the hook and CI agree.
  it('gives the same answer on CRLF and LF copies', () => {
    expect(stampProblems(log('\r\n'))).toEqual([]);
    const crlf = log('\r\n').split('\r\n');
    const lf = log('\n').split('\n');
    expect(crlf[crlf.length - 2]).toBe(lf[lf.length - 2]);
  });

  // A merge that kept two stamps (merge=union keeps both sides), or a log with none, fails with what to do.
  it('fails a doubled stamp and a missing one', () => {
    const lines = log().trimEnd().split('\n');
    const doubled = [...lines.slice(0, -1), lines[lines.length - 1], ...lines.slice(-1)].join('\n');
    expect(stampProblems(doubled)[0]).toMatch(/2 stamp lines/);
    expect(stampProblems([...HEAD, ...LOG_LINES].join('\n'))[0]).toMatch(/no stamp line/);
  });

  // A log line that quotes the stamp's text mid-line is not a second stamp: only a line that starts with it counts.
  it('counts only a line that starts with the stamp text as a stamp', () => {
    const quoting = [...LOG_LINES, '- 2026-11-03 — [process] Quotes <!-- docs:fold stamp 0123456789ab --> mid-line — a reason'];
    expect(stampProblems(log('\n', quoting))).toEqual([]);
  });
});

describe('a file of new lines waiting in docs/09-new', () => {
  // A file of 09 lines, blank lines allowed, is well-formed; the folder's README is never checked as lines.
  it('accepts 09 lines and skips the README', () => {
    expect(newFileProblems('m5b-weather.md', '- 2026-12-03 — [ui] A ruling — its reason\n\n- 2026-12-04 — [words] Another — why\n')).toEqual([]);
    expect(newFileProblems('README.md', '# Anything at all')).toEqual([]);
  });

  // A line not in 09's format, a date that does not exist, a bad file name or an empty file each name the problem.
  it('names a bad line, a false date, a bad name and an empty file', () => {
    expect(newFileProblems('a.md', 'Just a note\n')[0]).toMatch(/line 1 isn't a 09 line/);
    expect(newFileProblems('a.md', '- 2026-12-03 — [ui] No reason given\n')[0]).toMatch(/line 1 isn't a 09 line/);
    expect(newFileProblems('a.md', '- 2026-02-30 — [ui] A ruling — why\n')[0]).toMatch(/isn't a real date/);
    expect(newFileProblems('Feature/X.md', '- 2026-12-03 — [ui] A ruling — why\n')[0]).toMatch(/branch name/);
    expect(newFileProblems('a.md', '\n\n')).toEqual(['it has no lines (delete it)']);
  });

  // A file saved by Notepad (a byte-order mark first) or with Windows line endings is read like any other.
  it('accepts a file with a byte-order mark and CRLF endings', () => {
    expect(newFileProblems('a.md', '﻿- 2026-12-03 — [ui] A ruling — why\r\n- 2026-12-04 — [ui] Another — why\r\n')).toEqual([]);
  });

  // A line that quotes the stamp's text is refused: folded, it could read as a second stamp.
  it('refuses a line quoting the stamp text', () => {
    expect(newFileProblems('a.md', '- 2026-12-03 — [ui] See <!-- docs:fold stamp 0123456789ab --> — why\n')[0]).toMatch(
      /line 1 quotes the stamp/,
    );
  });

  // A line already in the dated log, word for word, is refused: it was folded before (a folded file whose deletion
  // was not committed, or kept in a merge), and folding it again would log it twice.
  it('refuses a line already in the dated log', () => {
    expect(newFileProblems('a.md', `${LOG_LINES[0]}  \n`, loggedLines(log('\r\n')))[0]).toMatch(/line 1 is already in the dated log/);
    expect(newFileProblems('a.md', '- 2026-12-03 — [ui] New — why\n', loggedLines(log()))).toEqual([]);
  });
});

describe('the fold', () => {
  // The log reads newest first, one heading per date. A new line goes under its date's heading, after the lines already
  // there (same-day lines in fold order: by file name, then their order in the file). A date with no heading gets one,
  // above the first older date, so the newest date is at the top of the dated log. The lines already in the log keep
  // their order, and the result carries a fresh, valid stamp.
  it('puts each new line under its date\'s heading, newest date first, and restamps', () => {
    const files = [
      { name: 'b-branch.md', text: '- 2026-12-05 — [ui] B late — why\n- 2026-12-03 — [ui] B early — why\n' },
      { name: 'a-branch.md', text: '- 2026-12-03 — [ui] A first — why\n- 2026-12-03 — [ui] A second — why\n' },
      { name: 'c-branch.md', text: '- 2026-11-20 — [ui] C oldest — why\n- 2026-12-07 — [ui] C newest — why\n- 2026-12-04 — [ui] C between — why\n' },
    ];
    const { text, problems } = fold(log('\n', NEWEST_FIRST, STANDING), files);
    expect(problems).toEqual([]);
    const lines = text.trimEnd().split('\n');
    expect(lines.slice(0, STANDING.length)).toEqual(STANDING);
    expect(lines.slice(STANDING.length, -1)).toEqual([
      '## 2026-12-07',
      '- 2026-12-07 — [ui] C newest — why',
      '',
      '## 2026-12-05',
      '- 2026-12-05 — [ui] Already there — why',
      '- 2026-12-05 — [ui] B late — why',
      '',
      '## 2026-12-04',
      '- 2026-12-04 — [ui] C between — why',
      '',
      '## 2026-12-03',
      '- 2026-12-03 — [ui] Three, first — why',
      '- 2026-12-03 — [ui] Three, second — why',
      '- 2026-12-03 — [ui] A first — why',
      '- 2026-12-03 — [ui] A second — why',
      '- 2026-12-03 — [ui] B early — why',
      '',
      '## 2026-11-27',
      '- 2026-11-27 — [ui] The oldest kept — why',
      '',
      '## 2026-11-20',
      '- 2026-11-20 — [ui] C oldest — why',
    ]);
    expect(lines[lines.length - 1]).toMatch(/^<!-- docs:fold stamp /);
    expect(stampProblems(text)).toEqual([]);
  });

  // A second fold of the same day adds its lines under the heading the first one made: one heading per date, never two.
  it('makes one heading per date across two folds', () => {
    const first = fold(log('\n', NEWEST_FIRST, STANDING), [{ name: 'a.md', text: '- 2026-12-07 — [ui] Morning — why\n' }]).text;
    const { text } = fold(first, [{ name: 'b.md', text: '- 2026-12-07 — [ui] Evening — why\n' }]);
    expect(text.match(/^## 2026-12-07$/gm)).toHaveLength(1);
    expect(text).toContain('## 2026-12-07\n- 2026-12-07 — [ui] Morning — why\n- 2026-12-07 — [ui] Evening — why\n\n## 2026-12-05\n');
    expect(stampProblems(text)).toEqual([]);
  });

  // A Windows copy keeps its CRLF line endings, so the fold's diff is only the new lines, their heading and the stamp.
  it('keeps the log\'s own line endings', () => {
    const { text } = fold(log('\r\n'), [{ name: 'a.md', text: '- 2026-12-03 — [ui] A ruling — why\n' }]);
    expect(text.split('\r\n').length).toBe(text.split('\n').length);
    expect(text.replace('## 2026-12-03\r\n- 2026-12-03 — [ui] A ruling — why\r\n\r\n', '').startsWith(log('\r\n').split('<!--')[0])).toBe(true);
  });

  // Each line keeps its own ending: one CRLF line in an LF log stays the only one, so the fold's diff is only the new
  // lines, their heading and the stamp; a fold of nothing leaves an LF, a CRLF or a mixed log byte for byte as it was.
  it('keeps each line\'s own ending', () => {
    const mixed = log().replace(`${LOG_LINES[0]}\n`, `${LOG_LINES[0]}\r\n`);
    for (const text of [log(), log('\r\n'), mixed]) expect(fold(text, []).text).toBe(text);
    const { text } = fold(mixed, [{ name: 'a.md', text: '- 2026-12-03 — [ui] A ruling — why\n' }]);
    expect(text.split('\r\n')).toHaveLength(2);
    expect(text.replace('## 2026-12-03\n- 2026-12-03 — [ui] A ruling — why\n\n', '').startsWith(mixed.split('<!--')[0])).toBe(true);
  });

  // A waiting file with CRLF endings or a byte-order mark folds to clean lines, in the log's own endings.
  it('folds a CRLF file and a file with a byte-order mark to clean lines', () => {
    const { text, problems } = fold(log(), [
      { name: 'a.md', text: '﻿- 2026-12-03 — [ui] From Notepad — why\r\n' },
      { name: 'b.md', text: '- 2026-12-04 — [ui] From Windows — why\r\n' },
    ]);
    expect(problems).toEqual([]);
    expect(text).not.toMatch(/\r|﻿/);
    expect(text).toContain('\n## 2026-12-04\n- 2026-12-04 — [ui] From Windows — why\n\n## 2026-12-03\n- 2026-12-03 — [ui] From Notepad — why\n\n## 2026-10-02\n');
    expect(stampProblems(text)).toEqual([]);
  });

  // A line already in the log, word for word, or one quoting the stamp's text stops the fold: a line is never logged
  // twice, and a fold never leaves two stamp lines that a restamp cannot clear.
  it('refuses a line already in the log and a line quoting the stamp', () => {
    expect(fold(log(), [{ name: 'a.md', text: `${LOG_LINES[1]}\n` }]).problems).toEqual([
      expect.stringMatching(/^docs\/09-new\/a\.md: line 1 is already in the dated log/),
    ]);
    const quoting = fold(log(), [{ name: 'a.md', text: '- 2026-12-03 — [ui] See <!-- docs:fold stamp 0123456789ab --> — why\n' }]);
    expect(quoting.text).toBeNull();
    expect(quoting.problems[0]).toMatch(/quotes the stamp/);
  });

  // A stale stamp is refused, so lines written straight into the log are never blessed by a fold; a restamp replaces a
  // stale stamp, but never one with lines below it.
  it('refuses a stale stamp unless restamping, and never blesses lines below the stamp', () => {
    const stale = log().replace(LOG_LINES[0], `${LOG_LINES[0]} (edited)`);
    expect(fold(stale, []).problems[0]).toMatch(/changed outside the fold/);
    expect(stampProblems(fold(stale, [], { restamp: true }).text)).toEqual([]);
    const below = `${log()}- 2026-12-03 — [ui] Below — why\n`;
    expect(fold(below, [], { restamp: true }).problems[0]).toMatch(/lines after its stamp/);
  });

  // Run on a folder: 09 gets the lines, the folded files are deleted and the README stays; a bad file stops the fold
  // and nothing changes.
  it('writes the log and deletes the folded files, or changes nothing', () => {
    root = mkdtempSync(join(tmpdir(), 'fold-09-'));
    mkdirSync(join(root, 'docs', '09-new'), { recursive: true });
    const logPath = join(root, 'docs', '09-decisions-log.md');
    writeFileSync(logPath, log());
    writeFileSync(join(root, 'docs', '09-new', 'README.md'), '# Waiting lines\n');
    writeFileSync(join(root, 'docs', '09-new', 'bad.md'), 'Not a line\n');
    expect(main(root, [], quiet)).toBe(1);
    expect(readFileSync(logPath, 'utf8')).toBe(log());
    expect(existsSync(join(root, 'docs', '09-new', 'bad.md'))).toBe(true);
    writeFileSync(join(root, 'docs', '09-new', 'bad.md'), '- 2026-12-03 — [ui] Now good — why\n');
    expect(main(root, [], quiet)).toBe(0);
    expect(readFileSync(logPath, 'utf8')).toContain('- 2026-12-03 — [ui] Now good — why');
    expect(stampProblems(readFileSync(logPath, 'utf8'))).toEqual([]);
    expect(existsSync(join(root, 'docs', '09-new', 'bad.md'))).toBe(false);
    expect(existsSync(join(root, 'docs', '09-new', 'README.md'))).toBe(true);
  });

  // A folder (a branch name's "/" kept) or a file not ending in .md would never be folded: the check names it and
  // the fold refuses, so its lines are not silently left behind.
  it('names a folder or a non-.md file in docs/09-new and refuses to fold', () => {
    root = mkdtempSync(join(tmpdir(), 'fold-09-'));
    const dir = join(root, 'docs', '09-new');
    mkdirSync(join(dir, 'feature'), { recursive: true });
    writeFileSync(join(dir, 'feature', 'x.md'), '- 2026-12-03 — [ui] Hidden away — why\n');
    writeFileSync(join(dir, 'notes.txt'), '- 2026-12-03 — [ui] Wrong ending — why\n');
    writeFileSync(join(root, 'docs', '09-decisions-log.md'), log());
    expect(strayEntries(dir).map((p) => p.split(':')[0]).sort()).toEqual(['docs/09-new/feature', 'docs/09-new/notes.txt']);
    expect(main(root, [], quiet)).toBe(1);
    expect(readFileSync(join(root, 'docs', '09-decisions-log.md'), 'utf8')).toBe(log());
  });

  // Litter a computer leaves in the folder (.DS_Store, Thumbs.db, an editor's x.md~ backup or .x.md.swp) holds no
  // lines to fold: it is not named, so it cannot fail every commit on that machine.
  it('ignores system and editor litter in docs/09-new', () => {
    root = mkdtempSync(join(tmpdir(), 'fold-09-'));
    const dir = join(root, 'docs', '09-new');
    mkdirSync(dir, { recursive: true });
    for (const name of ['.DS_Store', 'Thumbs.db', 'x.md~', '.x.md.swp']) writeFileSync(join(dir, name), 'litter\n');
    expect(strayEntries(dir)).toEqual([]);
  });

  // An empty docs/09-new folder, or none at all, folds nothing and leaves the log as it was.
  it('folds nothing from an empty or missing folder', () => {
    root = mkdtempSync(join(tmpdir(), 'fold-09-'));
    mkdirSync(join(root, 'docs'), { recursive: true });
    const logPath = join(root, 'docs', '09-decisions-log.md');
    writeFileSync(logPath, log());
    expect(main(root, [], quiet)).toBe(0);
    mkdirSync(join(root, 'docs', '09-new'));
    expect(main(root, [], quiet)).toBe(0);
    expect(readFileSync(logPath, 'utf8')).toBe(log());
  });
});
