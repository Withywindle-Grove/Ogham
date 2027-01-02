// Tests for the docs merge helper (scripts/docs-merge.mjs; retro of the creation loop, finding 4): at a main merge it
// resolves 05's and 06's conflicts in their long one-line rows by keeping both sides' rows, line by line, and refuses,
// naming the row, when the same row was changed differently on both sides. Invented rows only (no game content).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveHunk } from './docs-merge.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const script = fileURLToPath(new URL('./docs-merge.mjs', import.meta.url));
/** The doc the throwaway repository merges; built, so docs-only.test.mjs doesn't count it as a doc this code reads. */
const DOC = ['docs', '05-features.md'].join('/');

describe('resolveHunk', () => {
  const base = ['| Lantern | lit for an hour |', '| Rope | ten feet |'];

  // Rows each side added are all kept, each after the row it followed, and a row only one side changed takes that change.
  it("keeps both sides' new rows and one side's change", () => {
    const ours = ['| Lantern | lit for an hour |', '| Lantern oil | a flask |', '| Rope | ten feet |'];
    const theirs = ['| Lantern | lit for two hours |', '| Rope | ten feet |', '| Reed punt | carries two |'];
    expect(resolveHunk(base, ours, theirs)).toEqual({
      lines: ['| Lantern | lit for two hours |', '| Lantern oil | a flask |', '| Rope | ten feet |', '| Reed punt | carries two |'],
    });
  });

  // A row both sides changed, differently, is refused and named by its first cell.
  it('refuses a row changed differently on both sides', () => {
    const ours = ['| Lantern | lit for an hour, ruled 3 Dec |', '| Rope | ten feet |'];
    const theirs = ['| Lantern | lit for an hour, ruled 4 Dec |', '| Rope | ten feet |'];
    expect(resolveHunk(base, ours, theirs)).toEqual({ conflict: '| Lantern |' });
  });

  // The same change on both sides is kept once; a row one side removed and the other left alone goes.
  it('keeps an identical change once and drops a row one side removed', () => {
    const ours = ['| Lantern | lit for two hours |'];
    const theirs = ['| Lantern | lit for two hours |', '| Rope | ten feet |'];
    expect(resolveHunk(base, ours, theirs)).toEqual({ lines: ['| Lantern | lit for two hours |'] });
  });

  // A row one side removed and the other changed is refused: neither side's wish can be kept whole.
  it('refuses a row one side removed and the other changed', () => {
    const ours = ['| Lantern | lit for an hour |'];
    const theirs = ['| Lantern | lit for an hour |', '| Rope | twenty feet |'];
    expect(resolveHunk(base, ours, theirs)).toEqual({ conflict: '| Rope |' });
  });

  // A new row both sides added under the same first cell, with different words, is refused.
  it('refuses a new row both sides added differently', () => {
    expect(resolveHunk([], ['| Bog lurker | hides |'], ['| Bog lurker | waits |'])).toEqual({ conflict: '| Bog lurker |' });
  });

  // A bullet both sides edited differently is refused, not kept twice: a line that is not a table row has no name to
  // match it by, so both new versions would otherwise survive (review of #681, finding 1).
  it('refuses a bullet both sides edited differently', () => {
    expect(resolveHunk(['- Lantern: old'], ['- Lantern: ours'], ['- Lantern: theirs'])).toEqual({ conflict: '- Lantern: old' });
  });

  // The same bullet edit on both sides is kept once, and a bullet edit on one side only is taken.
  it('keeps a bullet edited the same on both sides, or on one side only', () => {
    expect(resolveHunk(['- Lantern: old'], ['- Lantern: new'], ['- Lantern: new'])).toEqual({ lines: ['- Lantern: new'] });
    expect(resolveHunk(['- Lantern: old', '| Rope | ten feet |'], ['- Lantern: new', '| Rope | ten feet |'], ['- Lantern: old', '| Rope | twenty feet |'])).toEqual({
      lines: ['- Lantern: new', '| Rope | twenty feet |'],
    });
  });

  // A table row whose first cell both sides renamed, differently, is refused by its old name: otherwise both renamed
  // rows would be kept (review of #681, finding 1).
  it('refuses a row whose first cell both sides renamed differently', () => {
    expect(resolveHunk(base, ['| Lamp | lit for an hour |', '| Rope | ten feet |'], ['| Torch | lit for an hour |', '| Rope | ten feet |'])).toEqual({
      conflict: '| Lantern |',
    });
  });
});

