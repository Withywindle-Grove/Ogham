// PF10 of spec pack-format-for-the-scene (#1653): the pack checker's notes on a hazard's `row`, run on the invented test
// pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1). Its arrival holds a hazard with
// its row right; its loft holds one with none, one right, and each wrong case. Every name is invented.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hazardRowNotes } from './pack-pf10-hazard-row.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });

const noRow = (hazard, row) =>
  `locations: "sl-loft": ${hazard}: row ${row} isn't a row of this place's book text (the id of a gm.text block the GM can show); the hazard is tied to no row.`;
const WRONG = [
  noRow('hazard 4 ("Loose plank")', '"sl-no-such-row"'),
  noRow('hazard 5 ("Straw pit")', '"sl-straw"'), // a row of the arrival, not of the loft
  noRow('hazard 6 ("Eaves drop")', '"sl-loft-danger"'), // a danger box's id, never a row
  noRow('hazard 7 ("Odd snare")', '3'),
  'locations: "sl-loft": hazard 2 ("Cracked beam") and hazard 3 ("Wasp nest") share row "sl-beam"; each hazard has a row of its own, or showing one shows the other.',
];

describe('the checker on the test pack (PF10)', () => {
  // Purpose: pack:check prints a note for each hazard whose row is no row of its own place, and one for the two hazards
  // that share a row; none for a hazard with its row right or with no row; and the exit code stays 0.
  it('notes each wrong row and the shared one, and only those, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    for (const note of WRONG) expect(result.stdout).toContain(note);
    expect(hazardRowNotes(pack())).toEqual(WRONG);
  });

  // Purpose: the notes come from what the pack writes: with each wrong row left out, there is none.
  it('names nothing once each is written right', () => {
    const fixed = pack();
    for (const hazard of fixed.locations.find((l) => l.id === 'sl-loft').hazards.slice(2)) delete hazard.row;
    expect(hazardRowNotes(fixed)).toEqual([]);
  });

  // Purpose: a row is compared as written, because the import keeps it as written: one with a space round it is no row.
  it('does not trim a row', () => {
    const file = { locations: [{ id: 'sl-yard', gm: { text: { blocks: [{ id: 'sl-well', p: 'A dry well.' }] } }, hazards: [{ name: 'Well', row: 'sl-well ' }] }] };
    expect(hazardRowNotes(file)).toHaveLength(1);
    file.locations[0].hazards[0].row = 'sl-well';
    expect(hazardRowNotes(file)).toEqual([]);
  });

  // Purpose: nothing a pack writes makes the notes fail.
  it('is forgiving of what it cannot read', () => {
    for (const file of [null, {}, { locations: 'x' }, { locations: [null, {}, { hazards: 'x' }, { hazards: [null, 7, {}, { row: null }] }] }]) expect(hazardRowNotes(file)).toEqual([]);
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: old packs pass as before: no other fixture gets a PF10 note.
  it('give no new note', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(hazardRowNotes(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
  });
});
