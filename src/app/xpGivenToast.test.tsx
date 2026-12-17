// @vitest-environment jsdom
// When a player's character is given XP from the party's share-out (the level-up loop, LU4, #827, frame 75-P1): the
// player's screen shows a quiet "+N XP" once per share-out record that a log line brings, and nothing for a GM or for
// another character's record. The record comes in the line itself, so nothing is read and no device clock is compared
// with the server's (review of #1049, nit 9). Invented names only.
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeardShare } from './campaignLog.tsx';

const state = vi.hoisted(() => ({
  heard: [] as HeardShare[],
  toasts: [] as string[],
}));
vi.mock('./campaignLog.tsx', async (actual) => ({
  ...(await actual<typeof import('./campaignLog.tsx')>()),
  useHeardShares: () => state.heard,
}));
const show = vi.hoisted(() => (t: { text: string }) => state.toasts.push(t.text));
vi.mock('../ui/ToastHost.tsx', async (actual) => ({
  ...(await actual<typeof import('../ui/ToastHost.tsx')>()),
  useToast: () => show,
}));

const { useXpGivenToast } = await import('./ShareXp.tsx');

afterEach(cleanup);
beforeEach(() => {
  state.heard = [];
  state.toasts = [];
});

describe('when a share-out gives a player XP', () => {
  // Purpose: the player sees "+31 XP" once for the record its log line brought, and not again when more lines come.
  it('shows +N XP once per share-out record heard', () => {
    const { rerender } = renderHook((p: { actor: string | null }) => useXpGivenToast(p.actor), { initialProps: { actor: 'wren' } });
    expect(state.toasts).toEqual([]);
    state.heard = [{ id: 'share-1', actorId: 'wren', given: 31 }];
    rerender({ actor: 'wren' });
    expect(state.toasts).toEqual(['+31 XP']);
    state.heard = [...state.heard, { id: 'share-2', actorId: 'odo', given: 28 }];
    rerender({ actor: 'wren' });
    expect(state.toasts).toEqual(['+31 XP']);
  });

  // Purpose: a GM (no character of their own here) sees nothing, and another character's record says nothing.
  it('shows nothing for a GM or another character’s record', () => {
    state.heard = [{ id: 'share-3', actorId: 'odo', given: 28 }];
    renderHook(() => useXpGivenToast(null));
    renderHook(() => useXpGivenToast('wren'));
    expect(state.toasts).toEqual([]);
  });
});
