// What a player's device gets keeps the book's marks and no link (#2367; hard rule 5): the functions of
// 20270102000320_text_2367_marks_for_players.sql, asked directly with the case table the stand-in shares
// (src/testing/textMarkCases.ts). What a player reads through the app is bookMarks.scenario.ts
// (src/testing/scenarios, run on this database by scenarios.test.ts). A local stack or the TEST project; it writes nothing.
//   Purpose:
//   1. A text keeps bold, italic and underline; a link inside, round or across a mark leaves its label and never its id.
//   2. A true name is masked with a mark round it, inside it and across it.
//   3. A block of a place's book text, and a rule's JSON, keep marks in texts, items and cells; a name, a title, a heading, a lead
//      and a table's heads are plain, so the roll's column is still found by its head.
//   4. A link that a pack wrote wrong leaves no id in words that go through private.plain_link_text itself, nor in a heading.
//   5. No one who signs in may call the functions.
import { describe, expect, it } from 'vitest';
import { BROKEN_CASES, MASK_CASES, MASK_FACE, OLD_TOM, TEXT_CASES } from '../../src/testing/textMarkCases.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

const query = <Row>(sql: string): Row[] => JSON.parse(runSql(sqlTarget(), sql)) as Row[];
const quoted = (value: unknown) => `'${(typeof value === 'string' ? value : JSON.stringify(value)).replaceAll("'", "''")}'`;

describe("the book's marks in what players are sent, in the database", () => {
  it('reads each text of the case table as the stand-in does, with no id', () => {
    const read = query<{ said: string }>(`select private.marked_text(t.x) as said from jsonb_array_elements_text(${quoted(TEXT_CASES.map((c) => c.text))}::jsonb) with ordinality t(x, n) order by t.n`);
    expect(read.map((r, n) => ({ says: TEXT_CASES[n]!.says, read: r.said }))).toEqual(TEXT_CASES.map(({ says, read: want }) => ({ says, read: want })));
    expect(JSON.stringify(read)).not.toContain(OLD_TOM);
  }, 60_000);

  // The names of places, hooks and conditions go through private.plain_link_text itself, and a heading through book_block.
  it('leaves no id of a broken link in words that every reader gets plain, nor in a heading', () => {
    const read = query<{ said: string; head: string }>(
      `select private.plain_link_text(t.x) as said, private.book_block(jsonb_build_object('h', t.x)) ->> 'h' as head from jsonb_array_elements_text(${quoted(BROKEN_CASES.map((c) => c.text))}::jsonb) with ordinality t(x, n) order by t.n`,
    );
    expect(read).toEqual(BROKEN_CASES.map((c) => ({ said: c.read, head: c.read.trim() || null })));
    const [mark] = query<{ said: string }>("select private.plain_link_text('a[[mark:b|]]b [[mark:i|wet ]]c') as said");
    expect(mark!.said).toBe('ab wet c');
  }, 60_000);

  it('masks a true name whatever mark is round it, inside it or across it', () => {
    const read = query<{ said: string }>(
      `select private.words_masked(t.x -> 'text', private.name_pattern(t.x ->> 'name'), ${quoted(MASK_FACE)}) #>> '{}' as said from jsonb_array_elements(${quoted(MASK_CASES)}::jsonb) with ordinality t(x, n) order by t.n`,
    );
    expect(read.map((r, n) => ({ says: MASK_CASES[n]!.says, read: r.said }))).toEqual(MASK_CASES.map(({ says, read: want }) => ({ says, read: want })));
  }, 60_000);

  it('keeps marks in texts, items and cells alone, in a block and in a rule', () => {
    const blocks = [
      { h: '[[mark:i|The hall]]' },
      { lead: '[[mark:b|Cold]]', text: '[[mark:i|wet]]' },
      { list: ['[[mark:b|]]', '[[mark:u|one]]'] },
      { table: { title: '[[mark:b|Finds]]', die: 'd6', columns: ['[[mark:b|d6]]', '[[mark:b|What]]'], rows: [[1, '[[mark:b|a cup]]']] } },
      { box: [{ p: '[[mark:b|in a box]]' }], title: '[[mark:b|Box]]' },
    ];
    const table = { table: { title: 'Finds', die: 'd6', columns: ['d6', 'What'], rows: [[1, '[[mark:b|a cup]]']] } };
    const [read] = query<{ blocks: unknown; rule: unknown }>(
      `select (select jsonb_agg(private.book_block(b.x) order by b.n) from jsonb_array_elements(${quoted(blocks)}::jsonb) with ordinality b(x, n)) as blocks, private.plain_link_marks(${quoted({ name: '[[mark:b|Tide]]', text: { blocks: blocks.slice(1, 4) } })}::jsonb) as rule`,
    );
    const lead = { lead: 'Cold', text: '[[mark:i|wet]]' };
    expect(read!.blocks).toEqual([{ h: 'The hall' }, lead, { list: ['[[mark:u|one]]'] }, table, { box: [{ p: '[[mark:b|in a box]]' }], title: 'Box' }]);
    expect(read!.rule).toEqual({ name: 'Tide', text: { blocks: [lead, { list: ['', '[[mark:u|one]]'] }, table] } });
  }, 60_000);

  it('lets nobody who signs in call the functions', () => {
    const open = query<{ fn: string }>(
      "select p.proname as fn from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in ('marked_text', 'book_text', 'book_block', 'plain_link_marks', 'words_masked') and (has_function_privilege('authenticated', p.oid, 'EXECUTE') or has_function_privilege('anon', p.oid, 'EXECUTE'))",
    );
    expect(open).toEqual([]);
  }, 60_000);
});
