// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5, seam 1; page 67, frames 67-9 and 67-12 E,
// approved 2026-12-05): the rules without a screen. Invented pack, places and maps only. In plain words:
//   * the count is of the maps the pack names whose picture is not kept once the import ends: four maps and none kept
//     is 4; one is 1; no map is 0; two handouts and a crop beside one map is 1; an Update with three of four kept is 1;
//     a .zip never shows the row;
//   * the words: "1 picture did not come with this file." and "4 pictures did not come with this file."; and those for
//     pages of the printed sheet that a .zip lacks (101-11);
//   * "Import the .zip…" reads the picked file as a bundle of the same pack (told by its meta id), refuses another
//     pack's in the app's words, says a pack file is not a .zip and names the pack's .zip (fxl-11), and gives the
//     built message for any other file that is not a .zip (⚑ C-2);
//   * the owner's read of which maps' pictures are kept with their pack.
import { beforeEach, describe, expect, it } from 'vitest';
import { readPackFile } from '../modules/library/packMarkdown.ts';
import { loadKeptPictures } from '../modules/library/packPictures.ts';
import type { ReadPack } from '../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { onlyPictures } from './importPictures.ts';
import { leftBehindWords, LEFT_BEHIND_WHERE, missingPagesWhere, missingPagesWords, picturesLeftBehind, readPackZip } from './packImport.ts';

const map = (id: string, type = 'map') => ({ id, file: `images/${id}.png`, type, title: `The ${id}`, alt: `A drawing of ${id}.`, locationIds: ['sluice'] });

/** The Sunken Mill, an invented adventure, with these pictures. */
const millFile = (images: object[], meta: object = {}) =>
  JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version: '1', ...meta }, locations: [{ id: 'sluice', name: 'The Sluice' }], images });

function read(text: string): ReadPack {
  const result = readPackFile('the-sunken-mill.pack.json', text);
  if (!result.ok) throw new Error(result.message);
  return result.pack;
}

const FOUR = ['wheel-room', 'grain-loft', 'sluice-gate', 'cellar'];
const none = new Set<string>();

describe('the maps whose pictures did not come with the file (SB-1, SB-2)', () => {
  // Purpose: a fresh import keeps nothing yet, so every map the pack names counts.
  it('four maps and none kept is 4', () => {
    expect(picturesLeftBehind(read(millFile(FOUR.map((id) => map(id)))), none, false).map((m) => m.id)).toEqual(FOUR);
  });

  // Purpose: one map counts as one.
  it('one map is 1', () => {
    expect(picturesLeftBehind(read(millFile([map('wheel-room')])), none, false)).toHaveLength(1);
  });

  // Purpose: a pack that names no map shows nothing new.
  it('no map is 0', () => {
    expect(picturesLeftBehind(read(millFile([])), none, false)).toEqual([]);
  });

  // Purpose: handouts, art and crops are not counted: the app reads and keeps maps only, so the .zip could not bring them.
  it('two handouts and a crop beside one map is 1', () => {
    const pack = read(millFile([map('miller-letter', 'handout'), map('debt-note', 'handout'), map('wheel-detail', 'crop'), map('wheel-room')]));
    expect(picturesLeftBehind(pack, none, false).map((m) => m.id)).toEqual(['wheel-room']);
  });

  // Purpose: an Update counts only the maps with no picture already kept with the pack, so it raises no false alarm.
  it('an Update with three of four kept is 1', () => {
    const pack = read(millFile(FOUR.map((id) => map(id))));
    expect(picturesLeftBehind(pack, new Set(['wheel-room', 'grain-loft', 'cellar']), false).map((m) => m.id)).toEqual(['sluice-gate']);
    expect(picturesLeftBehind(pack, new Set(FOUR), false)).toEqual([]);
  });

  // Purpose: a .zip brought its own pictures, so it never shows the row (a picture missing from it is IM1b's).
  it('a .zip never shows the row', () => {
    expect(picturesLeftBehind(read(millFile(FOUR.map((id) => map(id)))), none, true)).toEqual([]);
  });

  // Purpose: the .zip is asked only for the maps left behind: the pack keeps its other entries and drops the other maps.
  it('narrows a pack to the maps left behind, its other entries kept', () => {
    const pack = read(millFile(FOUR.map((id) => map(id))));
    const narrowed = onlyPictures(pack, [{ kind: 'map', id: 'cellar' }]);
    expect(narrowed.entries.filter((e) => e.kind === 'map').map((e) => e.packEntryId)).toEqual(['cellar']);
    expect(narrowed.entries.filter((e) => e.kind === 'location').map((e) => e.packEntryId)).toEqual(['sluice']);
  });
});

