// A player's copy of the setting keeps the book's bold, italic and underline (#2505; hard rule 5): the new functions of
// 20270102000580_text_2505_setting_keeps_marks.sql, asked directly with the case tables the stand-in shares
// (src/testing/textMarkCases.ts). What a player reads through the app is linkMarks.scenario.ts (src/testing/scenarios,
// run on this database by scenarios.test.ts). A local stack or the TEST project; it writes nothing.
//   Purpose:
//   1. A text keeps its style marks and the links a player may open; every other link is its label and its id is nowhere.
//   2. With no link open, a text of the setting reads as a place's text does (private.marked_text).
//   3. In an entry's data a name, a title, a heading, a lead, an id and a table's heads are plain words; a value with no mark is as it was.
//   4. No one who signs in may call the functions.
import { describe, expect, it } from 'vitest';
import { OLD_TOM, OPEN_CASES, OPEN_LINKS, TEXT_CASES } from '../../src/testing/textMarkCases.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

const query = <Row>(sql: string): Row[] => JSON.parse(runSql(sqlTarget(), sql)) as Row[];
const quoted = (value: unknown) => `'${JSON.stringify(value).replaceAll("'", "''")}'`;
const links = (open: readonly string[]) => `array[${open.map((link) => `'${link}'`).join(', ')}]::text[]`;
const readAll = (texts: readonly string[], open: readonly string[]) =>
  query<{ said: string }>(`select private.player_marked_text(t.x, ${links(open)}) as said from jsonb_array_elements_text(${quoted(texts)}::jsonb) with ordinality t(x, n) order by t.n`).map((r) => r.said);

describe("the book's marks in a player's copy of the setting, in the database", () => {
  it('reads each text of the case table as the stand-in does, its open links kept, with no other id', () => {
    const read = readAll(OPEN_CASES.map((c) => c.text), OPEN_LINKS);
    expect(read.map((said, n) => ({ says: OPEN_CASES[n]!.says, read: said }))).toEqual(OPEN_CASES.map(({ says, read: want }) => ({ says, read: want })));
    expect(JSON.stringify(read)).not.toContain(OLD_TOM);
  }, 60_000);

  it('reads a text with no open link in it as a place\'s text reads', () => {
    for (const open of [[], OPEN_LINKS]) {
      expect(readAll(TEXT_CASES.map((c) => c.text), open).map((said, n) => ({ says: TEXT_CASES[n]!.says, read: said }))).toEqual(TEXT_CASES.map(({ says, read: want }) => ({ says, read: want })));
    }
  }, 60_000);

  it("keeps marks in an entry's texts and cells alone, and an unmarked value as it was", () => {
    const text = '[[mark:b|Cold]] by [[mark:i|[[item:silver-key|the key]]]]';
    const entry = { id: '[[mark:b|x]]', name: '[[mark:b|Tide]]', group: '[[mark:i|Fen]]', text: { blocks: [{ title: '[[mark:b|Box]]', box: [{ lead: '[[mark:b|Low]]', text }] }, { h: '[[mark:b|Low water]]' }, { list: [text] }] }, columns: ['[[mark:b|d6]]'], rows: [['1-2', text], [3, null]], [`[[npc:${OLD_TOM}|Kept]]`]: true };
    const plain = { rows: [['1-2', 'Leeches'], []], text: 'No mark [here].', open: {}, none: null, n: 3 };
    const [read] = query<{ entry: unknown; plain: unknown; same: boolean }>(
      `select private.player_marked_data(${quoted(entry)}::jsonb, ${links(OPEN_LINKS)}) as entry, private.player_marked_data(${quoted(plain)}::jsonb, ${links(OPEN_LINKS)}) as plain`,
    );
    expect(read!.entry).toEqual({ id: 'x', name: 'Tide', group: 'Fen', text: { blocks: [{ title: 'Box', box: [{ lead: 'Low', text }] }, { h: 'Low water' }, { list: [text] }] }, columns: ['d6'], rows: [['1-2', text], [3, null]], Kept: true });
    expect(read!.plain).toEqual(plain);
  }, 60_000);

  it('lets nobody who signs in call the functions', () => {
    const open = query<{ fn: string }>(
      "select p.proname as fn from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in ('player_marked_text', 'player_marked_data') and (has_function_privilege('authenticated', p.oid, 'EXECUTE') or has_function_privilege('anon', p.oid, 'EXECUTE'))",
    );
    expect(open).toEqual([]);
  }, 60_000);
});
