// Tests for scripts/gallery-from-run.mjs: committing a run's gallery pictures from its id (scene-pack #215, piece O;
// retro 5 of loop 2, where a worker committed main's old pictures in place of the run's). Purposes, as sentences:
// - A named picture the run drew differently from main's is copied over its approved picture, staged and committed,
//   and its size (pixels and bytes, beside main's) is printed.
// - A named picture identical to main's is refused, and then nothing at all is written or committed.
// - A picture main has no copy of yet (a new one) is committed, and said to be new.
// - A picture no shard kept, two shards holding it differently, an odd name, no names or no run id are refused.
// - A picture whose section is on the waiting list is skipped, and the lines say so; the rest are committed.
// - With --no-commit the pictures are written and staged but not committed, and the commit command is printed.
// - The size is read from the picture's own PNG header; a file that isn't a PNG has no size.
// - main's copy is read from git (the base, origin/main by default); a picture the base lacks reads as none.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { mainPicture, pngSize, run } from './gallery-from-run.mjs';

/** A PNG's signature and IHDR chunk with the given size, then `fill` bytes, so two pictures can differ. */
function png(width, height, fill = 'a') {
  const head = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head, 0);
  head.writeUInt32BE(13, 8);
  head.write('IHDR', 12, 'latin1');
  head.writeUInt32BE(width, 16);
  head.writeUInt32BE(height, 20);
  return Buffer.concat([head, Buffer.from(fill.repeat(100))]);
}

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/**
 * A run whose shards hold the given pictures ({ shard: { name: bytes } }), main's pictures (main: { name: bytes }),
 * and a baselines folder holding the branch's (branch: { name: bytes }). Returns the argv runner and what it did.
 */
function setUp({ shards, main = {}, branch = {}, waiting = new Set() }) {
  const root = mkdtempSync(path.join(tmpdir(), 'gallery-from-run-'));
  dirs.push(root);
  const baselines = path.join(root, 'baselines');
  mkdirSync(baselines);
  for (const [name, bytes] of Object.entries(branch)) writeFileSync(path.join(baselines, name), bytes);
  const did = { downloads: [], staged: [], commits: [], fetched: [] };
  const deps = {
    download(runId, artifact, dir) {
      did.downloads.push(`${runId} ${artifact}`);
      const n = Number(artifact.replace('gallery-baselines-', ''));
      if (!shards[n]) return false;
      mkdirSync(dir, { recursive: true });
      for (const [name, bytes] of Object.entries(shards[n])) writeFileSync(path.join(dir, name), bytes);
      return true;
    },
    fetchBase: (base) => did.fetched.push(base),
    mainPicture: (base, file) => main[path.basename(file)] ?? null,
    stage: (files) => did.staged.push(...files),
    // As git would answer: a staged change unless the file is byte for byte the branch's own copy.
    stagedChanges: (files) => files.some((file) => !branch[path.basename(file)]?.equals(readFileSync(file))),
    commit: (message, files) => {
      did.commits.push({ message, files });
      return 0;
    },
    tmp: root,
    waiting,
  };
  const go = (...argv) => run(['--baselines', baselines, ...argv], deps);
  return { go, did, baselines };
}

