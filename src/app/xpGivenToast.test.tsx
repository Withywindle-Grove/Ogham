// @vitest-environment jsdom
// When a player's character is given XP from the party's share-out (the level-up loop, LU4, #827, frame 75-P1): the
// player's screen shows a quiet "+N XP" once per share-out, after a log line about party XP, and nothing for a GM, a
// share-out made before the screen opened, or one undone. Invented names only.
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';

const state = vi.hoisted(() => ({
  version: 0,
  toasts: [] as string[],
  newest: null as null | { id: string; given: number; undone: boolean },
  reads: 0,
}));
vi.mock('./campaignLog.tsx', async (actual) => ({
  ...(await actual<typeof import('./campaignLog.tsx')>()),
  usePartyXpVersion: () => state.version,
}));
const show = vi.hoisted(() => (t: { text: string }) => state.toasts.push(t.text));
vi.mock('../ui/ToastHost.tsx', async (actual) => ({
  ...(await actual<typeof import('../ui/ToastHost.tsx')>()),
  useToast: () => show,
}));
vi.mock('../modules/characters/partyXp.ts', async (actual) => ({
  ...(await actual<typeof import('../modules/characters/partyXp.ts')>()),
  loadNewestShare: async () => {
    state.reads += 1;
    return state.newest;
  },
}));

const { useXpGivenToast } = await import('./ShareXp.tsx');
const db = {} as Db;

afterEach(cleanup);
beforeEach(() => {
  state.version = 0;
  state.toasts = [];
  state.newest = null;
  state.reads = 0;
});

describe('when a share-out gives a player XP', () => {
  // Purpose: the player sees "+31 XP" once after the log line, and not again when the log moves on.
  it('shows +N XP once per share-out', async () => {
    const { rerender } = renderHook((p: { actor: string | null }) => useXpGivenToast(db, p.actor), { initialProps: { actor: 'wren' } });
    expect(state.reads).toBe(0);
    state.newest = { id: 'share-1', given: 31, undone: false };
    state.version = 1;
    rerender({ actor: 'wren' });
    await waitFor(() => expect(state.toasts).toEqual(['+31 XP']));
    state.version = 2;
    rerender({ actor: 'wren' });
    await waitFor(() => expect(state.reads).toBe(2));
    expect(state.toasts).toEqual(['+31 XP']);
  });

  // Purpose: a GM (no character of their own here) and an undone share-out show nothing.
  it('shows nothing for a GM or an undone share-out', async () => {
    state.newest = { id: 'share-2', given: 28, undone: true };
    state.version = 1;
    renderHook(() => useXpGivenToast(db, null));
    const { rerender } = renderHook(() => useXpGivenToast(db, 'odo'));
    await waitFor(() => expect(state.reads).toBe(1));
    rerender();
    expect(state.toasts).toEqual([]);
  });
});
