// How the Scene's card sets out a place's book text (#1671; docs/specs/scene-build.md, SB3; page 97, 97-G1 and 97-H2).
// Invented places, creatures and words only. In plain words:
//   * within one heading the rows stand in SB3's order: read aloud, the narrative, the danger, the place's rules, the
//     people, the items, the tables; two rows of one kind keep the book's order;
//   * a heading starts its own section (#2038): no row leaves its heading, and what stands before the first is no section's;
//   * a section counts its rows that players see: its own, the lists under them and each row of a table;
//   * a list, or a row with the small arrow, stands under the row it belongs to; after a box it stands next to it; first of all, on its own;
//   * a picture (#2043) belongs to the part of the text it stands in, and is drawn only as the import kept it;
//   * the page is at the foot;
//   * a table's rows keep the number they have in the pack's own list, a row the app can't read counted too;
//   * a row's eye is named by its term, its title or its first words.
import { describe, expect, it } from 'vitest';
import { allParts, bookCardOf, bookCardTable, bookRowName, mayShow, shownIn, type BookCard } from './bookCard.ts';
import { bookPicturesOf, bookRowsOf } from './bookRows.ts';

type Entry = { kind: string; packEntryId: string; name: string; data: Record<string, unknown> };
const rowsOf = (...blocks: Record<string, unknown>[]) => bookRowsOf<Entry>({ gm: { text: { blocks } }, rules: [{ id: 'cold', name: 'Cold water', text: 'It bites.' }] }, []);
const nameOf = (card: BookCard<Entry>) => allParts(card).map((part) => [bookRowName(part.row), ...part.under.map((list) => bookRowName(list.row))].join(' > '));
const box = (title: string, tap?: Record<string, unknown>) => ({ box: [{ p: 'Words.' }], title, ...(tap ? { tap } : {}) });
const table = { table: { title: 'Drift', rows: [['1', 'Rope']], columns: ['d6', 'Found'] } };

describe('the order of a place’s rows', () => {
  // Purpose: SB3's order holds wherever the pack puts the rows. Every kind stands against its next one, written the
  // other way round, so a rule of the order that is lost turns this test red.
  it('stands each kind in its place, from the read-aloud words to the tables', () => {
    const rows = rowsOf(table, box('A bell', { item: 'bell' }), box('Mother Sedge', { npc: 'sedge' }), box('Cold water', { rule: 'cold' }), box('Danger', { fight: ['lurker'] }), { p: 'Narrative.' }, { p: 'Aloud.', aloud: true });
    expect(nameOf(bookCardOf(rows))).toEqual(['Aloud.', 'Narrative.', 'Danger', 'Cold water', 'Mother Sedge', 'A bell', 'Drift']);
  });

  // Purpose: rows of one kind are not sorted among themselves; a treasure's box and a plain box count as the place's own.
  it('keeps the book’s order within a kind', () => {
    const rows = rowsOf(box('Chest', { hoard: 'Chest' }), { p: 'Second.' }, box('Aside'), { lead: 'Third', text: 'Words.' }, box('Cold water', { rule: 'cold' }));
    expect(nameOf(bookCardOf(rows))).toEqual(['Second.', 'Third', 'Chest', 'Aside', 'Cold water']);
  });

  // Purpose: a heading's rows stay under it, though a later heading holds words that would stand first.
  it('never moves a row out of its heading', () => {
    const rows = rowsOf({ p: 'Before.' }, { h: 'The hall' }, table, { p: 'In the hall.' }, { h: 'The loft' }, { p: 'Aloud in the loft.', aloud: true });
    expect(nameOf(bookCardOf(rows))).toEqual(['Before.', 'The hall', 'In the hall.', 'Drift', 'The loft', 'Aloud in the loft.']);
  });

  // Purpose: a list belongs to the words before it: under a term or a paragraph, beside a box (it takes the box's
  // place), alone under a heading or first of all.
  it('keeps a list with the words before it', () => {
    const rows = rowsOf({ list: ['First'] }, { lead: 'Desk', text: 'Words.' }, { list: ['Ink'] }, { list: ['Quill'] }, box('Mother Sedge', { npc: 'sedge' }), { list: ['Her keys'] }, { p: 'Last.' }, { h: 'Loft' }, { list: ['Nets'] });
    expect(nameOf(bookCardOf(rows))).toEqual(['First', 'Desk > Ink > Quill', 'Last.', 'Mother Sedge', 'Her keys', 'Loft', 'Nets']);
  });

  // Purpose (#2415): a small-arrow row belongs to the words before it as a list does, and takes its own list; one small row
  // never holds another. Read-aloud words have no arrow, so there the mark changes nothing.
  it('keeps a small-arrow row with the words before it', () => {
    const small = (p: string) => ({ p, sub: true });
    const rows = rowsOf(small('First.'), small('Second.'), { list: ['Ink'] }, { lead: 'Desk', text: 'Words.' }, { lead: 'Drawer', text: 'Shut.', sub: true, tap: { hoard: 'Drawer' } }, small('Dust.'), { list: ['Quill'] }, box('Mother Sedge', { npc: 'sedge' }), small('Her keys.'), { p: 'Last.' }, { ...small('Aloud.'), aloud: true });
    expect(nameOf(bookCardOf(rows))).toEqual(['Aloud.', 'First.', 'Second. > Ink', 'Desk > Drawer > Dust. > Quill', 'Last.', 'Mother Sedge', 'Her keys.']);
  });

  // Purpose: the page is the card's foot, wherever the pack writes it.
  it('puts the book’s page at the foot', () => {
    const card = bookCardOf(rowsOf({ source: 'p. 12' }, { p: 'Words.' }));
    expect(card.sources).toEqual(['p. 12']);
    expect(nameOf(card)).toEqual(['Words.']);
  });
});

