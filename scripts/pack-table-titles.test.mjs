// The pack checker's notes on the title players read over a table row the GM shows (#2092): a reminder for each table with
// no title for players, and a note for one that can't be used. Every name is invented.
import { describe, expect, it } from 'vitest';
import { sceneFormatNotes } from './pack-scene-format.mjs';
import { tableTitleNotes } from './pack-table-titles.mjs';

const TITLE = 'What the drowned warden stole';
const inText = (table = {}, block = {}) => ({ id: 'pegs', table: { title: TITLE, columns: ['d4', 'Thing'], rows: [['1', 'A wet cloak']], ...table }, ...block });
const byId = (block = {}) => ({ id: 'finds', tableRef: 'thefts', ...block });
const thefts = (more = {}) => ({ id: 'thefts', name: TITLE, die: 'd4', rows: [{ min: 1, max: 4, result: 'A wet cloak' }], ...more });
const place = (id, ...blocks) => ({ id, gm: { text: { blocks } } });
const reminder = (field) => `players read "${TITLE}" and the column heads over each row the GM shows. If the title tells a secret, write a ${field}; if a head does, take the block's id off. The same words again as the ${field} say that you looked.`;
const unusable = (field) => `${field} should be words, 200 characters or fewer, and not kept by gmOnly; until then players get no title over a row the GM shows.`;
const IN_TEXT = 'locations: "hut": gm.text block 1: ';
const BY_ID = 'tables: "thefts" (named in the text of 1 place): ';

describe("the checker's notes on a table's title for players", () => {
  // Purpose: pack:check gathers this module's notes with the new Scene's others.
  it('is one of the notes on the new Scene’s format', () => {
    expect(sceneFormatNotes({ locations: [place('hut', inText())] })).toContain(IN_TEXT + reminder('playerView.title'));
  });

  // Purpose: a table in the text with no title for players (left out, null or blank) is noted; one with
  // a title, the printed words again included, is not.
  it('reminds the writer of a table in the text with no title for players', () => {
    const notes = (table) => tableTitleNotes({ locations: [place('hut', inText(table))] });
    for (const playerView of [undefined, null, {}, { title: null }, { title: ' ' }]) expect(notes({ playerView }), JSON.stringify(playerView)).toEqual([IN_TEXT + reminder('playerView.title')]);
    for (const title of ['In the cloakroom', TITLE, 'x'.repeat(200)]) expect(notes({ playerView: { title } }), title).toEqual([]);
    // An earlier block of the same id that the app can't read (no columns) is no row: the next one is read.
    expect(tableTitleNotes({ locations: [place('hut', inText({ columns: undefined, playerView: { title: 'In the loft' } }), inText())] })).toEqual([`locations: "hut": gm.text block 2: ${reminder('playerView.title')}`]);
    // A link mark in the printed title reads as its label, as players read it.
    expect(notes({ title: `What the [[npc:warden|drowned warden]] stole` })).toEqual([IN_TEXT + reminder('playerView.title')]);
  });

  // Purpose: a table of the pack is noted once, with the number of places that name it, by an old id too.
  it('reminds the writer once of a table of the pack, with the count of places', () => {
    const notes = (table, ...places) => tableTitleNotes({ tables: [table], locations: places });
    expect(notes(thefts(), place('hut', byId()))).toEqual([BY_ID + reminder('playerView.name')]);
    expect(notes(thefts({ replaces: ['old-thefts'] }), place('hut', byId(), byId({ id: 'again' })), place('mill', byId({ tableRef: 'old-thefts' })))).toEqual([
      `tables: "thefts" (named in the text of 2 places): ${reminder('playerView.name')}`,
    ]);
    expect(notes(thefts({ playerView: { name: TITLE } }), place('hut', byId()))).toEqual([]);
  });

  // Purpose: a title for players that can't be used gives players none, and the note says so.
  it('notes a title for players that can’t be used', () => {
    for (const title of [7, ['In the cloakroom'], 'x'.repeat(201)]) {
      expect(tableTitleNotes({ locations: [place('hut', inText({ playerView: { title } }))] }), String(title)).toEqual([IN_TEXT + unusable('playerView.title')]);
      expect(tableTitleNotes({ tables: [thefts({ playerView: { name: title } })], locations: [place('hut', byId())] }), String(title)).toEqual([BY_ID + unusable('playerView.name')]);
    }
    const kept = (more) => tableTitleNotes({ tables: [thefts(more)], locations: [place('hut', byId())] });
    expect(kept({ playerView: { name: 'In the cloakroom' }, gmOnly: ['playerView'] })).toEqual([BY_ID + unusable('playerView.name')]);
    expect(kept({ gmOnly: ['name'] })).toEqual([`${BY_ID}gmOnly keeps the name and there is no playerView.name; players get no title over a row the GM shows.`]);
    expect(kept({ playerView: { name: 'In the cloakroom' }, gmOnly: ['name'] })).toEqual([]);
  });

  // Purpose: a title for players written where the app doesn't read it (the other kind of table's key, or no object) gives
  // players none, and the note names the right key. A table with no name of its own is never named by its id.
  it('notes a title for players under the wrong key', () => {
    const misplaced = (field) => `the title for players goes in ${field} here; until then players get no title over a row the GM shows.`;
    for (const playerView of ['In the cloakroom', { name: 'In the cloakroom' }]) expect(tableTitleNotes({ locations: [place('hut', inText({ playerView }))] }), JSON.stringify(playerView)).toEqual([IN_TEXT + misplaced('playerView.title')]);
    for (const playerView of ['In the cloakroom', { title: 'In the cloakroom' }]) expect(tableTitleNotes({ tables: [thefts({ playerView })], locations: [place('hut', byId())] }), JSON.stringify(playerView)).toEqual([BY_ID + misplaced('playerView.name')]);
    for (const name of [undefined, 'thefts']) expect(tableTitleNotes({ tables: [thefts({ name })], locations: [place('hut', byId())] }), String(name)).toEqual([BY_ID + reminder('playerView.name').replace(`"${TITLE}" and `, '')]);
  });

  // Purpose: no note where the GM can show no row, where players read the table whole, or where the table is another pack's.
  it('says nothing of a table whose rows can’t be shown, an open one, or another pack’s', () => {
    const quiet = [
      inText({}, { id: undefined }),
      inText({}, { id: 'Not An Id' }),
      inText({}, { tap: { fight: ['bog-lurker'] } }),
      { id: 'box', title: 'On the tide', box: [{ p: 'It turns.' }, { ...inText(), id: undefined }, { tableRef: 'thefts' }] },
      byId({ id: undefined }),
      byId({ tableRef: 'another-packs' }),
    ];
    expect(tableTitleNotes({ tables: [thefts()], locations: [place('hut', ...quiet)] })).toEqual([]);
    expect(tableTitleNotes({ tables: [thefts({ gmOnly: false })], locations: [place('hut', byId())] })).toEqual([]);
    const rumours = thefts({ uses: 'world.rumours' });
    expect(tableTitleNotes({ tables: [rumours], rumours: [{ tableId: 'thefts' }], locations: [place('hut', { id: 'p', p: 'Damp.' })] })).toEqual([]);
    for (const nothing of [null, {}, { locations: [{ id: 'hut' }, 7] }]) expect(tableTitleNotes(nothing)).toEqual([]);
  });
});