describe("the notice's words", () => {
  // Purpose: the count reads right for one and for several, and the quiet line names the .zip.
  it('says "1 picture…" for one and "4 pictures…" for four', () => {
    expect(leftBehindWords(1)).toBe('1 picture did not come with this file.');
    expect(leftBehindWords(4)).toBe('4 pictures did not come with this file.');
    expect(LEFT_BEHIND_WHERE).toBe("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.");
  });

  // Purpose: the words for pages of the printed sheet that a .zip lacks (page 101, frame 101-11), as ruled, for one and
  // for several.
  it('says which pages of the printed sheet a .zip lacks, for one and for two', () => {
    expect([missingPagesWords(1), missingPagesWhere(1)]).toEqual([
      '1 page of the printed sheet is not in this .zip.',
      'Characters can be printed when it is there. Add the page to the .zip, then import it again.',
    ]);
    expect([missingPagesWords(2), missingPagesWhere(2)]).toEqual([
      '2 pages of the printed sheet are not in this .zip.',
      'Characters can be printed when they are there. Add the pages to the .zip, then import it again.',
    ]);
  });
});

describe('"Import the .zip…": reading the picked file (SB-3)', () => {
  const mill = read(millFile(FOUR.map((id) => map(id))));
  const zipOf = async (files: Record<string, string>, name = 'the-sunken-mill.zip') => new File([(await makeZip(files)) as BlobPart], name);

  // Purpose: the pack's own .zip is taken, its pictures found by each map's file path.
  it("takes the pack's own .zip", async () => {
    const got = await readPackZip(await zipOf({ 'the-sunken-mill.pack.json': millFile(FOUR.map((id) => map(id))), 'images/cellar.png': 'cellar' }), mill);
    if (!got.ok) throw new Error(got.message);
    expect(got.bundle.name).toBe('the-sunken-mill.zip');
    expect(got.bundle.picture('images/cellar.png')).not.toBeNull();
    expect(got.bundle.picture('images/wheel-room.png')).toBeNull();
  });

  // Purpose: the same pack is told by its meta id, so a .zip of another version of it is taken.
  it('takes a .zip of another version of the same pack', async () => {
    const got = await readPackZip(await zipOf({ 'mill.pack.json': millFile([map('cellar')], { version: '2', name: 'The Sunken Mill, revised' }) }), mill);
    expect(got.ok).toBe(true);
  });

  // Purpose (#2082; hard rule 5): a file that another version's .zip keeps as another type, or doesn't keep, counts as
  // not in it, so that version's map or diagram never goes in as a picture; a file of the same type in both is found.
  it("finds no file that is of another type in the .zip's own version", async () => {
    const art = (id: string, type = 'art') => ({ ...map(id, type), visibility: 'revealable' });
    const text = (...ids: string[]) => ({ locations: [{ id: 'sluice', name: 'The Sluice', type: 'location', gm: { text: { blocks: ids.map((picture) => ({ picture })) } } }] });
    const version = (images: object[], ...ids: string[]) => JSON.stringify({ ...(JSON.parse(millFile(images)) as object), formatVersion: 4, ...text(...ids) });
    const now = read(version([art('wheel'), art('lamp'), art('stair'), art('loft'), map('cellar')], 'wheel', 'lamp', 'stair', 'loft'));
    const before = version([art('wheel', 'crop'), art('lamp'), map('stair'), art('loft'), map('cellar')], 'wheel', 'lamp');
    const files = Object.fromEntries(['wheel', 'lamp', 'stair', 'loft', 'cellar'].map((id) => [`images/${id}.png`, id]));
    const got = await readPackZip(await zipOf({ 'the-sunken-mill.pack.json': before, ...files }), now);
    if (!got.ok) throw new Error(got.message);
    expect(Object.keys(files).filter((path) => got.bundle.picture(path))).toEqual(['images/lamp.png', 'images/cellar.png']);
  });

  // Purpose: a .zip of another pack is refused in the app's words, naming the pack whose .zip to pick.
  it("refuses another pack's .zip", async () => {
    const other = JSON.stringify({ format: 'tabletop-pack', meta: { id: 'the-shingle-beach', name: 'The Shingle Beach', kind: 'adventure' }, locations: [{ id: 'beach', name: 'The Beach' }] });
    expect(await readPackZip(await zipOf({ 'beach.pack.json': other }, 'beach.zip'), mill)).toEqual({ ok: false, message: "That .zip holds another pack. Pick The Sunken Mill's .zip." });
  });

  // Purpose (fxl-11, ⚑ C-1 B): a pack file, JSON or Markdown, this pack's or another's, gets its own words, naming the
  // pack whose .zip the button wants.
  it("says a pack file is not a .zip, naming the pack's .zip", async () => {
    const words = { ok: false, message: "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." };
    expect(await readPackZip(new File([millFile([])], 'the-sunken-mill.pack.json'), mill)).toEqual(words);
    const beach = JSON.stringify({ format: 'tabletop-pack', meta: { id: 'the-shingle-beach', name: 'The Shingle Beach', kind: 'adventure' }, locations: [{ id: 'beach', name: 'The Beach' }] });
    expect(await readPackZip(new File([beach], 'beach.json'), mill)).toEqual(words);
    expect(await readPackZip(new File(['# Pack: Mill gear\n\n## item: Sluice key\nweight: 1 coin\n'], 'mill-gear.md'), mill)).toEqual(words);
  });

  // Purpose (⚑ C-2): any other file that is not a .zip (a photo, a JSON file that is no pack), or a .zip with no pack in
  // it, keeps the built message for it.
  it('gives the built message for any other file that is not a .zip, or a .zip with no pack file', async () => {
    const damaged = { ok: false, message: "That .zip couldn't be read: it looks damaged. Make it again and try once more." };
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46])], 'mill-at-dusk.jpg', { type: 'image/jpeg' });
    expect(await readPackZip(photo, mill)).toEqual(damaged);
    expect(await readPackZip(new File(['{"shopping": ["rope", "lamp oil"]}'], 'list.json'), mill)).toEqual(damaged);
    expect(await readPackZip(await zipOf({ 'images/cellar.png': 'cellar' }), mill)).toEqual({ ok: false, message: 'That .zip holds no pack file (a .json or .md file). Nothing was read.' });
  });
});

describe("the owner's read of the pictures kept with a pack", () => {
  let world: FakeWorld;
  let gm: string;

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    world.tables.packs.push({ id: 'pack-mill', owner_user_id: gm, campaign_id: null, name: 'The Sunken Mill', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '', updated_at: '2026-12-05T12:00:00Z' });
    world.signInAs(gm);
  });

  // Purpose: the maps whose picture is kept are listed by their id, in one read.
  it('lists the maps whose picture is kept', async () => {
    world.files.set('pack-files/pack-mill/cellar', new Blob(['cellar'], { type: 'image/png' }));
    world.files.set('pack-files/pack-mill/wheel-room', new Blob(['wheel'], { type: 'image/png' }));
    expect([...((await loadKeptPictures(world.db, 'pack-mill')) ?? [])].sort()).toEqual(['cellar', 'wheel-room']);
  });
});
