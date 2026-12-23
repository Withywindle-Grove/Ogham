// The pack checker on the pictures of the new Scene (#2046; scripts/pack-level-pictures.mjs; 07 Adventure packs §2): a
// picture in a place's text, and a level's two pictures. The invented test pack uses each field once, written right; the
// wrong ones are made here. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bookMarkNotes } from './pack-book-marks.mjs';
import { pictureFindings } from './pack-level-pictures.mjs';
import { ruleTextErrors } from './pack-rule-text.mjs';
import { readRuleText, ruleTextWords } from '../src/modules/library/ruleText.ts';

const FIXTURES = join(import.meta.dirname, 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const testPack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const cellarOf = (file) => file.locations.find((l) => l.id === 'sl-cellar');
const WHOLE = [0, 0, 100, 100];

/** The findings on the test pack once `change` has changed its cellar, each as "level: text". */
function found(change) {
  const file = testPack();
  change(cellarOf(file), file);
  return pictureFindings(file).map((f) => `${f.level}: ${f.text}`);
}
const withText = (...blocks) => found((cellar) => (cellar.gm = { text: { blocks } }));
const withVtt = (vtt) => found((cellar) => (cellar.vtt = { file: 'maps/cellar.uvtt', ...cellar.vtt, ...vtt }));

const TEXT = 'locations: "sl-cellar": gm.text block 1';
const VTT = 'locations: "sl-cellar" vtt';

describe('the test pack', () => {
  // Purpose: a picture in a place's text and a level's two pictures, written right, get no finding, and the command passes.
  it('gets no finding, and passes', () => {
    expect(pictureFindings(testPack())).toEqual([]);
    const run = spawnSync('node', ['scripts/check-pack.mjs', FIXTURE], { encoding: 'utf8', cwd: join(import.meta.dirname, '..') });
    expect(run.status).toBe(0);
    expect(run.stdout).not.toMatch(/gmPicture|playersPicture|picture names/);
  });

  // Purpose: the format is optional: no other pack fixture gets a finding. None of them has a level with a map file; what
  // such a level of today gets is "warns of each level…" and "fails the command on an error…", below.
  it('is the only fixture that says anything of pictures', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && !f.startsWith('pack-format-for-the-scene'));
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(pictureFindings(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
  });
});

describe('a picture in a place’s text', () => {
  // Purpose: a picture that the pack doesn't hold is an error; one it holds but can't keep is a note that says why.
  it('refuses an image the pack doesn’t hold, and notes one it can’t keep', () => {
    expect(withText({ picture: 'sl-nowhere' })).toEqual([`error: ${TEXT}: picture names "sl-nowhere", which isn't one of this pack's images.`]);
    expect(withText({ picture: 'sl-map-cellar' })).toEqual([`note: ${TEXT}: picture names "sl-map-cellar", which is of type "map", not art or crop; no picture is kept.`]);
    expect(withText({ picture: 'sl-art-secret' })).toEqual([`note: ${TEXT}: picture names "sl-art-secret", which isn't revealable (visibility "gm"), so the players may never see it; no picture is kept.`]);
  });

  // Purpose: a mark on a picture block means nothing, and one note says so.
  it('notes a mark on a picture', () => {
    const marked = { id: 'sl-pic', picture: 'sl-crop-bolt' };
    expect(withText(marked)).toEqual([`note: ${TEXT}: a picture carries no mark (id); its row is its image's id.`]);
    const file = testPack();
    cellarOf(file).gm.text.blocks = [marked];
    expect(bookMarkNotes(file).filter((note) => note.includes('sl-cellar'))).toEqual([]);
  });

  // Purpose: a picture stands on its own in the text: inside a box, or with no id, it is refused as any bad block is; in
  // a text that isn't a place's book text it shows nothing, and a note says so.
  it('refuses a picture in a box or with no id, and notes one in another text', () => {
    const file = testPack();
    cellarOf(file).gm = { text: { blocks: [{ box: [{ p: 'A hatch.' }, { picture: 'sl-crop-bolt' }] }, { picture: ' ' }] }, sections: [{ heading: 'Lore', text: { blocks: [{ picture: 'sl-crop-bolt' }] } }] };
    const errors = ruleTextErrors(file).filter((e) => e.includes('picture'));
    expect(errors).toEqual([expect.stringContaining('block 1 (box), block 2 (picture) is inside a box'), expect.stringContaining('block 2 (picture) names no image')]);
    expect(bookMarkNotes(file).filter((note) => note.includes('a picture is read in'))).toHaveLength(1);
  });

  // Purpose: the readers of a place's text print the same words with a picture block and without it, and name nothing
  // as left out.
  it('changes no word of the text', () => {
    const { blocks } = cellarOf(testPack()).gm.text;
    const read = readRuleText({ blocks });
    const without = readRuleText({ blocks: blocks.filter((b) => !('picture' in b)) });
    expect(blocks.filter((b) => 'picture' in b)).toHaveLength(2);
    expect(ruleTextWords(read.value)).toBe(ruleTextWords(without.value));
    expect(read.leftOut).toEqual([]);
  });

  // Purpose: words with a picture beside them in one block are read as before, and a note says that the picture isn't.
  it('keeps the words of a block that also names a picture', () => {
    const block = { p: 'The bolt lifts.', picture: 'sl-crop-bolt' };
    const read = readRuleText({ blocks: [block] });
    expect(ruleTextWords(read.value)).toBe('The bolt lifts.');
    expect(read.leftOut).toEqual([]);
    expect(withText(block)).toEqual([`note: ${TEXT}: a picture beside words in one block is not read; give it a block of its own.`]);
  });
});

describe('a level’s two pictures', () => {
  // Purpose: an image that isn't one of the pack's maps is an error on either side: no such image, art, and a map that
  // the import leaves out because it has no alt.
  it('refuses an image that is no map of the pack', () => {
    const noMap = (side, id) => `error: ${VTT}: ${side} names "${id}", which isn't one of this pack's maps (an image of type map, with a file and an alt).`;
    expect(withVtt({ gmPicture: { image: 'sl-nowhere', grid: WHOLE } })).toEqual([noMap('gmPicture', 'sl-nowhere')]);
    expect(withVtt({ playersPicture: { image: 'sl-art-lantern', grid: WHOLE } })).toEqual([noMap('playersPicture', 'sl-art-lantern')]);
    expect(found((_, file) => delete file.images.find((i) => i.id === 'sl-map-cellar').alt)).toEqual([noMap('gmPicture', 'sl-map-cellar')]);
  });

  // Purpose: a rectangle outside the picture, or with no size, is an error that shows it as written.
  it.each([[[0, 0, 101, 100]], [[-2, 0, 100, 100]], [[40, 0, 40, 100]], [[0, 80, 100, 20]]])('refuses the rectangle %j', (grid) => {
    expect(withVtt({ gmPicture: { image: 'sl-map-cellar', grid } })).toEqual([expect.stringContaining(`error: ${VTT}: gmPicture: grid ${JSON.stringify(grid)} should be [left, top, right, bottom]`)]);
  });

  // Purpose (hard rule 5): the players' picture may not be the GM's, wherever the pack says that it is: named for both
  // sides of one level, named for the GM on another level (one page may hold two floors), the same file under another
  // id, an image kept for the GM, or a crop. Each is an error.
  it('refuses a players’ picture that is the GM’s', () => {
    const refused = (why) => [expect.stringContaining(`error: ${VTT}: playersPicture names ${why}`)];
    expect(withVtt({ playersPicture: { image: 'sl-map-cellar', grid: WHOLE } })).toEqual(refused(`"sl-map-cellar", which is the GM's picture (gmPicture) of a level;`));
    const upstairs = { id: 'sl-upstairs', name: 'Upstairs', type: 'floor', vtt: { gmPicture: { image: 'sl-map-cellar-blank', grid: WHOLE } } };
    expect(found((_, file) => file.locations.push(upstairs))).toEqual(refused(`"sl-map-cellar-blank", which is the GM's picture (gmPicture) of a level;`));
    const blank = (change) => found((_, file) => Object.assign(file.images.find((i) => i.id === 'sl-map-cellar-blank'), change));
    expect(blank({ file: './Maps\\Cellar-Labelled.webp' })).toEqual(refused(`"sl-map-cellar-blank", whose file (./Maps\\Cellar-Labelled.webp) is the file of a level's gmPicture;`));
    expect(blank({ visibility: 'gm' })).toEqual(refused(`"sl-map-cellar-blank", which isn't revealable (visibility "gm")`));
    expect(blank({ visibility: undefined })).toEqual(refused(`"sl-map-cellar-blank", which isn't revealable (visibility "(none)")`));
    expect(blank({ type: 'crop' })).toEqual([expect.stringContaining("isn't one of this pack's maps"), ...refused(`"sl-map-cellar-blank", which is a crop, always the GM's;`)]);
  });

  // Purpose (the ticket's condition 3): on a level with a map file and no players' picture the players get that file's
  // picture, so the reviewer is told to look at it: also beside a GM's picture or `draw: true`, which no screen reads
  // before #2044. A players' picture written wrong gets its own error alone.
  it('warns of each level with a map file and no players’ picture', () => {
    const today = `warning: ${VTT}: no playersPicture. The players get the picture in the map file. Look at that picture: it may show no room name, no number and no secret.`;
    const later = `warning: ${VTT}: no playersPicture. The app will draw their map here (07 §2), but until #2044 it still sends them the picture in the map file. Look at that picture: it may show no room name, no number and no secret.`;
    expect(withVtt({ gmPicture: undefined, playersPicture: undefined })).toEqual([today]);
    expect(withVtt({ playersPicture: undefined })).toEqual([later]);
    expect(withVtt({ gmPicture: undefined, playersPicture: undefined, draw: true })).toEqual([later]);
    expect(withVtt({ gmPicture: undefined })).toEqual([]);
    expect(withVtt({ playersPicture: 'sl-map-cellar-blank' })).toEqual([expect.stringContaining(`error: ${VTT}: playersPicture should be {`)]);
  });

  // Purpose (hard rule 5): a labelled picture that names a place would be offered there as its map, with an eye.
  it('warns of a GM’s picture that names a place', () => {
    const named = found((_, file) => (file.images.find((i) => i.id === 'sl-map-cellar').locationIds = ['sl-cellar']));
    expect(named).toEqual([expect.stringContaining(`warning: ${VTT}: gmPicture names "sl-map-cellar", which also names places (locationIds)`)]);
  });

  // Purpose: with `draw: true` the app draws the level, so a players' picture beside it is never shown; a note says so.
  it('notes a players’ picture beside draw: true', () => {
    expect(withVtt({ draw: true })).toEqual([expect.stringContaining(`note: ${VTT}: "draw": true beside a playersPicture`)]);
  });

  // Purpose: the command fails on an error and passes on the warning alone, so a pack of today still passes.
  it('fails the command on an error, never on the warning', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pictures-'));
    const status = (vtt) => {
      const file = testPack();
      cellarOf(file).vtt = { file: 'maps/cellar.uvtt', columns: 12, rows: 8, ...vtt };
      const path = join(dir, 'cellar.pack.json');
      writeFileSync(path, JSON.stringify(file));
      const run = spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8', cwd: join(import.meta.dirname, '..') });
      return [run.status, run.stdout.includes('Warning: locations: "sl-cellar" vtt: no playersPicture')];
    };
    try {
      expect(status({})).toEqual([0, true]);
      expect(status({ gmPicture: { image: 'sl-nowhere', grid: WHOLE } })).toEqual([1, true]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
