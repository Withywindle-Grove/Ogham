// A character's load as travel reads it (bq-5, sr-1): what they carry (approved lines, not the ones kept apart: animals,
// vehicles) in the campaign's encumbrance mode, for the full sheet's Movement and its Pack load (sr-9). In armour
// mode the GM's Carrying treasure switch counts (eq-3), as on the Pack tab, so the sheet's speed is travel's. Null
// while it loads; "error" when it can't be read (Movement then keeps the character's own speed, silently).
import { useEffect, useMemo, useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { Db } from '../core/supabase.ts';
import type { CarriedLoad, EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import { loadInventory, loadInventorySettings, type InventoryLine } from '../modules/inventory/inventory.ts';
import { characterLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { carrierLines } from '../modules/inventory/packView.ts';
import { loadTreasureSwitch, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';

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
  useEffect(() => {
    if (!campaignId || !rules || !storedLines) return;
    let live = true;
    loadInventorySettings(db, campaignId).then(
      (settings) => live && setMode(settings ? settings.mode : 'error'),
      () => live && setMode('error'),
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, rules, refresh, storedLines]);
  const treasureSwitch = stored ? stored.treasureSwitch : null;
  const fromStore = useMemo((): Carried | null | 'error' => {
    if (!rules || !storedLines || mode === null) return null;
    if (mode === 'error') return 'error';
    return { load: readCarried(characterLoad(rules, mode, actorId, treasureSwitch), storedLines, actorId).load, lines: carrierLines([...storedLines], actorId, rules), mode, treasureSwitch };
  }, [rules, storedLines, mode, actorId, treasureSwitch]);
  useEffect(() => {
    if (!campaignId || !rules || stored !== undefined) return;
    let live = true;
    Promise.all([loadInventory(db, campaignId), loadInventorySettings(db, campaignId), loadTreasureSwitch(db, actorId)]).then(
      ([inventory, settings, treasureSwitch]) => {
        if (!live) return;
        if (!inventory || !settings) {
          setCarried('error');
          return;
        }
        setCarried({
          load: readCarried(characterLoad(rules, settings.mode, actorId, treasureSwitch), inventory.lines, actorId).load,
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
