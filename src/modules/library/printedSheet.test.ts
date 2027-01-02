// A setting's printed character sheet in its pack (PRS2 of spec print-sheets, #1976). The test seam is the import and the
// export, fed the invented pack scripts/fixtures/printed-sheet.fixture.json; then the one typed reader of what they keep.
import { describe, expect, it } from 'vitest';
import FIXTURE from '../../../scripts/fixtures/printed-sheet.fixture.json?raw';
import { describeEntry } from './describe.ts';
import { packFile } from './exportPack.ts';
import { comparePacks, type ReadPack } from './packFile.ts';
import { readPackFile } from './packMarkdown.ts';
import { readPrintedSheet, showNames } from './printedSheet.ts';
import { optionOrderOf, withStoredLists } from './storedLists.ts';

type Loose = Record<string, unknown>;
interface TestPack extends Loose {
  images: Loose[];
  fieldTemplates: (Loose & { printed: { pages: Loose[]; boxes: Loose[] } })[];
}

/** The invented pack, changed as a test needs, as the import reads it. */
function read(change: (file: TestPack) => void = () => {}): ReadPack {
  const file = JSON.parse(FIXTURE) as TestPack;
  change(file);
  const result = readPackFile('low-marsh.pack.json', JSON.stringify(file));
  if (!result.ok) throw new Error(result.message);
  return result.pack;
}
const layoutOf = (pack: Pick<ReadPack, 'entries'>, id = 'lm-sheet') => pack.entries.find((entry) => entry.packEntryId === id)!.data;
const sheetOf = (pack: ReadPack) => readPrintedSheet(layoutOf(pack))!;

