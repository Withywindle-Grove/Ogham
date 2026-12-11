// Spec monsters-at-the-table, piece A (MT-1): a row naming a family (07 `statBlockOneOf`, S6-F1 A) is read with its
// kinds beside its creatures, and each kind is resolved against the campaign's packs as a creature is. Invented packs.
import { describe, expect, it } from 'vitest';
import { withRowLinks, type LinkSources } from './rowLinks.ts';
import { readRow, readTable } from './tables.ts';

const sources: LinkSources = {
  packs: [{ packId: 'pack-fen', refId: 'fen-rules' }],
  entries: [
    { kind: 'statBlock', packEntryId: 'reed-drake-hatchling', packId: 'pack-fen' },
    { kind: 'statBlock', packEntryId: 'reed-drake-grown', packId: 'pack-fen' },
  ],
};

describe("a row's one-of kinds", () => {
  // Purpose: the reader returns the kinds in the pack's order beside the row's creatures, and keeps the row's count.
  it('reads the kinds beside the creatures, with the row\'s count', () => {
    const row = readRow({ min: 1, max: 2, result: 'Reed drake', count: '1d4', statBlockOneOf: ['reed-drake-hatchling', 'fen-rules:reed-drake-grown', ' reed-drake-hatchling ', 7, ''] })!;
    expect(row.oneOf).toEqual([
      { ref: 'reed-drake-hatchling', statBlockId: 'reed-drake-hatchling' },
      { ref: 'fen-rules:reed-drake-grown', statBlockId: null },
    ]);
    expect(row.creatures).toEqual([]);
    expect(row.count).toBe('1d4');
  });

  // Purpose: a row that names no family has no kinds, and a value that isn't a list gives none.
  it('gives no kinds when the row names no family', () => {
    expect(readRow({ min: 1, max: 1, result: 'Mudlings', statBlockId: 'mudling' })!.oneOf).toEqual([]);
    expect(readRow({ min: 1, max: 1, result: 'Mudlings', statBlockOneOf: 'mudling' })!.oneOf).toEqual([]);
  });

  // Purpose: each kind is found in the campaign's packs as a creature is; a kind the packs lack has no id, and is kept
  // off the row's missing line, since the card says so in that kind's place.
  it('resolves each kind against the packs, leaving a missing one without an id', () => {
    const table = readTable('fen-encounters', 'Fen encounters', {
      die: 'd6',
      rows: [{ min: 1, max: 6, result: 'Reed drake', count: '1d4', statBlockOneOf: ['reed-drake-hatchling', 'fen-rules:reed-drake-grown', 'mire-zine:reed-drake-elder'] }],
    })!;
    const [row] = withRowLinks(new Map([['fen-encounters', table]]), sources).get('fen-encounters')!.rows;
    expect(row!.oneOf).toEqual([
      { ref: 'reed-drake-hatchling', statBlockId: 'reed-drake-hatchling' },
      { ref: 'fen-rules:reed-drake-grown', statBlockId: 'reed-drake-grown' },
      { ref: 'mire-zine:reed-drake-elder', statBlockId: null },
    ]);
    expect(row!.missing).toEqual([]);
  });
});
