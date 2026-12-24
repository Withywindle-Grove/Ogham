// The filled pages of a printed sheet (PRS4 of docs/specs/print-sheets.md; #1978): what stands on the paper, and where.
// The letters' widths are a plain rule here (no canvas); tests/layout measures the real ones.
import { describe, expect, it } from 'vitest';
import { brannoch, lowMarshSheet } from '../../testing/printSheet/brannoch.ts';
import { PAPERS, readPrintedSheet, type PrintedSheet } from '../library/printedSheet.ts';
import { type CarriedThing, filledPages, type FilledPage, type PrintedCharacter, SMALLEST } from './filledPages.ts';

const measure = (text: string, size: number, bold: boolean) => [...text].length * size * (bold ? 0.5 : 0.44);

const nobody: PrintedCharacter = { name: '', figures: {}, skills: [], traits: [], languages: [], spells: [], spellsReady: [], notes: [], things: [], loadBy: 'none' };
const sheetOf = (...boxes: Record<string, unknown>[]): PrintedSheet =>
  readPrintedSheet({ printed: { pages: [{ imageId: 'front', file: 'front.png' }], boxes: boxes.map((box) => ({ page: 1, ...box })) } })!;
const line = (top: number, over: Record<string, unknown> = {}) => ({ box: [500, top, 2000, 170], ...over });
const thing = (n: number, over: Partial<CarriedThing> = {}): CarriedThing => ({ name: `Thing ${n}`, weight: `${n}`, place: 'stowed', small: false, kinds: [], ...over });
const things = (count: number, over: Partial<CarriedThing> = {}) => Array.from({ length: count }, (_, i) => thing(i + 1, over));

/** The words of a page, line by line from the top, left to right. */
function linesOf(page: FilledPage): string[] {
  const lines = new Map<number, { left: number; text: string }[]>();
  for (const { text, left, baseline } of page.words) lines.set(Math.round(baseline), [...(lines.get(Math.round(baseline)) ?? []), { left, text }]);
  return [...lines].sort(([a], [b]) => a - b).map(([, words]) => words.sort((a, b) => a.left - b.left).map((w) => w.text).join(' '));
}
const said = (pages: FilledPage[]) => pages.flatMap(linesOf);

/** Words that stand outside every box of their page; an extra page's box is its paper. */
function outside(sheet: PrintedSheet, pages: FilledPage[]) {
  return pages.flatMap((page, i) => {
    const boxes = page.imageId ? sheet.boxes.filter((box) => box.page === i + 1) : [{ left: 0, top: 0, ...PAPERS[page.paper] }];
    return page.words.filter(({ text, left, baseline, size, bold }) => {
      const right = left + measure(text, size, bold);
      const e = 0.01;
      return !boxes.some((box) => left >= box.left / 10 - e && right <= (box.left + box.width) / 10 + e && baseline - size * 0.7 >= box.top / 10 - e && baseline + size * 0.25 <= (box.top + box.height) / 10 + e);
    });
  });
}

