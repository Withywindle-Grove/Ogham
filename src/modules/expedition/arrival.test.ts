// The settlement the party has reached (STL4, #1142; ts-4): pure. Invented names only.
import { describe, expect, it } from 'vitest';
import { arrivalKey, settlementReached } from './arrival.ts';

const place = (id: string, name: string, mark: { settlement?: boolean; safety?: 'safe' | 'hostile' } = {}) => ({
  id,
  campaign_id: 'c',
  name,
  description: '',
  version: 1,
  safety: mark.safety ?? null,
  // The pack's mark, as a place made from a pack's settlement keeps it (its size).
  settlement: mark.settlement ? { size: 'village' } : null,
});
const visit = (group: number, placeId: string | null) => ({ group_number: group, place_id: placeId, expedition_id: 'trip' });

describe('settlementReached (ts-4)', () => {
  const fenwick = place('fen', 'Fenwick', { settlement: true });
  const quay = place('quay', 'Quay Gate', { safety: 'safe' });
  const mill = place('mill', 'The Old Mill');

  // Purpose: the party at a settlement (the pack's mark, or Safe from before the ruling) names it; elsewhere, none.
  it('names the settlement every group stands at, and none elsewhere', () => {
    expect(settlementReached([visit(1, 'fen')], [fenwick, mill])?.name).toBe('Fenwick');
    expect(settlementReached([visit(1, 'quay')], [quay])?.name).toBe('Quay Gate');
    expect(settlementReached([visit(1, 'mill')], [fenwick, mill])).toBeNull();
    expect(settlementReached([], [fenwick])).toBeNull();
    expect(settlementReached([visit(1, null)], [fenwick])).toBeNull();
  });

  // Purpose: each group's newest visit counts, and a split party arrives only when every group stands at the same one.
  it("reads each group's newest visit, and a split party only when all stand at one settlement", () => {
    expect(settlementReached([visit(1, 'mill'), visit(1, 'fen')], [fenwick, mill])?.name).toBeUndefined();
    expect(settlementReached([visit(1, 'fen'), visit(1, 'mill')], [fenwick, mill])?.name).toBe('Fenwick');
    expect(settlementReached([visit(1, 'fen'), visit(2, 'mill')], [fenwick, mill])).toBeNull();
    expect(settlementReached([visit(1, 'fen'), visit(2, 'quay')], [fenwick, quay])).toBeNull();
    expect(settlementReached([visit(1, 'fen'), visit(2, 'fen')], [fenwick])?.name).toBe('Fenwick');
  });

  // Purpose: Not now is kept for one expedition and one place.
  it('keys Not now by the expedition and the place', () => {
    expect(arrivalKey('trip', 'fen')).toBe('trip:fen');
    expect(arrivalKey('trip', 'fen')).not.toBe(arrivalKey('trip-2', 'fen'));
  });
});
