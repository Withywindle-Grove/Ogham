// Tests for the key of the pack creator's trial (spec pack-creator-test-book, Testing Decisions, test 12; #1931): each
// right pack against the checker and the skill's own tools, on the printed units stored with the key. Nothing here
// opens the PDF, so no package is needed: the Python tools run on the standard library.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KEY_DIR, UNITS_FILE, skillTool } from './pack-trial-key.mjs';
import { bookStamp } from './pack-trial-stamp.mjs';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const printed = readJson(UNITS_FILE);
const reasons = readJson(join(KEY_DIR, 'reasons.json'));

let folder;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'pack-trial-key-'));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** The book's text of some printed pages, as the PDF gives it. */
const pagesText = (from, to) => Object.entries(printed.pageText).filter(([page]) => Number(page) >= from && Number(page) <= to).map(([, text]) => text).join('\n');

/** Words only, so that a line end or a hyphen at one does not count. */
const letters = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

describe('the printed units stored with the key', () => {
  // Purpose: the stored units were read from the book as it is now, so no pack is measured against an older print.
  it('carry the stamp of the book', () => {
    expect(printed.stamp).toBe(bookStamp());
  });

  // Purpose: every page with a printed number is in the units, and the cover and the contents page are not.
  it('cover pages 1 to 16', () => {
    expect([...new Set(printed.units.map((unit) => unit.page))]).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });
});

describe('the figures of mire-rules', () => {
  const pack = readJson(join(KEY_DIR, 'mire-rules.json'));

  /** A printed table's rows, each a list of its cells. */
  const rowsOf = (table) => {
    const rows = new Map();
    for (const unit of printed.units.filter((one) => one.kind === 'cell' && one.table === table)) rows.set(unit.row, [...(rows.get(unit.row) ?? []), unit.text]);
    return [...rows.values()];
  };

  // Purpose: the chapter's tables satisfy the scorecard, so a wrong price on an item would pass it: here each item's
  // own price, slots and harm are the printed row's, and there is no item that the book does not list.
  it("gives each item its printed row's figures", () => {
    const price = (item) => Object.entries(item.value).map(([coin, count]) => `${count} ${coin}`).join(', ');
    const own = (category) => pack.items.filter((item) => item.category === category).map((item) => [item.name, price(item), String(item.slots), ...(item.weapon ? [item.weapon.damage] : [])]);
    expect(own('gear')).toEqual(rowsOf('Gear and prices'));
    expect(own('weapon')).toEqual(rowsOf('Weapons'));
  });

  // Purpose: each creature's own figures are those of its printed line, misprint 2 included.
  it("gives each creature its printed line's figures", () => {
    const lines = pagesText(5, 5).replace(/\s+/g, ' ').match(/AC \d.*? XP \d+/g);
    const own = pack.statBlocks.map(({ fields, hp }) => `AC ${fields.AC}, HD ${fields.HD}, HP ${hp}, ATT ${fields.ATT}, MV ${fields.MV}, ML ${fields.ML}, XP ${fields.XP}`);
    expect(own).toEqual(lines);
  });

  // Purpose: each light's reach and burning time are its printed row's.
  it("gives each light its printed row's figures", () => {
    expect(pack.lightTypes.map((light) => [light.name, light.radius, `${light.duration} ${light.unit}s`])).toEqual(rowsOf('What a flame gives'));
  });
});

describe.each([['mire-rules', 1, 5]])('the right pack %s', (id, from, to) => {
  const path = join(KEY_DIR, `${id}.json`);
  const pack = readJson(path);

  // Purpose: the checker finds no error and leaves nothing out, and each note it gives is on the list of reasons.
  it('passes the pack checker, each note with a reason', () => {
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(run.stdout).not.toMatch(/Errors|Left out|to fix/);
    const notes = run.stdout.split('\n').filter((line) => line.startsWith('  - ')).map((line) => line.slice(4));
    const listed = reasons[id]['pack:check'];
    expect(notes.filter((note) => !listed.some((entry) => note.startsWith(entry.note)))).toEqual([]);
    expect(listed.filter((entry) => !entry.reason || !notes.some((note) => note.startsWith(entry.note)))).toEqual([]);
  });

  // Purpose: the scorecard's gate: the pack carries every printed unit of its pages, but those left out with a reason,
  // and no text in it is unexplained.
  it('carries 100% of its pages on the scorecard, with no miss', () => {
    const map = join(folder, `${id}-map.json`);
    skillTool('map_units.py', UNITS_FILE, path, '--out', map);
    const said = skillTool('score.py', map, '--triage', join(KEY_DIR, `${id}.triage.json`), '--out', join(folder, `${id}-score.md`));
    expect(said).toMatch(/: (\d+)\/\1 units carried \(100\.0%\), big misses 0, small 0/);
    expect(readFileSync(join(folder, `${id}-score.md`), 'utf8')).toContain('Pack-side big misses: 0 (small: 0;');
  });

  // Purpose: the triage leaves out whole pages only of the book's other half, so 100% is a claim about all of this half.
  it("leaves out none of its own pages whole", () => {
    const { pages = [], paths = [], tables = [] } = readJson(join(KEY_DIR, `${id}.triage.json`));
    expect(pages.filter((entry) => entry.from <= to && entry.to >= from)).toEqual([]);
    expect([paths, tables]).toEqual([[], []]);
  });

  // Purpose: every rules text is in the book's own words, but those on the list of reasons.
  it("has the book's words in its rules texts", () => {
    const text = join(folder, `${id}.txt`);
    const list = join(folder, `${id}-text.json`);
    writeFileSync(text, pagesText(from, to));
    skillTool('text_fidelity.py', path, text, '--list', list);
    expect(readJson(list).map((miss) => miss.path)).toEqual(reasons[id].text_fidelity.map((entry) => entry.path));
  });

  // Purpose: neither of the skill's tools reads a description, so this test does: each one is the book's words.
  it("has the book's words in each description", () => {
    const book = letters(pagesText(from, to));
    const described = [...(pack.items ?? []), ...(pack.statBlocks ?? [])].filter((entry) => entry.description);
    expect(described.length).toBeGreaterThan(0);
    expect(described.filter((entry) => !book.includes(letters(entry.description))).map((entry) => entry.id)).toEqual([]);
  });

  // Purpose: every entry says on which printed page it is, and the page is one of this half.
  it('gives each entry its printed page', () => {
    const entries = ['items', 'lightTypes', 'tables', 'statBlocks'].flatMap((part) => pack[part] ?? []);
    const wrong = entries.filter((entry) => !(Number(/^p\. (\d+)$/.exec(entry.source ?? '')?.[1]) >= from && Number(entry.source.slice(3)) <= to));
    expect(wrong.map((entry) => entry.id)).toEqual([]);
  });
});