describe('the filled pages', () => {
  // Purpose: the approved character fits the approved sheet: two pages, each value there, the portrait in its frame.
  it('fills the sheet of the mockup with no extra page', () => {
    const pages = filledPages(lowMarshSheet(), brannoch, measure);
    expect(pages.map((page) => page.imageId)).toEqual(['low-marsh-front', 'low-marsh-back']);
    expect(pages[0]!.portraits).toEqual([{ left: 430, top: 112, width: 110, height: 102 }]);
    const words = said(pages).join('\n');
    for (const value of ['Lantern Warden, Wick-bearer', '3,400', '+10%', 'Hark 33%, Move unheard 42%', 'Tend a flame 4 in 6, Pole a boat 3 in 6', 'Shield, painted with a heron 70', 'Iron spikes × 12 30', 'Spells in the book. Marsh light, Hush, Still water, Warm hands', 'Ready today. Marsh light, Marsh light, Hush']) {
      expect(words).toContain(value);
    }
    expect(outside(lowMarshSheet(), pages)).toEqual([]);
  });

  // Purpose: nothing leaves its box and no letters are under 8 points, for a name of 100 letters, for 0 and 999, and for
  // a character with nothing.
  it.each([
    ['a long name, one word', { ...brannoch, name: 'B'.repeat(100), figures: { ...brannoch.figures, name: 'B'.repeat(100), race: 'x'.repeat(100), 'scores.MUS': '999', hp: '0', xp: '999,999,999' } }],
    ['a long name, many words', { ...brannoch, name: 'Bran of the Marsh '.repeat(6).trim(), figures: { ...brannoch.figures, name: 'Bran of the Marsh '.repeat(6).trim() }, languages: Array.from({ length: 99 }, (_, i) => `Tongue ${i}`) }],
    ['long things and traits', { ...brannoch, things: things(200, { name: 'A very long thing with a very long name that goes on and on and on', weight: '999' }), traits: brannoch.traits.map((t) => ({ ...t, text: t.text.repeat(9) })), notes: ['n'.repeat(900), 'word '.repeat(900)] }],
    ['nothing at all', nobody],
  ])('keeps every word in its box: %s', (_, character) => {
    const pages = filledPages(lowMarshSheet(), character, measure);
    expect(outside(lowMarshSheet(), pages)).toEqual([]);
    expect(Math.min(...pages.flatMap((page) => page.words.map((w) => w.size)), SMALLEST)).toBe(SMALLEST);
  });

  // Purpose: a line that is still too long at 8 points ends with "…"; one that fits when smaller stays whole.
  it('shrinks a line, and cuts it only at 8 points', () => {
    const sheet = sheetOf(line(500, { show: 'name' }));
    const [smaller] = filledPages(sheet, { ...nobody, figures: { name: 'x'.repeat(50) } }, measure);
    expect(smaller!.words.map((w) => w.text)).toEqual(['x'.repeat(50)]);
    expect(smaller!.words[0]!.size).toBeLessThan(12.5);
    const [cut] = filledPages(sheet, { ...nobody, figures: { name: 'x'.repeat(100) } }, measure);
    expect(cut!.words[0]).toMatchObject({ size: SMALLEST, text: expect.stringMatching(/^x{40,}…$/) });
  });

  // Purpose: a box with no value prints the pack's usual value, or nothing; a box whose choice is off prints nothing.
  it('prints the usual value, or nothing', () => {
    const sheet = sheetOf(line(500, { show: 'skills.pole', usual: '1' }), line(700, { show: 'title' }), line(900, { show: 'name', option: 'names' }), line(1100, { show: 'wrong-word' }));
    const character = { ...nobody, figures: { name: 'Brannoch' } };
    expect(said(filledPages(sheet, character, measure, () => true))).toEqual(['1', 'Brannoch']);
    expect(said(filledPages(sheet, character, measure, (option) => option !== 'names'))).toEqual(['1']);
  });

  // Purpose: where the page prints the rest of a figure itself ("-in-6"), its box holds the number alone, with its sign;
  // a figure with no number prints the usual value, and a box that does not ask for the number keeps every word.
  it.each([
    ['3-in-6', '3'],
    ['+10%', '+10'],
    ['−2 to all', '−2'],
    ['1,200 paces', '1,200'],
    ['Gate-17', '17'],
    ['Cannot', '1'],
  ])('writes only the number of "%s"', (figure, number) => {
    const sheet = sheetOf(line(500, { show: 'gates', only: 'number', usual: '1' }), line(700, { show: 'gates' }));
    expect(said(filledPages(sheet, { ...nobody, figures: { gates: figure } }, measure))).toEqual([number, figure]);
  });

  // Purpose: a field whose figure is a bonus prints its sign when its box asks for it; a figure that has a sign keeps the
  // one it has, and words stay words.
  it.each([
    ['2', '+2'],
    ['0', '+0'],
    ['10%', '+10%'],
    ['−1', '−1'],
    ['+3', '+3'],
    ['None', 'None'],
  ])('writes "%s" with its sign', (figure, signed) => {
    const sheet = sheetOf(line(500, { show: 'ward', sign: true }), line(700, { show: 'ward' }));
    expect(said(filledPages(sheet, { ...nobody, figures: { ward: figure } }, measure))).toEqual([signed, figure]);
  });

  // Purpose: a box to tick has its mark only while its choice is on, or while the campaign counts load that way; the mark
  // stands in the middle of the box, however small the box is.
  it('puts a mark in the box that counts now', () => {
    const tick = (left: number, over: Record<string, unknown>) => ({ box: [left, 500, 80, 80], mark: '×', ...over });
    const sheet = sheetOf(tick(500, { loadBy: 'coin' }), tick(700, { loadBy: ['slot', 'armour'] }), tick(900, { option: 'moons=on' }));
    const at = (loadBy: PrintedCharacter['loadBy'], on: boolean) => filledPages(sheet, { ...nobody, loadBy }, measure, () => on)[0]!.words.map(({ text, size, left }) => [text, left + measure(text, size, false) / 2]);
    expect(at('coin', false)).toEqual([['×', 54]]);
    expect(at('slot', false)).toEqual([['×', 74]]);
    expect(at('armour', true)).toEqual([['×', 74], ['×', 94]]);
    expect(at('none', false)).toEqual([]);
    expect(said(filledPages(sheetOf({ box: [500, 500, 40, 80], mark: '×' }), nobody, measure))).toEqual(['×']);
  });
});