describe('the import of a printed sheet', () => {
  // Purpose: a sheet written right is kept with no word said, its two pages listed for the pictures step with their files.
  it('keeps the sheet and lists its pages, with no note', () => {
    const pack = read();
    expect(pack.warnings).toEqual([]);
    expect(pack.problems).toEqual([]);
    expect(pack.sheet).toEqual([{ id: 'lm-sheet-front', file: 'sheet/front.png' }, { id: 'lm-sheet-back', file: 'sheet/back.png' }]);
    expect(sheetOf(pack).pages).toEqual([{ imageId: 'lm-sheet-front', paper: 'a4' }, { imageId: 'lm-sheet-back', paper: 'a4' }]);
    expect(sheetOf(pack).boxes).toHaveLength(13);
  });

  // Purpose: a pack from before printed sheets reads as before: no note, no pages, nothing new on its layout.
  it('reads a pack with no printed sheet as before', () => {
    const pack = read((file) => {
      delete (file.fieldTemplates[0] as Loose).printed;
      file.images = [];
    });
    expect(pack.warnings).toEqual([]);
    expect(pack.sheet).toBeUndefined();
    expect(Object.keys(layoutOf(pack)).sort()).toEqual(['appliesTo', 'fields', 'id', 'name']);
  });

  // Purpose: a sheet with a page that can't be shown is left out whole and named, whatever is wrong with the page, and
  // the layout and the rest of the pack come in all the same.
  it.each<[string, (file: TestPack) => void, string]>([
    ['an image the pack lacks', (file) => (file.fieldTemplates[0]!.printed.pages[1]!.imageId = 'lm-nowhere'), 'page 2 names "lm-nowhere", which isn\'t one of this pack\'s images'],
    ['an image of another type', (file) => (file.images[1]!.type = 'art'), 'page 2 names "lm-sheet-back", which is of type "art", not sheet'],
    ['an image with no file', (file) => delete file.images[1]!.file, 'page 2 names "lm-sheet-back", which has no file'],
    ['a page with no image', (file) => delete file.fieldTemplates[0]!.printed.pages[1]!.imageId, 'page 2 has no imageId'],
    ['no pages', (file) => (file.fieldTemplates[0]!.printed.pages = []), 'has no pages'],
    ['something that is no sheet', (file) => ((file.fieldTemplates[0] as Loose).printed = 'front.png'), "isn't { pages, boxes }"],
  ])('leaves the sheet out for %s, names it, and imports the rest', (_what, change, why) => {
    const pack = read(change);
    expect(pack.warnings).toContain(`fieldTemplates: "lm-sheet": printed ${why}; the printed sheet is left out.`);
    expect(pack.sheet).toBeUndefined();
    expect(layoutOf(pack)).not.toHaveProperty('printed');
    expect(layoutOf(pack).fields).toHaveLength(2);
    expect(pack.entries).toHaveLength(3);
  });

  // Purpose: a box that can't be read is left out and named, and the boxes beside it stay in their order.
  it.each<[string, Loose, string]>([
    ['a page the sheet lacks', { page: 3 }, 'has page 3; it should be a page of the sheet, 1 to 2; the box is left out.'],
    ['no page', { page: undefined }, 'has page (none); it should be a page of the sheet, 1 to 2; the box is left out.'],
    ['three numbers', { box: [1, 2, 3] }, 'needs box: four whole numbers in tenths of a point, [left, top, width, height]; the box is left out.'],
    ['a part of a tenth', { box: [1.5, 2, 3, 4] }, 'needs box: four whole numbers in tenths of a point, [left, top, width, height]; the box is left out.'],
    ['no width', { box: [1, 2, 0, 4] }, 'needs box: four whole numbers in tenths of a point, [left, top, width, height]; the box is left out.'],
    ['nothing to show', { show: ' ' }, 'needs show: what the app writes in it; the box is left out.'],
    ['a mark and a show', { mark: '×' }, 'has a mark and a show; it can have one of them; the box is left out.'],
    ['a mark that is no letters', { mark: true, show: undefined }, 'has mark true; it should be the letters to print; the box is left out.'],
    ['a way of counting load the app lacks', { loadBy: ['coin', 'stones'] }, 'has loadBy ["coin","stones"]; it can be "none" or "armour" or "coin" or "slot", or a list of them; the box is left out.'],
    ['a list with nothing to show', { show: [{ label: 'Ready' }] }, 'needs show: what the app writes in it; the box is left out.'],
  ])('leaves out a box with %s and names it', (_what, wrong, why) => {
    const pack = read((file) => Object.assign(file.fieldTemplates[0]!.printed.boxes[1]!, wrong));
    expect(pack.warnings).toEqual([`fieldTemplates: "lm-sheet": printed box 2 ${why}`]);
    expect(sheetOf(pack).boxes.map((box) => box.things[0]!.show).slice(0, 3)).toEqual(['name', 'outlook', 'moon']);
  });

  // Purpose: a word a key can't have is named and read as the usual one, so the box still prints.
  it('reads a wrong word as the usual one, and names it', () => {
    const pack = read((file) => {
      Object.assign(file.fieldTemplates[0]!.printed.boxes[0]!, { align: 'middle', lines: 'two', size: 'big', part: 'price', only: 'digits', sign: 'yes' });
      file.fieldTemplates[0]!.printed.pages[0]!.paper = 'a5';
    });
    const at = 'fieldTemplates: "lm-sheet": printed box 1';
    expect(pack.warnings).toEqual([
      'fieldTemplates: "lm-sheet": printed page 1: paper is "a5"; it can be "a4" or "letter", so it is read as "a4".',
      `${at}: only is "digits"; it can be "number", so it is left out.`,
      `${at}: sign is "yes"; it can be true or false, so it is left out.`,
      `${at}: size is "big"; it should be the largest letters in points, so the app picks.`,
      `${at}: part is "price"; it can be "name" or "weight", so it is left out.`,
      `${at}: lines is "two"; it can be "one" or "many", so it is read as "one".`,
      `${at}: align is "middle"; it can be "left" or "center" or "right", so it is read as "left".`,
    ]);
    expect(sheetOf(pack).boxes[0]).toMatchObject({ align: 'left', lines: 'one', size: null, part: null });
  });

  // Purpose: a sheet's page that no layout prints on is left out and named, and is never listed for the pictures step.
  it('leaves out a page no layout prints on', () => {
    const pack = read((file) => file.images.push({ id: 'lm-sheet-old', file: 'sheet/old.png', type: 'sheet' }));
    expect(pack.warnings).toEqual(['images: "lm-sheet-old" is a printed sheet\'s page that no layout prints on (fieldTemplates, printed), so it is left out.']);
    expect(pack.sheet?.map((page) => page.id)).toEqual(['lm-sheet-front', 'lm-sheet-back']);
  });

  // Purpose: a sheet's page is no map: none of the maps' entries, which the GM's places offer, comes from it.
  it('makes no map of a page', () => {
    expect(read().entries.map((entry) => entry.kind)).toEqual(['rulesSet', 'option', 'fieldTemplate']);
  });
});

