// @vitest-environment jsdom
// The campaign's entries behind the GM's place page (`useCardLines`: what a box of the book's words opens) when they
// can't be read (#109's CI review, nit 1; the pieces' own names went with the old card, #1693). Invented ids.
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { useCardLines } from './placeLinesAtHand.ts';

const load = vi.hoisted(() => vi.fn());
vi.mock('./campaignSetting.ts', async (importOriginal) => ({ ...(await importOriginal<typeof import('./campaignSetting.ts')>()), loadCampaignPacksAndEntries: load }));

// Node's own process, where an unhandled rejection is reported (the app's types leave Node out).
const node = (globalThis as unknown as { process: { on(event: string, f: (reason: unknown) => void): void; off(event: string, f: (reason: unknown) => void): void } }).process;

afterEach(() => {
  cleanup();
  load.mockReset();
});

describe("the campaign's entries behind the place page (Q7)", () => {
  // Purpose: when the campaign's entries can't be read, the read settles with no unhandled rejection, and the page has
  // nothing to open (a tap then says so), never half an answer.
  it('settles with nothing when the entries cannot be read', async () => {
    load.mockRejectedValue(new Error('offline'));
    const unhandled: unknown[] = [];
    const note = (reason: unknown) => unhandled.push(reason);
    node.on('unhandledRejection', note);
    try {
      const { result } = renderHook(() => useCardLines({} as Db, 'camp-1'));
      await waitFor(() => expect(load).toHaveBeenCalled());
      await new Promise((done) => setTimeout(done, 20));
      expect(unhandled).toEqual([]);
      expect(result.current).toBeNull();
    } finally {
      node.off('unhandledRejection', note);
    }
  });

  // Purpose: once they are read, the page has the entries and can open the one a link names.
  it('gives the entries once they are read', async () => {
    load.mockResolvedValue({ packs: [{ packId: 'pack-reed', optionChoices: {}, priority: 0 }], entries: [{ packId: 'pack-reed', kind: 'item', packEntryId: 'lamp-oil', name: 'Lamp oil', data: { id: 'lamp-oil', name: 'Lamp oil', description: 'One flask fills a lantern once.' } }] });
    const { result } = renderHook(() => useCardLines({} as Db, 'camp-1'));
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current!.linkDetail({ kind: 'item', packId: '', id: 'lamp-oil', label: 'oil' }, 'pack-reed')?.name).toBe('Lamp oil');
  });
});
