// @vitest-environment jsdom
// "This tab is shown" (SB-5, #883; ui/tabShown.ts) on the two app parts that read it. Invented names only. The Dialog's
// case stays in src/ui/tabShown.test.tsx; these two import src/app, so they live here (cs-11: src/ui imports nothing
// from src/app). What it checks, in plain words:
//   2. The log's version outside a kept tab moves as before; in a hidden tab it holds, and moves on when shown again.
//   3. A store hook outside a kept tab reads its slice as before; in a hidden tab it reads nothing and keeps its last
//      content; shown again, it reads.
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoreReader } from '../core/campaignStore.ts';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { TabShown } from '../ui/tabShown.ts';
import { CampaignLog, useLogChanged, useLogVersion } from './campaignLog.tsx';
import { useCampaignStore } from './useCampaignStore.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the log's version in a kept tab (SB-5)", () => {
  function setUp(wrap: (children: ReactNode) => ReactNode) {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.signInAs(gm);
    const user = { id: gm, roles: { [campaign]: 'gm' as const } };
    let shown = true;
    const view = renderHook(() => ({ version: useLogVersion(), changed: useLogChanged() }), {
      wrapper: ({ children }) => (
        <CampaignLog db={world.db} user={user} campaignId={campaign}>
          {wrap(<TabShown.Provider value={shown}>{children}</TabShown.Provider>)}
        </CampaignLog>
      ),
    });
    return { view, show: (value: boolean) => ((shown = value), view.rerender()) };
  }

  // Purpose 2.
  it('moves outside a kept tab, holds in a hidden one, and moves on when shown again', () => {
    const outside = renderHook(() => useLogVersion());
    expect(outside.result.current).toBe(0);
    const { view, show } = setUp((children) => children);
    const start = view.result.current.version;
    act(() => view.result.current.changed());
    expect(view.result.current.version).toBe(start + 1);
    show(false);
    act(() => view.result.current.changed());
    act(() => view.result.current.changed());
    expect(view.result.current.version).toBe(start + 1);
    show(true);
    expect(view.result.current.version).toBe(start + 3);
  });
});

describe('a store hook in a kept tab (SB-5)', () => {
  // Purpose 3.
  it('reads outside a kept tab; hidden, reads nothing and keeps its content; shown again, reads', async () => {
    const world = createFakeDb();
    let answer = 1;
    const reader: StoreReader<number> = vi.fn(async () => ({ value: answer, tick: answer }));
    let shown = true;
    const { result, rerender } = renderHook(() => useCampaignStore(world.db, 'person-sam', 'campaign-ash', 'test_slice', reader), {
      wrapper: ({ children }) => <TabShown.Provider value={shown}>{children}</TabShown.Provider>,
    });
    await act(async () => undefined);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(result.current.value).toBe(1);
    // Hidden: a change elsewhere is not read, and the last content stays.
    shown = false;
    rerender();
    answer = 2;
    rerender();
    await act(async () => undefined);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(result.current.value).toBe(1);
    // Shown again: it reads once, and shows the new content.
    shown = true;
    rerender();
    await act(async () => undefined);
    expect(reader).toHaveBeenCalledTimes(2);
    expect(result.current.value).toBe(2);
    clearCampaignStores(world.db, null);
  });

  it('with the default (no kept tab), the hook reads at once', async () => {
    const world = createFakeDb();
    const reader: StoreReader<string> = vi.fn(async () => ({ value: 'Wren', tick: 1 }));
    const { result } = renderHook(() => useCampaignStore(world.db, 'person-sam', 'campaign-ash', 'test_default', reader));
    await act(async () => undefined);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(result.current.value).toBe('Wren');
    clearCampaignStores(world.db, null);
  });
});