describe('the export and the Update', () => {
  const meta = { name: 'Low Marsh (test pack)', version: '1.0', kind: 'setting' as const, extra: { id: 'low-marsh' } };

  // Purpose: an exported pack holds the sheet and its images as the pack wrote them, without what the import added, and
  // reads back to the same entries, so an Update from it changes nothing.
  it('writes the sheet and its images back, and reads the same again', () => {
    const pack = read();
    const { file } = packFile(meta, pack.entries);
    const written = JSON.parse(FIXTURE) as TestPack;
    expect((file.fieldTemplates as Loose[])[0]!.printed).toEqual(written.fieldTemplates[0]!.printed);
    expect(file.images).toEqual([{ id: 'lm-sheet-front', type: 'sheet', file: 'sheet/front.png' }, { id: 'lm-sheet-back', type: 'sheet', file: 'sheet/back.png' }]);
    const again = readPackFile('low-marsh.pack.json', JSON.stringify(file));
    if (!again.ok) throw new Error(again.message);
    expect(comparePacks(pack.entries, again.pack.entries)).toMatchObject({ added: [], changed: [], removed: [], unchanged: 3 });
    expect(again.pack.sheet).toEqual(pack.sheet);
  });

  // Purpose: a pack with a sheet and with more than one optional rule exports both: the rules in the order its file had
  // (#462), whatever order the database gives them in, and the sheet whole.
  it('keeps the order of the optional rules beside a sheet', () => {
    const rules = ['tides', 'bells', 'ash'].map((id) => ({ id, name: id, choices: [{ id: 'on' }, { id: 'off' }] }));
    const pack = read((file) => (file.options = rules));
    const stored = withStoredLists(meta.extra, { optionOrder: optionOrderOf(pack.entries) });
    const { file } = packFile({ ...meta, extra: stored }, [...pack.entries].reverse());
    expect((file.options as Loose[]).map(({ id }) => id)).toEqual(['tides', 'bells', 'ash']);
    const again = readPackFile('low-marsh.pack.json', JSON.stringify(file));
    if (!again.ok) throw new Error(again.message);
    expect(optionOrderOf(again.pack.entries)).toEqual(['tides', 'bells', 'ash']);
    expect(comparePacks(pack.entries, again.pack.entries)).toMatchObject({ added: [], changed: [], removed: [] });
    expect(layoutOf(again.pack).printed).toEqual(layoutOf(pack).printed);
    expect(again.pack.sheet).toEqual(pack.sheet);
  });

  // Purpose: the pages stand beside the maps in an exported file, neither in place of the other.
  it('keeps the maps beside the pages', () => {
    const pack = read((file) => {
      file.locations = [{ id: 'lm-weir', name: 'The weir' }];
      file.images.push({ id: 'lm-map-weir', file: 'maps/weir.png', type: 'map', title: 'The weir', alt: 'A weir and two locks.', locationIds: ['lm-weir'] });
    });
    expect((packFile(meta, pack.entries).file.images as Loose[]).map((image) => [image.id, image.type])).toEqual([['lm-map-weir', 'map'], ['lm-sheet-front', 'sheet'], ['lm-sheet-back', 'sheet']]);
  });

  // Purpose: a box moved in a newer file is a change to the layout, so the Update brings it.
  it('sees a moved box as a change', () => {
    const newer = read((file) => (file.fieldTemplates[0]!.printed.boxes[0]!.box = [1480, 1020, 2470, 160]));
    expect(comparePacks(read().entries, newer.entries).changed.map((entry) => entry.packEntryId)).toEqual(['lm-sheet']);
  });
});

