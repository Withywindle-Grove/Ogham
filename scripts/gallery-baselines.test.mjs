// Each gallery section has its approved pictures (retro of 6 Dec; Francis: yes). Purposes, as sentences:
// - Every <Section id="…"> in src/gallery/Gallery.tsx has its four pictures in tests/layout/gallery-baselines/
//   (phone and tablet, light and dark), unless its id is on the waiting list below, with its reason.
// - Every picture there belongs to a section that is still in the gallery, so no picture is left behind.
// - The waiting list holds only sections that exist and still lack a picture, so it empties as pictures land.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GALLERY = path.join(ROOT, 'src/gallery/Gallery.tsx');
const BASELINES = path.join(ROOT, 'tests/layout/gallery-baselines');
const VIEWS = ['phone-light', 'phone-dark', 'tablet-light', 'tablet-dark'];

/** Sections whose pictures are not approved yet, each with its one-line reason. Remove a line when they land. */
const WAITING = {
  'button-group': 'new section (#897 part A, la-4): the labelled CI run draws its four pictures',
  'tile-grid': 'new section (#900, la-5): the labelled CI run draws its four pictures',
  'menu-bar': 'new section (#1167, mpd-1 to mpd-3): the labelled CI run draws its four pictures',
  'pack-picks': 'new section (LR-5, #1026, pt-38 and pt-39): the labelled CI run draws its four pictures',
  'magic-rules': 'loop 9a, RC-3 #981: a new section (84-G1); its pictures land from CI with the spec\'s layout run',
  'spell-lists': 'new section (RC-4 #982, 84-H1): its pictures are committed from the labelled CI run',
  memorise: 'loop 9b, MP-3 #991: a new section (84-C2, no book at hand); its pictures land from CI with the spec\'s layout run',
};

const sectionIds = [...readFileSync(GALLERY, 'utf8').matchAll(/<Section\s+id="([^"]+)"/g)].map((match) => match[1]);
const pictures = readdirSync(BASELINES).filter((name) => name.endsWith('.png'));

describe('the gallery\'s approved pictures', () => {
  it('finds the gallery\'s sections', () => {
    expect(sectionIds.length).toBeGreaterThan(0);
  });

  it('has the four pictures of every section not on the waiting list', () => {
    const missing = sectionIds
      .filter((id) => !(id in WAITING))
      .flatMap((id) => VIEWS.map((view) => `${view}-${id}.png`))
      .filter((name) => !pictures.includes(name));
    expect(missing).toEqual([]);
  });

  it('has no picture whose section is gone from the gallery', () => {
    const expected = new Set(sectionIds.flatMap((id) => VIEWS.map((view) => `${view}-${id}.png`)));
    expect(pictures.filter((name) => !expected.has(name))).toEqual([]);
  });

  it('keeps on the waiting list only sections that exist and still lack a picture', () => {
    const stale = Object.keys(WAITING).filter(
      (id) => !sectionIds.includes(id) || VIEWS.every((view) => pictures.includes(`${view}-${id}.png`)),
    );
    expect(stale).toEqual([]);
  });
});
