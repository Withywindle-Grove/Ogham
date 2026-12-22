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
// Visual reworks retro of 21 Dec 2026, finding 2 (the second review found old text in 6 of 14 pull requests):
// - When the text names the head (8 characters of its sha or more), it exits 0; when it names only an older commit, a
//   longer word that is not the sha, or fewer than 8 characters, it prints the range, writes the text, says so and
//   exits 1.
// - A first review (no `Reviewed:` line in the head's history) still exits 2, whatever the text names.
// - A merge of main or CI's redraw commit on top of the head needs no new text, one or both; the text may also name
//   that newest commit. The commit under them must still be named.
// - A merge that brings in only CI's redraw commit needs no new text; the local commit under it must be named.
// - A merge of another branch, or a person's commit with the redraw's subject, is a head the text must name.
// - When only a merge of main or a redraw came after the reviewed head, there is nothing to name.
// - The redraw's subject and author are the ones check.yml's redraw job commits with.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { REDRAW_AUTHOR, REDRAW_SUBJECT, run } from './review-delta.mjs';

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
    const { code, out } = delta({ head, body: `Head: ${head}`, comments: [`Reviewed: ${first}`, `<!-- local-review -->\nReviewed: ${reviewed}`] });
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
    const { code, out } = delta({ head, body: `Head: ${head}`, comments: [`Reviewed: ${reviewed}`, `Reviewed: ${sideReviewed}`] });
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

describe("review:delta: the pull request's text names the head", () => {
  let reviewed;
  const complaint = (sha) => `the text does not name the head ${sha.slice(0, 8)}: update it before the review`;
  const review = (body) => delta({ head: git('rev-parse', 'HEAD'), body, comments: [`Reviewed: ${reviewed}`] });
  const mergeOnTop = (branch) => {
    git('checkout', '-q', '-b', branch, 'main');
    commit(`src/${branch}.ts`, 'x\n', `work on ${branch}`);
    if (branch === 'main-next') git('branch', '-f', 'main', 'main-next');
    git('checkout', '-q', 'spec');
    git('merge', '-q', '--no-ff', '-m', `merge ${branch}`, branch);
    return git('rev-parse', 'HEAD');
  };
  const mergeMain = () => mergeOnTop('main-next');
  const redraw = (author = REDRAW_AUTHOR) => {
    git('config', 'user.name', author);
    const sha = commit('tests/layout/gallery-baselines/phone-light-atoms.png', 'new\n', REDRAW_SUBJECT);
    git('config', 'user.name', 'Test');
    return sha;
  };

  beforeEach(() => {
    reviewed = commit('src/b.ts', 'b\n', 'spec work');
  });

  it('exits 0 when the text names the head, by 8 characters or its whole sha', () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    for (const named of [fix.slice(0, 8), fix]) {
      const { code, out } = review(`Branch \`x\`, head ${named}.`);
      expect(code).toBe(0);
      expect(out).not.toContain('does not name the head');
    }
  });

  it('exits 1 after the range and the text file when the text names only the reviewed commit', () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    const body = `Head: ${reviewed}`;
    const { code, out } = review(body);
    expect(code).toBe(1);
    expect(out).toContain(`the delta brief's range is ${reviewed}..${fix}`);
    expect(out).toContain('a fix');
    expect(out).toContain(complaint(fix));
    expect(readFileSync(join(dir, 'test-results', 'review', 'pr-1349-body.md'), 'utf8')).toBe(body);
  });

  it('does not take 7 characters, or a longer word that only starts like the sha, for the head', () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    const other = fix[8] === '0' ? '1' : '0';
    for (const named of [fix.slice(0, 7), `${fix.slice(0, 8)}${other}`]) expect(review(`Head: ${named}`).code).toBe(1);
  });

  it('still exits 2 on a first review, whatever the text names', () => {
    const head = commit('src/c.ts', 'c\n', 'a fix');
    const { code, out } = delta({ head, body: 'No sha here.' });
    expect(code).toBe(2);
    expect(out).not.toContain('does not name the head');
  });

  it('needs no new text for a merge of main on top of the named head', () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    const merge = mergeMain();
    expect(review(`Head: ${fix}`).code).toBe(0);
    expect(review(`Head: ${merge}`).code).toBe(0);
    const behind = review(`Head: ${reviewed}`);
    expect(behind.code).toBe(1);
    expect(behind.out).toContain(complaint(fix));
  });

  it("needs no new text for CI's redraw commit on top of the named head, nor for a merge of main on top of both", () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    redraw();
    expect(review(`Head: ${fix}`).code).toBe(0);
    mergeMain();
    expect(review(`Head: ${fix}`).code).toBe(0);
    const behind = review('No sha here.');
    expect(behind.code).toBe(1);
    expect(behind.out).toContain(complaint(fix));
  });

  it('names the local commit, not the merge, when the pushed redraw is merged into a branch that moved on', () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    git('checkout', '-q', '-b', 'pushed');
    redraw();
    git('checkout', '-q', 'spec');
    const local = commit('src/d.ts', 'd\n', 'a second fix');
    git('merge', '-q', '--no-ff', '-m', 'merge the pushed redraw', 'pushed');
    expect(review(`Head: ${local}`).code).toBe(0);
    const behind = review(`Head: ${fix}`);
    expect(behind.code).toBe(1);
    expect(behind.out).toContain(complaint(local));
  });

  it('needs new text for a merge of another branch', () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    const merge = mergeOnTop('ticket');
    const { code, out } = review(`Head: ${fix}`);
    expect(code).toBe(1);
    expect(out).toContain(complaint(merge));
  });

  it("needs new text for a person's commit with the redraw's subject", () => {
    const fix = commit('src/c.ts', 'c\n', 'a fix');
    const byHand = redraw('Test');
    const { code, out } = review(`Head: ${fix}`);
    expect(code).toBe(1);
    expect(out).toContain(complaint(byHand));
  });

  it('has nothing to name when only a redraw and a merge of main came after the reviewed head', () => {
    redraw();
    mergeMain();
    const { code, out } = review('No sha here.');
    expect(code).toBe(0);
    expect(out).toContain('2 commit(s) in it that no earlier range holds');
  });

  it("knows the redraw commit by the subject and author check.yml's redraw job uses", () => {
    const workflow = readFileSync(new URL('../.github/workflows/check.yml', import.meta.url), 'utf8');
    expect(workflow).toContain(`git config user.name '${REDRAW_AUTHOR}'`);
    expect(workflow).toContain(`git commit -q -m "${REDRAW_SUBJECT}"`);
  });
});