describe.skipIf(process.platform === 'win32')('npm run docs:merge in a repository', () => {
  let root;
  afterEach(() => root && rmSync(root, { recursive: true, force: true }));

  /** A throwaway repository where `main` and `side` each change docs/05-features.md's table, then side merges main. */
  function conflicted(mainRows, sideRows) {
    root = mkdtempSync(join(tmpdir(), 'docs-merge-'));
    const env = withoutGitVariables(process.env, { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' });
    const git = (...args) => spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
    const file = join(root, 'docs', '05-features.md');
    const write = (rows) => writeFileSync(file, ['# Features', '', '| Thing | What it does |', '|---|---|', ...rows, '', 'The end.', ''].join('\n'));
    mkdirSync(join(root, 'docs'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root, env });
    write(['| Lantern | lit for an hour |', '| Rope | ten feet |']);
    git('add', '.');
    git('commit', '-qm', 'base');
    git('checkout', '-qb', 'side');
    write(sideRows);
    git('commit', '-qam', 'side');
    git('checkout', '-q', 'main');
    write(mainRows);
    git('commit', '-qam', 'main');
    git('checkout', '-q', 'side');
    expect(git('merge', '-q', 'main').status).not.toBe(0);
    const run = () => spawnSync('node', [script], { cwd: root, env, encoding: 'utf8' });
    return { file, git, run };
  }

  // Both sides' new rows end in the file, the file is staged, and no conflict marker is left.
  it('resolves a conflict by keeping both rows and stages the file', () => {
    const { file, git, run } = conflicted(['| Lantern | lit for an hour |', '| Lantern oil | a flask |', '| Rope | ten feet |'], ['| Lantern | lit for an hour |', '| Lamp wick | a spare |', '| Rope | ten feet |']);
    const result = run();
    expect(result.status).toBe(0);
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('| Lantern oil | a flask |');
    expect(text).toContain('| Lamp wick | a spare |');
    expect(text).not.toMatch(/^(<{7}|={7}|>{7})/m);
    expect(text.endsWith('The end.\n')).toBe(true);
    expect(git('diff', '--name-only', '--diff-filter=U').stdout.trim()).toBe('');
  });

  // A doc longer than 1 MiB, Node's default limit for a child process's output, is read and merged whole (#2861).
  it('merges a file longer than 1 MiB', () => {
    const long = `| Reed punt | ${'carries two. '.repeat(90_000)}|`;
    const { file, git, run } = conflicted(['| Lantern | lit for an hour |', '| Lantern oil | a flask |', '| Rope | ten feet |', long], ['| Lantern | lit for an hour |', '| Lamp wick | a spare |', '| Rope | ten feet |', long]);
    const result = run();
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('| Lantern oil | a flask |');
    expect(text).toContain('| Lamp wick | a spare |');
    expect(text.split(long)).toHaveLength(2); // Once: a row kept from both sides would stand twice.
    expect(text.endsWith('The end.\n')).toBe(true);
    expect(git('diff', '--name-only', '--diff-filter=U').stdout.trim()).toBe('');
  });

  // The same row changed differently on both sides: non-zero, the row named, and the file left as git left it.
  it('refuses, naming the row, and leaves the file unresolved', () => {
    const { file, git, run } = conflicted(['| Lantern | lit for two hours |', '| Rope | ten feet |'], ['| Lantern | lit for three hours |', '| Rope | ten feet |']);
    const result = run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(DOC);
    expect(result.stderr).toContain('| Lantern |');
    expect(readFileSync(file, 'utf8')).toMatch(/^<{7}/m);
    expect(git('diff', '--name-only', '--diff-filter=U').stdout.trim()).toBe(DOC);
  });

  // A bullet both sides edited differently: non-zero, a plain message naming the file, the line and the bullet, and
  // the file left as git left it (review of #681, finding 1).
  it('refuses a bullet both sides edited, naming the file and the line', () => {
    const { file, run } = conflicted(['- Lantern: lit for two hours', '| Rope | ten feet |'], ['- Lantern: lit for three hours', '| Rope | ten feet |']);
    const result = run();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(`${DOC}, line 5:`);
    expect(result.stderr).toContain('"- Lantern: lit for three hours"'); // ours: the branch being merged into
    expect(result.stderr).not.toMatch(/\n\s+at /);
    expect(readFileSync(file, 'utf8')).toMatch(/^<{7}/m);
  });

  // A file both sides added has no base stage: a plain message naming the file, no stack trace, non-zero, and the
  // file left as git left it (review of #681, finding 3).
  it('says plainly when a file has no base to merge from', () => {
    root = mkdtempSync(join(tmpdir(), 'docs-merge-'));
    const env = withoutGitVariables(process.env, { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' });
    const git = (...args) => spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
    const file = join(root, 'docs', '05-features.md');
    mkdirSync(join(root, 'docs'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root, env });
    writeFileSync(join(root, 'README.md'), 'r\n');
    git('add', '.');
    git('commit', '-qm', 'base');
    git('checkout', '-qb', 'side');
    writeFileSync(file, '| Lantern | lit by side |\n');
    git('add', '.');
    git('commit', '-qm', 'side');
    git('checkout', '-q', 'main');
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(file, '| Lantern | lit by main |\n');
    git('add', '.');
    git('commit', '-qm', 'main');
    git('checkout', '-q', 'side');
    expect(git('merge', '-q', 'main').status).not.toBe(0);
    const result = spawnSync('node', [script], { cwd: root, env, encoding: 'utf8' });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(`${DOC}: could not merge it`);
    expect(result.stderr).not.toMatch(/\n\s+at /);
    expect(readFileSync(file, 'utf8')).toMatch(/^<{7}/m);
  });
});
