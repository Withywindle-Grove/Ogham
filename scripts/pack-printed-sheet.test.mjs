// PRS2 of spec print-sheets (#1976): the pack checker's notes on a setting's printed character sheet, run on the invented
// pack scripts/fixtures/printed-sheet.fixture.json, each note from one change to it, as a plain file and as a bundle.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeZip } from '../src/testing/makeZip.ts';
import { printedSheetNotes } from './pack-printed-sheet.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'printed-sheet.fixture.json');
const run = (path) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), path], { cwd: CHECKOUT, encoding: 'utf8' });

/** The notes after one change to the invented pack; `change` hears the file, its layout's `printed` and the boxes. */
function notesAfter(change, options) {
  const file = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  change(file, file.fieldTemplates[0].printed, file.fieldTemplates[0].printed.boxes);
  return printedSheetNotes(file, options);
}
const AT = 'fieldTemplates: "lm-sheet": printed:';

describe('the checker on a printed sheet', () => {
  // Purpose: a sheet written right gets no note, from the module and from pack:check itself, and exit code 0.
  it('says nothing of a sheet written right', () => {
    expect(notesAfter(() => {})).toEqual([]);
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    expect(result.stdout).not.toMatch(/Format notes|Good to know|Left out/);
  });

  // Purpose: a box past the paper's edge is named with the paper's size; one that ends on the edge is not, and Letter,
  // which is wider and shorter than A4, is measured by its own size.
  it('names a box that runs off its page', () => {
    const off = 'runs off the page';
    expect(notesAfter((_f, _p, boxes) => (boxes[0].box = [3484, 1010, 2470, 160]))).toEqual([`${AT} the box for "name" at [3484, 1010, 2470, 160] on page 1 ${off} (a4: 5953 by 8419 tenths of a point).`]);
    expect(notesAfter((_f, _p, boxes) => (boxes[0].box = [3483, 1010, 2470, 160]))).toEqual([]);
    expect(notesAfter((_f, _p, boxes) => (boxes[0].box = [-1, 1010, 2470, 160]))).toHaveLength(1);
    expect(notesAfter((_f, printed) => ((printed.pages[0].paper = 'letter'), (printed.boxes[0].box = [3650, 1010, 2470, 160])))).toEqual([]);
    expect(notesAfter((_f, printed) => ((printed.pages[0].paper = 'letter'), (printed.boxes[0].box = [600, 7800, 2470, 160])))[0]).toContain(`${off} (letter: 6120 by 7920 tenths of a point).`);
  });

  // Purpose: two boxes that lie on each other are named; two that only touch, two on different pages, and two that count
  // under different choices are not.
  it('names two boxes that lie on each other', () => {
    expect(notesAfter((_f, _p, boxes) => (boxes[1].box = [1480, 1100, 2470, 160]))).toEqual([`${AT} the box for "name" at [1480, 1010, 2470, 160] on page 1 lies on the box for "class" at [1480, 1100, 2470, 160] on page 1.`]);
    expect(notesAfter((_f, _p, boxes) => (boxes[1].box = [1480, 1170, 2470, 160]))).toEqual([]);
    expect(notesAfter((_f, _p, boxes) => Object.assign(boxes[1], { page: 2, box: [600, 5100, 2470, 160] }))).toEqual([]);
    const onChoices = (a, b) => (_f, _p, boxes) => {
      Object.assign(boxes[0], { option: a });
      Object.assign(boxes[1], { box: boxes[0].box, option: b });
    };
    expect(notesAfter(onChoices('lm-moons=on', 'lm-moons=off'))).toEqual([]);
    expect(notesAfter(onChoices('lm-moons=on', 'lm-moons=on'))).toHaveLength(1);
    expect(notesAfter(onChoices('lm-moons=on', undefined))).toHaveLength(1);
  });

  // Purpose: a mark that nothing switches is on every character's sheet, so it is named; one under a choice or a way of
  // counting load is not. Two marks in one place are fine when they never count together.
  it('names a mark that nothing switches', () => {
    const tick = (...marks) => (_f, _p, boxes) => boxes.push(...marks.map((over) => ({ page: 2, box: [600, 6000, 80, 80], mark: '×', ...over })));
    expect(notesAfter(tick({}))).toEqual([`${AT} the box for the mark "×" at [600, 6000, 80, 80] on page 2 has no option and no loadBy, so it prints on every character's sheet.`]);
    expect(notesAfter(tick({ option: 'lm-moons=on' }))).toEqual([]);
    expect(notesAfter(tick({ loadBy: 'coin' }, { loadBy: ['slot', 'armour'] }))).toEqual([]);
    expect(notesAfter(tick({ loadBy: 'coin' }, { loadBy: ['slot', 'coin'] }))[0]).toContain('lies on the box for the mark "×"');
  });

  // Purpose: a box that is lower than the smallest letters, or too narrow for its mark, is named; one that just holds it
  // is not.
  it('names a box too small for its mark', () => {
    const small = (box, mark) => notesAfter((_f, _p, boxes) => boxes.push({ page: 2, box, mark, loadBy: 'coin' }));
    expect(small([600, 6000, 60, 80], '×')).toEqual([]);
    expect(small([600, 6000, 60, 79], '×')).toEqual([`${AT} the box for the mark "×" at [600, 6000, 60, 79] on page 2 is too small for its mark, which stands out of it: 8 points high, and 6 wide for each letter.`]);
    expect(small([600, 6000, 119, 80], '××')).toHaveLength(1);
  });

  // Purpose: a show that names nothing is named, with what it lacks: a word the app doesn't have, a key the pack's rules
  // don't name (a score, a coin, a skill), an armour class that is no number; in a box with several things too.
  it('names a show that names nothing', () => {
    const say = (show) => notesAfter((_f, _p, boxes) => (boxes[0].show = show)).map((note) => note.replace(/^.* shows /, 'shows '));
    expect(say('purse')).toEqual(['shows "purse", which isn\'t one of the app\'s words (07, printed) or a field of this layout; it prints nothing.']);
    for (const [show, key] of [['scores.WIT', 'WIT'], ['abilityModifiers.WIT.melee', 'WIT'], ['coin.shells', 'shells'], ['skills.whistle', 'whistle']]) {
      expect(say(show)).toEqual([`shows "${show}", but nothing in this pack has the key "${key}"; it prints nothing.`]);
    }
    expect(say('attackAgainst.low')).toEqual(['shows "attackAgainst.low", which needs an armour class after the dot; it prints nothing.']);
    expect(say('attackAgainst.-2')).toEqual([]);
    expect(notesAfter((_f, _p, boxes) => (boxes[12].show[1].show = 'spellsToday'))[0]).toContain('shows "spellsToday"');
  });

  // Purpose: a pack that names no saves of its own (an add-on, whose setting has them) is not told that a save is missing.
  it('does not guess at keys the pack names none of', () => {
    expect(notesAfter((_f, _p, boxes) => (boxes[0].show = 'saves.mire'))).toEqual([]);
    const withClass = (key) => (file, _p, boxes) => {
      file.classes = [{ id: 'lantern-warden', name: 'Lantern Warden', progression: [{ level: 1, saves: { mire: 12 } }], skills: { names: { EAR: 'Keen ear' } } }];
      boxes[0].show = key;
    };
    expect(notesAfter(withClass('saves.mire'))).toEqual([]);
    expect(notesAfter(withClass('skills.EAR'))).toEqual([]);
    expect(notesAfter(withClass('saves.fire'))).toHaveLength(1);
  });

  // Purpose: a pack that needs another names only some of the keys its sheet may show, so none is called missing; a word
  // the app doesn't have is still named.
  it('does not call a key missing in a pack that needs another', () => {
    const overlay = (show) => (file, _p, boxes) => {
      file.meta.requires = [{ packId: 'low-marsh-rules' }];
      boxes[0].show = show;
    };
    for (const show of ['scores.WIT', 'coin.shells', 'skills.whistle']) expect(notesAfter(overlay(show)), show).toEqual([]);
    expect(notesAfter(overlay('purse'))).toHaveLength(1);
  });

  // Purpose: a page nothing is written on is named.
  it('names a page with no boxes', () => {
    expect(notesAfter((_f, printed) => (printed.boxes = printed.boxes.filter((box) => box.page === 1)))).toEqual([`${AT} page 2 ("lm-sheet-back") has no boxes, so it prints empty.`]);
  });

  // Purpose: a list with no title is named once, at the first box that shows it, whose title the others share.
  it('names a list with no title, at its first box', () => {
    expect(notesAfter((_f, _p, boxes) => delete boxes[6].title)).toEqual([`${AT} the box for "traits" at [600, 4640, 2350, 2390] on page 1 has no title, the heading on the extra page when its list runs on.`]);
    expect(notesAfter((_f, _p, boxes) => delete boxes[12].title)[0]).toContain('the box for "spells", "spellsReady", "notes"');
  });

  // Purpose: a second sheet that no option tells apart from the one before it is never used, and is named; with a choice
  // of its own on the first, both can be used.
  it('names a second sheet that is never used', () => {
    const second = (first, option) => (file) => {
      const copy = { ...structuredClone(file.fieldTemplates[0]), id: 'lm-sheet-two', ...(option ? { option } : {}) };
      if (first) file.fieldTemplates[0].option = first;
      file.fieldTemplates.push(copy);
    };
    const never = 'fieldTemplates: "lm-sheet-two": printed: no option tells it apart from the sheet of "lm-sheet", which comes first, so it is never used.';
    expect(notesAfter(second())).toEqual([never]);
    expect(notesAfter(second(null, 'lm-moons=on'))).toEqual([never]);
    expect(notesAfter(second('lm-moons=on', 'lm-moons=on'))).toEqual([never]);
    expect(notesAfter(second('lm-moons=on'))).toEqual([]);
  });

  // Purpose: a box under a choice the pack doesn't have never prints, so it is named; an add-on's may be its setting's.
  it('names a choice the pack does not have', () => {
    const wrong = (file, _p, boxes) => (boxes[3].option = 'lm-moons=full');
    const notes = notesAfter(wrong);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('printed: "lm-sheet, moon"');
    expect(notesAfter((file, printed, boxes) => (wrong(file, printed, boxes), (file.meta.requires = [{ packId: 'low-marsh-rules' }])))).toEqual([]);
  });

  // Purpose: a map or a person that names a sheet's page is told that nothing shows it there.
  it('names a map or a person that points at a page', () => {
    const map = { id: 'lm-map', file: 'maps/weir.png', type: 'map', title: 'The weir', alt: 'A weir.', playerVersionId: 'lm-sheet-front', locationIds: [] };
    expect(notesAfter((file) => file.images.push(map))).toEqual(['images: "lm-map": playerVersionId names "lm-sheet-front", a printed sheet\'s page; nothing shows it there.']);
    const dir = mkdtempSync(join(tmpdir(), 'prs2-'));
    try {
      const file = JSON.parse(readFileSync(FIXTURE, 'utf8'));
      file.npcs = [{ id: 'lm-osk', name: 'Osk', imageId: 'lm-sheet-front' }];
      const path = join(dir, 'low-marsh.pack.json');
      writeFileSync(path, JSON.stringify(file));
      expect(run(path).stdout).toContain('npcs: "lm-osk": imageId names "lm-sheet-front", which is of type "sheet", not art; no picture is kept.');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Purpose: in a bundle, a page whose picture is not there is named, and so is one too large for the app to take; the
  // exit code stays 0, as the pack still imports.
  it('names a page whose picture the bundle lacks, or the app cannot take', async () => {
    const lacks = 'images: "lm-sheet-back": the bundle has no picture at sheet/back.png, so the printed sheet has no such page.';
    const dir = mkdtempSync(join(tmpdir(), 'prs2-'));
    try {
      const path = join(dir, 'low-marsh.zip');
      writeFileSync(path, await makeZip({ 'low-marsh.pack.json': readFileSync(FIXTURE, 'utf8'), 'sheet/front.png': 'front' }));
      const result = run(path);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain(lacks);
      expect(result.stdout).not.toContain('"lm-sheet-front"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const MB = 1024 * 1024;
    const sized = (size) => () => Object.assign(() => {}, { size });
    expect(notesAfter(() => {}, { picture: sized(25 * MB) })).toEqual([]);
    expect(notesAfter(() => {}, { picture: sized(25 * MB + 1) })[0]).toBe('images: "lm-sheet-front": the picture at sheet/front.png is over 25 MB, which the app can\'t take, so the printed sheet has no such page.');
  });

  // Purpose: what the importer leaves out, pack:check prints among the importer's own notes, with exit code 0.
  it("prints the importer's word on a sheet it leaves out", () => {
    const dir = mkdtempSync(join(tmpdir(), 'prs2-'));
    try {
      const file = JSON.parse(readFileSync(FIXTURE, 'utf8'));
      file.images[1].type = 'art';
      const path = join(dir, 'low-marsh.pack.json');
      writeFileSync(path, JSON.stringify(file));
      const result = run(path);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('fieldTemplates: "lm-sheet": printed page 2 names "lm-sheet-back", which is of type "art", not sheet; the printed sheet is left out.');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Purpose: no pack from before printed sheets gets a new note, and odd input gives none and no error.
  it('says nothing of the packs that have no printed sheet', () => {
    const others = readdirSync(FIXTURES).filter((name) => name.endsWith('.fixture.json') && name !== 'printed-sheet.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(printedSheetNotes(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
    for (const odd of [null, [], 'pack', { fieldTemplates: 'none', images: {} }]) expect(printedSheetNotes(odd)).toEqual([]);
  });
});