describe('things in one-line boxes', () => {
  const run = Array.from({ length: 16 }, (_, i) => [
    line(500 + i * 200, { show: 'stowed', part: 'name', ...(i === 0 ? { title: 'Stowed' } : {}) }),
    { box: [2600, 500 + i * 200, 300, 170], show: 'stowed', part: 'weight', align: 'right' },
  ]).flat();

  // Purpose: the boxes and the extra pages together hold each thing once, each with its own weight, and the last line
  // says how many follow and where they start.
  it.each([
    [1, 1, null],
    [16, 1, null],
    [17, 2, '2 more on page 2'],
    [200, 6, '185 more on page 2'],
  ])('holds each of %i things once', (count, pageCount, more) => {
    const pages = filledPages(sheetOf(...run), { ...nobody, name: 'Brannoch', things: things(count) }, measure);
    const words = said(pages);
    for (let n = 1; n <= count; n += 1) expect(words.filter((w) => w === `Thing ${n} ${n}`)).toHaveLength(1);
    expect(words.filter((w) => w.includes('more on page'))).toEqual(more ? [more] : []);
    expect(pages).toHaveLength(pageCount);
    expect(pages.slice(1).every((page, i) => page.imageId === null && linesOf(page)[0] === `Brannoch Page ${i + 2}`)).toBe(true);
    if (more) expect(linesOf(pages[1]!)[1]).toBe('Stowed');
  });

  // Purpose: a thing stands in one place only: a box of its own kind first, then the small things', then where it is.
  it('writes a thing in one box', () => {
    const mixed = [
      thing(1, { place: 'worn', kinds: ['weapons', 'magicItems'] }),
      thing(2, { place: 'worn', kinds: ['weapons'] }),
      thing(3, { kinds: ['treasure'], small: true }),
      thing(4, { small: true, weight: '' }),
      thing(5, { place: 'worn' }),
      thing(6),
    ];
    const box = (top: number, show: string) => ({ box: [500, top, 2000, 400], show, lines: 'many' });
    const all = ['worn', 'stowed', 'small', 'weapons', 'treasure', 'magicItems'];
    expect(said(filledPages(sheetOf(...all.map((show, i) => box(500 + i * 500, show))), { ...nobody, things: mixed }, measure))).toEqual(['Thing 5 5', 'Thing 6 6', 'Thing 4', 'Thing 2 2', 'Thing 3 3', 'Thing 1 1']);
    expect(said(filledPages(sheetOf(box(500, 'worn'), box(1500, 'stowed')), { ...nobody, things: mixed }, measure))).toEqual(['Thing 1 1', 'Thing 2 2', 'Thing 5 5', 'Thing 3 3', 'Thing 4', 'Thing 6 6']);
  });

  // Purpose: a box for two kinds of things says how many follow, as a box for one kind does. The labels over the kinds
  // are no things, so they are not counted.
  it.each([
    ['without labels', '', ''],
    ['with labels', 'Arms.', 'Worn.'],
  ])('counts what follows a box for two kinds of things, %s', (_, arms, worn) => {
    const sheet = sheetOf({ box: [500, 500, 2000, 700], lines: 'many', title: 'Arms and armour', show: [{ show: 'weapons', label: arms }, { show: 'worn', label: worn }] });
    const all = [...things(9, { place: 'worn', kinds: ['weapons'] }), ...things(9, { place: 'worn', name: 'Coat' })];
    const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', things: all }, measure);
    const isThing = (words: string) => /^(Thing|Coat) /.test(words);
    const over = linesOf(pages[1]!).filter(isThing).length;
    expect(linesOf(pages[0]!).filter(isThing).length + over).toBe(18);
    expect(linesOf(pages[0]!).at(-1)).toBe(`${over} more on page 2`);
  });

  // Purpose: a sheet with one line for all its things still says each one or how many follow.
  it('puts a whole list in one line', () => {
    const sheet = sheetOf(line(500, { show: 'treasure', title: 'Treasure' }));
    const hoard = (count: number) => filledPages(sheet, { ...nobody, name: 'Brannoch', things: things(count, { kinds: ['treasure'], weight: '' }) }, measure);
    expect(said(hoard(2))).toEqual(['Thing 1, Thing 2']);
    const many = said(hoard(30));
    expect(many[0]).toMatch(/^Thing 1, .*, 2\d more on page 2$/);
    for (let n = 1; n <= 30; n += 1) expect(many.join('\n').match(new RegExp(`Thing ${n}\\b`, 'g'))).toHaveLength(1);
  });
});

