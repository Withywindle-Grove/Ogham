// Tests for the pull request text scan (scripts/pr-text-scan.mjs). The names here are invented.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { findLocalPaths, scanText } from './pr-text-scan.mjs';

const SCRIPT = resolve(fileURLToPath(new URL('.', import.meta.url)), 'pr-text-scan.mjs');

describe('the pull request text scan', () => {
  it('finds a line with a Linux home or temp folder, a drive path or a Windows user folder', () => {
    const text = ['fine', 'see /home/someone/x', 'in /tmp/scratch', 'at C:\\work\\x', 'under D:\\Users\\a'].join('\n');
    expect(findLocalPaths(text).map((hit) => hit.line)).toEqual([2, 3, 4, 5]);
  });

  it('passes a text with an ordinary repository path and a URL', () => {
    expect(findLocalPaths('see scripts/check-names.mjs and https://example.com/a/b')).toEqual([]);
  });

  it('reports a listed name and a local path in line order, and says which kind each is', () => {
    const text = 'one\nthe Gloomwater Codex\nthree /home/x';
    expect(scanText(text, ['Gloomwater Codex'])).toEqual([
      { line: 2, kind: 'private name' },
      { line: 3, kind: 'local path' },
    ]);
  });

  it('exits 1 on a dirty file without printing the name, and 0 on a clean one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prscan-'));
    try {
      const list = join(dir, 'list.txt');
      writeFileSync(list, 'Gloomwater Codex\n');
      const run = (body) => {
        const file = join(dir, 'text.md');
        writeFileSync(file, body);
        return spawnSync(process.execPath, [SCRIPT, file], {
          env: withoutGitVariables({ ...process.env, GRIMOIRE_DENYLIST: list, GRIMOIRE_NAMES: '' }),
          encoding: 'utf8',
        });
      };
      const dirty = run('ok\nthe gloomwater codex\n');
      expect(dirty.status).toBe(1);
      expect(dirty.stderr).toContain(':2: private name');
      expect(dirty.stderr.toLowerCase()).not.toContain('gloomwater');
      expect(run('all clear\n').status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // In a cloud session a scan without the names list checked nothing, so it fails and says how to get the list.
  it('fails in a cloud session with no names list, and only warns elsewhere', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prscan-nolist-'));
    try {
      const file = join(dir, 'text.md');
      writeFileSync(file, 'all clear\n');
      const run = (remote) =>
        spawnSync(process.execPath, [SCRIPT, file], {
          env: withoutGitVariables(process.env, { GRIMOIRE_DENYLIST: join(dir, 'no-list.txt'), GRIMOIRE_NAMES: '', CLAUDE_CODE_REMOTE: remote }),
          encoding: 'utf8',
        });
      const cloud = run('true');
      expect(cloud.status).toBe(1);
      expect(cloud.stderr).toContain('no private names list: in a cloud session, clone the notes repository beside Ogham');
      const local = run('');
      expect(local.status).toBe(0);
      expect(local.stderr).toContain('WARNING: no private list here');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // The notes repository cloned beside the checkout gives the list, with no GRIMOIRE_DENYLIST set.
  it('reads the names list from a notes checkout beside the repository', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prscan-beside-'));
    try {
      const repo = join(dir, 'Ogham');
      mkdirSync(repo);
      execFileSync('git', ['init', '-q'], { cwd: repo, env: withoutGitVariables() });
      mkdirSync(join(dir, 'grimoire-notes', 'private-names'), { recursive: true });
      writeFileSync(join(dir, 'grimoire-notes', 'private-names', 'denylist.txt'), 'Gloomwater Codex\n');
      const file = join(dir, 'text.md');
      writeFileSync(file, 'ok\nthe Gloomwater Codex\n');
      const env = withoutGitVariables(process.env, { GRIMOIRE_NAMES: '', CLAUDE_CODE_REMOTE: 'true' });
      delete env.GRIMOIRE_DENYLIST;
      const result = spawnSync(process.execPath, [SCRIPT, file], { cwd: repo, env, encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(':2: private name');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
