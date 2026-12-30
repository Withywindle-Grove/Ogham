// The pack checker's note on a table row that names a creature and brings no stat block (#2368). Every name is invented.
import { describe, expect, it } from 'vitest';
import { sceneFormatNotes } from './pack-scene-format.mjs';
import { tableCreatureNotes } from './pack-table-creatures.mjs';

const pack = (row, table = {}) => ({ tables: [{ id: 'shore', name: 'On the shore', die: 'd6', rows: [{ min: 1, max: 2, ...row }], ...table }] });
const note = (named, verb = 'is') => `tables: "shore" row 1–2: ${named} ${verb} linked or in bold and the row has no stat block; if that is a creature, give the row its statBlockId or statBlockIds.`;

describe("the checker's note on a row's creature with no stat block", () => {
  // Purpose: pack:check gathers this module's notes with the new Scene's others.
  it('is one of the notes on the new Scene’s format', () => {
    expect(sceneFormatNotes(pack({ result: '[[mark:b|Bog lurkers]] wait' }))).toContain(note('"Bog lurkers"'));
  });

  // Purpose: a creature in bold, one linked to its stat block and one linked to a person are each noted, once for a row
  // that names two.
  it('notes a creature in bold or linked, with no stat block', () => {
    expect(tableCreatureNotes(pack({ result: 'Two [[statBlock:lurker|bog lurkers]] wait' }))).toEqual([note('"bog lurkers"')]);
    expect(tableCreatureNotes(pack({ result: '[[npc:hamo|Hamo]] mends a net' }))).toEqual([note('"Hamo"')]);
    expect(tableCreatureNotes(pack({ result: '[[mark:b|Eels]] and [[mark:bi|tide crabs]]' }))).toEqual([note('"Eels", "tide crabs"', 'are')]);
  });

  // Purpose: a row with a stat block in any of the three forms, or with the person it names, is not noted.
  it('is silent for a row that brings its stat block or its person', () => {
    const result = '[[mark:b|Bog lurkers]] wait';
    for (const more of [{ statBlockId: 'lurker' }, { statBlockRef: 'fen:lurker' }, { statBlockIds: ['lurker'] }, { npcId: 'hamo' }]) expect(tableCreatureNotes(pack({ result, ...more })), JSON.stringify(more)).toEqual([]);
  });

  // Purpose: plain words, words in italics or underlined alone, and bold words that link to a thing are no creature; nor
  // is any row of a table that nobody rolls on.
  it('is silent for words that name no creature', () => {
    for (const result of ['A cold mist', '[[mark:iu|A cold mist]]', '[[mark:b|[[item:lantern|A green lantern]]]] on a post']) expect(tableCreatureNotes(pack({ result })), result).toEqual([]);
    expect(tableCreatureNotes(pack({ result: '[[mark:b|Bog lurkers]]' }, { die: undefined }))).toEqual([]);
    expect(tableCreatureNotes({})).toEqual([]);
  });
});