describe('what the app reads of it', () => {
  // Purpose: the rules browser draws no row for the sheet's places: they are numbers, not words to read.
  it('draws no row in the rules browser', () => {
    const layout = read().entries.find((entry) => entry.kind === 'fieldTemplate')!;
    expect(describeEntry(layout, () => undefined, { gm: true }).lines.map((line) => line.label)).not.toContain('Printed');
  });

  // Purpose: one box reads whole, with what the pack leaves out filled in, and a box with a list keeps each thing's words.
  it('reads a box, and a box with more than one thing', () => {
    const { boxes } = sheetOf(read());
    expect(boxes[8]).toEqual({ page: 1, left: 600, top: 7320, width: 330, height: 290, things: [{ show: 'skills.pole-a-boat', label: '', join: 'lines', with: null, except: [], only: null, sign: false }], mark: '', loadBy: null, part: null, lines: 'one', align: 'left', size: null, usual: '1', title: '', option: undefined });
    expect(boxes[12]).toMatchObject({ size: 10, title: 'Magic', things: [{ show: 'spells', label: 'Spells in the book.', join: 'commas' }, { show: 'spellsReady', label: 'Ready today.', join: 'lines' }, { show: 'notes', label: '' }] });
    expect(boxes[3]!.option).toBe('lm-moons=on');
  });

  // Purpose: what a box says of all it shows counts for each thing of its list, unless the thing says otherwise.
  it('reads a key on the box for each thing of its list', () => {
    const list = [{ show: 'moon' }, { show: 'outlook', join: 'lines', sign: false }];
    const { boxes } = sheetOf(read((file) => Object.assign(file.fieldTemplates[0]!.printed.boxes[12]!, { show: list, join: 'commas', only: 'number', sign: true })));
    expect(boxes[12]!.things).toMatchObject([{ join: 'commas', only: 'number', sign: true }, { join: 'lines', only: 'number', sign: false }]);
  });

  // Purpose: a box to tick has a mark and nothing to show, in its middle; one way of counting load reads as a list of one.
  it('reads a box with a mark', () => {
    const { boxes } = sheetOf(read((file) => file.fieldTemplates[0]!.printed.boxes.push({ page: 2, box: [5000, 6000, 80, 80], mark: '×', loadBy: 'slot' })));
    expect(boxes.at(-1)).toMatchObject({ mark: '×', loadBy: ['slot'], things: [], align: 'center' });
  });

  // Purpose: odd stored data gives no sheet, never an error.
  it('gives nothing for odd data', () => {
    for (const odd of [null, 'sheet', {}, { printed: [] }, { printed: { pages: 'front' } }, { printed: { pages: [{}] } }]) expect(readPrintedSheet(odd)).toBeNull();
    expect(readPrintedSheet({ printed: { pages: [{ imageId: 'a' }], boxes: 'none' } })).toEqual({ pages: [{ imageId: 'a', paper: 'a4' }], boxes: [] });
  });

  // Purpose: a `show` is one of the app's words, a word with a key, or a field of the layout; the app's word wins over a
  // field with the same key; a word that needs a key names nothing without one.
  it('tells what a show names', () => {
    const fields = new Set(['outlook', 'name']);
    expect(showNames('name', fields)).toEqual({ head: 'name', key: '' });
    expect(showNames('skills', fields)).toEqual({ head: 'skills', key: '' });
    expect(showNames('skills.pole-a-boat', fields)).toEqual({ head: 'skills', key: 'pole-a-boat' });
    expect(showNames('abilityModifiers.MUS.melee', fields)).toEqual({ head: 'abilityModifiers', key: 'MUS.melee' });
    expect(showNames('outlook', fields)).toBe('field');
    for (const nothing of ['scores', 'scores.', 'purse', 'purse.reeds', '.MUS']) expect(showNames(nothing, fields), nothing).toBeNull();
  });
});
