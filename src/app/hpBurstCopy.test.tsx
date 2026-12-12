// @vitest-environment jsdom
// A − or + burst begun on the device copy (⚑ 1 of #886, Francis: "Send it back if it changed"; review of 12 Dec,
// finding 1). Purposes:
//   A burst begun while the hit points came from the copy, whose figure the first refresh moves (11 on the copy, the
//   GM's 7 now), is never sent: the fresh 7 shows and the burst's toast says someone changed it first.
//   The same burst is sent as before when the refresh leaves the figure where the burst started.
//   A burst begun on fresh hit points is not touched by this check.
//   hpFromCopy says yes only while the Player tab's or the Scene's slice shows the copy.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { campaignStore } from '../core/campaignStore.ts';
import type { CurrentUser } from '../core/commands.ts';
import { registerStoreCopy } from '../core/storeCopy.ts';
import type { Db } from '../core/supabase.ts';
import { memoryStoreCopy } from '../testing/memoryStoreCopy.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { HpInPlace, type HpCharacter } from './HpInPlace.tsx';
import { hpFromCopy } from './hpBurstCopy.ts';
import { PLAYER_TAB_SLICE } from './storeSlices.ts';
import { STALE_WORDS } from './tapShown.tsx';

const onCopy = vi.hoisted(() => ({ now: true }));
vi.mock('./hpBurstCopy.ts', async (original) => {
  const real = await original<typeof import('./hpBurstCopy.ts')>();
  return { ...real, hpFromCopy: (...args: Parameters<typeof real.hpFromCopy>) => (onCopy.now ? true : real.hpFromCopy(...args)) };
});
vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  onCopy.now = true;
});

const player: CurrentUser = { id: 'sam', roles: { reed: 'player' } };
const wren = (hpCurrent: number): HpCharacter => ({ id: 'wren', campaignId: 'reed', ownerType: 'user', ownerUserId: 'sam', approval: 'approved', archived: false, name: 'Wren', hpCurrent, hpMax: 12 });

/** A database stand-in that records each call and answers none (a send would show here). */
function recordingDb() {
  const calls: string[] = [];
  const db = new Proxy({}, { get: (_t, name) => (...args: unknown[]) => (calls.push(`${String(name)} ${JSON.stringify(args[0] ?? null)}`), new Promise(() => undefined)) }) as unknown as Db;
  return { db, calls };
}

function box(db: Db, hp: number) {
  return (
    <ToastHost>
      <HpInPlace db={db} user={player} character={wren(hp)} downAt={null} />
    </ToastHost>
  );
}

describe('a burst begun on the device copy', () => {
  it('goes back unsent when the first refresh moved the figure, and the fresh figure shows', async () => {
    vi.useFakeTimers();
    const { db, calls } = recordingDb();
    const view = render(box(db, 11));
    act(() => screen.getByRole('button', { name: /^Take 1 damage/ }).click());
    expect(screen.getByRole('button', { name: /^Hit points 10 of/ })).toBeTruthy();
    // The refresh lands inside the burst's two seconds: the GM dealt damage since the copy.
    view.rerender(box(db, 7));
    expect(screen.getByRole('button', { name: /^Hit points 7 of/ })).toBeTruthy();
    expect(screen.getByText(STALE_WORDS)).toBeTruthy();
    await act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
    expect(calls).toEqual([]);
    expect(screen.getByRole('button', { name: /^Hit points 7 of/ })).toBeTruthy();
  });

  it('is sent as before when the refresh leaves the figure where the burst started', async () => {
    vi.useFakeTimers();
    const { db, calls } = recordingDb();
    const view = render(box(db, 11));
    act(() => screen.getByRole('button', { name: /^Take 1 damage/ }).click());
    view.rerender(box(db, 11));
    expect(screen.queryByText(STALE_WORDS)).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
    expect(calls.length).toBeGreaterThan(0);
  });

  it('leaves a burst begun on fresh hit points to the queue, as before', async () => {
    vi.useFakeTimers();
    onCopy.now = false;
    const { db, calls } = recordingDb();
    const view = render(box(db, 11));
    act(() => screen.getByRole('button', { name: /^Take 1 damage/ }).click());
    view.rerender(box(db, 7));
    expect(screen.queryByText(STALE_WORDS)).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
    expect(calls.length).toBeGreaterThan(0);
  });
});

describe('hpFromCopy', () => {
  it('says yes only while the Player tab shows the copy', async () => {
    onCopy.now = false;
    const copy = memoryStoreCopy();
    const unregister = registerStoreCopy(copy);
    try {
      await copy.write({ userId: 'sam', campaignId: 'reed-2', slice: PLAYER_TAB_SLICE, value: { seen: 1 }, tick: 3, savedAt: '2026-12-12T10:00:00Z' });
      const channel = { on: () => channel, subscribe: () => channel };
      const db = { channel: () => channel, removeChannel: () => undefined } as unknown as Db;
      const store = campaignStore(db, 'sam', 'reed-2');
      let answer: (v: { value: unknown; tick: number }) => void = () => undefined;
      store.subscribe<unknown>(PLAYER_TAB_SLICE, () => new Promise((resolve) => (answer = resolve)), () => undefined);
      await vi.waitFor(() => expect(store.showsCopy(PLAYER_TAB_SLICE)).toBe(true));
      expect(hpFromCopy(db, 'sam', 'reed-2')).toBe(true);
      answer({ value: { seen: 2 }, tick: 4 });
      await vi.waitFor(() => expect(store.showsCopy(PLAYER_TAB_SLICE)).toBe(false));
      expect(hpFromCopy(db, 'sam', 'reed-2')).toBe(false);
    } finally {
      unregister?.();
    }
  });
});
