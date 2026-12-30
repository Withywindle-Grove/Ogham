// What the GM's lists of a town's shops and services hold (#2246, #2256; docs/specs/town.md, TWN3 and TWN7; twn-18). Invented
// places only.
//   * a place of the town that offers a shop or a service counts, also one with a merchant and no word of the pack on it;
//   * a place outside the town never counts;
//   * the setting's common shops and services count in every town, one made by hand too; a thing to do is in no list;
//   * a common one stands only in the sizes of town that have it.
import { describe, expect, it } from 'vitest';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import type { TownLists } from '../modules/expedition/townLists.ts';
import { commonOf, offersAt, townLists } from './townOffers.ts';

type Read = Parameters<typeof townLists>[0];
const place = (entryId: string, parentId: string | null, more: Partial<PackPlace> = {}) => ({ packId: 'reed', entryId, name: entryId, key: null, type: 'location', parentId, settlement: false, ...more }) as PackPlace;
const TOWN = place('reedmouth', null, { settlement: true, type: 'area' });
const entry = (kind: string, id: string, data: Record<string, unknown>) => ({ kind, packId: 'reed', packEntryId: id, name: id, data });
const read = (...entries: ReturnType<typeof entry>[]): Read => ({ entries }) as unknown as Read;
const common = (kind: string, more: Record<string, unknown> = {}): TownRules => ({ services: [{ id: 'one', name: 'The Tinker', kind, note: '', ...more }], lodgings: [], lifestyles: [] }) as unknown as TownRules;
const keys = ({ shops, services }: TownLists) => ({ shops: shops.map((row) => row.key), services: services.map((row) => row.key) });

describe('what a town offers', () => {
  // Purpose: each list follows its own word, so a town of shops alone still has no services, and the reverse.
  it.each([
    ['shop', { shops: ['place:loft'], services: [] }],
    ['service', { shops: [], services: ['place:loft'] }],
    [['lodging', 'service'], { shops: [], services: ['place:loft'] }],
    [['shop', 'service'], { shops: ['place:loft'], services: ['place:loft'] }],
    ['lodging', { shops: [], services: [] }],
  ])('a place that offers %j', (offers, expected) => {
    expect(keys(townLists(read(entry('location', 'loft', { offers })), [TOWN, place('loft', 'reedmouth')], TOWN, []))).toEqual(expected);
  });

  // Purpose: a shop out on the marsh is no shop of the town.
  it('leaves out a place that is not in the town', () => {
    expect(keys(townLists(read(entry('location', 'hut', { offers: 'shop' })), [TOWN, place('hut', null)], TOWN, []))).toEqual({ shops: [], services: [] });
  });

  // Purpose: an older pack names the merchant's place and says nothing on the place; its own word on the place wins over that.
  it('takes a place with a merchant as a shop where the pack says nothing of it', () => {
    const merchant = entry('shop', 'moss', { locationId: 'loft' });
    expect(offersAt(read(entry('location', 'loft', {}), merchant), place('loft', 'reedmouth'))).toEqual(['shop']);
    expect(offersAt(read(entry('location', 'loft', { offers: 'service' }), merchant), place('loft', 'reedmouth'))).toEqual(['service']);
    expect(offersAt(read(entry('location', 'loft', {})), place('loft', 'reedmouth'))).toEqual([]);
  });

  // Purpose: what every town of the setting has counts, with no pack's town at all; a thing to do is no service with a pop-up.
  it.each([
    ['buy', { shops: ['service:one'], services: [] }],
    ['sell', { shops: ['service:one'], services: [] }],
    ['identify', { shops: [], services: ['service:one'] }],
    ['change', { shops: [], services: ['service:one'] }],
    ['other', { shops: [], services: [] }],
  ])('counts a common one of kind %s', (kind, expected) => {
    expect(keys(townLists(read(), [], null, commonOf(read(), null, common(kind))))).toEqual(expected);
  });

  // Purpose (ts-39): the size is the pack's word for the town, else the campaign's; a town with no size has every one.
  it('has a common one only in the sizes of town that have it', () => {
    const rules = common('buy', { sizes: ['Large Town'] });
    const sized = (size: string) => read(entry('location', 'reedmouth', { settlement: { size } }));
    expect(commonOf(sized('large town'), TOWN, rules, 'hamlet')).toHaveLength(1);
    expect(commonOf(sized('hamlet'), TOWN, rules, 'large town')).toEqual([]);
    expect(commonOf(read(), null, rules, 'hamlet')).toEqual([]);
    expect(commonOf(read(), null, rules)).toHaveLength(1);
  });
});
