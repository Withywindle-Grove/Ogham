// Tests for the pull request text scan (scripts/pr-text-scan.mjs). The names here are invented.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { findLocalPaths, findPaperworkErrors, scanText } from './pr-text-scan.mjs';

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

  // A text that says a piece has no picture fails, so the builder takes the picture or asks (retro of loop 7, specs
  // B and C: #393's Update toast had none); a quoted ticket line, "no pictures to set" and "no picture limit" pass.
  it('finds a line that says a piece has no picture, outside a quoted line', () => {
    const text = [
      'No picture of the built toast was taken.',
      '- 56-7: nothing new here; no picture of its own.',
      '> The ticket: no picture of the old frame.',
      '- No screen change, so there are no pictures to set beside a mockup.',
      'The database has no picture limit yet.',
      'Picture: no picture.',
    ].join('\n');
    expect(findPaperworkErrors(text)).toEqual([
      { line: 1, kind: 'no picture' },
      { line: 2, kind: 'no picture' },
      { line: 6, kind: 'no picture' },
    ]);
  });

  // The CI reads one announcing line, so a second one fails the scan (retro of loop 7, specs B and C: #393 and #400
  // each had two from a fix worker, two red runs).
  it('finds a second "Gallery pictures expected to change:" line, in any case', () => {
    const text = ['Gallery pictures expected to change: none', 'x', 'gallery pictures expected to change: a.png'].join('\n');
    expect(findPaperworkErrors(text)).toEqual([{ line: 3, kind: 'second gallery line' }]);
  });

  // A clean status text, with one announcing line and pictures named in ordinary words, has no paperwork error.
  it('passes a clean text', () => {
    const text = ['## 6. Manual checks', '1. Open the Update preview; the picture is in layout-screens/.', '', 'Gallery pictures expected to change: phone-light-atoms.png'].join('\n');
    expect(findPaperworkErrors(text)).toEqual([]);
    expect(scanText(text, [])).toEqual([]);
  });

  // The command line prints the advice after the line number, and exits 1.
  it('prints the advice for a paperwork error and exits 1', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prscan-paper-'));
    try {
      const file = join(dir, 'text.md');
      writeFileSync(file, 'ok\nNo picture of the toast.\n');
      const result = spawnSync(process.execPath, [SCRIPT, file], {
        env: withoutGitVariables(process.env, { GRIMOIRE_NAMES: 'Gloomwater Codex', CLAUDE_CODE_REMOTE: '' }),
        encoding: 'utf8',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(':2: no picture: take the picture into layout-screens/ or ask the driver');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