describe('text in a run of boxes', () => {
  const two = [line(500, { box: [500, 500, 2000, 700], show: 'traits', lines: 'many', title: 'Traits' }), line(500, { box: [2600, 500, 2000, 700], show: 'traits', lines: 'many' })];
  const traits = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `Trait ${i + 1}`, text: 'Does a thing that takes some words to say, once a day.' }));

  const wordsOf = (page: FilledPage) => page.words.map((w) => w.text).join(' ');
  const long = (name: string, count: number) => ({ name, text: Array.from({ length: count }, (_, i) => `${name.toLowerCase()}${i + 1}`).join(' ') });

  // Purpose: a trait with no room left in the first box starts there and goes on in the second, so a sheet with room for
  // all the words needs no extra page, and each word stands on the paper once.
  it('lets a long trait run on into the next box', () => {
    const all = [long('Fen', 20), long('Reed', 45), long('Wick', 15)];
    const pages = filledPages(sheetOf(...two), { ...nobody, traits: all }, measure);
    expect(pages).toHaveLength(1);
    expect(wordsOf(pages[0]!)).toBe(all.map(({ name, text }) => `${name}. ${text}`).join(' '));
    const second = pages[0]!.words.filter((w) => w.left > 260);
    expect(second[0]!.text).toMatch(/^reed\d+/);
    expect(outside(sheetOf(...two), pages)).toEqual([]);
  });

  // Purpose: the letters are as large as the words allow once a trait runs on; whole traits do not fit here even at 8.
  it('takes larger letters again when a trait runs on', () => {
    const [page] = filledPages(sheetOf(...two), { ...nobody, traits: [long('Fen', 10), long('Reed', 50)] }, measure);
    expect(page!.words[0]!.size).toBeGreaterThan(SMALLEST);
  });

  // Purpose: a word too long for a narrow box is cut there, and its rest has no gaps in the wider box after it.
  it('puts a cut word together again in a wider box', () => {
    const narrow = [line(500, { box: [500, 500, 400, 300], show: 'traits', lines: 'many', title: 'Traits' }), line(500, { box: [2600, 500, 2000, 200], show: 'traits', lines: 'many' })];
    const pages = filledPages(sheetOf(...narrow), { ...nobody, traits: [{ name: 'Oar', text: 'marshwalkersbootsofreedandiron in the old tongue of the fen' }] }, measure);
    const second = pages[0]!.words.filter((w) => w.left > 260).map((w) => w.text);
    expect(second).toEqual([expect.stringMatching(/^[a-z]+iron in the old tongue of the fen$/)]);
    expect(wordsOf(pages[0]!).replace(/ /g, '')).toBe('Oar.marshwalkersbootsofreedandironintheoldtongueofthefen');
  });

  // Purpose: a thing carried stays whole also in a box that shows a text beside it, and the text may be broken.
  it('breaks the text and not the thing in a box for both', () => {
    const coat = 'A coat of heron feathers sewn with marsh pearls and lined with otter fur against the winter';
    const both = [500, 2700].map((left) => ({ box: [left, 500, 2000, 400], lines: 'many', title: 'Worn', show: [{ show: 'worn' }, { show: 'notes' }] }));
    const pages = filledPages(sheetOf(...both), { ...nobody, name: 'Brannoch', things: [...things(2, { place: 'worn' }), thing(3, { name: coat, place: 'worn' })], notes: [long('Note', 80).text] }, measure);
    const inOneBox = [(left: number) => left < 260, (left: number) => left >= 260].map((side) => pages[0]!.words.filter((w) => side(w.left)).map((w) => w.text).join(' '));
    expect(inOneBox.filter((words) => words.includes('A coat') || words.includes('winter'))).toEqual([expect.stringMatching(/A coat.*winter/)]);
    expect(linesOf(pages[1]!)[2]).toMatch(/^note\d+ /);
  });

  // Purpose: when whole traits fit at 8 points or more, none is broken: the approved page keeps its look.
  it('keeps traits whole where whole ones fit', () => {
    const [page] = filledPages(sheetOf(...two), { ...nobody, traits: [long('Fen', 30), long('Reed', 30)] }, measure);
    expect(page!.words.find((w) => w.left > 260)!.text).toBe('Reed.');
  });

  // Purpose: the last box is full before a long trait goes on to the extra page, whether a label, a short trait or nothing
  // stands above it, and no word is lost on the way.
  it.each([
    ['alone', '', []],
    ['under a label', 'Traits', []],
    ['under a short trait', '', [long('Wick', 5)]],
  ])('sends to the extra page only what the last box cannot hold: a long trait %s', (_, label, before) => {
    const sheet = sheetOf(line(500, { box: [500, 500, 2000, 700], show: [{ show: 'traits', label }], lines: 'many', title: 'Traits' }));
    const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', traits: [...before, long('Fen', 300), long('Reed', 5)] }, measure);
    expect(linesOf(pages[0]!)).toHaveLength(6);
    expect(linesOf(pages[0]!).at(-1)).toBe('More on page 2');
    const paper = pages.map(wordsOf).join(' ');
    for (let n = 1; n <= 300; n += 1) expect(paper.match(new RegExp(`fen${n}\\b`, 'g')), `fen${n}`).toHaveLength(1);
    expect(outside(sheet, pages)).toEqual([]);
  });

  // Purpose: traits run on from the first box to the second; what is left goes to the extra page under the first box's
  // title, and the last box says where. Trait 6 would break after its first lines, so it goes over whole: each name is
  // written once.
  it('goes from box to box and then to the extra page', () => {
    const pages = filledPages(sheetOf(...two), { ...nobody, name: 'Brannoch', traits: traits(12) }, measure);
    expect(pages).toHaveLength(2);
    const words = said(pages).join('\n');
    for (let n = 1; n <= 12; n += 1) expect(words.match(new RegExp(`Trait ${n}\\.`, 'g')), `Trait ${n}`).toHaveLength(1);
    expect(words).toContain('More on page 2');
    expect(linesOf(pages[1]!)[2]).toContain('Trait 6.');
    expect(pages[0]!.words.at(-1)!.text).toBe('More on page 2');
    expect(linesOf(pages[1]!)[1]).toBe('Traits');
    expect(pages[0]!.words.some((w) => w.left > 260)).toBe(true);
    expect(new Set(pages[0]!.words.map((w) => w.size))).toEqual(new Set([SMALLEST]));
  });

  // Purpose: a table's rows stand under the trait, a line each; what the boxes cannot hold goes on the extra pages,
  // each with the box's title and the trait's name over it, and no row is lost or said twice.
  it.each([
    ['fits', 6, 1],
    ['does not fit', 40, 2],
    ['fills more than one extra page', 100, 4],
  ])('writes the rows of a table that %s', (_, count, pageCount) => {
    const rows = Array.from({ length: count }, (_, i) => `Row${i + 1}: sign${i + 1}`);
    const box = sheetOf(line(500, { box: [500, 500, 2000, 1200], show: 'traits', lines: 'many', title: 'Traits' }));
    const pages = filledPages(box, { ...nobody, name: 'Brannoch', traits: [{ name: 'Reads the fen', text: 'Once a day.', lines: rows.map((text) => ({ lead: '', text, row: true as const })) }, long('Wick', 5)] }, measure);
    expect(pages).toHaveLength(pageCount);
    const lines = pages.flatMap(linesOf);
    for (const row of rows) expect(lines.filter((line) => line === row), row).toHaveLength(1);
    expect(linesOf(pages[0]!).slice(0, 3)).toEqual(['Reads the fen. Once a day.', 'Row1: sign1', 'Row2: sign2']);
    if (pageCount === 1) return;
    expect(linesOf(pages[0]!).at(-1)).toBe('More on page 2');
    expect(linesOf(pages[1]!).slice(1, 4)).toEqual(['Traits', 'Reads the fen.', expect.stringMatching(/^Row\d+: sign\d+$/)]);
    for (const page of pages.slice(2)) expect(linesOf(page).slice(1, 4)).toEqual(['Traits', 'Reads the fen.',expect.stringMatching(/^Row\d+: sign\d+$/)]);
    expect(outside(box, pages)).toEqual([]);
  });

  const skill = (n: number) => [{ lead: `Skill ${n}`, text: '' }, { lead: '', text: `does thing${n} and more.` }];
  const thief = (count: number) => ({ name: 'Fen thief', text: 'You have skills.', lines: Array.from({ length: count }, (_, i) => skill(i + 1)).flat() });
  const inBox = (count: number, height: number) => filledPages(sheetOf(line(500, { box: [500, 500, 2000, height], show: 'traits', lines: 'many', title: 'Traits' })), { ...nobody, name: 'Brannoch', traits: [thief(count)] }, measure);

  // Purpose: with room, each heading and each sentence of a trait has a line of its own, and only the headings are bold.
  it('starts a new line for each line of a trait, its bold words in bold', () => {
    const [page] = inBox(2, 1200);
    expect(linesOf(page!)).toEqual(['Fen thief. You have skills.', 'Skill 1.', 'does thing1 and more.', 'Skill 2.', 'does thing2 and more.']);
    expect(page!.words.filter((w) => w.bold).map((w) => w.text)).toEqual(['Fen thief.', 'Skill 1.', 'Skill 2.']);
  });

  // Purpose: where the lines do not fit but the words do, they run on in the box; a bold heading with its stop still
  // stands apart from the words around it, and no extra page is needed.
  it('lets the lines of a trait run on in a small box', () => {
    const pages = inBox(4, 500);
    expect(pages).toHaveLength(1);
    expect(wordsOf(pages[0]!)).toContain('and more. Skill 2. does thing2');
    expect(pages[0]!.words.filter((w) => w.bold).map((w) => w.text).join(' ')).toBe('Fen thief. Skill 1. Skill 2. Skill 3. Skill 4.');
  });

  // Purpose: running on in the first of two boxes is no gain when the lines fit in both: they are kept, and a heading goes
  // to the second box with the sentence under it.
  it('keeps the lines of a trait that fits two boxes', () => {
    // Two heights, one line apart: in one of them a heading would be the last line of the first box.
    for (const height of [700, 800]) {
      const pages = filledPages(sheetOf(...two.map((box) => ({ ...box, box: [box.box[0], 500, 2000, height] }))), { ...nobody, traits: [thief(5)] }, measure);
      expect(pages).toHaveLength(1);
      const boxes = [(left: number) => left < 260, (left: number) => left >= 260].map((side) => linesOf({ ...pages[0]!, words: pages[0]!.words.filter((w) => side(w.left)) }));
      expect(boxes[0]!.at(-1)).toMatch(/^does thing/);
      expect(boxes.flat()).toEqual(['Fen thief. You have skills.', ...[1, 2, 3, 4, 5].flatMap((n) => [`Skill ${n}.`, `does thing${n} and more.`])]);
    }
  });

  // Purpose: a heading wider than a narrow box was cut to be tried there; on the extra page it is whole again, on a line
  // of its own.
  it('starts a new line for a heading that a narrow box had cut', () => {
    const lines = [...['Mud', 'Reeds', 'Fog', 'Ice'].map((text) => ({ lead: '', text })), { lead: 'Marshwalkersbootsofreedandiron', text: '' }, { lead: '', text: 'Dry feet.' }];
    const narrow = sheetOf(line(500, { box: [500, 500, 500, 420], show: 'traits', lines: 'many', title: 'Traits' }));
    const pages = filledPages(narrow, { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: 'Go.', lines }] }, measure);
    expect(linesOf(pages[1]!).slice(-3)).toEqual(['Ice', 'Marshwalkersbootsofreedandiron.', 'Dry feet.']);
  });

  // Purpose: a heading never stands alone at the foot of a box or of an extra page.
  it('takes a heading to the next page with the words under it', () => {
    for (const count of [90, 91]) {
      const pages = inBox(count, 500);
      expect(pages.length).toBeGreaterThan(3);
      for (const page of pages.slice(1)) expect(linesOf(page).at(-1)).toMatch(/^does thing/);
      expect(linesOf(pages[0]!).slice(-2)).toEqual([expect.stringMatching(/^does thing/), 'More on page 2']);
    }
  });

  // Purpose: where the words need the extra page in any case, each heading and each sentence has its line in the box and
  // on that page, and no word is lost at the place where the text was cut.
  it('gives each line of a trait its own line in the box and on the extra page', () => {
    const pages = inBox(20, 500);
    expect(pages).toHaveLength(2);
    expect(linesOf(pages[0]!).slice(0, 3)).toEqual(['Fen thief. You have skills.', 'Skill 1.', 'does thing1 and more.']);
    const extra = linesOf(pages[1]!);
    expect(extra.slice(1, 3)).toEqual(['Traits', 'Fen thief.']);
    expect(extra.slice(-4)).toEqual(['Skill 19.', 'does thing19 and more.', 'Skill 20.', 'does thing20 and more.']);
    const all = pages.map(wordsOf).join(' ');
    for (let n = 1; n <= 20; n += 1) expect(all.match(new RegExp(`thing${n}\\b`, 'g')), `thing${n}`).toHaveLength(1);
  });

  const sentences = (count: number, words: number) => Array.from({ length: count }, (_, i) => `${Array.from({ length: words }, (_, w) => `${w === 0 ? 'S' : 's'}${i + 1}w${w + 1}`).join(' ')}.`).join(' ');

  // Purpose: a text that goes on to the extra page stops at the end of a sentence when one is near, and no word is lost.
  // A sentence longer than that is broken where the box ends, so that the box is not left half empty.
  it.each([
    ['at the end of a sentence', 6, true],
    ['in the middle of a very long sentence', 200, false],
  ])('stops a trait %s before the extra page', (_, words, atEnd) => {
    const text = `S0. ${sentences(Math.ceil(240 / words), words)}`;
    const sheet = sheetOf(line(500, { box: [500, 500, 2000, 700], show: 'traits', lines: 'many', title: 'Traits' }));
    const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text }] }, measure);
    const [onSheet, more] = linesOf(pages[0]!).slice(-2);
    expect(more).toBe('More on page 2');
    expect(onSheet!.endsWith('.')).toBe(atEnd);
    expect(linesOf(pages[0]!).length).toBeGreaterThanOrEqual(3);
    expect(pages.flatMap((page) => linesOf(page).filter((l) => /^(Fen\. )?s\d/i.test(l))).join(' ')).toBe(`Fen. ${text}`);
  });

  const words = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}${i + 1}`).join(' ');
  const boxOf = (height: number) => sheetOf(line(500, { box: [500, 500, 2000, height], show: 'traits', lines: 'many', title: 'Traits' }));
  const heights = Array.from({ length: 16 }, (_, i) => 500 + i * 25);

  // Purpose: a box never stops inside a table's row of two lines, whatever its height: the row goes over whole.
  it('does not cut a row at the foot of the box', () => {
    const lines = Array.from({ length: 24 }, (_, i) => ({ lead: '', text: `Row ${i + 1}: ${words('w', 14)} end`, row: true as const }));
    for (const height of heights) {
      const [first] = filledPages(boxOf(height), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: 'You call.', lines }] }, measure);
      expect(linesOf(first!).slice(-2)).toEqual([expect.stringMatching(/end$/), 'More on page 2']);
    }
  });

  // Purpose: an item of a list ends without a stop, and the box may stop there; a stop inside a measure ("40 ft. of")
  // ends nothing.
  it('stops after an item of a list, not after a short word', () => {
    const lines = Array.from({ length: 24 }, (_, i) => ({ lead: '', text: `• item${i + 1} takes 40 ft. of ${words('w', 14)} end` }));
    for (const height of heights) {
      const [first] = filledPages(boxOf(height), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: 'You call.', lines }] }, measure);
      expect(linesOf(first!).slice(-2)).toEqual([expect.stringMatching(/end$/), 'More on page 2']);
    }
  });

  // Purpose: a table's title goes with its first row: it never stands alone at the foot of a box or of an extra page.
  it('keeps the title of a table with its rows', () => {
    for (let count = 1; count <= 80; count += 1) {
      const lines = [...Array.from({ length: count }, (_, i) => ({ lead: '', text: `• item${i + 1}` })), { lead: 'Reed horn', text: '', row: true as const }, ...Array.from({ length: 30 }, (_, i) => ({ lead: '', text: `Row ${i + 1}: ${words('w', 14)} end`, row: true as const }))];
      const pages = filledPages(boxOf(700), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: 'You call.', lines }] }, measure);
      expect(said(pages).filter((l) => l === 'Reed horn.'), `${count} items`).toHaveLength(1);
      for (const page of pages) expect(linesOf(page).filter((l) => l !== 'More on page 2').at(-1), `${count} items`).not.toBe('Reed horn.');
    }
  });

  // Purpose: in a tall box too, a sentence without an end near is broken at the foot, not many lines above it.
  it('leaves at most three lines of a tall box empty', () => {
    const count = (text: string) => linesOf(filledPages(boxOf(2000), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text }] }, measure)[0]!).length;
    const full = count(words('W', 600));
    for (let before = 5; before <= 200; before += 5) expect(count(`${words('W', before)}. ${words('W', 600)}.`), `${before} words`).toBeGreaterThanOrEqual(full - 3);
  });

  // Purpose: a small box is not left half empty for the end of a sentence.
  it('fills a small box to its foot', () => {
    const [first] = filledPages(boxOf(600), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: `You wade. ${words('W', 200)}.` }] }, measure);
    expect(linesOf(first!)).toHaveLength(filledPages(boxOf(600), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: words('W', 200) }] }, measure).flatMap((page, i) => (i === 0 ? linesOf(page) : [])).length);
  });

  // Purpose: a text that goes on in the next box of the same page fills the first one to its foot.
  it('does not stop early where the text goes on in the next box', () => {
    const text = `${sentences(3, 6)} ${words('w', 24)}. ${sentences(30, 6)}`;
    const pages = filledPages(sheetOf(...two), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text }] }, measure);
    const lines = (page: FilledPage, right: boolean) => new Set(page.words.filter((w) => w.left > 260 === right).map((w) => w.baseline)).size;
    const long = filledPages(sheetOf(...two), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: words('w', 400) }] }, measure);
    expect(lines(pages[0]!, false)).toBe(lines(long[0]!, false));
  });

  // Purpose: the title of a box and the trait's name under it never stand at the foot of an extra page without the text.
  it('keeps a title and a name with their text', () => {
    const sheet = sheetOf(line(500, { show: 'notes', lines: 'many', title: 'Notes' }), line(1000, { box: [500, 1000, 2000, 700], show: 'traits', lines: 'many', title: 'Traits' }));
    for (let count = 1; count <= 100; count += 1) {
      const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', notes: Array.from({ length: count }, (_, i) => `Note ${i + 1}`), traits: [{ name: 'Fen', text: sentences(60, 6) }] }, measure);
      for (const page of pages.slice(1)) expect(['Traits', 'Fen.'], `${count} notes`).not.toContain(linesOf(page).at(-1));
    }
  });

  // Purpose: a row's first cell ("Level 3:") and a list's number ("2.") end no sentence: the text never stops after one.
  it.each(['Level 3:', '2.'])('does not stop a trait after "%s"', (start) => {
    const lines = Array.from({ length: 12 }, () => ({ lead: '', text: `${start} ${Array.from({ length: 30 }, (_, w) => `w${w + 1}`).join(' ')}`, row: true as const }));
    for (const height of [500, 520, 540, 560, 580, 600, 620, 640]) {
      const sheet = sheetOf(line(500, { box: [500, 500, 2000, height], show: 'traits', lines: 'many', title: 'Traits' }));
      const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: '', lines }] }, measure);
      expect(linesOf(pages[0]!).at(-1)).toBe('More on page 2');
      expect(linesOf(pages[0]!).at(-2)!.endsWith(start)).toBe(false);
    }
  });

  // Purpose: each extra page says which box its things belong to, also the second one.
  it('puts the title of the box on each extra page', () => {
    const sheet = sheetOf(line(500, { show: 'stowed', lines: 'many', title: 'Stowed things' }));
    const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', things: things(120, { place: 'stowed' }) }, measure);
    expect(pages.length).toBeGreaterThan(3);
    for (const page of pages.slice(1)) expect(linesOf(page)[1]).toBe('Stowed things');
  });

  // Purpose: the gap under a trait's name that is said again is that of any other line, and not that between two traits.
  it('leaves no gap under a name that is said again', () => {
    const pages = filledPages(sheetOf(...two), { ...nobody, name: 'Brannoch', traits: [{ name: 'Fen', text: sentences(100, 6) }] }, measure);
    const at = [...new Set(pages[1]!.words.map((w) => w.baseline))].sort((a, b) => a - b).slice(2, 5);
    expect(at[1]! - at[0]!).toBeCloseTo(at[2]! - at[1]!, 5);
  });

  // Purpose: the rest of a trait's own text has its name over it on the extra page; a trait that starts there says its
  // name once.
  it('says the name again over the rest of a trait, and only there', () => {
    const cut = filledPages(sheetOf(...two), { ...nobody, name: 'Brannoch', traits: [long('Fen', 300)] }, measure);
    expect(linesOf(cut[1]!).slice(1, 4)).toEqual(['Traits', 'Fen.', expect.stringMatching(/^fen\d+ /)]);
    const whole = filledPages(sheetOf(line(500, { show: 'traits', title: 'Traits' })), { ...nobody, name: 'Brannoch', traits: [long('Fen', 30), long('Wick', 5)] }, measure);
    expect(whole.map(wordsOf).join(' ').match(/Fen\./g)).toHaveLength(1);
  });

  // Purpose: bold words get a full stop only when they end with no mark of their own.
  it('gives a lead-in no second mark', () => {
    const lines = ['At night,', 'Of old…', 'Who goes?', 'By day'].map((lead) => ({ lead, text: 'you wade.' }));
    const [page] = filledPages(sheetOf(...two), { ...nobody, traits: [{ name: 'Fen', text: 'Go.', lines }] }, measure);
    expect(page!.words.filter((w) => w.bold).map((w) => w.text)).toEqual(['Fen.', 'At night,', 'Of old…', 'Who goes?', 'By day.']);
  });

  // Purpose: a trait's name is bold and its text is not.
  it('writes the name of a trait in bold', () => {
    const [page] = filledPages(sheetOf(...two), { ...nobody, traits: [{ name: 'Reed sight', text: 'Sees in fog.' }] }, measure);
    expect(page!.words.map(({ text, bold }) => [text, bold])).toEqual([['Reed sight.', true], ['Sees in fog.', false]]);
  });

  // Purpose: a skill with a box of its own is left out of the list.
  it('leaves out the skills that the pack names', () => {
    const sheet = sheetOf(line(500, { show: 'skills', except: ['pole'], join: 'commas', lines: 'many' }));
    expect(said(filledPages(sheet, { ...nobody, skills: brannoch.skills.filter((s) => ['pole', 'flame'].includes(s.code)) }, measure))).toEqual(['Tend a flame 4 in 6']);
  });

  // Purpose: two boxes that ran over each have their part of the extra page, and each says the page its own part is on.
  it('says the page where its own part starts', () => {
    const sheet = sheetOf(...two, line(1500, { show: 'notes', lines: 'many', title: 'Notes', box: [500, 1500, 2000, 400] }));
    const pages = filledPages(sheet, { ...nobody, name: 'Brannoch', traits: traits(60), notes: Array.from({ length: 40 }, (_, i) => `Note ${i + 1} is here`) }, measure);
    const at = pages.findIndex((page) => linesOf(page).includes('Notes')) + 1;
    expect(at).toBeGreaterThan(2);
    expect(pages[0]!.words.map((w) => w.text).filter((text) => text.startsWith('More on'))).toEqual(['More on page 2', `More on page ${at}`]);
    expect(outside(sheet, pages)).toEqual([]);
  });
});
