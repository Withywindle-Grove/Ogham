// Tests for scripts/review-covers.mjs (retro of the device copy loop, finding 1a): it says whether a review covers a
// pull request's head, so no src/ or supabase/ change reaches sitting C unreviewed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { reviewedLines, run } from './review-covers.mjs';
import { fixMerges, namedFixLetters } from './review-text-behind.mjs';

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
const runWith = (mode, data) => {
  const file = join(dir, '..', `${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify({ base: 'main', statuses: [], comments: [], ...data }));
  const lines = [];
  const code = run([mode, '925'], { cwd: dir, env: { OGHAM_REVIEW_COVERS_DATA: file }, log: (l) => lines.push(l) });
  rmSync(file);
  return { code, out: lines.join('\n') };
};
const local = (data) => runWith('--local-review', data);
const skip = (data) => runWith('--skip-paid', data);
const AUTO = '<!-- grimoire-review -->';
const localAt = (sha, pictures = 'Pictures: 2 pairs opened') => `<!-- local-review -->\nFindings…\n${pictures}\nReviewed: ${sha}\nNotes: grimoire-notes claude/project-thread-x scratch/scene/review.md\n`;
const LOCAL = localAt('abcdef1234');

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

  // --local-review passes when one comment holds the marker, the Pictures line, the Reviewed line and the Notes line.
  it('finds the local review comment with --local-review', () => {
    const file = join(dir, '..', 'local.json');
    const comment = '<!-- local-review -->\nFindings…\nPictures: 1 pairs opened\nReviewed: abcdef1234\nNotes: grimoire-notes claude/project-thread-x scratch/scene/review.md\n';
    writeFileSync(file, JSON.stringify({ comments: ['Important: 0 · nits: 2', comment] }));
    const lines = [];
    expect(run(['--local-review', '925'], { cwd: dir, env: { OGHAM_REVIEW_COVERS_DATA: file }, log: (l) => lines.push(l) })).toBe(0);
  });

  // PR 973's review read the frames in words only (dungeon turn retro, finding 2): the comment states the pairs it opened.
  it('fails --local-review when the comment has no Pictures line, and names the two forms', () => {
    const { code, out } = local({ comments: [localAt('abcdef1234', 'No pictures here.')] });
    expect(code).toBe(1);
    expect(out).toContain('Pictures: <n> pairs opened');
    expect(out).toContain('Pictures: none, no frame named');
  });

  // Each of the two good forms passes: n pairs opened (n of 1 or more), or none because no ticket names a frame.
  it('passes --local-review with either Pictures form', () => {
    expect(local({ comments: [localAt('abcdef1234', 'Pictures: 3 pairs opened')] }).code).toBe(0);
    expect(local({ comments: [localAt('abcdef1234', 'Pictures: 1 pair opened')] }).code).toBe(0);
    expect(local({ comments: [localAt('abcdef1234', 'Pictures: 12 pairs opened')] }).code).toBe(0);
    expect(local({ comments: [localAt('abcdef1234', 'Pictures: 3 pair opened')] }).code).toBe(1);
    expect(local({ comments: [localAt('abcdef1234', 'Pictures: none, no frame named')] }).code).toBe(0);
  });

  // Zero pairs is not a count of pictures opened: a review with frames to read and none opened fails.
  it('fails --local-review on Pictures: 0 pairs opened', () => {
    const { code, out } = local({ comments: [localAt('abcdef1234', 'Pictures: 0 pairs opened')] });
    expect(code).toBe(1);
    expect(out).toContain('Pictures: <n> pairs opened');
  });

  // The paid-review skip asks only whether the local review covers the head: the Pictures line is --local-review's.
  it('lets --skip-paid read a local comment without a Pictures line', () => {
    const head = commit('src/a.ts', 'one\nTWO\nthree\n');
    expect(skip({ head, comments: [localAt(head, '')] }).code).toBe(0);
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

  // PR 906 merged after its automatic review stopped at the turn limit: a "didn't run" comment turns the job red.
  it('fails --local-review when the newest automatic review did not run', () => {
    const { code, out } = local({ comments: [LOCAL, `${AUTO}\n**Automatic review didn't run.** Claude stopped with an error before reviewing: max turns`] });
    expect(code).toBe(1);
    expect(out).toContain("the automatic review didn't run");
    expect(out).not.toContain('no local review comment');
  });

  // Only the newest automatic review comment counts: a later run that reviewed clears an older "didn't run".
  it('passes --local-review when a newer automatic review ran', () => {
    const { code, out } = local({ comments: [`${AUTO}\n**Automatic review didn't run.** credit`, LOCAL, `${AUTO}\n**Automatic review (Claude, against REVIEW.md).**\nImportant: 0 · nits: 1`] });
    expect(code).toBe(0);
    expect(out).toContain('the automatic review ran.');
  });

  // Francis may let a pull request go on without the automatic review: the waiver line in its text says so.
  it('passes --local-review on a review that did not run when the text says Francis said go', () => {
    const comments = [LOCAL, `${AUTO}\n**Automatic review didn't run.** max turns`];
    const { code, out } = local({ comments, body: 'Spec: x\n\nAutomatic review: not run, Francis said go (2026-12-12)\n' });
    expect(code).toBe(0);
    expect(out).toContain('Francis said go');
    // The waiver must be its own line, with a date: a mention inside a sentence does not count.
    expect(local({ comments, body: 'We wrote Automatic review: not run, Francis said go (2026-12-12) here' }).code).toBe(1);
    expect(local({ comments, body: 'Automatic review: not run, Francis said go' }).code).toBe(1);
    // The template quoted in a pull request's text is no waiver: it needs a real date.
    expect(local({ comments, body: 'Automatic review: not run, Francis said go (<date>)' }).code).toBe(1);
    expect(local({ comments, body: 'Automatic review: not run, Francis said go (12 Dec 2026)' }).code).toBe(0);
  });

  // A real review that quotes the "didn't run" words (a review of review.yml itself) is still a review.
  it('passes --local-review when a real review quotes the words', () => {
    const { code } = local({ comments: [LOCAL, `${AUTO}\n**Automatic review (Claude, against REVIEW.md).**\nThe comment says "Automatic review didn't run." when…`] });
    expect(code).toBe(0);
  });

  // The comment review.yml posts on a skip reads as skipped, never as a review that didn't run.
  it('passes --local-review when the paid review was skipped', () => {
    const skipped = `${AUTO}\n**Automatic review skipped.** The local review covers abcdef12, so the paid review was skipped (Francis's spend ruling, 12 Dec 2026).`;
    const { code, out } = local({ comments: [LOCAL, skipped] });
    expect(code).toBe(0);
    expect(out).toContain('the automatic review was skipped');
  });

  // Both faults at once: the job names both, so one re-run is enough.
  it('names both faults when the local comment is missing and the review did not run', () => {
    const { code, out } = local({ comments: [`${AUTO}\n**Automatic review didn't run.** credit`] });
    expect(code).toBe(1);
    expect(out).toContain('no local review comment');
    expect(out).toContain("the automatic review didn't run");
  });

  // The local review's Reviewed: line at the head lets a Spec pull request skip the paid review at ready.
  it('says --skip-paid when the local review covers the head', () => {
    const head = commit('src/b.ts', 'b\n');
    const { code, out } = skip({ head, comments: [localAt(head)] });
    expect(code).toBe(0);
    expect(out).toContain('The paid review is skipped');
  });

  // A fix round after the local review changed src/: the paid review runs, so the fixes are read.
  it('runs the paid review when src/ changed after the local review', () => {
    const reviewed = commit('src/b.ts', 'b\n');
    const head = commit('src/c.ts', 'c\n');
    const { code, out } = skip({ head, comments: [localAt(reviewed)] });
    expect(code).toBe(1);
    expect(out).toContain('src/c.ts');
    expect(out).toContain('the paid review runs');
  });

  // Only the local review's own comment counts: an automatic review status or a stray Reviewed: line does not.
  it('runs the paid review when there is no local review comment', () => {
    const head = commit('src/b.ts', 'b\n');
    const { code, out } = skip({ head, statuses: [head], comments: [`Reviewed: ${head}`] });
    expect(code).toBe(1);
    expect(out).toContain('no local review comment');
  });

  // GitHub unread: the paid review runs, since a skip on a guess would leave the pull request unreviewed.
  it('runs the paid review when GitHub cannot be read', () => {
    const { code, out } = skip({ error: 'HTTP 401' });
    expect(code).toBe(3);
    expect(out).toContain('The paid review runs');
  });

  // An unknown mode is a usage fault, not a check.
  it('refuses an unknown option', () => {
    const lines = [];
    expect(run(['--other', '925'], { cwd: dir, env: {}, log: (l) => lines.push(l) })).toBe(3);
    expect(lines[0]).toContain('Usage');
  });

  // No number, no check.
  it('asks for a pull request number', () => {
    const lines = [];
    expect(run([], { cwd: dir, env: {}, log: (l) => lines.push(l) })).toBe(3);
    expect(lines[0]).toContain('Usage');
  });
});

