// @vitest-environment jsdom
// When the Player tab's Party XP row reads (the level-up loop, LU3 fix, #826): the campaign's lines of party XP are read
// at open, on Try again and after a log line about party XP, never on a log move alone, so a tap on the Player tab
// (Next turn, a move) stays within its read target (scripts/perf-count.mjs). Invented names only.
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';

const reads = vi.hoisted(() => ({ xp: 0, inventory: 0, treasureXp: 0 }));
vi.mock('../modules/characters/partyXp.ts', async (actual) => ({
  ...(await actual<typeof import('../modules/characters/partyXp.ts')>()),
  loadPartyXpLines: async () => {
    reads.xp += 1;
    return [];
  },
  loadTreasureXp: async () => {
    reads.treasureXp += 1;
    return null;
  },
}));
vi.mock('../modules/inventory/inventory.ts', async (actual) => ({
  ...(await actual<typeof import('../modules/inventory/inventory.ts')>()),
  loadInventory: async () => {
    reads.inventory += 1;
    return { lines: [] };
  },
}));

const { usePartyXp, xpPackName } = await import('./usePartyXp.ts');

afterEach(cleanup);
beforeEach(() => {
  reads.xp = 0;
  reads.inventory = 0;
  reads.treasureXp = 0;
});

const setting = { packs: [], rulesSets: [], rulesSetsByPack: [], encumbrance: { treasureWeights: {} }, choices: {} } as unknown as CampaignSetting;
const db = {} as Db;

describe("when the Party XP row reads", () => {
  // Purpose: a log move that is not about party XP (Next turn, a move on the Player tab) sends no read of the lines.
  it('reads the lines at open and not again when only the log moves', async () => {
    const { result, rerender } = renderHook((v: { xpVersion: number; logVersion: number; readAgain: number }) => usePartyXp(db, 'camp-1', setting, [], v), {
      initialProps: { xpVersion: 0, logVersion: 0, readAgain: 0 },
    });
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(reads.xp).toBe(1);
    rerender({ xpVersion: 0, logVersion: 1, readAgain: 0 });
    rerender({ xpVersion: 0, logVersion: 2, readAgain: 0 });
    await Promise.resolve();
    expect(reads.xp).toBe(1);
    expect(reads.treasureXp).toBe(1);
    expect(reads.inventory).toBe(0);
  });

  // Purpose: a log line about party XP (an xp.* command, a treasure counted, an Undo) and Try again read the lines again.
  it('reads the lines again after a party XP line and on Try again', async () => {
    const { result, rerender } = renderHook((v: { xpVersion: number; logVersion: number; readAgain: number }) => usePartyXp(db, 'camp-1', setting, [], v), {
      initialProps: { xpVersion: 0, logVersion: 0, readAgain: 0 },
    });
    await waitFor(() => expect(result.current).not.toBeNull());
    rerender({ xpVersion: 1, logVersion: 1, readAgain: 0 });
    await waitFor(() => expect(reads.xp).toBe(2));
    rerender({ xpVersion: 1, logVersion: 1, readAgain: 1 });
    await waitFor(() => expect(reads.xp).toBe(3));
  });

  // Purpose (LU7b): a treasure split or merged moves its counted units, so the lines are read once more when the treasure
  // carried changes; gear that changes reads nothing.
  it('reads the lines again when the treasure carried changes, not the gear', async () => {
    const line = (id: string, category: string, qty: number) => ({ id, name: id, category, qty, actorId: 'wren', approval: 'approved', details: {} }) as unknown as InventoryLine;
    const treasured = { ...setting, encumbrance: { treasureWeights: { treasure: 1 } } } as unknown as CampaignSetting;
    const quiet = { xpVersion: 0, logVersion: 0, readAgain: 0 };
    const { result, rerender } = renderHook((lines: InventoryLine[]) => usePartyXp(db, 'camp-1', treasured, lines, quiet), { initialProps: [line('pearls', 'treasure', 3), line('rope', 'gear', 2)] });
    await waitFor(() => expect(result.current).not.toBeNull());
    rerender([line('pearls', 'treasure', 3), line('rope', 'gear', 1)]);
    await Promise.resolve();
    expect(reads.xp).toBe(1);
    rerender([line('pearls', 'treasure', 2), line('part', 'treasure', 1), line('rope', 'gear', 1)]);
    await waitFor(() => expect(reads.xp).toBe(2));
  });

  // Purpose: with the Player tab not showing (no campaign given) nothing is read at all.
  it('reads nothing while the Player tab is not showing', async () => {
    renderHook(() => usePartyXp(db, null, setting, [], { xpVersion: 0, logVersion: 3, readAgain: 0 }));
    await Promise.resolve();
    expect(reads).toEqual({ xp: 0, inventory: 0, treasureXp: 0 });
  });

  // Purpose: off the store the inventory is still read again when the log moves (a treasure may have moved), the lines not.
  it('off the store, reads the inventory again on a log move but not the lines', async () => {
    const { result, rerender } = renderHook((v: { xpVersion: number; logVersion: number; readAgain: number }) => usePartyXp(db, 'camp-1', setting, undefined, v), {
      initialProps: { xpVersion: 0, logVersion: 0, readAgain: 0 },
    });
    await waitFor(() => expect(result.current).not.toBeNull());
    rerender({ xpVersion: 0, logVersion: 1, readAgain: 0 });
    await waitFor(() => expect(reads.inventory).toBe(2));
    expect(reads.xp).toBe(1);
  });
});

describe('the pack named beside the XP rules', () => {
  // Purpose: a rules set an option switches off gives no XP rule, so its pack is never named as their source (#936).
  it('passes over a rules set an option switches off', () => {
    const packs = [{ packId: 'fen', shortName: 'Fen' }, { packId: 'moss', shortName: 'Moss' }];
    const sets = (mossOff?: string) => [{ packId: 'fen', rules: { xp: {} } }, { packId: 'moss', ...(mossOff ? { optionOff: mossOff } : {}), rules: { xp: {} } }];
    const named = (mossOff?: string) => xpPackName({ ...setting, packs, rulesSetsByPack: sets(mossOff) } as unknown as CampaignSetting);
    expect(named()).toBe('Moss');
    expect(named('moss-xp=on')).toBe('Fen');
  });
});
