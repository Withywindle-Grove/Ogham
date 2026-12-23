// PF2 of spec pack-format-for-the-scene (#1559; G-305 to G-307; srp-9): the pack checker's notes on the encounter
// mark on a place's rule and on a level's Knowledge, run on the invented test pack
// scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1). Its region and area hold the right
// fields; the loft and the reed bed hold the wrong ones. Every name is invented.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { levelNotes } from './pack-levels.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });

const PF2_NOTES = [
  'locations: "sl-loft": rule "sl-loft-draught": encounter should be true (leave it out for any other rule); it is not read as the encounter rule.',
  'locations: "sl-loft": 2 rules are marked encounter ("sl-loft-creak", "sl-loft-owl"); a level has one encounter rule, and each shows as in force.',
  "locations: \"sl-loft\": a rule is marked encounter but the place has no encounterCheck; its words have nothing to count, and the wider levels' encounter rules show as superseded.",
  'locations: "sl-reedbed": this area has no gm.sections, while other places have some; its Knowledge (the book\'s words for it) may be missing.',
];

describe('the checker on the test pack', () => {
  // Purpose: pack:check prints each PF2 note for the wrong fields of the loft and the reed bed, none for the region and
  // the area written right, and the exit code stays 0.
  it('prints the four PF2 notes, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    for (const note of PF2_NOTES) expect(result.stdout).toContain(`  - ${note}`);
  });

  // Purpose: the PF2 notes are exactly these four: the region and the area, each with one encounter rule, a check and
  // Knowledge, get none.
  it('gives exactly the four notes, none for the region or the area', () => {
    expect(levelNotes(pack())).toEqual(PF2_NOTES);
  });
});

describe('the Knowledge note', () => {
  // Purpose: a region or area with no gm.sections is noted only when the pack has gm.sections elsewhere: a pack with
  // none anywhere has written no Knowledge at all, and gets no note.
  it('is given only when another place has gm.sections', () => {
    const file = pack();
    for (const place of file.locations) if (place.gm) delete place.gm.sections;
    expect(levelNotes(file).filter((n) => n.includes('gm.sections'))).toEqual([]);
  });

  // Purpose: a place's type is read by the file's version (07, Versions): in versions 1 to 3 a `site` is the Area and
  // is noted, and an `area` is a Location (a room of the adventure) and is never noted; nor is a `room`.
  it.each([1, 2, 3])('in a version %i file notes the site, never a room', (formatVersion) => {
    const written = { id: 'sl-cellar', type: 'site', gm: { sections: [{ text: 'Cold.' }] } };
    const file = { formatVersion, locations: [written, { id: 'sl-yard', type: 'site' }, { id: 'sl-nook', type: 'area' }, { id: 'sl-attic', type: 'room' }] };
    expect(levelNotes(file)).toEqual([expect.stringContaining('"sl-yard": this area has no gm.sections')]);
  });

  // Purpose: in a version 4 file `area` is the Area and is noted, and a `location` or a `room` is never noted.
  it('in a version 4 file notes the area, never a location', () => {
    const written = { id: 'sl-cellar', type: 'area', gm: { sections: [{ text: 'Cold.' }] } };
    const file = { formatVersion: 4, locations: [written, { id: 'sl-yard', type: 'area' }, { id: 'sl-nook', type: 'location' }, { id: 'sl-attic', type: 'room' }] };
    expect(levelNotes(file)).toEqual([expect.stringContaining('"sl-yard": this area has no gm.sections')]);
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: no existing fixture gets a PF2 note, so old packs still pass as before.
  it('give no PF2 note', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(levelNotes(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
  });
});