// Retro of Pack tab 10a, finding 4: fix round A's section was never appended, and sitting C reads the text.
describe('the text behind its head', () => {
  const merge = (sha, subject) => ({ sha, message: `${subject}\n\nbody`, merge: true });

  // A fix merge's letters come from its fix branch (a bare one is A) and from the fix words before " into "; a merge
  // into a fix branch, a merge naming another pull request's fixes and a plain commit are not fix merges.
  it('reads the fix merges and their letters', () => {
    const commits = [
      merge('a1', 'Merge 10a review fixes part A (review-908-fixes) into spec'),
      merge('b2', 'Merge 10a fixes C and D (review-908-fixes-d) into spec'),
      merge('c3', "Merge branch 'review-908-fixes-g' into spec"),
      merge('d4', 'Merge spec (main merged in) into review-908-fixes-d'),
      merge('e5', 'Merge review-911-fixes-b into other'),
      { sha: 'f6', message: 'Fix E: review-908-fixes-e words', merge: false },
    ];
    expect(fixMerges(commits, '908').map((m) => [m.sha, m.letters])).toEqual([
      ['a1', ['A']],
      ['b2', ['C', 'D']],
      ['c3', ['G']],
    ]);
  });

  // The text names a letter in words, a range spelt out, or by its branch.
  it('reads the fix letters a text names', () => {
    const named = namedFixLetters('## Fix round B\n## Fixes G to J (CI reds)\nFixes L, M and N\nsee `review-908-fixes-k`', '908');
    expect([...named].sort()).toEqual(['B', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N']);
  });

  // The rule in run: a fix merge whose letter the text lacks fails a head the review covers, and is listed.
  it('fails a covered head when the text lacks a fix merge letter', () => {
    const head = commit('src/b.ts', 'b\n');
    const commits = [merge(head, 'Merge 10a fix E (review-908-fixes-e) into spec')];
    const behind = check({ head, statuses: [head], commits, body: '## Fix round D\n' });
    expect(behind.code).toBe(1);
    expect(behind.out).toContain('the pull request\'s text is behind its head');
    expect(behind.out).toContain(`fix E  (${head.slice(0, 8)} Merge 10a fix E`);
    expect(check({ head, statuses: [head], commits, body: '## Fix round E\n' }).code).toBe(0);
  });

  // CI's gallery redraws are commits, not fix merges: they never fail the text.
  it('passes a head whose later commits are gallery redraws', () => {
    const head = commit('src/b.ts', 'b\n');
    const commits = [{ sha: head, message: 'Gallery pictures redrawn by CI', merge: false }];
    expect(check({ head, statuses: [head], commits, body: '' }).code).toBe(0);
  });

  // The CI job (--local-review) fails on it too, even with the local review's comment in place.
  it('fails the local-review job when the text lacks a fix letter', () => {
    const commits = [merge('abc', 'Merge review-925-fixes into spec')];
    const { code, out } = local({ comments: [LOCAL], commits, body: 'Fix round B only' });
    expect(code).toBe(1);
    expect(out).toContain('fix A');
    expect(local({ comments: [LOCAL], commits, body: '## Fix round A' }).code).toBe(0);
  });
});
