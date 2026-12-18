// Tests for scripts/review-delta.mjs (retro of light, speed and charge, finding 3: a commit fell between two delta
// reviews). Purposes, as sentences:
// - The range starts at the last `Reviewed:` head in the head's history and ends at the head; a commit made right
//   after that reviewed head is in it.
// - A commit an earlier reviewed head already holds, or one that came from the base branch, is not listed.
// - A merge in the range is named, with the command that reads what it changed by hand.
// - With no `Reviewed:` line in the head's history, it exits 2 and names the whole pull request as the range.
// - No number is the usage line, exit 3.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
const delta = (data) => {
  const file = join(dir, '..', `${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify({ base: 'main', comments: [], ...data }));
  const lines = [];
  const code = run(['1349'], { cwd: dir, env: { OGHAM_REVIEW_DELTA_DATA: file }, log: (l) => lines.push(l) });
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
    expect(lines).toEqual(['Usage: npm run review:delta -- <pull request number>']);
  });
});