describe('the sections a heading folds', () => {
  const [before, hall, loft] = [{ p: 'Before.' }, { h: 'The hall' }, { h: 'The loft' }];

  // Purpose (sfm-1): what stands before the first heading is outside every section, so it never folds; each heading
  // holds what follows it, up to the next one, and a heading with nothing under it is still there.
  it('holds what follows its heading, and nothing from before the first', () => {
    const card = bookCardOf(rowsOf(before, hall, { p: 'In the hall.' }, { list: ['Nets'] }, loft, { source: 'p. 12' }));
    expect(card.parts.map((part) => bookRowName(part.row))).toEqual(['Before.']);
    expect(card.sections.map(({ heading, parts }) => [bookRowName(heading.row), parts.map((part) => [bookRowName(part.row), part.under.length])])).toEqual([
      ['The hall', [['In the hall.', 1]]],
      ['The loft', []],
    ]);
    expect(card.sources).toEqual(['p. 12']);
  });

  // Purpose (sfm-1, reading 2): the number beside a shut heading is how many of its rows players see: a row with an id,
  // a list under one, and every shown row of a table, also of a table no attached pack has, because players still read
  // it; never a danger box's, a row's of no id, or a row's of another section.
  it('counts the rows that players see', () => {
    const rows = rowsOf(hall, { id: 'desk', lead: 'Desk', text: 'Words.' }, { id: 'ink', list: ['Ink'] }, { p: 'No eye.' }, { id: 'never', ...box('Danger', { fight: ['lurker'] }) }, { id: 'drift', tableRef: 'tide' }, { id: 'lost', tableRef: 'no-such-table' });
    const { parts } = bookCardOf(rows).sections[0]!;
    const count = (shown: Record<string, number>) => shownIn(parts, (id) => shown[id] ?? 0);
    expect(count({})).toBe(0);
    expect(count({ desk: 1 })).toBe(1);
    expect(count({ desk: 1, ink: 1, drift: 2, lost: 1 })).toBe(5);
    expect(count({ never: 1, elsewhere: 1 })).toBe(0);
  });
});

