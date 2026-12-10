// Tests for scripts/tooling-behind.mjs (retro of setting in play, finding 2b). Purposes, as sentences:
// - A branch cut before a hook or script change on main hears of that change, and the command fails.
// - A change on main outside the tooling folders (the app, the docs) is not listed.
// - Once main is merged in, nothing is listed and the command passes.
// - By default it fetches origin main first; when it cannot tell, it says "not checked" and exits 2.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { run, toolingBehind } from './tooling-behind.mjs';

const env = withoutGitVariables(process.env, { GIT_AUTHOR_NAME: 'Lantern Warden', GIT_AUTHOR_EMAIL: 'warden@example.test', GIT_COMMITTER_NAME: 'Lantern Warden', GIT_COMMITTER_EMAIL: 'warden@example.test' });
const dirs = [];

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'tooling-behind-'));
  dirs.push(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' });
  const commit = (file, subject) => {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), `${subject}\n`);
    git('add', '.');
    git('commit', '-q', '-m', subject);
    return git('rev-parse', '--short', 'HEAD').trim();
  };
  git('init', '-q', '-b', 'main');
  commit('README.md', 'Start');
  return { dir, git, commit };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('tooling:behind', () => {
  it('lists the hook and script changes main has that the branch lacks, and fails', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    commit('src/app/Lantern.tsx', 'A ticket on the loop');
    git('checkout', '-q', 'main');
    const hook = commit('.githooks/pre-merge-commit', 'A merge runs the full check');
    commit('src/app/Wick.tsx', 'Another loop lands');
    commit('docs/notes.md', 'Docs');
    const script = commit('scripts/lantern-check.mjs', 'A new check');
    git('checkout', '-q', 'bog-lurker-loop');
    expect(toolingBehind('main', dir)).toEqual([`${script} A new check`, `${hook} A merge runs the full check`]);
    const lines = [];
    expect(run(['main'], { cwd: dir, log: (line) => lines.push(line) })).toBe(1);
    expect(lines[0]).toContain('2 change(s)');
  });

  // Purpose (review of #930): the default path fetches origin's main first, so a change pushed there since the last fetch is listed.
  it('fetches origin main by default and lists what it brought', () => {
    const { dir, git, commit } = repo();
    const origin = mkdtempSync(join(tmpdir(), 'tooling-behind-origin-'));
    dirs.push(origin);
    execFileSync('git', ['clone', '-q', '--bare', dir, origin], { env });
    git('remote', 'add', 'origin', origin);
    git('fetch', '-q', 'origin');
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    const hook = commit('.githooks/pre-commit', 'A hook on main');
    git('push', '-q', 'origin', 'main');
    git('checkout', '-q', 'bog-lurker-loop');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const lines = [];
    expect(run([], { cwd: dir, log: (line) => lines.push(line) })).toBe(1);
    expect(lines).toContain(`  ${hook} A hook on main`);
  });

  // Purpose (review of #930): when it cannot tell, it says "not checked" and fails, never "nothing missing".
  it('says not checked when the fetch fails or the ref is not there', () => {
    const { dir } = repo();
    const lines = [];
    expect(run([], { cwd: dir, log: (line) => lines.push(line) })).toBe(2);
    expect(run(['no-such-branch'], { cwd: dir, log: (line) => lines.push(line) })).toBe(2);
    expect(lines.every((line) => line.includes('not checked'))).toBe(true);
  });

  it('lists nothing once main is merged in, and passes', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    commit('.claude/agents/builder.md', 'A builder line');
    git('checkout', '-q', 'bog-lurker-loop');
    git('merge', '-q', '--no-ff', '--no-edit', 'main');
    expect(toolingBehind('main', dir)).toEqual([]);
    expect(run(['main'], { cwd: dir, log: () => {} })).toBe(0);
  });
});
