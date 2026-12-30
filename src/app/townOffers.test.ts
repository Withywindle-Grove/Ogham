// Whether a town has shops and services (#2246; docs/specs/town.md, TWN3 and TWN7; twn-18). Invented places only.
//   * a place of the town that offers a shop or a service counts, also one inside another place of the town;
//   * a place outside the town never counts;
//   * the setting's common shops and services count in every town, one made by hand too.
import { describe, expect, it } from 'vitest';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import { townOffers } from './townOffers.ts';

type Read = Parameters<typeof townOffers>[0];
const place = (entryId: string, parentId: string | null, more: Partial<PackPlace> = {}) => ({ packId: 'reed', entryId, name: entryId, key: null, type: 'location', parentId, settlement: false, ...more }) as PackPlace;
const TOWN = place('reedmouth', null, { settlement: true, type: 'area' });
const read = (offers: Record<string, unknown>): Read => ({ entries: Object.entries(offers).map(([id, offer]) => ({ kind: 'location', packId: 'reed', packEntryId: id, name: id, data: { offers: offer } })) }) as unknown as Read;
const common = (kind: string): TownRules => ({ services: [{ id: 'one', name: 'The Tinker', kind, note: '' }], lodgings: [], lifestyles: [] }) as unknown as TownRules;

describe('what a town offers', () => {
  // Purpose: each tile follows its own word, so a town of shops alone still says it has no services, and the reverse.
  it.each([
    ['shop', { shops: true, services: false }],
    ['service', { shops: false, services: true }],
    [['lodging', 'service'], { shops: false, services: true }],
    ['lodging', { shops: false, services: false }],
  ])('a place that offers %j', (offer, expected) => {
    expect(townOffers(read({ loft: offer }), [TOWN, place('loft', 'reedmouth')], TOWN, null)).toEqual(expected);
  });

  // Purpose: a shop out on the marsh is no shop of the town.
  it('leaves out a place that is not in the town', () => {
    expect(townOffers(read({ hut: 'shop' }), [TOWN, place('hut', null)], TOWN, null)).toEqual({ shops: false, services: false });
  });

  // Purpose: what every town of the setting has counts, with no pack's town at all.
  it('counts the setting’s common ones', () => {
    expect(townOffers(read({}), [], null, common('buy'))).toEqual({ shops: true, services: false });
    expect(townOffers(read({}), [], null, common('other'))).toEqual({ shops: false, services: true });
    expect(townOffers(read({}), [], null, null)).toEqual({ shops: false, services: false });
  });
});
