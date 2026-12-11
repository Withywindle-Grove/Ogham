// Tests for the stale pull request text check (scripts/pr-text-stale.mjs; retro of the log words trial, finding 2),
// on invented texts and a throwaway repository.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { codeName, gitHas, missingNotes, staleNames } from './pr-text-stale.mjs';

let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

/** A repository whose one commit holds src/registry.ts (with `registerKind`) and docs/notes.md (naming the old name). */
function repo() {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'pr-text-stale-')));
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'docs'));
  writeFileSync(join(root, 'src', 'registry.ts'), 'export function registerKind(kind: string) { return kind; }\n');
  writeFileSync(join(root, 'docs', 'notes.md'), 'The fix round renamed registerOlderKind.\n');
  const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('add', '.');
  git('commit', '-qm', 'start');
  return { has: gitHas('HEAD', root, env) };
}

describe('the stale pull request text check', () => {
  // A backticked name the head no longer holds in code is listed; a name and a path it holds are not. A docs line
  // that names the old name on purpose does not keep it alive.
  it('lists a renamed name and leaves a present name and path alone', () => {
    const { has } = repo();
    const text = 'Built `registerOlderKind(kind, sentence)` in `src/registry.ts`, called as `registry.registerKind`.';
    expect(staleNames(text, has)).toEqual(['registerOlderKind']);
  });

  // Each code-shaped part of a dotted name is read, so a renamed first part is listed too.
  it('reads each part of a dotted name', () => {
    const { has } = repo();
    expect(staleNames('Called as `oldRegistry.registerKind()`.', has)).toEqual(['oldRegistry']);
  });

  // A path whose top folder is in the repository but whose file is not is listed; a notes-repository path is not read.
  it('lists a missing path in the repository and skips a path outside its top folders', () => {
    const { has } = repo();
    const text = 'See `src/gone.ts`, `src/registry.ts:12` and `scratch/loop/review.md`; `docs/` stays.';
    expect(staleNames(text, has)).toEqual(['src/gone.ts']);
  });

  // Words, commands, branch names and fenced blocks are not code names.
  it('reads only code names', () => {
    expect(codeName('ready')).toBeNull();
    expect(codeName('npm run check')).toBeNull();
    expect(codeName('origin/main')).toBeNull();
    expect(codeName('Spec:')).toBeNull();
    expect(codeName('<!-- local-review -->')).toBeNull();
    expect(codeName('README.md')).toBeNull();
    expect(codeName('KindParts')).toEqual({ kind: 'identifier', name: 'KindParts' });
    expect(codeName('campaign_library')).toEqual({ kind: 'identifier', name: 'campaign_library' });
    expect(codeName('check.yml')).toEqual({ kind: 'file', name: 'check.yml' });
    expect(staleNames('```\n`gone_name`\n```', () => false)).toEqual([]);
  });

  // With --notes: a pr-text file whose ticket heading is not in the text is listed; one whose heading is, is not.
  it('lists a ticket status never appended', () => {
    const text = '## #1085\n\n## LW1a (#1085): first half\n\nBuilt.';
    const files = [
      { name: 'pr-text-LW1a.md', text: '## LW1a (#1085): first half\n\nBuilt.' },
      { name: 'pr-text-LW-fix.md', text: '## LW-fix: the review fix round (#1102)\n\nFixed.' },
      { name: 'review.md', text: '# Review' },
    ];
    expect(missingNotes(text, files)).toEqual([
      'pr-text-LW-fix.md: the pull request\'s text does not hold its heading "## LW-fix: the review fix round (#1102)"',
    ]);
  });
});
