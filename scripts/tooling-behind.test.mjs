// Tests for scripts/tooling-behind.mjs (retro of setting in play, finding 2b; Magic 9b retro, finding 3). Purposes, as sentences:
// - The scripts that `npm run check`, `npm run check:quick` and the hooks run are found from package.json and the
//   hooks, by following `npm run` names, `scripts/` paths (`./scripts/` too) and relative imports, and no other script
//   is: a comment line that names a script does not count, nor does an `npm run` in a message's backticks. A Claude
//   Code hook command in `.claude/settings.json` is a hook, and so is that file.
// - A branch cut before a hook, package.json or check-script change on main hears of it as a "stop", and the command fails.
// - Any other tooling change on main (an agent's file, a script no check runs) is a "note": listed, and the command passes.
// - A change on main outside the tooling folders and package.json (the app, the docs) is not listed.
// - A script that main's check starts to run counts as a check script, though this branch's check does not run it yet.
// - Once main is merged in, nothing is listed and the command passes.
// - By default it fetches origin main first; when it cannot tell, it says "not checked" and exits 2.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { checkScripts, run, toolingBehind } from './tooling-behind.mjs';

const env = withoutGitVariables(process.env, { GIT_AUTHOR_NAME: 'Lantern Warden', GIT_AUTHOR_EMAIL: 'warden@example.test', GIT_COMMITTER_NAME: 'Lantern Warden', GIT_COMMITTER_EMAIL: 'warden@example.test' });
const dirs = [];

/**
 * A small project: check runs check.mjs, which imports shared.mjs, runs lint and the unit tests, and names report.mjs;
 * lint loads peak.mjs by a built path; the git hook runs names.mjs and the docs check; the Claude Code hook runs
 * guard.mjs. push-main.mjs and frames.mjs are run by nothing the checks or the hooks run: a comment, a hook's comment
 * and a message's backticks name them.
 */
