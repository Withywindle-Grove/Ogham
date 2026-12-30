// What a player's place card draws (#1688; page 97, 97-P2, 97-P22). Invented words only. What it checks, in plain words:
//   * the shown rows stand in the card's order, with no eye and nothing to tap, and a name is marked only where it names
//     another row that is shown;
//   * a table's shown rows stand in one table;
//   * shared sections: the place's own, then those of the places it sits in, nearest first; other places' last, the
//     unnamed one at the end;
//   * the places visited as a tree: a place that only holds others can be opened and never read.
import { describe, expect, it } from 'vitest';
import type { RuleBlock } from '../library/ruleText.ts';
import type { Json } from '../../core/database.types.ts';
import { allParts } from './bookCard.ts';
import { readShownBookRows, type ShownBookRow, type ShownBookRowSent } from './bookRowShows.ts';
import type { VisitedPlace } from './exploration.ts';
import { readSharedKnowledge } from './placeKnowledge.ts';
import { ancestorsOf, placesInside } from './placeTree.ts';
import { knowledgeAt, playersBookOf, visitedTreeOf } from './playersBook.ts';

const row = (showId: string, block: RuleBlock, aloud = false): ShownBookRow => ({ showId, block, aloud });
const p = (text: string): RuleBlock => ({ kind: 'p', text });
const drawn = (rows: ShownBookRow[]) => allParts(playersBookOf(rows).card).map(({ row: r }) => r.block);

