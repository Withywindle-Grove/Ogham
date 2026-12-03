// Tests for the fold of new decision lines (scripts/fold-09.mjs) and the stamp docs:check reads, on invented logs.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fold, logSum, main, newFileProblems, stampLine, stampProblems, strayEntries } from './fold-09.mjs';

const HEAD = ['# Decisions log', '', '## Standing rulings', '- [core] A standing ruling — 2026-10-01', '', '## 2026-10-02', ''];
const LOG_LINES = ['- 2026-11-02 — [process] An older line — a reason', '- 2026-11-01 — [ui] Appended out of date order — a reason'];

/** An invented 09 with a valid stamp, in LF or CRLF. */
function log(eol = '\n', lines = LOG_LINES) {
  const body = [...HEAD, ...lines];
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
});

describe('the fold', () => {
  // New lines go after the log in date order (ties by file name, then their order in the file); the log above keeps
  // its own order, and the result carries a fresh, valid stamp.
  it('appends the new lines in date order and restamps', () => {
    const files = [
      { name: 'b-branch.md', text: '- 2026-12-05 — [ui] B late — why\n- 2026-12-03 — [ui] B early — why\n' },
      { name: 'a-branch.md', text: '- 2026-12-03 — [ui] A first — why\n- 2026-12-03 — [ui] A second — why\n' },
    ];
    const { text, problems } = fold(log(), files);
    expect(problems).toEqual([]);
    const lines = text.trimEnd().split('\n');
    expect(lines.slice(-5, -1)).toEqual([
      '- 2026-12-03 — [ui] A first — why',
      '- 2026-12-03 — [ui] A second — why',
      '- 2026-12-03 — [ui] B early — why',
      '- 2026-12-05 — [ui] B late — why',
    ]);
    expect(lines[lines.length - 1]).toMatch(/^<!-- docs:fold stamp /);
    expect(lines.slice(HEAD.length, HEAD.length + 2)).toEqual(LOG_LINES);
    expect(stampProblems(text)).toEqual([]);
  });

  // A Windows copy keeps its CRLF line endings, so the fold's diff is only the new lines and the stamp.
  it('keeps the log\'s own line endings', () => {
    const { text } = fold(log('\r\n'), [{ name: 'a.md', text: '- 2026-12-03 — [ui] A ruling — why\n' }]);
    expect(text.split('\r\n').length).toBe(text.split('\n').length);
    expect(text.startsWith(log('\r\n').split('<!--')[0])).toBe(true);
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
});
