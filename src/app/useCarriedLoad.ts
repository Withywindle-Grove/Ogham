// A character's load as travel reads it (bq-5, sr-1): what they carry (approved lines, not the ones kept apart: animals,
// vehicles) in the campaign's encumbrance mode, for the full sheet's Movement and its Pack load (sr-9). In armour
// mode the GM's Carrying treasure switch counts (eq-3), as on the Pack tab, so the sheet's speed is travel's; their own
// coin weighs one a coin (FB-11). Null
// while it loads; "error" when it can't be read (Movement then keeps the character's own speed, silently).
import { useEffect, useMemo, useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { Db } from '../core/supabase.ts';
import type { ScoreRecord } from '../modules/characters/scores.ts';
import type { CarriedLoad, EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import { loadInventory, loadInventorySettings, type InventoryLine } from '../modules/inventory/inventory.ts';
import { characterLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { readLoadThings, type LoadThings } from '../modules/inventory/loadThings.ts';
import { loadLimitScores } from '../modules/inventory/limitScores.ts';
import { carrierLines } from '../modules/inventory/packView.ts';
import { loadTreasureSwitch, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { loadPurse, type Coins } from '../modules/inventory/purse.ts';

export interface Carried {
  load: CarriedLoad;
  /** The character's approved lines that count (none kept apart), for the Pack load's groups. */
  lines: InventoryLine[];
  /** What makes the load, for its pop-up (#1885). */
  things: LoadThings;
  mode: EncumbranceMode;
  /** The GM's Carrying treasure switch (eq-3): null follows the pack. */
  treasureSwitch: TreasureSwitch;
}

/**
 * `stored`: the campaign's lines and the character's Carrying treasure switch from the campaign store (a player's own
 * Player tab, perf P4, #728; null until its reads are in), and they are not read here. The campaign's settings (the
 * encumbrance mode) stay outside the store (pa-9) and are read here as before, with each `answer` of the store.
 */
export function useCarriedLoad(
  db: Db,
  campaignId: string,
  actorId: string,
  rules: EncumbranceRules | null,
  refresh: unknown = 0,
  stored?: { lines: readonly InventoryLine[]; answer?: unknown; treasureSwitch: TreasureSwitch; purse?: Coins | null; scores?: ScoreRecord | null } | null,
): Carried | null | 'error' {
  const [carried, setCarried] = useState<Carried | null | 'error'>(null);
  // On the store: the settings read again with each of its answers (a change of them ticks), not of the switch.
  const storedLines = stored?.lines;
  const answer = stored?.answer ?? storedLines;
  const [mode, setMode] = useState<EncumbranceMode | 'error' | null>(null);
  useEffect(() => {
    if (!campaignId || !rules || !answer) return;
    let live = true;
    loadInventorySettings(db, campaignId).then(
      (settings) => live && setMode(settings ? settings.mode : 'error'),
      () => live && setMode('error'),
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, rules, refresh, answer]);
  const treasureSwitch = stored ? stored.treasureSwitch : null;
  // On the store, the character's own coin (FB-11) comes with it (the Pack tab's slice), not from a read here: a read on
  // each answer put one more request on every tap (the perf gate). A purse the reader can't see is no coin.
  const purse = stored?.purse ?? null;
  // What holds their scores comes with the sheet's own character (#1872).
  const scores = stored?.scores ?? null;
  const fromStore = useMemo((): Carried | null | 'error' => {
    if (!rules || !storedLines || mode === null) return null;
    if (mode === 'error') return 'error';
    const read = { campaign: characterLoad(rules, mode, actorId, treasureSwitch), lines: storedLines, carrierId: actorId, purse, scores };
    return { load: readCarried(read).load, things: readLoadThings(read), lines: carrierLines([...storedLines], actorId, rules), mode, treasureSwitch };
  }, [rules, storedLines, mode, actorId, treasureSwitch, purse, scores]);
  useEffect(() => {
    if (!campaignId || !rules || stored !== undefined) return;
    let live = true;
    Promise.all([loadInventory(db, campaignId), loadInventorySettings(db, campaignId), loadTreasureSwitch(db, actorId), loadPurse(db, campaignId, actorId).catch(() => null), loadLimitScores(db, campaignId, rules, actorId)]).then(
      ([inventory, settings, treasureSwitch, purse, scores]) => {
        if (!live) return;
        if (!inventory || !settings || !scores) {
          setCarried('error');
          return;
        }
        const read = { campaign: characterLoad(rules, settings.mode, actorId, treasureSwitch), lines: inventory.lines, carrierId: actorId, purse, scores: scores.get(actorId) ?? null };
        setCarried({
          load: readCarried(read).load,
          things: readLoadThings(read),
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