const FIXTURE = {
  'package.json': JSON.stringify({ scripts: { check: 'node scripts/check.mjs', 'check:quick': 'node scripts/check-quick.mjs', lint: 'node scripts/lint.mjs', test: 'node scripts/unit.mjs', 'docs:check': 'node scripts/docs.mjs', frames: 'node scripts/frames.mjs', 'push:main': 'node scripts/push-main.mjs' } }, null, 2),
  'scripts/check.mjs': "// A comment that names scripts/push-main.mjs does not run it.\nimport { steps } from './shared.mjs';\nrun('npm run lint');\nrun('npm test');\nconst reporter = './scripts/report.mjs';\nconsole.log('Redraw with `npm run frames` first.');\n",
  'scripts/report.mjs': "console.log('report');\n",
  'scripts/check-quick.mjs': "console.log('quick');\n",
  'scripts/shared.mjs': 'export const steps = [];\n',
  'scripts/lint.mjs': "const peak = join(ROOT, 'scripts', 'peak.mjs');\n",
  'scripts/peak.mjs': "console.log('peak');\n",
  'scripts/unit.mjs': "console.log('unit');\n",
  'scripts/docs.mjs': "console.log('docs');\n",
  'scripts/frames.mjs': "console.log('frames');\n",
  'scripts/push-main.mjs': "import { steps } from './shared.mjs';\n",
  '.githooks/pre-commit': '#!/bin/sh\n# scripts/push-main.mjs is not run here.\nnode scripts/names.mjs || exit 1\nnpm run docs:check || exit 1\n',
  'scripts/names.mjs': "console.log('names');\n",
  '.claude/settings.json': JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/scripts/guard.mjs"' }] }] } }, null, 2),
  'scripts/guard.mjs': "console.log('guard');\n",
};

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'tooling-behind-'));
  dirs.push(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' });
  const write = (file, text) => {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  const commit = (file, subject, text = `${subject}\n`) => {
    write(file, text);
    git('add', '.');
    git('commit', '-q', '-m', subject);
    return git('rev-parse', '--short', 'HEAD').trim();
  };
  git('init', '-q', '-b', 'main');
  for (const [file, text] of Object.entries(FIXTURE)) write(file, text);
  git('add', '.');
  git('commit', '-q', '-m', 'Start');
  return { dir, git, commit };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('tooling:behind', () => {
  it('finds the scripts the checks and the hooks run, and no other', () => {
    const read = (path) => FIXTURE[path] ?? null;
    expect([...checkScripts(read, ['.githooks/pre-commit'])].sort()).toEqual([
      'scripts/check-quick.mjs', 'scripts/check.mjs', 'scripts/docs.mjs', 'scripts/guard.mjs', 'scripts/lint.mjs', 'scripts/names.mjs', 'scripts/peak.mjs', 'scripts/report.mjs', 'scripts/shared.mjs', 'scripts/unit.mjs',
    ]);
  });

  // Purpose (review of PR 1480, Important 1): a Claude Code hook is a hook too, so its settings file and its guard script are stops.
  it('counts .claude/settings.json and a Claude Code hook script as stops', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    const guard = commit('scripts/guard.mjs', 'The guard blocks more');
    const settings = commit('.claude/settings.json', 'A new hook', FIXTURE['.claude/settings.json'].replace('Bash', 'Edit'));
    git('checkout', '-q', 'bog-lurker-loop');
    expect(toolingBehind('main', dir).stop).toEqual([`${settings} A new hook [.claude/settings.json]`, `${guard} The guard blocks more [scripts/guard.mjs]`]);
  });

  // Purpose (review of PR 1480, nit 6): one commit that touches a note file and a stop file is a stop, named by its stop file.
  it('counts a commit that touches a note file and a stop file as a stop', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    mkdirSync(join(dir, '.claude/agents'), { recursive: true });
    writeFileSync(join(dir, '.claude/agents/builder.md'), 'A builder line\n');
    const both = commit('scripts/unit.mjs', 'Unit tests and a builder line');
    git('checkout', '-q', 'bog-lurker-loop');
    expect(toolingBehind('main', dir)).toEqual({ stop: [`${both} Unit tests and a builder line [scripts/unit.mjs]`], note: [] });
  });

  it('fails on a hook or check-script change main has that the branch lacks, and lists the other tooling changes as notes', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    commit('src/app/Lantern.tsx', 'A ticket on the loop');
    git('checkout', '-q', 'main');
    const hook = commit('.githooks/pre-merge-commit', 'A merge runs the full check');
    commit('src/app/Wick.tsx', 'Another loop lands');
    const agent = commit('.claude/agents/builder.md', 'A builder line');
    commit('docs/notes.md', 'Docs');
    const lint = commit('scripts/lint.mjs', 'Lint in groups');
    const push = commit('scripts/push-main.mjs', 'A push report');
    git('checkout', '-q', 'bog-lurker-loop');
    expect(toolingBehind('main', dir)).toEqual({
      stop: [`${lint} Lint in groups [scripts/lint.mjs]`, `${hook} A merge runs the full check [.githooks/pre-merge-commit]`],
      note: [`${push} A push report`, `${agent} A builder line`],
    });
    const lines = [];
    expect(run(['main'], { cwd: dir, log: (line) => lines.push(line) })).toBe(1);
    expect(lines[0]).toContain('2 change(s)');
    expect(lines).toContain(`  ${push} A push report`);
  });

  it('passes when main has only note changes, and says the builder carries on', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    const agent = commit('.claude/agents/driver.md', 'A driver line');
    const workflow = commit('.github/workflows/night.yml', 'A night run');
    git('checkout', '-q', 'bog-lurker-loop');
    const lines = [];
    expect(run(['main'], { cwd: dir, log: (line) => lines.push(line) })).toBe(0);
    expect(lines[0]).toContain('[note]');
    expect(lines.slice(1)).toEqual([`  ${workflow} A night run`, `  ${agent} A driver line`]);
  });

  it('counts a package.json change as a stop', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    const pkg = commit('package.json', 'A new script name', JSON.stringify({ scripts: { ...JSON.parse(FIXTURE['package.json']).scripts, wick: 'node scripts/wick.mjs' } }));
    git('checkout', '-q', 'bog-lurker-loop');
    expect(toolingBehind('main', dir)).toEqual({ stop: [`${pkg} A new script name [package.json]`], note: [] });
  });

  // Purpose: the check scripts are read from main's tree too, so a script main's check began to import is a stop.
  it('counts a script that only main check runs as a check script', () => {
    const { dir, git, commit } = repo();
    git('checkout', '-q', '-b', 'bog-lurker-loop');
    git('checkout', '-q', 'main');
    const wire = commit('scripts/check.mjs', 'Check runs the wick check', `${FIXTURE['scripts/check.mjs']}import './wick.mjs';\n`);
    const wick = commit('scripts/wick.mjs', 'The wick check is stricter');
    git('checkout', '-q', 'bog-lurker-loop');
    expect(toolingBehind('main', dir).stop).toEqual([`${wick} The wick check is stricter [scripts/wick.mjs]`, `${wire} Check runs the wick check [scripts/check.mjs]`]);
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
    expect(lines).toContain(`  ${hook} A hook on main [.githooks/pre-commit]`);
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
    commit('scripts/lint.mjs', 'Lint in groups');
    git('checkout', '-q', 'bog-lurker-loop');
    git('merge', '-q', '--no-ff', '--no-edit', 'main');
    expect(toolingBehind('main', dir)).toEqual({ stop: [], note: [] });
    expect(run(['main'], { cwd: dir, log: () => {} })).toBe(0);
  });
});
