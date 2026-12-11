// @vitest-environment jsdom
// The viewer value (ap5-10, #1089): who is looking at a screen part, answered in one place.
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { PlayerViewContext, useViewer } from './playerView.ts';

const campaignId = 'campaign-1';
const gm: CurrentUser = { id: 'user-gm', roles: { [campaignId]: 'gm' } };
const sam: CurrentUser = { id: 'user-sam', roles: { [campaignId]: 'player' } };

const inView = ({ children }: { children: ReactNode }) => (
  <PlayerViewContext.Provider value={{ player: 'Sam', character: 'Wren' }}>{children}</PlayerViewContext.Provider>
);

describe('useViewer', () => {
  it('the GM on his own screen sees as GM, acts and reads as himself, and reads no store', () => {
    const { result } = renderHook(() => useViewer(gm, campaignId));
    expect(result.current).toEqual({ seesAsGm: true, actsAs: gm, readsAs: gm.id, storeUser: null });
  });

  it("the GM in his view as a player sees the player's screen and reads as that player, but still acts as himself", () => {
    const { result } = renderHook(() => useViewer(gm, campaignId, sam.id), { wrapper: inView });
    expect(result.current).toEqual({ seesAsGm: false, actsAs: gm, readsAs: sam.id, storeUser: null });
  });

  it('a part given a player (the view without its context) reads as that player and reads no store', () => {
    const { result } = renderHook(() => useViewer(sam, campaignId, sam.id));
    expect(result.current).toEqual({ seesAsGm: false, actsAs: sam, readsAs: sam.id, storeUser: null });
  });

  it('a player on their own screen reads the campaign store for themselves', () => {
    const { result } = renderHook(() => useViewer(sam, campaignId));
    expect(result.current).toEqual({ seesAsGm: false, actsAs: sam, readsAs: sam.id, storeUser: sam.id });
  });

  it('the GM of one campaign does not see as GM in another', () => {
    const { result } = renderHook(() => useViewer(gm, 'campaign-2'));
    expect(result.current.seesAsGm).toBe(false);
  });
});
