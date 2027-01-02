// Tests for scripts/changed-files.mjs (#924), in a throwaway repository. Purposes, as sentences:
// - On a ticket branch, with no base named, screens:affected and the twin check read the ticket's own change, not what
//   the integration branch already holds.
// - On a branch cut from main they compare with main.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forkPoint } from './changed-files.mjs';
import { withoutGitVariables } from './git-test-env.mjs';
import { run as screensAffected } from './screens-affected.mjs';
import { run as twinCheck } from './twin-check.mjs';

const env = withoutGitVariables(process.env, {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
});
let cwd;
const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
const fuel = (hours) => `// twin: private.lantern_fuel\nexport function lanternFuel() {\n  return ${hours};\n}\n`;
const commit = (name, text) => {
  writeFileSync(join(cwd, 'src/app', name), text);
  git('add', '.');
  git('commit', '-qm', name);
};
const said = (command) => {
  const lines = [];
  command([], { cwd, log: (line) => lines.push(line) });
  return lines.join('\n');
};

describe('the default base of the scripts that read a change', () => {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'changed-files-'));
    mkdirSync(join(cwd, 'src/app'), { recursive: true });
    git('init', '-q', '-b', 'main');
    commit('lantern.ts', fuel(1));
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    // The integration branch: another ticket's screen and its change of a twin.
    git('checkout', '-q', '-b', 'bog-loop');
    commit('LanternCard.tsx', 'export const LanternCard = () => null;\n');
    commit('lantern.ts', fuel(2));
    git('update-ref', 'refs/remotes/origin/bog-loop', 'HEAD');
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  it("is the integration branch on a ticket branch, so another ticket's work stays out", () => {
    git('checkout', '-q', '-b', 'bog-loop-107-warden');
    commit('WardenCard.tsx', 'export const WardenCard = () => null;\n');
    expect(forkPoint(cwd)).toEqual({ from: 'origin/bog-loop', base: git('rev-parse', 'origin/bog-loop') });
    expect(said(screensAffected)).toContain('- WardenCard: ?');
    expect(said(screensAffected)).not.toContain('LanternCard');
    expect(said(twinCheck)).toContain('none changed on one side only');
  });

  it('is main on a branch cut from main', () => {
    expect(forkPoint(cwd)).toEqual({ from: 'origin/main', base: git('rev-parse', 'origin/main') });
    expect(said(screensAffected)).toContain('- LanternCard: ?');
    expect(said(twinCheck)).toContain('lanternFuel changed');
  });
});
