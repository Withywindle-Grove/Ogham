import { describe, expect, it } from 'vitest';
import { changeWords, type SheetChange } from './sheetChanges.ts';

// The words of a sheet change (plan m5b-sheet-revised B6). Invented figures.
function change(extra: Partial<SheetChange> = {}): SheetChange {
  return {
    id: 'change-1',
    campaignId: 'campaign-1',
    actorId: 'actor-wren',
    requesterId: 'user-sam',
    field: 'MUS',
    label: 'Muscle',
    from: 16,
    to: 17,
    status: 'waiting',
    reason: '',
    answeredAt: null,
    createdAt: '2026-11-08T10:00:00Z',
    version: 1,
    ...extra,
  };
}

describe('changeWords', () => {
  // Purpose: the line names the figure and both numbers with an arrow.
  it('reads "Muscle 16 → 17"', () => {
    expect(changeWords(change())).toBe('Muscle 16 → 17');
  });

  // Purpose: with no figure before there is nothing to arrow from.
  it('leaves the figure before out when there was none', () => {
    expect(changeWords(change({ from: null }))).toBe('Muscle 17');
  });
});
