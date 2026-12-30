// PF6 of spec pack-format-for-the-scene (#1562; G-312): the pack checker's notes on a creature's or a person's picture,
// run on the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1), as a
// plain file and as a bundle (.zip) with one picture missing. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeZip } from '../src/testing/makeZip.ts';
import { pictureNotes } from './pack-pf6-pictures.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const run = (path) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), path], { cwd: CHECKOUT, encoding: 'utf8' });

/** The PF6 notes the test pack gets as a plain file: one for each stat block or person whose picture is written wrong. */
const WRONG = [
  'statBlocks: "sl-reed-hag": imageId names "sl-art-nowhere", which isn\'t one of this pack\'s images; no picture is kept.',
  'statBlocks: "sl-mud-crab": imageId names "sl-handout-note", which is of type "handout", not art; no picture is kept.',
  'npcs: "sl-npc-mott": imageId names "sl-art-secret", which isn\'t revealable (visibility "gm"), so the players may never see it; no picture is kept.',
  'npcs: "sl-npc-fern": imageId names "sl-art-noalt", which has no alt (words for someone who can\'t see the picture); no picture is kept.',
];

describe('the checker on the test pack', () => {
  // Purpose: pack:check prints one PF6 note for each picture written wrong, none for the heron wight's or Osk's (written
  // right), and the exit code stays 0.
  it('notes each picture written wrong, and only those, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    for (const note of WRONG) expect(result.stdout).toContain(note);
    expect(result.stdout).not.toContain('"sl-heron-wight": imageId');
    expect(result.stdout).not.toContain('"sl-npc-osk": imageId');
    expect(pictureNotes(JSON.parse(readFileSync(FIXTURE, 'utf8')))).toEqual(WRONG);
  });

  // Purpose: in a bundle, a named picture whose file the bundle lacks is named (the heron wight's), one it holds is not
  // (Osk's), and the exit code stays 0.
  it('names a named picture missing from a bundle', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pf6-'));
    try {
      const path = join(dir, 'slate-hut.zip');
      writeFileSync(path, await makeZip({ 'slate-hut.pack.json': readFileSync(FIXTURE, 'utf8'), 'art/osk.webp': 'osk' }));
      const result = run(path);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('images: "sl-art-wight": the bundle has no picture at art/heron-wight.webp, so this picture is not kept.');
      // #2046: a picture that a place's text names is looked for too.
      expect(result.stdout).toContain('images: "sl-crop-bolt": the bundle has no picture at crops/bolt.webp, so this picture is not kept.');
      expect(result.stdout).not.toContain('"sl-art-osk": the bundle has no picture');
      for (const note of WRONG) expect(result.stdout).toContain(note);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: no other fixture gets a PF6 note, so packs in use still pass as they did.
  it('give no PF6 note', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(pictureNotes(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
  });
});
