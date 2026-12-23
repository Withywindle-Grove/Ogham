// What a player has been shown of the magic items they read (scene-build SB4; #1674), laid over the store's lines in one
// place, so the Pack, At hand, the stash and the toasts all say the same name. Until the name row is shown a line keeps
// the name it is stored under, what players call the thing.
//
// The read is a request of its own (public.magic_rows_shown), and a campaign's tick does not say that an eye was tapped.
// Every player's screen is at its request target (scripts/perf-count.mjs), so this is not read on each tick: it is read
// as a tab with items opens, when an item not seen before arrives, and when the device comes back. #1953 makes it a part
// of public.scene_for_players, read on every tick, and takes this read away.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { asShown, loadShownMagicRows, type ShownMagicItem } from '../modules/expedition/magicItemRows.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { useMagicRowVersion } from './campaignLog.tsx';

/** `lines` as this player knows them; the same object while there is nothing to lay over. `tab`: the tab with items that is open, else null. */
export function useLinesAsShown(db: Db, campaignId: string, tab: string | null, lines: InventoryLine[] | null): InventoryLine[] | null {
  const [shown, setShown] = useState<{ of: string; rows: ReadonlyMap<string, ShownMagicItem> } | null>(null);
  const back = useMagicRowVersion();
  // Goes up when a line comes that was not there before.
  const [arrivals, setArrivals] = useState(0);
  const seen = useRef<{ of: string; ids: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    if (!lines) return;
    const had = seen.current?.of === campaignId ? seen.current.ids : null;
    seen.current = { of: campaignId, ids: new Set(lines.map((l) => l.id)) };
    if (had && lines.some((l) => !had.has(l.id))) setArrivals((n) => n + 1);
  }, [campaignId, lines]);

  useEffect(() => {
    if (tab === null) return;
    let live = true;
    // Unread, what was last read stands.
    void loadShownMagicRows(db, campaignId).then(
      (rows) => {
        if (live && rows) setShown({ of: campaignId, rows });
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, tab, back, arrivals]);

  const rows = shown?.of === campaignId ? shown.rows : null;
  return useMemo(() => (lines && rows && rows.size > 0 ? asShown(lines, rows) : lines), [lines, rows]);
}
