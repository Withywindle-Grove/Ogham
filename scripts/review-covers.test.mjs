// Tests for scripts/review-covers.mjs (retro of the device copy loop, finding 1a): it says whether a review covers a
// pull request's head, so no src/ or supabase/ change reaches sitting C unreviewed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { reviewedLines, run } from './review-covers.mjs';

let dir;
const git = (...args) => execFileSync('git', args, { cwd: dir, env: withoutGitVariables(process.env), encoding: 'utf8' }).trim();
const write = (file, text) => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), text);
};
const commit = (file, text, message = `change ${file}`) => {
  write(file, text);
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
};
const check = (data) => {
  const file = join(dir, '..', `${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify({ base: 'main', statuses: [], comments: [], ...data }));
  const lines = [];
  const code = run(['908'], { cwd: dir, env: { OGHAM_REVIEW_COVERS_DATA: file }, log: (l) => lines.push(l) });
  rmSync(file);
  return { code, out: lines.join('\n') };
};

beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'review-covers-')), 'repo');
  mkdirSync(dir);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Test');
  commit('src/a.ts', 'one\ntwo\nthree\n');
  git('checkout', '-q', '-b', 'spec');
});

afterEach(() => rmSync(dirname(dir), { recursive: true, force: true }));

describe('reviewedLines', () => {
  // Only a `Reviewed: <sha>` at the start of a line counts; the pull request text's "Reviewed: local reviewer" does not.
  it('reads a sha at the start of a line, and nothing else', () => {
    expect(reviewedLines(['Findings…\nReviewed: abc1234def\n', 'Reviewed: local reviewer, 3 findings', 'see Reviewed: abc1234', null])).toEqual(['abc1234def']);
  });
});

describe('run', () => {
  // The review at the head itself covers it.
  it('says the review covers the head when the head was reviewed', () => {
    const head = commit('src/b.ts', 'b\n');
    const { code, out } = check({ head, statuses: [head] });
    expect(code).toBe(0);
    expect(out).toContain('review covers the head');
  });

  // A src/ change after the reviewed commit is listed with its commit, and the check fails.
  it('lists a src/ file changed after the review', () => {
    const reviewed = commit('src/b.ts', 'b\n');
    const later = commit('src/c.ts', 'c\n');
    const { code, out } = check({ head: later, statuses: [reviewed] });
    expect(code).toBe(1);
    expect(out).toContain(`src/c.ts  (${later.slice(0, 8)})`);
    expect(out).not.toContain('src/b.ts');
  });

  // A change outside src/ and supabase/ (docs, tests' pictures) needs no review here.
  it('ignores files outside src/ and supabase/', () => {
    const reviewed = commit('src/b.ts', 'b\n');
    const head = commit('docs/notes.md', 'n\n');
    expect(check({ head, statuses: [reviewed] }).code).toBe(0);
  });

  // A supabase/ change counts as much as a src/ one.
  it('lists a supabase/ file', () => {
    const reviewed = commit('src/b.ts', 'b\n');
    const head = commit('supabase/tests/x.sql', 'select 1;\n');
    const { code, out } = check({ head, statuses: [reviewed] });
    expect(code).toBe(1);
    expect(out).toContain('supabase/tests/x.sql');
  });

  // A clean merge of main brings main's own files, which main's review covered: nothing to list.
  it('leaves out what a clean merge of main brought', () => {
    const reviewed = commit('src/b.ts', 'b\n');
    git('checkout', '-q', 'main');
    commit('src/main-only.ts', 'm\n');
    git('checkout', '-q', 'spec');
    git('merge', '-q', '--no-ff', '--no-edit', 'main');
    const { code, out } = check({ head: git('rev-parse', 'HEAD'), statuses: [reviewed] });
    expect(out).not.toContain('src/main-only.ts');
    expect(code).toBe(0);
  });

  // A merge of main fixed by hand (a conflict) changed code no review read: that file is listed with the merge.
  it('lists a file a merge of main changed by hand', () => {
    commit('src/a.ts', 'one\nspec\nthree\n');
    const reviewed = git('rev-parse', 'HEAD');
    git('checkout', '-q', 'main');
    commit('src/a.ts', 'one\nmain\nthree\n');
    git('checkout', '-q', 'spec');
    try {
      git('merge', '-q', '--no-ff', '--no-edit', 'main');
    } catch {
      // the conflict, fixed by hand below
    }
    write('src/a.ts', 'one\nspec and main\nthree\n');
    git('add', '-A');
    git('commit', '-q', '--no-edit');
    const merge = git('rev-parse', 'HEAD');
    const { code, out } = check({ head: merge, statuses: [reviewed] });
    expect(code).toBe(1);
    expect(out).toContain(`src/a.ts  (${merge.slice(0, 8)})`);
  });

  // A `Reviewed: <sha>` line from the local review counts, and the nearest reviewed commit to the head wins.
  it('takes the nearest of the automatic review and a Reviewed: line', () => {
    const first = commit('src/b.ts', 'b\n');
    const second = commit('src/c.ts', 'c\n');
    const head = commit('docs/x.md', 'x\n');
    const { code, out } = check({ head, statuses: [first], comments: [`Local review.\nReviewed: ${second.slice(0, 10)}`] });
    expect(code).toBe(0);
    expect(out).toContain(`last reviewed ${second.slice(0, 8)} by a Reviewed: line`);
  });

  // A reviewed commit the head does not descend from (another line, an unknown sha) is no review of this head.
  it('finds no review when no reviewed commit is in the head history', () => {
    git('checkout', '-q', '-b', 'other');
    const elsewhere = commit('src/z.ts', 'z\n');
    git('checkout', '-q', 'spec');
    const head = commit('src/b.ts', 'b\n');
    const { code, out } = check({ head, statuses: [elsewhere], comments: ['Reviewed: 0000000000'] });
    expect(code).toBe(2);
    expect(out).toContain('no reviewed commit found');
  });

  // An unreadable GitHub stops the check: nothing goes to sitting C on a guess.
  it('fails as not checked when GitHub cannot be read', () => {
    const { code, out } = check({ error: 'HTTP 401' });
    expect(code).toBe(3);
    expect(out).toContain('not checked');
  });

  // --local-review passes when one comment holds the marker, the Reviewed line and the Notes line.
  it('finds the local review comment with --local-review', () => {
    const file = join(dir, '..', 'local.json');
    const comment = '<!-- local-review -->\nFindings…\nReviewed: abcdef1234\nNotes: grimoire-notes claude/project-thread-x scratch/scene/review.md\n';
    writeFileSync(file, JSON.stringify({ comments: ['Important: 0 · nits: 2', comment] }));
    const lines = [];
    expect(run(['--local-review', '925'], { cwd: dir, env: { OGHAM_REVIEW_COVERS_DATA: file }, log: (l) => lines.push(l) })).toBe(0);
  });

  // With only the automatic review's comment, --local-review fails and names the lines that are missing.
  it('fails --local-review and names what is missing', () => {
    const file = join(dir, '..', 'local.json');
    writeFileSync(file, JSON.stringify({ comments: ['Important: 0 · nits: 2', '<!-- local-review -->\nReviewed: abcdef1234\n'] }));
    const lines = [];
    expect(run(['--local-review', '925'], { cwd: dir, env: { OGHAM_REVIEW_COVERS_DATA: file }, log: (l) => lines.push(l) })).toBe(1);
    expect(lines.join('\n')).toContain('Notes: grimoire-notes');
    expect(lines.join('\n')).not.toContain('the marker');
  });

  // No number, no check.
  it('asks for a pull request number', () => {
    const lines = [];
    expect(run([], { cwd: dir, env: {}, log: (l) => lines.push(l) })).toBe(3);
    expect(lines[0]).toContain('Usage');
  });
});
