import { describe, expect, it } from 'vitest';
import { withPackTable } from './tableRef.ts';

const table = (entryId: string, packEntryId: string, kind = 'table') => ({ entryId, packEntryId, kind });
const hit = (tableId: string | null) => ({ id: 'hit-1', tableId });

describe('withPackTable', () => {
  // Purpose: the GM's app finds a stored row's table: by the library row's id in the setting's winners, then in a pack's own
  // copy that lost the stack; a row stored before keeps the pack's id.
  it("puts the pack's id back for a library row's id, a losing copy's too, and leaves an older row's pack id", () => {
    const setting = { all: [table('row-1', 'harbour'), table('row-9', 'spell-9', 'spell')], ownEntries: [table('row-1', 'harbour'), table('row-2', 'marsh')] };
    expect(withPackTable(hit('row-1'), setting)).toEqual(hit('harbour'));
    expect(withPackTable(hit('row-2'), setting)).toEqual(hit('marsh'));
    expect(withPackTable(hit('harbour'), setting)).toEqual(hit('harbour'));
    expect(withPackTable(hit('row-9'), setting)).toEqual(hit('row-9'));
  });

  // Purpose: with no table, no setting read yet, or a table the setting lacks, the row is the same object, so nothing draws again.
  it('answers the same row when there is nothing to put back', () => {
    for (const [row, setting] of [[hit(null), { all: [] }], [hit('row-1'), null], [hit('row-1'), { all: [] }]] as const) expect(withPackTable(row, setting)).toBe(row);
  });
});
