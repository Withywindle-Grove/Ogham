// "Places you know", the list's rows (loop 5b piece K1, TC14; page 54-1, 54-5; tn-2, pn-1, trb-2). Pure; invented names.
import { describe, expect, it } from 'vitest';
import { placesYouKnow, shownPictureOf, shownPiecesOf } from './playersTown.ts';
import type { TownRules } from './town.ts';
import type { SceneTownPiece } from './townParts.ts';
import type { SceneTown } from './townPlaces.ts';

const town: SceneTown = {
  group: 1,
  name: 'Reedmouth',
  places: [
    { key: 'place:market', name: 'The Reed Market', kind: 'shop', open: true, mapNumber: '3' },
    { key: 'place:loft', name: 'The Net Loft', kind: 'other', open: true, mapNumber: null },
    { key: 'place:chapel', name: 'The Lantern Chapel', kind: 'other', open: false, mapNumber: '1' },
    { key: 'place:cellar', name: 'The Cellar', kind: 'other', open: true, mapNumber: '10' },
    { key: 'place:annex', name: 'The Annex', kind: 'other', open: true, mapNumber: '1a' },
    { key: 'service:chandler', name: 'The Chandler', kind: 'shop', open: true, mapNumber: null },
    { key: 'service:gone', name: 'A stall long gone', kind: 'shop', open: true, mapNumber: null },
  ],
};
const rules = { services: [{ id: 'chandler', name: 'The Chandler', kind: 'buy', note: '' }], lodgings: [], lifestyles: [] } as unknown as TownRules;
const piece = (entryKey: string, pieceId: string, kind: string, body: string, group = 1): SceneTownPiece => ({ group, placeName: '', entryKey, pieceId, kind, body, lead: kind === 'description' ? '' : 'The lantern' });

describe('placesYouKnow', () => {
  // Purpose (tn-2, 54-1): the map number's order, numbers as numbers ("1a" after "1", "10" after "3"), then the places
  // with no number by name, a setting's shop among them (trb-2); a setting's entry the rules no longer hold is left out.
  it('orders by map number, then by name; drops a setting entry the rules no longer have', () => {
    const rows = placesYouKnow(town, [], rules);
    expect(rows.map((r) => r.title)).toEqual(['1. The Lantern Chapel', '1a. The Annex', '3. The Reed Market', '10. The Cellar', 'The Chandler', 'The Net Loft']);
  });

  // Purpose (54-1, trb-2): a pack's place's line is its first shown piece, the description first in the book's format;
  // the picture is never a line; a setting's shop's line is its kind and it opens nothing; a closed place says so.
  it('gives each row its first shown line, its kind for a setting shop, and closed today', () => {
    const pieces = [piece('place:chapel', 'p1', 'other', 'Brass, green with age.'), piece('place:chapel', 'p2', 'description', 'A squat stone chapel.'), piece('place:market', 'p3', 'picture', '')];
    const rows = placesYouKnow(town, pieces, rules);
    const chapel = rows.find((r) => r.key === 'place:chapel')!;
    expect(chapel).toMatchObject({ line: 'A squat stone chapel.', closed: true, opens: true });
    expect(rows.find((r) => r.key === 'place:market')!.line).toBe('');
    expect(rows.find((r) => r.key === 'service:chandler')).toMatchObject({ line: 'Shop, sells', opens: false, mapNumber: null });
  });

  // Purpose: another group's pieces never reach this group's rows, and no town gives no rows.
  it("keeps to the group's own pieces; no town, no rows", () => {
    expect(placesYouKnow(town, [piece('place:chapel', 'p1', 'description', 'Not yours.', 2)], rules).find((r) => r.key === 'place:chapel')!.line).toBe('');
    expect(placesYouKnow(undefined, [], rules)).toEqual([]);
  });

  // Purpose: the sheet's pieces leave the picture out and put the description first; its picture is the group's own.
  it("reads the sheet's pieces and picture for one place and group", () => {
    const pieces = [piece('place:chapel', 'p1', 'other', 'Brass.'), piece('place:chapel', 'p2', 'description', 'A chapel.'), piece('place:chapel', 'p3', 'picture', '')];
    expect(shownPiecesOf(pieces, 1, 'place:chapel').map((p) => p.id)).toEqual(['p2', 'p1']);
    const pictures = [{ group: 2, entryKey: 'place:chapel', assetId: 'theirs' }, { group: 1, entryKey: 'place:chapel', assetId: 'ours' }];
    expect(shownPictureOf(pictures, 1, 'place:chapel')).toBe('ours');
    expect(shownPictureOf(pictures, 1, 'place:loft')).toBeNull();
  });
});
