// Tests for `pack:diff` (scripts/pack-diff.mjs and scripts/diff-pack.mjs; ticket #307, spec supplement-format "The
// checker", T3). Two invented builds of a small stack (scripts/fixtures/pack-diff/old and new): the heath setting gains
// an item, loses one, renames a class through `replaces` and changes one; the moor zine changes a spell; the tor zine is
// new in the second build. Every name is made up.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readPackFile } from '../src/modules/library/packMarkdown.ts';
import { entryDiff, stackDiff } from './pack-diff.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILDS = join(CHECKOUT, 'scripts', 'fixtures', 'pack-diff');
/** A pack as the diff takes it: its name, its file and its entries as the app's reader gives them. */
const packAt = (build, name) => {
  const text = readFileSync(join(BUILDS, build, name), 'utf8');
  const read = readPackFile(name, text);
  if (!read.ok) throw new Error(read.message);
  return { name: read.pack.meta.name, file: JSON.parse(text), entries: read.pack.entries };
};
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'diff-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
/**
 * The two builds as folders of pack files, in a temporary folder outside the checkout (the fixtures are named
 * .fixture.json, since the repository ignores *.pack.json to keep real packs out); returns its path, removed by `done`.
 */
function asFolders() {
  const root = mkdtempSync(join(tmpdir(), 'pack-diff-'));
  for (const build of ['old', 'new']) {
    mkdirSync(join(root, build));
    for (const name of readdirSync(join(BUILDS, build))) copyFileSync(join(BUILDS, build, name), join(root, build, name.replace('.fixture.json', '.pack.json')));
  }
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

describe('the entries between two builds of one pack (T3)', () => {
  // Purpose: between two builds the diff lists the one entry added, the one removed, the one renamed through `replaces`
  // (as a rename, not as removed plus added) and the one changed, each by kind and name, with the changed fields named.
  it('lists added, removed, renamed and changed by kind and name', () => {
    const diff = entryDiff(packAt('old', '1-heath-setting.fixture.json').entries, packAt('new', '1-heath-setting.fixture.json').entries);
    expect(diff).toEqual({
      added: ['item "Eel trap" (eel-trap)'],
      removed: ['item "Peat spade" (peat-spade)'],
      renamed: ['class "Heath Warden": lantern-warden → heath-warden (also changed: name)'],
      changed: ['item "Bog lantern" (bog-lantern): weightCoin'],
    });
  });

  // Purpose: a build compared with itself has nothing to report.
  it('reports nothing between a build and itself', () => {
    const entries = packAt('new', '1-heath-setting.fixture.json').entries;
    expect(entryDiff(entries, entries)).toEqual({ added: [], removed: [], renamed: [], changed: [] });
  });

  // Purpose: a `replaces` naming an id the old build never had is no rename: the entry is simply added.
  it('takes a replaces naming an id the old build lacked as an added entry', () => {
    const old = packAt('old', '1-heath-setting.fixture.json').entries.filter((e) => e.kind !== 'class');
    expect(entryDiff(old, packAt('new', '1-heath-setting.fixture.json').entries).added).toContain('class "Heath Warden" (heath-warden)');
  });
});

describe('two builds of a stack, per pack (T3, --stack)', () => {
  // Purpose: with a stack the report is grouped per pack, matched by the pack's id; a pack only in the new build lists its
  // entries as added, and a pack with nothing changed is said once.
  it('groups the diff per pack', () => {
    const old = ['1-heath-setting.fixture.json', '2-moor-zine.fixture.json'].map((n) => packAt('old', n));
    const now = ['1-heath-setting.fixture.json', '2-moor-zine.fixture.json', '3-tor-zine.fixture.json'].map((n) => packAt('new', n));
    const diff = stackDiff(old, now);
    expect(diff.map((d) => d.title)).toEqual(['Invented heath setting (#307)', 'Invented moor zine (#307)', 'Invented tor zine (#307), only in the new build']);
    expect(diff[1]).toMatchObject({ changed: ['spell "Marsh glow" (marsh-glow): level'], added: [], removed: [], renamed: [] });
    expect(diff[2].added).toEqual(['item "Tor stone" (tor-stone)']);
    expect(stackDiff(now.slice(0, 2), now)[0]).toMatchObject({ added: [], removed: [], renamed: [], changed: [] });
  });

  // Purpose: a pack only in the old build lists its entries as removed.
  it('lists a pack dropped from the stack as removed', () => {
    const now = [packAt('new', '1-heath-setting.fixture.json')];
    const diff = stackDiff([packAt('old', '1-heath-setting.fixture.json'), packAt('old', '2-moor-zine.fixture.json')], now);
    expect(diff[1]).toMatchObject({ title: 'Invented moor zine (#307), only in the old build', removed: ['spell "Marsh glow" (marsh-glow)'] });
  });
});

describe('npm run pack:diff', () => {
  // Purpose: the command on two files prints each section with its count, from any folder, and exits 0.
  it('prints the diff of two files', () => {
    const out = run(join(BUILDS, 'old', '1-heath-setting.fixture.json'), join(BUILDS, 'new', '1-heath-setting.fixture.json'));
    expect(out.status).toBe(0);
    expect(out.stdout).toContain(`Comparing with the checkout at ${CHECKOUT}`);
    expect(out.stdout).toContain('Added (1):\n  - item "Eel trap" (eel-trap)');
    expect(out.stdout).toContain('Removed (1):\n  - item "Peat spade" (peat-spade)');
    expect(out.stdout).toContain('Renamed (1):\n  - class "Heath Warden": lantern-warden → heath-warden (also changed: name)');
    expect(out.stdout).toContain('Changed (1):\n  - item "Bog lantern" (bog-lantern): weightCoin');
  });

  // Purpose: with --stack on two folders the command prints one part per pack, and says a pack with no change.
  it('prints one part per pack with --stack', () => {
    const { root, done } = asFolders();
    try {
      const out = run('--stack', join(root, 'old'), join(root, 'new'));
      expect(out.status).toBe(0);
      expect(out.stdout).toContain('=== Invented heath setting (#307)\nAdded (1):\n  - item "Eel trap" (eel-trap)');
      expect(out.stdout).toContain('=== Invented moor zine (#307)\nChanged (1):\n  - spell "Marsh glow" (marsh-glow): level');
      expect(out.stdout).toContain('=== Invented tor zine (#307), only in the new build\nAdded (1):\n  - item "Tor stone" (tor-stone)');
      expect(run('--stack', join(root, 'new'), join(root, 'new')).stdout).toContain('=== Invented moor zine (#307)\nNo entries changed.');
    } finally {
      done();
    }
  });

  // Purpose: a folder of several packs without --stack, or a wrong count of paths, is refused with the way to say it.
  it('refuses a folder of several packs without --stack, and asks for two builds', () => {
    const { root, done } = asFolders();
    try {
      const folder = run(join(root, 'old'), join(root, 'new'));
      expect(folder.status).toBe(2);
      expect(folder.stderr).toContain('--stack');
      const one = run(join(root, 'old'));
      expect(one.status).toBe(2);
      expect(one.stderr).toContain('npm run pack:diff -- <old> <new>');
    } finally {
      done();
    }
  });
});