describe('the shown rows as the card sets them out', () => {
  // Purpose (hard rule 5): no row carries an id or a tap to the card, so no eye and no button can be drawn from it.
  it('gives no row an id or a tap', () => {
    const { card } = playersBookOf([row('s1', p('Black piles.'), true), row('s2', { kind: 'box', title: 'Odo Marsh', blocks: [p('A tired smuggler.')] })]);
    expect(card.parts.map(({ row: r }) => [r.id, r.tap])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  // Purpose (97-P2): the read-aloud words first, then the narrative with its lists, the boxes, the tables, as the GM's card.
  it('keeps the order of the GM’s card', () => {
    const rows = [
      row('box', { kind: 'box', title: 'Slick planks', blocks: [p('Anyone who runs here slides.')] }),
      row('lead', { kind: 'lead', lead: 'Ferryman', text: 'Drowsy.' }),
      row('list', { kind: 'list', items: ['Wants: a dry bed.'], numbered: false }),
      row('aloud', p('Black piles.'), true),
    ];
    const { card, showIds } = playersBookOf(rows);
    expect(card.parts.map((part) => showIds[part.at]![0])).toEqual(['aloud', 'lead', 'box']);
    expect(card.parts[1]!.under.map((u) => showIds[u.at]![0])).toEqual(['list']);
  });

  // Purpose (97-P2; #2081): a box that carries an entry's name stands after the place's rules, as on the GM's card, and
  // says so to the card; a box with no mark says nothing, so a trap's box can't be told from a rule's.
  it('puts the boxes of people, items and creatures after the rules', () => {
    const { card, showIds } = playersBookOf([
      { ...row('person', { kind: 'box', title: 'Odo Marsh', blocks: [p('A tired smuggler.')] }), named: true },
      row('rule', { kind: 'box', title: 'Slick planks', blocks: [p('Anyone who runs here slides.')] }),
      row('trap', { kind: 'box', title: 'Rotten board', blocks: [p('It gives way.')] }),
    ]);
    expect(card.parts.map((part) => [showIds[part.at]![0], part.row.named])).toEqual([
      ['rule', undefined],
      ['trap', undefined],
      ['person', true],
    ]);
  });

  // Purpose (#2058): the mark is read from the words the database sends, beside the block, and only where it says so.
  it('reads the mark of an entry’s name from the words sent', () => {
    const sent = (show_id: string, block: Json): ShownBookRowSent => ({ group_number: 1, place_id: 'jetty', place_name: 'The jetty', show_id, words: { blocks: [block] } });
    const [place] = readShownBookRows([
      sent('box', { title: 'Odo Marsh', box: [{ p: 'A tired smuggler.' }], named: true }),
      sent('name', { h: 'Tide crab', named: true }),
      sent('rule', { title: 'Slick planks', box: [{ p: 'Anyone who runs here slides.' }] }),
    ]);
    expect(place!.rows.map((r) => [r.showId, r.block.kind, r.named])).toEqual([
      ['box', 'box', true],
      ['name', 'h', true],
      ['rule', 'box', undefined],
    ]);
  });

  // Purpose (#2058): a box of which only the name may be read stands with the boxes, not as a heading over the rows after
  // it, and its name is marked in the other rows; a heading with no mark still starts a part of the text.
  it('takes a name left alone for a box', () => {
    const crab: ShownBookRow = { ...row('crab', { kind: 'h', text: 'Tide crab' }), named: true };
    const says = row('says', p('A tide crab clicks under the ladder.'));
    expect(drawn([crab, says])).toEqual([p('A [[rule:shown|tide crab]] clicks under the ladder.'), { kind: 'box', title: 'Tide crab', blocks: [] }]);
    const heading = row('part', { kind: 'h', text: 'Under the deck' });
    expect(drawn([heading, says])).toEqual([heading.block, says.block]);
  });

  // Purpose: a list right after a name left alone goes with it below the rules, as after a whole box on the GM's card.
  it('keeps a list with the name left alone before it', () => {
    const { card, showIds } = playersBookOf([
      { ...row('crab', { kind: 'h', text: 'Tide crab' }), named: true },
      row('list', { kind: 'list', items: ['Clicks when it is hungry.'], numbered: false }),
      row('rule', { kind: 'box', title: 'Slick planks', blocks: [p('Anyone who runs here slides.')] }),
    ]);
    expect(card.parts.map((part) => showIds[part.at]![0])).toEqual(['rule', 'crab', 'list']);
  });

  // Purpose (SB4): the spark stands before a box's title, or the title left alone of a box, only where the read says the
  // group knows its item is magic; a paragraph that only mentions the item gets none.
  it('marks the boxes of an item known to be magic', () => {
    const { sparks } = playersBookOf([
      { ...row('mention', p('A boathook leans on the rail.'), true), spark: true },
      row('plain', { kind: 'box', title: 'Rope', blocks: [p('Wet.')] }),
      { ...row('box', { kind: 'box', title: 'Boathook', blocks: [p('It hums.')] }), spark: true },
      { ...row('name', { kind: 'h', text: 'Boathook' }), spark: true },
    ]);
    expect([...sparks]).toEqual([2, 3]);
  });

  // Purpose (p2p-24; hard rule 5): the read-aloud words mark a name only while the row it names is shown too; nothing
  // tells a player that "straw" has a row of its own that they were not shown.
  it('marks a name of a shown row and of no other', () => {
    const says = p('Something glints in the straw by the ferryman.');
    const ferryman = row('f', { kind: 'lead', lead: 'Ferryman', text: 'The ferryman is drowsy.' });
    expect(drawn([row('a', says, true)])).toEqual([says]);
    expect(drawn([row('a', says, true), ferryman])).toEqual([p('Something glints in the straw by the [[rule:shown|ferryman]].'), ferryman.block]);
  });

  // Purpose (97-P2): a row's own words, its list, a box's words and a table's name mark the other rows' names too, and no
  // row its own.
  it('marks the names of the other rows in every row', () => {
    const ferryman: RuleBlock = { kind: 'lead', lead: 'Ferryman', text: 'The ferryman has a drowned lantern. Roll on What rises.' };
    const wants: RuleBlock = { kind: 'list', items: ['Wants: his drowned lantern.'], numbered: false };
    const lantern: RuleBlock = { kind: 'box', title: 'Drowned lantern', blocks: [p('A drowned lantern the ferryman lost.')] };
    const rises: RuleBlock = { kind: 'table', title: 'What rises', die: null, columns: [''], rows: [['Nothing.']] };
    const { card } = playersBookOf([row('f', ferryman), row('w', wants), row('l', lantern), row('t', rises)]);
    expect(card.parts.flatMap((part) => [part.row.block, ...part.under.map((list) => list.row.block)])).toEqual([
      { ...ferryman, text: 'The ferryman has a [[rule:shown|drowned lantern]]. Roll on [[rule:shown|What rises]].' },
      { ...wants, items: ['Wants: his [[rule:shown|drowned lantern]].'] },
      { ...lantern, blocks: [p('A drowned lantern the [[rule:shown|ferryman]] lost.')] },
      rises,
    ]);
  });

  // Purpose (#2366): once any shown row has the book's own bold, italic or underlined words, the app marks no name itself:
  // no look that the book does not have, and no name found inside a mark's signs.
  it('marks no name beside the book’s own styles', () => {
    const says = p('A [[mark:b|low hall]] by the ferryman.');
    const plain = p('The ferryman is drowsy.');
    expect(drawn([row('a', says, true), row('b', { kind: 'lead', lead: 'Ferryman', text: 'Asleep.' }), row('c', plain), row('d', { kind: 'lead', lead: 'Mark', text: 'A post.' })]).filter((block) => block.kind === 'p')).toEqual([says, plain]);
  });

  // Purpose: a name with the mark's own signs in it stays plain, so no sign reaches the screen.
  it('leaves a name with brackets unmarked', () => {
    const says = p('The [old] bell rings.');
    expect(drawn([row('a', says, true), row('b', { kind: 'lead', lead: '[old] bell', text: 'Green.' })])[0]).toEqual(says);
  });

  // Purpose: the GM shows a table row by row; a player reads its shown rows in one table, each show kept for its glow,
  // and another table beside it stays its own.
  it('puts a table’s shown rows in one table', () => {
    const rises = (cell: string, title = 'What rises'): RuleBlock => ({ kind: 'table', title, die: null, columns: [''], rows: [[cell]] });
    const { card, showIds } = playersBookOf([row('r1', rises('Nothing.')), row('r2', rises('Silver eels.')), row('d1', rises('A boot.', 'What drifts by'))]);
    expect(card.parts.map(({ row: r }) => (r.block.kind === 'table' ? [r.block.title, r.block.rows] : null))).toEqual([
      ['What rises', [['Nothing.'], ['Silver eels.']]],
      ['What drifts by', [['A boot.']]],
    ]);
    expect(showIds).toEqual([['r1', 'r2'], ['d1']]);
  });

  // Purpose: nothing shown gives a card with nothing in it.
  it('is empty with nothing shown', () => {
    expect(playersBookOf([])).toEqual({ card: { pictures: [], parts: [], sections: [], sources: [] }, showIds: [], sparks: new Set() });
  });
});

describe('where the shared Knowledge stands', () => {
  const shared = (id: string, place: string) => ({ group_number: 1, share_id: id, place_name: place, heading: id, body: 'Words.', shared_clock: 0 });
  const sections = readSharedKnowledge([shared('unknown', ''), shared('island', 'Saltwick Island'), shared('mill', 'The Sunken Mill'), shared('jetty', 'The jetty'), shared('harbour', 'The Drowned Harbour')]);

  // Purpose: the place's own sections first, then the places it sits in, nearest first; a section of another place after
  // them under its name; the one whose place the group doesn't know last, with no name (#1924).
  it('puts the nearest first, other places after, the unnamed last', () => {
    const { here, elsewhere } = knowledgeAt(sections, ['The jetty', 'The Drowned Harbour', 'Saltwick Island']);
    expect(here.map((s) => s.id)).toEqual(['jetty', 'harbour', 'island']);
    expect(elsewhere.map((e) => [e.placeName, e.sections.map((s) => s.id)])).toEqual([
      ['The Sunken Mill', ['mill']],
      ['', ['unknown']],
    ]);
  });

  // Purpose: a group at no place takes no unnamed section for its own place's.
  it('never takes an unnamed section for the place’s own', () => {
    const { here, elsewhere } = knowledgeAt(sections, ['']);
    expect(here).toEqual([]);
    expect(elsewhere.at(-1)!.placeName).toBe('');
  });

  // Purpose: a place inside one of the same name has its sections once.
  it('gives a section once where two places share a name', () => {
    expect(knowledgeAt(sections, ['The jetty', 'The jetty']).here.map((s) => s.id)).toEqual(['jetty']);
  });
});

describe('the places visited, as a tree', () => {
  const ISLAND = { at: 5, name: 'Saltwick Island', kind: 'region' };
  const HARBOUR = { at: 6, name: 'The Drowned Harbour', kind: 'area' };
  const visit = (at: number, placeId: string, name: string, more: Partial<VisitedPlace> = {}): VisitedPlace => ({ group: 1, at, placeId, name, kind: 'location', above: [], ...more });
  const tree = visitedTreeOf([visit(1, 'wreck', 'The wreck', { above: [ISLAND, HARBOUR] }), visit(2, 'jetty', 'The jetty', { above: [ISLAND, HARBOUR] }), visit(3, 'cellar', 'The cellar stair')]);

  // Purpose (97-P22): the trail of a place, and under each holder only the places visited, by name, with no map number (#2045).
  it('lists under a place only those visited', () => {
    const jetty = tree.placeOf('jetty')!;
    const [harbour, island] = ancestorsOf(tree.places, jetty);
    expect([harbour!.name, island!.name]).toEqual(['The Drowned Harbour', 'Saltwick Island']);
    expect(placesInside(tree.places, harbour!).map((x) => [x.key, x.name])).toEqual([
      [null, 'The jetty'],
      [null, 'The wreck'],
    ]);
    expect(placesInside(tree.places, island!).map((x) => x.name)).toEqual(['The Drowned Harbour']);
  });

  // Purpose: two places above of one name that sit in the same place stay two, each with its own rooms.
  it('keeps two holders of one name apart', () => {
    const cellar = (at: number) => ({ at, name: 'Cellar', kind: 'floor' });
    const { places, placeOf } = visitedTreeOf([visit(1, 'a', 'The vat', { above: [cellar(3)] }), visit(2, 'b', 'The well', { above: [cellar(4)] })]);
    expect(placesInside(places, ancestorsOf(places, placeOf('a')!)[0]!).map((x) => x.name)).toEqual(['The vat']);
    expect(placesInside(places, ancestorsOf(places, placeOf('b')!)[0]!).map((x) => x.name)).toEqual(['The well']);
  });

  // Purpose: a place that only holds others was never visited: it has no id to read it by.
  it('gives a campaign id to a place visited alone', () => {
    const [harbour] = ancestorsOf(tree.places, tree.placeOf('jetty')!);
    expect(tree.placeIdOf(harbour!)).toBeNull();
    expect(tree.placeIdOf(tree.placeOf('wreck')!)).toBe('wreck');
    expect(tree.placeOf('harbour')).toBeNull();
  });

  // Purpose: a place visited that holds another visited place is one place in the tree, whichever came first, though its
  // own row names nothing above it (nothing of it is shown yet).
  it('puts a visited place that holds another where the other’s row says', () => {
    const both = visitedTreeOf([visit(1, 'tower', 'The Gull Tower', { kind: 'area' }), visit(2, 'hall', 'Gate hall', { above: [ISLAND, { at: 1, name: 'The Gull Tower', kind: 'area' }] })]);
    expect(both.places).toHaveLength(3);
    const [tower, island] = ancestorsOf(both.places, both.placeOf('hall')!);
    expect(tower).toBe(both.placeOf('tower'));
    expect(island!.name).toBe('Saltwick Island');
  });
});