describe('pictures from a run', () => {
  it("copies a picture the run drew differently from main's, commits it, and names both sizes", () => {
    const drawn = png(375, 2140, 'n');
    const { go, did, baselines } = setUp({
      shards: { 2: { 'phone-light-atoms.png': drawn } },
      main: { 'phone-light-atoms.png': png(375, 2100, 'o') },
    });
    const result = go('--run', '123', 'phone-light-atoms.png');
    expect(result.ok).toBe(true);
    expect(readFileSync(path.join(baselines, 'phone-light-atoms.png')).equals(drawn)).toBe(true);
    expect(did.downloads).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `123 gallery-baselines-${n}`));
    expect(did.fetched).toEqual(['origin/main']);
    expect(did.staged).toEqual([path.join(baselines, 'phone-light-atoms.png')]);
    expect(did.commits).toEqual([
      { message: 'Gallery pictures from run 123: phone-light-atoms.png', files: [path.join(baselines, 'phone-light-atoms.png')] },
    ]);
    expect(result.lines).toContain(`- phone-light-atoms.png (shard 2): 375 x 2140 px, ${drawn.length} bytes; main's: 375 x 2100 px, ${png(375, 2100).length} bytes`);
  });

  it("refuses a picture identical to main's, and then writes and commits nothing", () => {
    const old = png(375, 2100, 'o');
    const { go, did, baselines } = setUp({
      shards: { 1: { 'phone-light-atoms.png': old, 'tablet-dark-atoms.png': png(1024, 900, 'n') } },
      main: { 'phone-light-atoms.png': old, 'tablet-dark-atoms.png': png(1024, 880, 'o') },
    });
    const result = go('--run', '123', 'phone-light-atoms.png', 'tablet-dark-atoms.png');
    expect(result.ok).toBe(false);
    expect(result.lines).toContain(
      "- phone-light-atoms.png: the run's copy is the same as main's (the run kept the approved picture, not a new one); nothing was written",
    );
    expect(existsSync(path.join(baselines, 'tablet-dark-atoms.png'))).toBe(false);
    expect(did.staged).toEqual([]);
    expect(did.commits).toEqual([]);
  });

  it('commits a picture main has no copy of, and says it is new', () => {
    const drawn = png(375, 400, 'n');
    const { go, did } = setUp({ shards: { 6: { 'phone-dark-new-part.png': drawn } } });
    const result = go('--run', '9', 'phone-dark-new-part.png');
    expect(result.ok).toBe(true);
    expect(result.lines).toContain(`- phone-dark-new-part.png (shard 6): 375 x 400 px, ${drawn.length} bytes; new (main has none)`);
    expect(did.commits).toHaveLength(1);
  });

  // Retro of light, speed and charge, finding 1: a waiting section's picture committed alone fails `npm run check`.
  it('skips a picture whose section is on the waiting list, says so, and commits the rest', () => {
    const drawn = png(375, 400, 'n');
    const { go, did } = setUp({
      shards: { 2: { 'phone-dark-new-part.png': drawn, 'phone-dark-held-part.png': png(375, 300, 'w') } },
      waiting: new Set(['phone-dark-held-part.png']),
    });
    const result = go('--run', '9', 'phone-dark-new-part.png', 'phone-dark-held-part.png');
    expect(result.ok).toBe(true);
    expect(result.lines.some((line) => line.startsWith('- phone-dark-held-part.png: skipped, its section is on the waiting list'))).toBe(true);
    expect(did.commits.map((c) => c.files.map((f) => path.basename(f)))).toEqual([['phone-dark-new-part.png']]);
  });

  // With only waiting pictures named, nothing is fetched, written or committed.
  it('fetches and commits nothing when every named picture is waiting', () => {
    const { go, did } = setUp({ shards: {}, waiting: new Set(['phone-dark-held-part.png']) });
    const result = go('--run', '9', 'phone-dark-held-part.png');
    expect(result.ok).toBe(true);
    expect(result.lines.at(-1)).toBe('Nothing else named: nothing was written or committed.');
    expect(did.downloads).toEqual([]);
    expect(did.commits).toEqual([]);
  });

  it('refuses a picture no shard kept, or one two shards hold differently', () => {
    const { go, did } = setUp({
      shards: { 1: { 'phone-light-atoms.png': png(375, 10, 'x') }, 3: { 'phone-light-atoms.png': png(375, 10, 'y') } },
    });
    const result = go('--run', '5', 'phone-light-atoms.png', 'phone-dark-atoms.png');
    expect(result.ok).toBe(false);
    expect(result.lines).toContain('- phone-dark-atoms.png: no shard of run 5 kept it (the artifacts last two days)');
    expect(result.lines).toContain('- phone-light-atoms.png: shards 1 and 3 hold different copies; nothing was written');
    expect(did.commits).toEqual([]);
  });

  it('refuses an odd picture name, no names, and no run id, before fetching anything', () => {
    const { go, did } = setUp({ shards: {} });
    expect(go('--run', '5', '../x.png').lines).toContain('- ../x.png: not a gallery picture name (lowercase words and dashes, then .png)');
    expect(go('--run', '5').lines[0]).toMatch(/^Usage: /);
    expect(go('phone-light-atoms.png').lines[0]).toMatch(/^Usage: /);
    expect(did.downloads).toEqual([]);
  });

  it('writes and stages but does not commit with --no-commit, and prints the commit command', () => {
    const { go, did } = setUp({ shards: { 4: { 'phone-light-atoms.png': png(375, 20, 'n') } } });
    const result = go('--run', '77', 'phone-light-atoms.png', '--no-commit');
    expect(result.ok).toBe(true);
    expect(did.staged).toHaveLength(1);
    expect(did.commits).toEqual([]);
    expect(result.lines.at(-1)).toBe('Staged, not committed. Commit with: scripts/check-slot.sh git commit -m "Gallery pictures from run 77: phone-light-atoms.png"');
  });

  it('says so and commits nothing when the branch already holds the run’s pictures', () => {
    const drawn = png(375, 20, 'n');
    const { go, did } = setUp({ shards: { 4: { 'phone-light-atoms.png': drawn } }, branch: { 'phone-light-atoms.png': drawn } });
    const result = go('--run', '77', 'phone-light-atoms.png');
    expect(result.ok).toBe(true);
    expect(did.commits).toEqual([]);
    expect(result.lines.at(-1)).toBe('The branch already holds these pictures: nothing to commit.');
  });
});

describe("a picture's size", () => {
  it('reads the width and height from the PNG header, and gives none for a file that is not a PNG', () => {
    expect(pngSize(png(1024, 3000))).toEqual({ width: 1024, height: 3000 });
    expect(pngSize(Buffer.from('not a picture at all, just words'))).toBe(null);
    expect(pngSize(Buffer.alloc(0))).toBe(null);
  });
});

describe("main's copy", () => {
  it('reads a picture from the base in git, and none when the base lacks it', () => {
    const repo = mkdtempSync(path.join(tmpdir(), 'gallery-from-run-git-'));
    dirs.push(repo);
    const env = withoutGitVariables(process.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' });
    const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    mkdirSync(path.join(repo, 'tests/layout/gallery-baselines'), { recursive: true });
    const old = png(375, 50, 'o');
    writeFileSync(path.join(repo, 'tests/layout/gallery-baselines/phone-light-atoms.png'), old);
    git('add', '.');
    git('commit', '-q', '-m', 'pictures');
    const read = (file) => mainPicture('main', file, { cwd: repo, env });
    expect(read('tests/layout/gallery-baselines/phone-light-atoms.png').equals(old)).toBe(true);
    expect(read('tests/layout/gallery-baselines/phone-dark-atoms.png')).toBe(null);
  });
});
