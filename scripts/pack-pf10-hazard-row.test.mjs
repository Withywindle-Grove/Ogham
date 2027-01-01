// PF10 of spec pack-format-for-the-scene (#1653, errors since #1565): the pack checker's errors on a hazard's `row`, and
// its note on a hazard with none (#2364), run on the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1). Its arrival
// holds a hazard with its row right; its loft holds one with none and one right. The wrong cases are added here, not in
// the test pack: they are errors, and the other rows' tests run that pack to exit code 0. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hazardRowFindings } from './pack-pf10-hazard-row.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });

/** The test pack with these hazards added to its loft, after its own two. */
const packWith = (...hazards) => {
  const file = pack();
  file.locations.find((l) => l.id === 'sl-loft').hazards.push(...hazards);
  return file;
};
/** Runs the checker on a pack written to a folder of its own. */
const runOn = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pf10-'));
  try {
    const path = join(dir, 'slate-hut.pack.json');
    writeFileSync(path, JSON.stringify(file));
    return run(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const noRow = (hazard, row) =>
  `locations: "sl-loft": ${hazard}: row ${row} isn't a row of this place's book text (the id of a gm.text block the GM can show); the hazard is tied to no row.`;
const NO_ROW = [
  [{ name: 'Loose plank', trigger: 'Stepped on', effect: 'It tips', row: 'sl-no-such-row' }, noRow('hazard 3 ("Loose plank")', '"sl-no-such-row"')],
  // a row of the arrival, not of the loft
  [{ name: 'Straw pit', trigger: 'Stepped on', effect: 'A fall', row: 'sl-straw' }, noRow('hazard 3 ("Straw pit")', '"sl-straw"')],
  // a danger box's id, never a row
  [{ name: 'Eaves drop', trigger: 'Leaned on', effect: 'Slates slide', row: 'sl-loft-danger' }, noRow('hazard 3 ("Eaves drop")', '"sl-loft-danger"')],
  [{ name: 'Odd snare', trigger: 'Pulled', effect: 'It tightens', row: 3 }, noRow('hazard 3 ("Odd snare")', '3')],
];
const SHARES = { name: 'Wasp nest', trigger: 'Shaken', effect: 'Stings', row: 'sl-beam' };
const SHARED =
  'locations: "sl-loft": hazard 2 ("Cracked beam") and hazard 3 ("Wasp nest") share row "sl-beam"; each hazard has a row of its own, or showing one shows the other.';

/** The note on the test pack's own hazard with no row, the loft's first. */
const NOTE = { level: 'note', text: `locations: "sl-loft": hazard 1 ("${pack().locations.find((l) => l.id === 'sl-loft').hazards[0].name}") has no row, so no line of the text is tied to it: right for one that is no trap; a trap takes the row that describes it.` };

describe('the checker on the test pack (PF10)', () => {
  // Purpose (#2364): a hazard with its row right is told nothing of. One with no row is a note, never an error: it is right
  // for a hazard that is no trap (#2437), and the test pack as written still passes.
  it('says nothing of a right row, and notes a hazard with none, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    expect(result.stdout.match(/^.*hazard \d+ \(.*$/gm)).toEqual([expect.stringContaining(NOTE.text)]);
    expect(result.stdout).not.toContain(`Error: ${NOTE.text}`);
    expect(hazardRowFindings(pack())).toEqual([NOTE]);
  });

  // Purpose (#2364): one with no name is noted by its number, `null` is no row, and one that the app reads as no hazard
  // (no name, trigger or effect) is not noted.
  it('notes each hazard the app reads that has no row', () => {
    const file = { locations: [{ id: 'sl-yard', hazards: [{ trigger: 'Stepped on' }, { name: 'Loose slate', row: null }, { appearance: 'A dark patch.' }, { name: ' ' }] }] };
    const noted = (hazard) => ({ level: 'note', text: `locations: "sl-yard": ${hazard} has no row, so no line of the text is tied to it: right for one that is no trap; a trap takes the row that describes it.` });
    expect(hazardRowFindings(file)).toEqual([noted('hazard 1'), noted('hazard 2 ("Loose slate")')]);
  });

  // Purpose: a row that is no row of its own place (none at all, another place's, a danger box's, not words) is an
  // error, and only that hazard's.
  it('gives an error for each row that is no row of its place', () => {
    for (const [hazard, text] of NO_ROW) expect(hazardRowFindings(packWith(hazard)), hazard.name).toEqual([{ level: 'error', text }, NOTE]);
  });

  // Purpose: pack:check prints a row that is no row of its place as an error, and that alone makes the exit code 1.
  it('prints a row that is no row of its place as an error, with exit code 1', () => {
    const [hazard, text] = NO_ROW[0];
    const result = runOn(packWith(hazard));
    expect(result.stdout).toContain(`Error: ${text}`);
    expect(result.status).toBe(1);
  });

  // Purpose: pack:check prints two hazards of one place on one row as an error, once, and that alone makes the exit
  // code 1: with two traps on one row, showing one gives the other away.
  it('prints a row two hazards share as an error, with exit code 1', () => {
    expect(hazardRowFindings(packWith(SHARES))).toEqual([{ level: 'error', text: SHARED }, NOTE]);
    const result = runOn(packWith(SHARES));
    expect(result.stdout).toContain(`Error: ${SHARED}`);
    expect(result.status).toBe(1);
  });

  // Purpose: a row is compared as written, because the import keeps it as written: one with a space round it is no row.
  it('does not trim a row', () => {
    const file = { locations: [{ id: 'sl-yard', gm: { text: { blocks: [{ id: 'sl-well', p: 'A dry well.' }] } }, hazards: [{ name: 'Well', row: 'sl-well ' }] }] };
    expect(hazardRowFindings(file)).toHaveLength(1);
    file.locations[0].hazards[0].row = 'sl-well';
    expect(hazardRowFindings(file)).toEqual([]);
  });

  // Purpose: nothing a pack writes makes the check fail.
  it('is forgiving of what it cannot read', () => {
    for (const file of [null, {}, { locations: 'x' }, { locations: [null, {}, { hazards: 'x' }, { hazards: [null, 7, {}, { row: null }] }] }]) expect(hazardRowFindings(file)).toEqual([]);
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: old packs pass as before: no other fixture gets a PF10 error.
  it('give no new error', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(hazardRowFindings(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))).filter((f) => f.level === 'error'), name).toEqual([]);
  });
});
