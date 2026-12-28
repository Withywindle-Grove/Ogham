// @vitest-environment jsdom
// The room the map keeps while the party moves (placeMapRoom.ts, #2345). In plain words:
//   * the last place's map stays, held, from the tap on a way until the new place's map is read, and the new one is
//     mounted beside it only once it may be read;
//   * a move that is refused puts the same map back, with no second read;
//   * at no place at all, or where the new place's pack can't be read, nothing is kept.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Place } from '../modules/expedition/placePlay.ts';
import { useMapRoom } from './placeMapRoom.ts';

type May = Parameters<typeof useMapRoom>[1];

const place = (id: string, version = 1): Place => ({ id, campaignId: 'c', name: id, description: '', notes: null, version, notesVersion: 0 });
const JETTY = place('jetty');
const WRECK = place('wreck');

/** The page with the party at the jetty, its map read. */
function atTheJetty() {
  const hook = renderHook(({ at, may }: { at: Place | null; may: May }) => useMapRoom(at, may), { initialProps: { at: JETTY as Place | null, may: 'read' as May } });
  const read = (of: Place) => act(() => hook.result.current.onRead(of));
  read(JETTY);
  return {
    read,
    go: (at: Place | null, may: May = 'read') => hook.rerender({ at, may }),
    maps: () => hook.result.current.maps.map((m) => `${m.place.id}${m.held ? ' held' : ''}`),
    first: () => hook.result.current.maps[0]?.place,
    held: () => hook.result.current.held,
  };
}

describe('the room the map keeps while the party moves', () => {
  // Purpose: from the tap to the new map's read the last map holds the room; then the new one has it alone.
  it('holds the last map until the new place’s is read', () => {
    const page = atTheJetty();
    expect([page.maps(), page.held()]).toEqual([['jetty'], false]);
    page.go(WRECK, 'wait');
    expect([page.maps(), page.held()]).toEqual([['jetty held'], true]);
    page.go(WRECK);
    expect([page.maps(), page.held()]).toEqual([['jetty held', 'wreck'], true]);
    page.read(WRECK);
    expect([page.maps(), page.held()]).toEqual([['wreck'], false]);
  });

  // Purpose: a refused move leaves the party where it was, its map as before, with no other map mounted.
  it('gives the same map back when the move is refused', () => {
    const page = atTheJetty();
    page.go(WRECK, 'wait');
    page.go(JETTY);
    expect([page.maps(), page.held()]).toEqual([['jetty'], false]);
  });

  // Purpose: the map that stands is given the place as it is now (its version guards a write), not as it was when read.
  it('passes on the place’s newest version', () => {
    const page = atTheJetty();
    page.go(place('jetty', 2));
    expect(page.first()?.version).toBe(2);
  });

  // Purpose: with the party at no place, no old map holds a room, then or at the next place.
  it('keeps nothing at no place', () => {
    const page = atTheJetty();
    page.go(null);
    expect([page.maps(), page.held()]).toEqual([[], false]);
    page.go(WRECK, 'wait');
    expect([page.maps(), page.held()]).toEqual([[], false]);
  });

  // Purpose (review of #2345, finding 1): where the new place's pack can't be read no map will come, so the empty room
  // does not stay for good.
  it('lets the room go when the new place’s pack can’t be read', () => {
    const page = atTheJetty();
    page.go(WRECK, 'wait');
    page.go(WRECK, 'never');
    expect([page.maps(), page.held()]).toEqual([[], false]);
  });
});
