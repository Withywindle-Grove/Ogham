// Which tables a pack's parts open to players (#553; ds4-Fd, Francis, 4 Dec 2026). Invented names only.
import { describe, expect, it } from 'vitest';
import { tablesInRulesParts, withOpenTables } from './openTables.ts';
import { readPackJson } from './packFile.ts';

const PARTS = [
  { id: 'callings', name: 'Callings', kind: 'rules' },
  { id: 'marsh-tools', name: 'Marsh tools', kind: 'toolkit' },
  { id: 'chapel', name: 'The sunk chapel', kind: 'adventure' },
  { id: 'odd', name: 'Odd', kind: 'rulse' },
];
const ROWS = [{ min: 1, max: 2, result: 'A reed flute' }];
const table = (id: string, more: Record<string, unknown> = {}) => ({ id, name: id, die: 'd2', rows: ROWS, ...more });
const packOf = (tables: unknown[], parts: unknown = PARTS) => ({ format: 'tabletop-pack', formatVersion: 4, meta: { name: 'Fen Callings', version: '1' }, parts, tables });
/** Each table's mark as the reader hands it to the database. */
function marks(tables: unknown[], parts: unknown = PARTS): Record<string, unknown> {
  const read = readPackJson(JSON.stringify(packOf(tables, parts)));
  if (!read.ok) throw new Error(read.message);
  return Object.fromEntries(read.pack.entries.filter((e) => e.kind === 'table').map((e) => [e.packEntryId, e.data.gmOnly]));
}

