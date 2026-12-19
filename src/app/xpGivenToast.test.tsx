// @vitest-environment jsdom
// When a player's character is given XP from the party's share-out (the level-up loop, LU4, #827, frame 75-P1): the
// player's screen shows a quiet "+N XP" once per share-out record that a log line brings, and nothing for a GM or for
// another character's record. The record comes in the line itself, so nothing is read and no device clock is compared
// with the server's (review of #1049, nit 9). Once per visit: a screen mounted again shows none twice (review of #1049
// delta, Important 4). Invented names only.
import { cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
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
const { CampaignLog } = await import('./campaignLog.tsx');

// A live connection that never brings a line: the heard share-outs come from `state.heard` above.
const quietDb = {
  channel: () => {
    const channel = { on: () => channel, subscribe: () => channel, unsubscribe: () => undefined };
    return channel;
  },
  removeChannel: async () => undefined,
} as unknown as Db;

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

  // Purpose (review of #1049 delta, Important 4): once per visit, not once per mount. A Player screen mounted again
  // inside the same campaign (a phone back from the full sheet) shows no share-out it has already shown.
  it('shows +N XP once per visit, though the screen is mounted again', () => {
    state.heard = [{ id: 'share-4', actorId: 'wren', given: 31 }];
    function Toast({ on }: { on: boolean }) {
      return on ? <Hears /> : null;
    }
    function Hears() {
      useXpGivenToast('wren');
      return null;
    }
    const tree = (on: boolean) => (
      <CampaignLog db={quietDb} user={{ id: 'user-wren', roles: {} } as unknown as CurrentUser} campaignId="campaign-reedmouth">
        <Toast on={on} />
      </CampaignLog>
    );
    const { rerender } = render(tree(true));
    expect(state.toasts).toEqual(['+31 XP']);
    rerender(tree(false));
    rerender(tree(true));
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
