// @vitest-environment jsdom
// When the rings of the caller's open map change (#2390; the review of 2026-12-30): the map stays open while the party
// moves, so spots read for one list must never be drawn for the next. Invented places.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MapWay } from '../modules/expedition/placeMap.ts';
import { useMapRings } from './PlayersMapRings.tsx';
import { PlayersSuggestionsContext, type MapSuggestView, type PlayersSuggestionsView } from './playersSuggestions.ts';

afterEach(cleanup);

/** The caller's map whose one way, the same way at both its ends, leads to `place`; each ask for the spots waits for `answer`. */
function openAt(first: string, { wayless = false } = {}) {
  const asks: ((spots: MapWay[] | null) => void)[] = [];
  const loadSpots = () => new Promise<readonly MapWay[] | null>((done) => void asks.push(done));
  let place = first;
  let reads = 0;
  const wrapper = ({ children }: { children: ReactNode }) => {
    const map: MapSuggestView = { at: `across from ${place}`, asOf: reads, ways: wayless ? [] : [{ way: { routeId: 'causeway', by: 'walk' }, place, words: '1 turn' }], loadSpots, send: () => true };
    return <PlayersSuggestionsContext.Provider value={{ map } as PlayersSuggestionsView}>{children}</PlayersSuggestionsContext.Provider>; // the hook reads `map` alone
  };
  const { result, rerender } = renderHook(() => useMapRings(), { wrapper });
  return {
    rings: () => result.current.rings.map((ring) => [ring.name, ring.x]),
    here: () => result.current.here?.x ?? null,
    answer: (spots: MapWay[] | null) => act(async () => asks.shift()!(spots)),
    asked: () => asks.length,
    readAgain: () => {
      reads += 1;
      rerender();
    },
    moveTo: (next: string) => {
      place = next;
      rerender();
    },
  };
}
const at = (x: number): MapWay[] => [{ groupNumber: 1, routeId: 'causeway', x, y: 50 }];

describe("the rings of the caller's open map after a move", () => {
  // Purpose: the way back is the same way with another end, so the old spot is never drawn under the new name.
  it('has no ring until the new list has its own spots', async () => {
    const map = openAt('The mill');
    await map.answer(at(20));
    expect(map.rings()).toEqual([['The mill', 20]]);
    map.moveTo('The landing');
    expect(map.rings()).toEqual([]);
    await waitFor(() => expect(map.asked()).toBe(1));
    await map.answer(at(80));
    expect(map.rings()).toEqual([['The landing', 80]]);
  });

  // Purpose (Francis, 2026-12-30): the party's own place has its ring where no way leads on too, and after a move from
  // one such place to another the old ring is not drawn.
  it("marks the party's own place, with no way on too, and never the last one", async () => {
    const own = (x: number): MapWay[] => [{ groupNumber: 1, routeId: null, x, y: 50 }];
    const map = openAt('The mill', { wayless: true });
    await map.answer(own(30));
    expect([map.here(), map.rings()]).toEqual([30, []]);
    map.moveTo('The landing');
    expect(map.here()).toBeNull();
    await waitFor(() => expect(map.asked()).toBe(1));
    await map.answer(own(70));
    expect(map.here()).toBe(70);
  });

  // Purpose: a place shown only after the party came gets its ring when the page reads the place again, the list the same;
  // until that answer the rings stay as they are.
  it('asks again with each new read of the place', async () => {
    const map = openAt('The mill', { wayless: true });
    await map.answer([]);
    expect(map.here()).toBeNull();
    map.readAgain();
    await waitFor(() => expect(map.asked()).toBe(1));
    await map.answer([{ groupNumber: 1, routeId: null, x: 30, y: 50 }]);
    expect(map.here()).toBe(30);
    map.readAgain();
    await waitFor(() => expect(map.asked()).toBe(1));
    expect(map.here()).toBe(30);
  });

  // Purpose: a read that fails after a move leaves no ring, not the last place's.
  it('has no ring when the spots can’t be read again', async () => {
    const map = openAt('The mill');
    await map.answer(at(20));
    map.moveTo('The landing');
    await waitFor(() => expect(map.asked()).toBe(1));
    await map.answer(null);
    expect(map.rings()).toEqual([]);
  });

  // Purpose: a short failure while the party has not moved clears no ring.
  it('keeps the rings when a new read of the same list fails', async () => {
    const map = openAt('The mill');
    await map.answer(at(20));
    map.readAgain();
    await waitFor(() => expect(map.asked()).toBe(1));
    await map.answer(null);
    expect(map.rings()).toEqual([['The mill', 20]]);
  });

  // Purpose: an answer that comes after the party has moved on is dropped.
  it('drops an answer that comes late', async () => {
    const map = openAt('The mill');
    map.moveTo('The landing');
    await waitFor(() => expect(map.asked()).toBe(2));
    await map.answer(at(20));
    expect(map.rings()).toEqual([]);
    await map.answer(at(80));
    expect(map.rings()).toEqual([['The landing', 80]]);
  });
});