describe('a table in a rules part (#553)', () => {
  // Purpose: a rules part opens a table; a toolkit, an adventure, an unlisted part and no part do not.
  it('opens in a rules part, and in no other', () => {
    expect(
      marks([table('ways', { part: ' callings ' }), table('tools', { part: 'marsh-tools' }), table('crypt', { part: 'chapel' }), table('lost', { part: 'nowhere' }), table('none')]),
    ).toEqual({ ways: false, tools: undefined, crypt: undefined, lost: undefined, none: undefined });
    expect(marks([table('ways', { part: 'callings' })], [])).toEqual({ ways: undefined });
  });

  // Purpose: a part is what the app reads and stores everywhere: an unknown kind is rules, the first of two with one id
  // stands, and one with no valid id is no part. So the reader and the migration, which reads the stored parts, agree.
  it('reads the parts as the app reads them everywhere', () => {
    const twice = [{ id: 'marsh-tools', name: 'Marsh tools', kind: 'toolkit' }, { id: 'marsh-tools', name: 'Again', kind: 'rules' }, { id: 'Not An Id', name: 'Bad', kind: 'rules' }];
    expect(marks([table('typo', { part: 'odd' })])).toEqual({ typo: false });
    expect(marks([table('tools', { part: 'marsh-tools' }), table('bad', { part: 'Not An Id' })], twice)).toEqual({ tools: undefined, bad: undefined });
  });

  // Purpose: what the pack says itself stands, whatever the part: the GM's mark, its own opening mark, and a word it can't mean.
  it("leaves the pack's own word as it is", () => {
    expect(marks([table('shut', { part: 'callings', gmOnly: true }), table('open', { part: 'chapel', gmOnly: false }), table('word', { part: 'callings', gmOnly: 'no' })])).toEqual({ shut: true, open: false, word: 'no' });
  });

  // Purpose: a table that holds something players may not read stays the GM's, and loses nothing.
  it('stays the GM\'s, whole, while it holds something players may not read', () => {
    const treasure = [{ min: 1, max: 2, result: 'A chest', treasure: [{ text: 'Pins', qty: 4 }] }];
    const held = [
      table('hoard', { part: 'callings', rows: treasure }),
      table('ours', { part: 'callings', provenance: 'Ours' }),
      table('titled', { part: 'callings', playerView: { name: 'In the cloakroom' } }),
      table('heard', { part: 'callings', uses: ['world.rumours'] }),
      table('listed', { part: 'callings', gmOnly: ['rows'] }),
      table('row-kept', { part: 'callings', rows: [{ ...ROWS[0], note: 'It lies', gmOnly: ['note'] }] }),
      table('deep-kept', { part: 'callings', rows: [{ ...ROWS[0], parts: [{ text: 'It lies', gmOnly: true }] }] }),
      ...['treasure.itemUse', 'treasure.itemFound', 'treasure.itemReference'].map((use, at) => table(`own-${at}`, { part: 'callings', uses: [use] })),
      table('old-use', { part: 'callings', use: 'treasure.itemUse' }),
    ];
    const read = readPackJson(JSON.stringify(packOf(held)));
    if (!read.ok) throw new Error(read.message);
    const data = Object.fromEntries(read.pack.entries.map((e) => [e.packEntryId, e.data]));
    expect(Object.values(data).some((d) => d.gmOnly === false)).toBe(false);
    expect(data.hoard!.rows).toEqual(treasure);
    expect(data.ours).toMatchObject({ provenance: 'Ours', gmOnly: ['provenance'] });
    expect(Object.keys(data)).toHaveLength(held.length);
  });

  // Purpose: a table that a GM-only panel names stays the GM's, wherever the panel stands and also when an open panel names
  // it too; the table's own opening mark wins, and a table that only an open panel names opens.
  it('stays the GM\'s while a GM-only panel names it', () => {
    const names = (tableId: string, more: Record<string, unknown> = {}) => ({ id: `of-${tableId}`, title: tableId, entries: [{ heading: 'H', text: 'T', tableId }], ...more });
    const ids = ['top', 'top-entries', 'top-source', 'in-set', 'in-option', 'odd-mark', 'by-ref', 'both', 'listed', 'listed-option', 'open-panel', 'said-open'];
    const tables = ids.map((id) => table(id, { part: 'callings', ...(id === 'said-open' ? { gmOnly: false } : {}) }));
    const file = {
      ...packOf(tables),
      gmReference: [names('top', { gmOnly: true }), names('top-entries', { gmOnly: ['entries'] }), names('top-source', { gmOnly: ['source'] }), names('said-open', { gmOnly: true }), names('both'), names('open-panel')],
      rulesSets: [
        {
          id: 'fen', name: 'Fen',
          gmReference: [names('in-set', { gmOnly: true }), names('odd-mark', { gmOnly: 'yes' }), names('both', { gmOnly: true }), { id: 'r', title: 'R', gmOnly: true, entries: [{ heading: 'H', text: [{ tableRef: 'fen-pack:by-ref' }] }] }],
          byOption: { 'hard=on': { gmReference: [names('in-option', { gmOnly: true })] } },
        },
        { id: 'weir', name: 'Weir', gmOnly: ['gmReference'], gmReference: [names('listed')] },
        { id: 'rail', name: 'Rail', gmOnly: ['byOption'], gmReference: [names('open-panel')], byOption: { 'hard=on': { gmReference: [names('listed-option')] } } },
      ],
    };
    const opened = (withOpenTables(file).tables as { id: string; gmOnly?: unknown }[]).filter((t) => t.gmOnly === false).map((t) => t.id);
    expect(opened).toEqual(['top-source', 'open-panel', 'said-open']);
  });

  // Purpose: the file given is not changed, and one with nothing to open comes back as it is.
  it('changes no file it is given', () => {
    const file = packOf([table('ways', { part: 'callings' })]);
    expect((withOpenTables(file).tables[0] as { gmOnly?: unknown }).gmOnly).toBe(false);
    expect(file.tables[0]).not.toHaveProperty('gmOnly');
    const shut = packOf([table('none')]);
    expect(withOpenTables(shut)).toBe(shut);
    expect(tablesInRulesParts(null)).toEqual([]);
  });
});
