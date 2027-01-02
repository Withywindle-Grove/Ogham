// The rows of a town's lists of shops and services (#2256; docs/specs/town.md, TWN3 and TWN7; L2, L5). Invented names only.
//   * a player's lists are made of the names they were sent, and of nothing else;
//   * the town's own places come first, by number as numbers, then the common ones by name;
//   * a common one that the setting on the device does not know stands in no list;
//   * with no coins to change or store, no money changer.
import { describe, expect, it } from 'vitest';
import type { TownRules } from './town.ts';
import { commonInTown, playersLists, withoutChanger } from './townLists.ts';
import type { TownName } from './townNames.ts';

const name = (key: string, more: Partial<TownName> = {}): TownName => ({ key, name: key, mapNumber: null, inKey: false, listed: true, shop: false, service: false, common: key.startsWith('service:'), ...more });
const RULES = { services: [{ id: 'stores', name: 'Stores', kind: 'buy' }, { id: 'coins', name: 'The Coin Table', kind: 'change' }], lodgings: [], lifestyles: [] } as unknown as TownRules;

describe('a player’s lists', () => {
  // Purpose (M85, M86): the order of the drawings; "10" after "9"; one that is both stands in both.
  it('puts the numbered places first, as numbers, then those with none, then the common ones', () => {
    const lists = playersLists(
      [name('service:stores', { shop: true }), name('place:quay', { shop: true, mapNumber: '10' }), name('place:loft', { shop: true, service: true, mapNumber: '9' }), name('place:cart', { shop: true }), name('service:coins', { service: true, name: 'Coin Table' })],
      RULES,
    );
    expect(lists.shops.map((row) => row.key)).toEqual(['place:loft', 'place:quay', 'place:cart', 'service:stores']);
    expect(lists.services.map((row) => row.key)).toEqual(['place:loft', 'service:coins']);
    expect(lists.shops[3]!.common).toMatchObject({ kind: 'buy', counter: 'shop' });
    // The name is the one that was sent.
    expect(lists.services[1]).toMatchObject({ name: 'Coin Table', common: { counter: 'change' } });
  });

  // Purpose (L2): the setting is on every device; what the GM shut is not made of it, and nothing says that there is more.
  it('makes no row of what the setting has and the player was not sent', () => {
    expect(playersLists([], RULES)).toEqual({ shops: [], services: [] });
    expect(playersLists([name('place:chapel')], RULES)).toEqual({ shops: [], services: [] });
  });

  // Purpose: a newer setting than the device has: no row that would open nothing.
  it('leaves out a common one that the setting on the device does not know', () => {
    expect(playersLists([name('service:new', { shop: true })], RULES).shops).toEqual([]);
    expect(playersLists([name('service:stores', { shop: true })], null).shops).toEqual([]);
  });
});

// Purpose (private.town_services): a setting that neither changes coins nor stores them has no money changer in its towns.
it('leaves the money changer out where there is nothing to change', () => {
  expect(commonInTown(RULES, '').map((one) => one.key)).toEqual(['service:stores', 'service:coins']);
  expect(commonInTown(withoutChanger(RULES), '').map((one) => one.key)).toEqual(['service:stores']);
});
