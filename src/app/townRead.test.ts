// @vitest-environment jsdom
// What this device keeps for a town's page (#2246): the place last read (townRead.ts) and which full tiles stand open
// (openTiles.ts). In plain words:
//   * the place is kept for each person, campaign and group, and ends with the visit: a new one starts where they arrived;
//   * a tap on another screen can set it (`keepTownRead`);
//   * one tile alone starts open, two or more start minimized, and each keeps what was chosen, place by place;
//   * storage that holds something else, or none at all, breaks nothing.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOpenTiles } from './openTiles.ts';
import { keepTownRead, useTownRead } from './townRead.ts';

const LOFT = { packId: 'reed', entryId: 'net-loft' };
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const reading = (group = 1, visit = 'visit-1', user = 'priya') => renderHook((at: { group: number; visit: string }) => useTownRead(user, 'barrows', at.group, at.visit), { initialProps: { group, visit } });

describe('the place last read', () => {
  // Purpose: the page opens on it again, and nobody else's page or group does.
  it('is kept for this person’s group, in this visit', () => {
    const { result } = reading();
    expect(result.current.at).toBeNull();
    act(() => result.current.read(LOFT));
    expect(result.current.at).toMatchObject(LOFT);
    expect(reading().result.current.at).toMatchObject(LOFT);
    expect(reading(2).result.current.at).toBeNull();
    expect(reading(1, 'visit-1', 'sam').result.current.at).toBeNull();
    expect(reading(1, 'visit-2').result.current.at).toBeNull();
  });

  // Purpose: a page that turns to another group reads that group's place, not the one it held.
  it('follows the group on the page', () => {
    keepTownRead('priya', 'barrows', 2, 'visit-1', LOFT);
    const { result, rerender } = reading();
    expect(result.current.at).toBeNull();
    rerender({ group: 2, visit: 'visit-1' });
    expect(result.current.at).toMatchObject(LOFT);
  });

  // Purpose: private browsing and a broken store leave the page working until it is left.
  it('works without storage and past a broken one', () => {
    localStorage.setItem('grimoire.townRead', '{"not":"a list"');
    localStorage.setItem('grimoire.openTiles', '[["priya:x",null],7]');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('no storage');
    });
    const { result } = reading();
    act(() => result.current.read(LOFT));
    expect(result.current.at).toMatchObject(LOFT);
    const tiles = renderHook(() => useOpenTiles('priya', 'x', 2)).result;
    act(() => tiles.current.toggle('watch'));
    expect(tiles.current.open('watch')).toBe(true);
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
