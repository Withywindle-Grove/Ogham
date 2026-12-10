// Tests for scripts/tooling-behind.mjs (retro of setting in play, finding 2b). Purposes, as sentences:
// - A branch cut before a hook or script change on main hears of that change, and the command fails.
// - A change on main outside the tooling folders (the app, the docs) is not listed.
// - Once main is merged in, nothing is listed and the command passes.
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
