// @vitest-environment jsdom
// What this device keeps for a town's page (#2246): the place last read (townRead.ts) and which full tiles stand open
// (openTiles.ts). In plain words:
//   * the place is kept for each person, campaign and group, and ends with the visit: a new one starts where they arrived;
//   * a tap on another screen can set it (`keepTownRead`);
//   * one tile alone starts open, two or more start minimized, and each keeps what was chosen, place by place;
//   * the storage holds marks alone, no name and no id, and sign-out clears it;
//   * storage that holds something else, or none at all, breaks nothing.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOpenTiles } from './openTiles.ts';
import { keepTownRead, useTownRead } from './townRead.ts';
import { dropOldTownStores, forgetTownStores, OPEN_TILES, TOWN_READ } from './townStores.ts';

const LOFT = { packId: 'reed', entryId: 'net-loft' };
/** The place that the page finds among those of the pack. */
const found = (result: { current: ReturnType<typeof useTownRead> }) => result.current.among([{ packId: 'reed', entryId: 'ink-stair' }, LOFT]);
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const reading = (group = 1, visit = 'visit-1', user = 'priya') => renderHook((at: { group: number; visit: string }) => useTownRead(user, 'barrows', at.group, at.visit), { initialProps: { group, visit } });

describe('the place last read', () => {
  // Purpose: the page opens on it again, and nobody else's page or group does.
  it('is kept for this person’s group, in this visit', () => {
    const { result } = reading();
    expect(found(result)).toBeNull();
    act(() => result.current.read(LOFT));
    expect(found(result)).toEqual(LOFT);
    expect(found(reading().result)).toEqual(LOFT);
    expect(found(reading(2).result)).toBeNull();
    expect(found(reading(1, 'visit-1', 'sam').result)).toBeNull();
    expect(found(reading(1, 'visit-2').result)).toBeNull();
  });

  // Purpose: a page that turns to another group reads that group's place, not the one it held.
  it('follows the group on the page', () => {
    keepTownRead('priya', 'barrows', 2, 'visit-1', LOFT);
    const { result, rerender } = reading();
    expect(found(result)).toBeNull();
    rerender({ group: 2, visit: 'visit-1' });
    expect(found(result)).toEqual(LOFT);
  });

  // Purpose: private browsing and a broken store leave the page working until it is left.
  it('works without storage and past a broken one', () => {
    localStorage.setItem(TOWN_READ, '{"not":"a list"');
    localStorage.setItem(OPEN_TILES, '[["priya:x",null],7]');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('no storage');
    });
    const { result } = reading();
    act(() => result.current.read(LOFT));
    expect(found(result)).toEqual(LOFT);
    const tiles = renderHook(() => useOpenTiles('priya', 'x', 2)).result;
    act(() => tiles.current.toggle('watch'));
    expect(tiles.current.open('watch')).toBe(true);
  });
});

describe('what stands in the browser’s storage', () => {
  // Purpose (the last review, 7): no name and no id of a person, a campaign, a pack, a place or a tile can be read there.
  it('holds marks, and no name and no id', () => {
    const { result } = reading();
    act(() => result.current.read(LOFT));
    const tiles = renderHook(() => useOpenTiles('priya', 'barrows/reed/net-loft', 2)).result;
    act(() => tiles.current.toggle('rule:The Net Loft:Tolls'));
    const kept = `${localStorage.getItem(TOWN_READ)}${localStorage.getItem(OPEN_TILES)}`;
    expect(kept).toMatch(/true/);
    for (const word of ['priya', 'barrows', 'reed', 'net-loft', 'visit-1', 'Net Loft', 'Tolls', 'rule']) expect(kept).not.toContain(word);
  });

  // Purpose: sign-out leaves nothing of either list, and the lists of before, which held names, go for everybody.
  it('is cleared at sign-out, with the lists that held names', () => {
    const old = ['grimoire.townRead', 'grimoire.openTiles'];
    for (const key of [...old, TOWN_READ, OPEN_TILES]) localStorage.setItem(key, '[]');
    dropOldTownStores();
    expect(old.map((key) => localStorage.getItem(key))).toEqual([null, null]);
    expect(localStorage.getItem(TOWN_READ)).toBe('[]');
    forgetTownStores();
    expect(localStorage).toHaveLength(0);
  });

  // Purpose: a pack's update that gave the place another id leaves the page on it.
  it('finds a place under the id it had before', () => {
    const { result } = reading();
    act(() => result.current.read(LOFT));
    expect(result.current.among([{ packId: 'reed', entryId: 'loft-2', replaces: ['net-loft'] }])?.entryId).toBe('loft-2');
  });
});

describe('the open tiles', () => {
  // Purpose (twn-7): one alone starts open; more start minimized; a choice wins over both, and stays at its own place.
  it('starts by how many there are, and keeps a choice for its place', () => {
    expect(renderHook(() => useOpenTiles('priya', 'quay', 1)).result.current.open('watch')).toBe(true);
    const { result, rerender } = renderHook((place: string) => useOpenTiles('priya', place, 3), { initialProps: 'quay' });
    expect(result.current.open('watch')).toBe(false);
    act(() => result.current.toggle('watch'));
    expect(result.current.open('watch')).toBe(true);
    expect(result.current.open('sedge')).toBe(false);
    rerender('loft');
    expect(result.current.open('watch')).toBe(false);
    rerender('quay');
    expect(result.current.open('watch')).toBe(true);
    act(() => result.current.toggle('watch'));
    expect(renderHook(() => useOpenTiles('priya', 'quay', 1)).result.current.open('watch')).toBe(false);
  });
});
