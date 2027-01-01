// @vitest-environment jsdom
// Where a group on an expedition stands in a town, and what that place offers (useGroupSpot.ts; the last review, 6 and the
// small points). Every name is invented.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { TownName } from '../modules/expedition/townNames.ts';
import { useGroupSpot } from './useGroupSpot.ts';

/** The keys of the places that the database answers for, by what it is asked; null: the read fails. */
let inns: readonly string[] | null = [];
let shops: readonly string[] = [];
/** How often the campaign's kept rules were forgotten (`useRulesEpoch`). */
let epoch = 0;
vi.mock('./campaignSetting.ts', () => ({ useRulesEpoch: () => epoch }));
const answers = (keys: readonly string[] | null, key: string) => (keys === null ? null : keys.includes(key) ? { name: key } : undefined);
vi.mock('../modules/requests/townInn.ts', () => ({ loadOpenInn: async (_: unknown, { key }: { key: string }) => (answers(inns, key) === null ? null : { inn: answers(inns, key) ?? null }) }));
vi.mock('../modules/requests/townShops.ts', () => ({ loadOpenShop: async (_: unknown, { key }: { key: string }) => ({ shop: answers(shops, key) ?? null }) }));
vi.mock('../modules/requests/townServices.ts', () => ({ loadOpenServices: async () => ({ services: null }) }));

const row = (key: string, name: string, shop = false): TownName => ({ key, name, mapNumber: null, inKey: false, listed: true, shop, service: false, common: false });
const spotAt = (names: readonly TownName[], place: string) => renderHook(() => useGroupSpot({} as Db, { campaignId: 'camp', who: 'wren', place, names }));

beforeEach(() => {
  inns = [];
  shops = [];
});
afterEach(cleanup);

describe('the place where a group stands in a town', () => {
  // Purpose: two places have one name. The name alone can't tell them apart, so the database, which answers only for the
  // place where the character stands, picks the row; the other one's shop is not offered.
  it('picks the one of two places with one name where the character stands', async () => {
    inns = ['place:eel-two'];
    const { result } = spotAt([row('place:eel-one', 'The Eel', true), row('place:eel-two', 'The Eel')], 'The Eel');
    await waitFor(() => expect(result.current.spot).toEqual({ key: 'place:eel-two', name: 'The Eel', offers: ['lodging'] }));
  });

  // Purpose: a pack's update, or its Undo, gives the place rooms while the party stands there: the tile comes without the
  // page being opened again, and until the answer is in, and where it fails, the page keeps what it knew.
  it('asks again when the rules are read anew, and keeps what it knew until then', async () => {
    shops = ['place:eel'];
    const { result, rerender } = spotAt([row('place:eel', 'The Eel', true)], 'The Eel');
    const rulesChange = () => {
      epoch += 1;
      rerender();
    };
    const shop = { key: 'place:eel', name: 'The Eel', offers: ['shop'] };
    await waitFor(() => expect(result.current.spot).toEqual(shop));

    inns = null;
    rulesChange();
    expect(result.current.spot).toEqual(shop);
    await act(async () => {});
    expect([result.current.spot, result.current.failed]).toEqual([shop, false]);

    inns = ['place:eel'];
    rulesChange();
    await waitFor(() => expect(result.current.spot).toEqual({ ...shop, offers: ['shop', 'lodging'] }));
  });
});
