// Tests for scripts/git-objects.mjs (#2295). Purposes, as sentences:
// - Many objects are answered in the order asked, each with its whole content, and a name git lacks is null.
// - Each ref gets the .sql files directly in the folder, with their blob ids; a ref git lacks, or one without the folder,
//   gets an empty map, and other files are left out.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { catFile, sqlFilesByRef } from './git-objects.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

describe('many git objects in one call', () => {
  let repo;
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: withoutGitVariables(process.env),
    }).trim();

  beforeAll(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'git-objects-'));
    git('init', '-q', '-b', 'main');
    writeFileSync(path.join(repo, 'readme.md'), 'The marsh.\n');
    git('add', '.');
    git('commit', '-qm', 'no folder yet');
    git('branch', 'bare');
    mkdirSync(path.join(repo, 'moss/deep'), { recursive: true });
    writeFileSync(path.join(repo, 'moss/1_lantern.sql'), 'select 1;\n\nselect 2;\n');
    writeFileSync(path.join(repo, 'moss/2_été.sql'), 'select 3;');
    writeFileSync(path.join(repo, 'moss/notes.md'), 'x');
    writeFileSync(path.join(repo, 'moss/deep/3_under.sql'), 'x');
    git('add', '.');
    git('commit', '-qm', 'the folder');
  });

  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it('answers in order, with whole contents, and null for a name git lacks', () => {
    const found = catFile('--batch', ['main:moss/1_lantern.sql', 'main:moss/none.sql', 'main:moss/2_été.sql'], repo);
    expect(found.map((one) => one && one.content.toString('utf8'))).toEqual(['select 1;\n\nselect 2;\n', null, 'select 3;']);
    expect(catFile('--batch-check', [], repo)).toEqual([]);
  });

  it("lists each ref's own .sql files, and none for a ref git lacks or one without the folder", () => {
    const held = sqlFilesByRef(['main', 'bare', 'nope'], 'moss/', repo);
    expect([...held.get('main')]).toEqual([
      ['1_lantern.sql', git('rev-parse', 'main:moss/1_lantern.sql')],
      ['2_été.sql', git('rev-parse', 'main:moss/2_été.sql')],
    ]);
    expect(held.get('bare').size).toBe(0);
    expect(held.get('nope').size).toBe(0);
  });
});
