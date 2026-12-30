// @vitest-environment jsdom
// The glow of an on/off control after its tap (tapGlow.ts; page 92 part 2, 92-6).
import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REVEAL_GLOW, REVEAL_GLOW_MS } from './revealGlow.ts';
import { useTapGlow } from './tapGlow.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the glow after a tap', () => {
  // Purpose: a tapped control glows once and stops by itself, also where React mounts each part twice (StrictMode).
  it('glows for its time and then stops', () => {
    const { result } = renderHook(() => useTapGlow(), { wrapper: StrictMode });
    act(() => {
      result.current.glow('a');
    });
    expect(result.current.glowClass('row', 'a')).toBe(`row ${REVEAL_GLOW}`);
    act(() => {
      vi.advanceTimersByTime(REVEAL_GLOW_MS);
    });
    expect(result.current.glowClass('row', 'a')).toBe('row');
  });

  // Purpose: a save that answers after its page has closed starts no timer, which would run on with no page under it.
  it('starts no timer once its part has gone', () => {
    const { result, unmount } = renderHook(() => useTapGlow());
    unmount();
    result.current.glow('a');
    expect(vi.getTimerCount()).toBe(0);
  });
});
