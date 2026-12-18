// A character's load as travel reads it (bq-5, sr-1): what they carry (approved lines, not the ones kept apart: animals,
// vehicles) in the campaign's encumbrance mode, for the full sheet's Movement and its Pack load (sr-9). In armour
// mode the GM's Carrying treasure switch counts (eq-3), as on the Pack tab, so the sheet's speed is travel's; their own
// coin weighs one a coin (FB-11). Null
// while it loads; "error" when it can't be read (Movement then keeps the character's own speed, silently).
import { useEffect, useMemo, useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { Db } from '../core/supabase.ts';
import type { CarriedLoad, EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import { loadInventory, loadInventorySettings, type InventoryLine } from '../modules/inventory/inventory.ts';
import { carrierLines, carrierLoad } from '../modules/inventory/packView.ts';
import { loadTreasureSwitch, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { loadPurse, type Coins } from '../modules/inventory/purse.ts';

export interface Carried {
  load: CarriedLoad;
  /** The character's approved lines that count (none kept apart), for the Pack load's groups. */
  lines: InventoryLine[];
  mode: EncumbranceMode;
  /** The GM's Carrying treasure switch (eq-3): null follows the pack. */
  treasureSwitch: TreasureSwitch;
}

/**
 * `stored`: the campaign's lines and the character's Carrying treasure switch from the campaign store (a player's own
 * Player tab, perf P4, #728; null until its reads are in), and they are not read here. The campaign's settings (the
 * encumbrance mode) stay outside the store (pa-9) and are read here as before.
 */
export function useCarriedLoad(
  db: Db,
  campaignId: string,
  actorId: string,
  rules: EncumbranceRules | null,
  refresh: unknown = 0,
  stored?: { lines: readonly InventoryLine[]; treasureSwitch: TreasureSwitch } | null,
): Carried | null | 'error' {
  const [carried, setCarried] = useState<Carried | null | 'error'>(null);
  // On the store: the settings read again with each answer of its lines (a change of them ticks), not of the switch.
  const storedLines = stored?.lines;
  const [mode, setMode] = useState<EncumbranceMode | 'error' | null>(null);
  // The character's own coin (FB-11), one weight a coin: the store holds no purse for the sheet, so it is read here with
  // the settings; a purse the reader can't see (or a failed read) is no coin.
  const [purse, setPurse] = useState<Coins | null>(null);
  useEffect(() => {
    if (!campaignId || !rules || !storedLines) return;
    let live = true;
    Promise.all([loadInventorySettings(db, campaignId), loadPurse(db, campaignId, actorId).catch(() => null)]).then(
      ([settings, coins]) => {
        if (!live) return;
        setPurse(coins);
        setMode(settings ? settings.mode : 'error');
      },
      () => live && setMode('error'),
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, actorId, rules, refresh, storedLines]);
  const treasureSwitch = stored ? stored.treasureSwitch : null;
  const fromStore = useMemo((): Carried | null | 'error' => {
    if (!rules || !storedLines || mode === null) return null;
    if (mode === 'error') return 'error';
    return { load: carrierLoad([...storedLines], actorId, rules, mode, treasureSwitch, purse), lines: carrierLines([...storedLines], actorId, rules), mode, treasureSwitch };
  }, [rules, storedLines, mode, actorId, treasureSwitch, purse]);
  useEffect(() => {
    if (!campaignId || !rules || stored !== undefined) return;
    let live = true;
    Promise.all([loadInventory(db, campaignId), loadInventorySettings(db, campaignId), loadTreasureSwitch(db, actorId), loadPurse(db, campaignId, actorId).catch(() => null)]).then(
      ([inventory, settings, treasureSwitch, purse]) => {
        if (!live) return;
        if (!inventory || !settings) {
          setCarried('error');
          return;
        }
        setCarried({
          load: carrierLoad(inventory.lines, actorId, rules, settings.mode, treasureSwitch, purse),
          lines: carrierLines(inventory.lines, actorId, rules),
          mode: settings.mode,
          treasureSwitch,
        });
      },
      () => {
        if (live) setCarried('error');
      },
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, actorId, rules, refresh, stored]);
  return stored !== undefined ? fromStore : carried;
}
