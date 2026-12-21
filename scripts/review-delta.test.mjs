// Tests for scripts/review-delta.mjs (retro of light, speed and charge, finding 3: a commit fell between two delta
// reviews). Purposes, as sentences:
// - The range starts at the last `Reviewed:` head in the head's history and ends at the head; a commit made right
//   after that reviewed head is in it.
// - A commit an earlier reviewed head already holds, or one that came from the base branch, is not listed.
// - A merge in the range is named, with the command that reads what it changed by hand.
// - With no `Reviewed:` line in the head's history, it exits 2 and names the whole pull request as the range.
// - No number is the usage line, exit 3.
// Three-loop retro of 20 Dec 2026, finding 2 (two delta reviews read an old saved copy of the pull request's text):
// - It writes the pull request's live text to the file `--body-out` names and prints that file's path.
// - With no `--body-out` it writes the text to `test-results/review/pr-<n>-body.md` under the folder it runs in.
// - With no `Reviewed:` line in the head's history (exit 2) it still writes the text.
// - `--body-out` with no file after it is the usage line, exit 3, and writes nothing.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { run } from './review-delta.mjs';

let dir;
const git = (...args) => execFileSync('git', args, { cwd: dir, env: withoutGitVariables(process.env), encoding: 'utf8' }).trim();
const commit = (file, text, message = `change ${file}`) => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), text);
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
};
const delta = (data, extra = []) => {
  const file = join(dir, '..', `${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify({ base: 'main', comments: [], ...data }));
  const lines = [];
  const code = run(['1349', ...extra], { cwd: dir, env: { OGHAM_REVIEW_DELTA_DATA: file }, log: (l) => lines.push(l) });
  rmSync(file);
  return { code, out: lines.join('\n') };
};

beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'review-delta-')), 'repo');
  mkdirSync(dir);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Test');
  commit('src/a.ts', 'a\n');
  git('checkout', '-q', '-b', 'spec');
});

afterEach(() => rmSync(dirname(dir), { recursive: true, force: true }));

describe('review:delta', () => {
  it('gives the range from the last reviewed head, holding the commit right after it', () => {
    const first = commit('src/b.ts', 'b\n', 'first fix');
    const reviewed = commit('src/c.ts', 'c\n', 'second fix');
    commit('src/c.test.ts', 'test\n', 'a test change');
    const head = commit('src/d.ts', 'd\n', 'third fix');
    const { code, out } = delta({ head, comments: [`Reviewed: ${first}`, `<!-- local-review -->\nReviewed: ${reviewed}`] });
    expect(code).toBe(0);
    expect(out).toContain(`the delta brief's range is ${reviewed}..${head}`);
    expect(out).toContain('a test change');
    expect(out).toContain('third fix');
    expect(out).not.toContain('second fix');
  });

  it("leaves out main's commits and an earlier reviewed head's, and names a merge with its remerge-diff", () => {
    const reviewed = commit('src/b.ts', 'b\n', 'spec work');
    git('checkout', '-q', 'main');
    commit('src/main-only.ts', 'm\n', 'main moved on');
    git('checkout', '-q', '-b', 'side');
    const sideReviewed = commit('src/side.ts', 's\n', 'side fix, reviewed alone');
    git('checkout', '-q', 'spec');
    git('merge', '-q', '--no-ff', '-m', 'merge side into spec', 'side');
    const head = git('rev-parse', 'HEAD');
    const merge = head.slice(0, 8);
    const { code, out } = delta({ head, comments: [`Reviewed: ${reviewed}`, `Reviewed: ${sideReviewed}`] });
    expect(code).toBe(0);
    expect(out).not.toContain('main moved on');
    expect(out).not.toContain('side fix, reviewed alone');
    expect(out).toContain(`${merge} merge side into spec  (a merge: read it with git show --remerge-diff ${merge})`);
  });

  // main merged into spec after the reviewed head: main's own commit is left out (the base is read as `^main`), and
  // only the merge is listed (review of PR 1396, nit 4: the earlier test passed with that line deleted).
  it("lists only the merge when main is merged into spec after the reviewed head", () => {
    const reviewed = commit('src/b.ts', 'b\n', 'spec work');
    git('checkout', '-q', 'main');
    commit('src/main-only.ts', 'm\n', 'main moved on');
    git('checkout', '-q', 'spec');
    git('merge', '-q', '--no-ff', '-m', 'merge main into spec', 'main');
    const head = git('rev-parse', 'HEAD');
    const { code, out } = delta({ head, comments: [`Reviewed: ${reviewed}`] });
    expect(code).toBe(0);
    expect(out).toContain('1 commit(s) in it that no earlier range holds');
    expect(out).toContain('merge main into spec');
    expect(out).not.toContain('main moved on');
  });

  it('says the review covers the head when nothing came after it', () => {
    const head = commit('src/b.ts', 'b\n');
    const { code, out } = delta({ head, comments: [`Reviewed: ${head}`] });
    expect(code).toBe(0);
    expect(out).toContain('the review covers the head');
  });

  it('exits 2 and names the whole pull request when no Reviewed: line is in the head\'s history', () => {
    const head = commit('src/b.ts', 'b\n');
    const { code, out } = delta({ head, comments: ['Reviewed: 0000000000000000000000000000000000000000'] });
    expect(code).toBe(2);
    expect(out).toContain(`Review the whole pull request: main...${head}`);
  });

  it('prints the usage line with no number', () => {
    const lines = [];
    expect(run([], { cwd: dir, env: {}, log: (l) => lines.push(l) })).toBe(3);
    expect(lines).toEqual(['Usage: npm run review:delta -- <pull request number> [--body-out <file>]']);
  });
});

describe("review:delta: the pull request's live text", () => {
  const BODY = '## Departures\n- The live line, posted after the last saved copy.\n';

  it('writes the live text to the file --body-out names and prints its path', () => {
    const head = commit('src/b.ts', 'b\n');
    const out = join(dirname(dir), 'notes', 'scratch', 'loop', 'pr-1349-body.md');
    const res = delta({ head, body: BODY, comments: [`Reviewed: ${head}`] }, ['--body-out', out]);
    expect(res.code).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe(BODY);
    expect(res.out).toContain(`the pull request's live text is in ${out}`);
  });

  it('writes it to test-results/review/pr-<n>-body.md with no --body-out', () => {
    const head = commit('src/b.ts', 'b\n');
    const res = delta({ head, body: BODY, comments: [`Reviewed: ${head}`] });
    const out = join(dir, 'test-results', 'review', 'pr-1349-body.md');
    expect(res.code).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe(BODY);
    expect(res.out).toContain(out);
  });

  it('still writes it when no Reviewed: line is in the head\'s history (exit 2)', () => {
    const head = commit('src/b.ts', 'b\n');
    const out = join(dirname(dir), 'body.md');
    const res = delta({ head, body: BODY }, ['--body-out', out]);
    expect(res.code).toBe(2);
    expect(readFileSync(out, 'utf8')).toBe(BODY);
  });

  it('prints the usage line and writes nothing when --body-out has no file after it', () => {
    const head = commit('src/b.ts', 'b\n');
    const res = delta({ head, body: BODY }, ['--body-out']);
    expect(res.code).toBe(3);
    expect(res.out).toBe('Usage: npm run review:delta -- <pull request number> [--body-out <file>]');
    expect(existsSync(join(dir, 'test-results'))).toBe(false);
  });
});
