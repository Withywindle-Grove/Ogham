// Which boxes of a place's text leave a town's card for full tiles (#2246; docs/specs/town.md, TWN3; twn-7). Invented
// places and people only. In plain words:
//   * a person's box, a group's and a boxed rule leave the card: people first, then groups, then rules, each in the
//     book's order, though the pack mixes them;
//   * a danger box, an item's, a treasure's, a creature's, the read-aloud words and a trap's row stay in the card;
//   * a heading that only tiles stood under goes with them, unless the GM can show the heading itself;
//   * a player's tiles (#2248): each titled box they were sent, and a name that the text says again shows once.
import { describe, expect, it } from 'vitest';
import { allParts, bookCardOf, bookRowName } from './bookCard.ts';
import { bookRowsOf } from './bookRows.ts';
import type { RuleBlock } from '../library/ruleText.ts';
import type { ShownBookRow } from './bookRowShows.ts';
import { bookTilesOf, playersTilesOf, wordsUnderHead } from './bookTiles.ts';
import { playersBookOf } from './playersBook.ts';

type Entry = { kind: string; packEntryId: string; name: string; data: Record<string, unknown> };
const PEOPLE: Entry[] = [
  { kind: 'npc', packEntryId: 'sedge', name: 'Mother Sedge', data: {} },
  { kind: 'npc', packEntryId: 'polers', name: 'The Polers', data: { group: true } },
];
const cardOf = (...blocks: Record<string, unknown>[]) => bookCardOf(bookRowsOf<Entry>({ gm: { text: { blocks } }, rules: [{ id: 'toll', name: 'Bridge toll', text: 'Pay.' }], treasure: [{ text: 'Opal', hoard: 'Tar barrel' }] }, PEOPLE), []);
const box = (title: string, more: Record<string, unknown> = {}) => ({ box: [{ p: 'Words.' }], title, ...more });
const names = (card: ReturnType<typeof cardOf>) => allParts(card).map(({ row }) => bookRowName(row));
const tilesOf = (tiles: ReturnType<typeof bookTilesOf<Entry>>['tiles']) => tiles.map(({ kind, part }) => `${kind}: ${bookRowName(part.row)}`);

describe('the full tiles of a town', () => {
  // Purpose: people, groups and rules leave the card in that order, and a kind keeps the book's order.
  it('takes people, then groups, then rules, each in the book’s order', () => {
    const { card, tiles } = bookTilesOf(cardOf(box('Bridge toll', { tap: { rule: 'toll' } }), box('The Lampers', { group: true }), box('Mother Sedge', { tap: { npc: 'sedge' } }), { p: 'Mud streets.' }, box('The Polers', { tap: { npc: 'polers' } }), box('Night bell')));
    expect(tilesOf(tiles)).toEqual(['person: Mother Sedge', 'group: The Lampers', 'group: The Polers', 'rule: Bridge toll', 'rule: Night bell']);
    expect(names(card)).toEqual(['Mud streets.']);
  });

  // Purpose: what starts a fight, what is given and what is read aloud stay where the GM reads the place.
  it('leaves danger, items, treasure, creatures and read-aloud words in the card', () => {
    const rows = [box('Danger', { tap: { fight: ['lurker'] } }), box('Iron key', { tap: { item: 'key' } }), box('Tar barrel', { tap: { hoard: 'Tar barrel' } }), { ...box('Lurker'), box: [{ statLine: 'Lurker: armour 6.', statBlockId: 'lurker' }] }, box('Arrival', { aloud: true })];
    const { card, tiles } = bookTilesOf(cardOf(...rows));
    expect(tilesOf(tiles)).toEqual([]);
    expect(names(card)).toHaveLength(rows.length);
  });

  // Purpose: a trap opens from its own row, so the row a trap names stays, though it is a boxed rule.
  it('leaves a trap’s row in the card', () => {
    const { card, tiles } = bookTilesOf(cardOf(box('Loose board', { id: 'board' }), box('Night bell', { id: 'bell' })), (row) => row.id === 'board');
    expect(tilesOf(tiles)).toEqual(['rule: Night bell']);
    expect(names(card)).toEqual(['Loose board']);
  });

  // Purpose: no empty heading is left behind; one with an eye stays, as the GM can still show it.
  it('drops a heading that only tiles stood under, and keeps one the GM can show', () => {
    const { card } = bookTilesOf(cardOf({ h: 'Who is here' }, box('Mother Sedge', { tap: { npc: 'sedge' } }), { h: 'The law', id: 'law' }, box('Night bell'), { h: 'The quay' }, { p: 'Tar and rope.' }));
    expect(card.sections.map((section) => bookRowName(section.heading.row))).toEqual(['The law', 'The quay']);
  });

  // Purpose: what the device keeps open is found again by the person or the row, not by a place in a list that changes.
  it('names a tile by its person, else by its row’s id', () => {
    const { tiles } = bookTilesOf(cardOf(box('Night bell', { id: 'bell' }), box('Mother Sedge', { id: 'who', tap: { npc: 'sedge' } })));
    expect(tiles.map((tile) => tile.key)).toEqual(['npc:sedge', 'bell']);
  });
});

describe('the full tiles of a player’s page (#2248)', () => {
  const p = (text: string): RuleBlock => ({ kind: 'p', text });
  const sent = (showId: string, block: RuleBlock, aloud = false): ShownBookRow => ({ showId, block, aloud });
  const boxed = (title: string, blocks: RuleBlock[] = [p('Words.')]): RuleBlock => ({ kind: 'box', title, blocks });

  // Purpose (L1): every titled box they were sent is a tile, a name alone first; nothing says what a box stands for.
  it('takes each titled box, the names alone first, and leaves the words, an aloud box and what stays in the card', () => {
    const { card } = playersBookOf([sent('s1', p('Mud streets.')), sent('s2', boxed('Night bell')), sent('s3', boxed('Arrival'), true), sent('s4', boxed('Humming key')), sent('s5', boxed('Mother Sedge', []))]);
    const key = allParts(card).find(({ row }) => bookRowName(row) === 'Humming key')!;
    const read = playersTilesOf(card, (at) => at === key.at);
    expect(read.tiles.map(({ row }) => bookRowName(row)).sort()).toEqual(['Mother Sedge', 'Night bell']);
    expect(allParts(read.card).map(({ row }) => bookRowName(row)).sort()).toEqual(['Arrival', 'Humming key', 'Mud streets.']);
  });

  // Purpose (F47): a name that the text only says again shows once; a text with other headings, or another name, stays whole.
  it('leaves out a lead that says the head again, and nothing else', () => {
    const lead = (name: string): RuleBlock => ({ kind: 'lead', lead: name, text: 'A herring.' });
    expect(wordsUnderHead('Tolls', [lead('tolls.')])).toEqual([p('A herring.')]);
    for (const blocks of [[lead('Fines')], [lead('Tolls'), lead('Fines')], [p('Tolls are a herring.')]]) expect(wordsUnderHead('Tolls', blocks)).toEqual(blocks);
  });
});