describe('the pictures of the text', () => {
  const kept = (id: string, type = 'art', alt = 'Words for it.') => ({ id, type, alt, title: '' });
  const place = (bookPictures: unknown, ...blocks: Record<string, unknown>[]) => ({ gm: { text: { blocks } }, bookPictures });
  const cardOf = (at: Record<string, unknown>) => bookCardOf(bookRowsOf<Entry>(at, []), bookPicturesOf(at));
  const ids = (pictures: { id: string }[]) => pictures.map((p) => p.id);

  // Purpose (sfm-1, #2043): a picture goes with the heading it stands under, wherever it stands there, in the book's
  // order; a heading that the reader leaves out (no words) counts for the pictures as little as it does for the words.
  it('stand in the part of the text the book prints them in', () => {
    const card = cardOf(
      place([kept('tower'), kept('hall'), kept('plan', 'crop'), kept('loft')], { picture: 'tower' }, { p: 'Before.' }, { h: 'The hall' }, { p: 'In the hall.' }, { picture: 'plan' }, { h: ' ' }, { picture: 'hall' }, { h: 'The loft' }, { picture: 'loft' }),
    );
    expect(ids(card.pictures)).toEqual(['tower']);
    expect(card.sections.map((section) => [bookRowName(section.heading.row), ids(section.pictures)])).toEqual([
      ['The hall', ['plan', 'hall']],
      ['The loft', ['loft']],
    ]);
  });

  // Purpose: what the import didn't keep is known as such, so nothing is drawn for it: no words for the picture, another
  // type, an id with a slash, or no `bookPictures` at all (an old pack's place, or a picture the pack lost). A block
  // that has words too is those words, as for every reader.
  it('are drawn only as the import kept them', () => {
    const blocks = ['good', 'wordless', 'plan', '../good', 'gone'].map((picture) => ({ picture }));
    const at = place([kept('good'), kept('wordless', 'art', ' '), kept('plan', 'map'), kept('../good')], ...blocks, { p: 'Words.', picture: 'good' });
    expect(bookPicturesOf(at).map(({ id, kept: found }) => [id, found?.type ?? null])).toEqual([['good', 'art'], ['wordless', null], ['plan', null], ['../good', null], ['gone', null]]);
    expect(bookPicturesOf(place('good', { picture: 'good' }))).toEqual([{ id: 'good', kept: null, heading: 0 }]);
    expect(bookPicturesOf({ gm: { text: 'A damp hut.' } })).toEqual([]);
  });

  // Purpose (hard rule 5): only a crop is never the players'.
  it('may be shown, but for a crop', () => {
    expect(bookPicturesOf(place([kept('hall'), kept('plan', 'crop')], { picture: 'hall' }, { picture: 'plan' }, { picture: 'gone' })).map(mayShow)).toEqual([true, false, true]);
  });
});

describe('a table’s rows', () => {
  const entry = (rows: unknown[]): Entry => ({ kind: 'table', packEntryId: 'tide', name: 'What the tide left', data: { name: 'What the tide left', die: 'd6', rows } });
  const [named] = rowsOf({ tableRef: 'tide' });

  // Purpose (hand-off of #1657): the database finds a table's row by its number in the pack's own list, so a row the
  // app leaves out still counts; without it an eye would show the row after the one the GM tapped.
  it('keeps the pack’s own row numbers, a row the app can’t read counted too', () => {
    const drawn = bookCardTable(named!.block, () => entry([{ min: 1, max: 2, result: 'Rope' }, { note: 'no result' }, { min: 3, max: 6, result: 'A bell' }]));
    expect(drawn?.rows.map(({ at, cells }) => [at, ...cells])).toEqual([[0, '1–2', 'Rope'], [2, '3–6', 'A bell']]);
    expect(drawn).toMatchObject({ title: 'What the tide left', die: 'd6', byRoll: true });
  });

  // Purpose: a table no attached pack has draws nothing.
  it('is nothing where no pack has the table', () => {
    expect(bookCardTable(named!.block, () => null)).toBeNull();
  });

  // Purpose: a table written in the text itself is drawn as written, a link mark in a cell kept for the
  // screen to draw (#2355; bookRowsLinks.test.tsx: never raw).
  it('draws the text’s own table, its cells’ links kept', () => {
    const [row] = rowsOf({ table: { title: 'Drift', columns: ['d6', 'Found'], rows: [['1', '[[item:rope|Rope]]'], ['2', 'Tar']] } });
    expect(bookCardTable(row!.block, () => null)).toMatchObject({ title: 'Drift', byRoll: true, rows: [{ at: 0, cells: ['1', '[[item:rope|Rope]]'] }, { at: 1, cells: ['2', 'Tar'] }] });
  });
});

describe('the name of a row’s eye', () => {
  // Purpose: the eye is named by what the GM reads first in the row, never by the pack's id or its marks.
  it('is the term, the title or the first words', () => {
    const rows = rowsOf({ lead: 'The [[npc:sedge|warden]]', text: 'Words.' }, box('Aside'), { box: [{ p: 'A box with no title at all here.' }] }, { p: 'One two three four five six seven.' }, { p: 'Short words.' }, { list: ['A net'] });
    expect(rows.map(bookRowName)).toEqual(['The warden', 'Aside', 'A box with no title at…', 'One two three four five six…', 'Short words.', 'A net']);
  });
});
