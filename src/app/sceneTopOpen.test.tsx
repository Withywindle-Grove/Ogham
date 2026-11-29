// @vitest-environment jsdom
// B12b (Francis 2026-11-19, "Yes, remember it"; d5-10): the Scene top's fold is remembered on the device. Open the
// first time on every device, then as the GM left it; one memory for the device, the players' top its own (sf-11);
// nothing sent to the server.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSceneTopOpen, setSceneTopOpen, useSceneTopOpen } from './sceneTopOpen.ts';

const KEY = 'grimoire.sceneTopOpen';
const PLAYERS_KEY = 'grimoire.playersTopOpen';

beforeEach(() => {
  localStorage.removeItem(KEY);
  localStorage.removeItem(PLAYERS_KEY);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(KEY);
  localStorage.removeItem(PLAYERS_KEY);
});

describe("the Scene top's fold on this device (B12b)", () => {
  // Purpose: on a device that has kept nothing, the top starts open (d5-10: on every device, a phone too).
  it('starts open on a device that has kept nothing', () => {
    expect(getSceneTopOpen()).toBe(true);
    const { result } = renderHook(() => useSceneTopOpen());
    expect(result.current[0]).toBe(true);
  });

  // Purpose: folded, then the Scene left (the hook unmounted) and opened again, the top is still folded; opened again,
  // it stays open the next time.
  it('opens as it was left: folded stays folded, opened stays open', () => {
    const first = renderHook(() => useSceneTopOpen());
    act(() => first.result.current[1](false));
    expect(first.result.current[0]).toBe(false);
    first.unmount();
    const second = renderHook(() => useSceneTopOpen());
    expect(second.result.current[0]).toBe(false);
    act(() => second.result.current[1](true));
    second.unmount();
    expect(renderHook(() => useSceneTopOpen()).result.current[0]).toBe(true);
  });

  // Purpose: one memory for the device, not one per campaign: a single key, read and set without any campaign.
  it('keeps one memory for the device', () => {
    setSceneTopOpen(false);
    expect(localStorage.getItem(KEY)).toBe('folded');
    setSceneTopOpen(true);
    expect(localStorage.getItem(KEY)).toBe('open');
    expect(Object.keys(localStorage).filter((k) => k.startsWith('grimoire.sceneTop'))).toEqual([KEY]);
  });

  // Purpose (the spec's Further Notes): the players' top keeps its own memory, so on a device used both as GM and as a
  // player, folding one top leaves the other open, each opening as it was left.
  it("keeps the players' top apart from the GM's: folding one leaves the other open", () => {
    const gm = renderHook(() => useSceneTopOpen('gm'));
    const players = renderHook(() => useSceneTopOpen('players'));
    act(() => gm.result.current[1](false));
    expect(gm.result.current[0]).toBe(false);
    expect(players.result.current[0]).toBe(true);
    gm.unmount();
    players.unmount();
    expect(renderHook(() => useSceneTopOpen('players')).result.current[0]).toBe(true);
    const again = renderHook(() => useSceneTopOpen('players'));
    act(() => again.result.current[1](false));
    expect(localStorage.getItem(PLAYERS_KEY)).toBe('folded');
    expect(localStorage.getItem(KEY)).toBe('folded');
    act(() => again.result.current[1](true));
    expect(getSceneTopOpen('players')).toBe(true);
    expect(getSceneTopOpen('gm')).toBe(false);
  });

  // Purpose: a word the app did not write reads open, as nothing kept does.
  it('reads anything but "folded" as open', () => {
    localStorage.setItem(KEY, 'something else');
    expect(getSceneTopOpen()).toBe(true);
  });

  // Purpose: with the browser's storage blocked (private browsing) the top starts open, and the fold still works while
  // the Scene is open, with no error.
  it('starts open and still folds when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getSceneTopOpen()).toBe(true);
    const { result } = renderHook(() => useSceneTopOpen());
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
  });

  // Purpose: folding and opening the top sends nothing to the server: no network request is made.
  it('sends nothing to the server', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('no network')));
    const { result } = renderHook(() => useSceneTopOpen());
    act(() => result.current[1](false));
    act(() => result.current[1](true));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
