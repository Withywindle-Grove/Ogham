// The character's things for the Player tab's left (#1835) and the Pack tab (#1873): the reads the Pack makes, and
// the one way to write there. On the campaign store the lines come with its answers and only the rules and settings are read here; off
// it (the GM's view) all of it is.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { loadHiddenCharges } from '../../modules/inventory/charges.ts';
import { loadCarriers, loadInventorySettings, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { campaignLoad, readCarried } from '../../modules/inventory/carriedReading.ts';
import type { CarriedLoad } from '../../modules/inventory/encumbrance.ts';
import { readLoadThings } from '../../modules/inventory/loadThings.ts';
import { loadLimitScores, type LimitScores } from '../../modules/inventory/limitScores.ts';
import { asPlayerSees } from '../../modules/inventory/playerFace.ts';
import type { Coins } from '../../modules/inventory/purse.ts';
import { overLimitWords } from '../../modules/inventory/stashTake.ts';
import { loadTreasureSwitches } from '../../modules/inventory/treasureSwitch.ts';
import { loadInventoryAsShown } from '../../modules/expedition/magicItemRows.ts';
import { useTabShowings } from '../../ui/tabShown.ts';
import { useLogVersion } from '../campaignLog.tsx';
import { loadCampaignSetting, useRulesEpoch } from '../campaignSetting.ts';
import type { Run } from '../packHelpers.ts';
import type { StoredPack } from '../storedPack.ts';
import { usePlayerView } from '../playerView.ts';

async function readRules(db: Db, userId: string, campaignId: string) {
  const [setting, settings] = await Promise.all([loadCampaignSetting(db, userId, campaignId), loadInventorySettings(db, campaignId)]);
  return setting && settings ? { setting, mode: settings.mode, rechargeDefault: settings.rechargeDefault } : null;
}

/** `readAt`: when it was sent (ms since the epoch); Infinity for things that the store holds, which knows its own. */
async function readThings(db: Db, campaignId: string) {
  const readAt = Date.now();
  const [inventory, carriers, hidden, treasure] = await Promise.all([
    loadInventoryAsShown(db, campaignId),
    loadCarriers(db, campaignId),
    loadHiddenCharges(db, campaignId),
    loadTreasureSwitches(db, campaignId),
  ]);
  return inventory && carriers ? { lines: inventory.lines, carriers, hidden, treasure: treasure ?? new Map(), readAt } : null;
}

type Read<T> = T | 'error' | null;
type Rules = NonNullable<Awaited<ReturnType<typeof readRules>>>;
type Things = NonNullable<Awaited<ReturnType<typeof readThings>>>;

export function useLeftPack({ db, user, campaignId, stored, onChanged }: { db: Db; user: CurrentUser; campaignId: string; stored: StoredPack | null | undefined; onChanged?: (() => void) | undefined }) {
  const onStore = stored !== undefined;
  const answer = stored && !stored.failed ? (stored.answer ?? stored.lines) : null;
  const [rules, setRules] = useState<Read<Rules>>(null);
  const [ownThings, setOwnThings] = useState<Read<Things>>(null);
  // Which showing of the kept tab the things off the store were read for (useTabShowings).
  const [readFor, setReadFor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const logVersion = useLogVersion();
  const showings = useTabShowings();
  const rulesEpoch = useRulesEpoch(campaignId);
  const asPlayer = usePlayerView() !== null;
  const readAgain = useCallback(() => {
    if (stored) stored.retry();
    else setAgain((n) => n + 1);
  }, [stored]);
  // On the store a change shows as a new answer, so the log is no second reason to read (one read a turn; the speed gate).
  const logRead = onStore ? 0 : logVersion;

  useEffect(() => {
    let live = true;
    readRules(db, user.id, campaignId).then(
      (read) => live && setRules(read ?? 'error'),
      () => live && setRules('error'),
    );
    return () => {
      live = false;
    };
  }, [db, user.id, campaignId, answer, rulesEpoch, logRead, showings]);
  useEffect(() => {
    if (onStore) return;
    let live = true;
    const answer = (read: Things | null) => {
      if (!live) return;
      setOwnThings(read ?? 'error');
      setReadFor(showings);
    };
    readThings(db, campaignId).then(answer, () => answer(null));
    return () => {
      live = false;
    };
  }, [db, campaignId, onStore, logVersion, showings, again]);

  const things = useMemo((): Read<Things> => {
    const read: Read<Things> = !onStore
      ? ownThings
      : stored && (stored.failed ? 'error' : { lines: [...stored.lines], carriers: [...stored.carriers], hidden: new Map(), treasure: new Map(stored.treasure), readAt: Infinity });
    // The GM's view shows the player's face of a thing whose truth is hidden.
    return asPlayer && read && read !== 'error' ? { ...read, lines: read.lines.map(asPlayerSees) } : read;
  }, [onStore, stored, ownThings, asPlayer]);

  const run = useCallback<Run>(
    async (write) => {
      setBusy(true);
      setProblem(null);
      const result = await write();
      setBusy(false);
      if (!result.ok) setProblem(result.message);
      // Saved, or refused as an old copy: what is there now is read.
      if (result.ok || result.reason === 'stale') readAgain();
      if (result.ok) onChanged?.();
      return result.ok;
    },
    [readAgain, onChanged],
  );

  // What holds each character's scores, asked only where a score moves the limit (#1872); a failed read leaves the last.
  const [scores, setScores] = useState<LimitScores | null>(null);
  const encumbrance = rules && rules !== 'error' ? rules.setting.encumbrance : null;
  useEffect(() => {
    if (!encumbrance?.scoreLimit) return;
    let live = true;
    loadLimitScores(db, campaignId, encumbrance).then(
      (read) => live && read && setScores(read),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, encumbrance, things]);

  const failed = rules === 'error' || things === 'error';
  const pack = rules && things && rules !== 'error' && things !== 'error' ? { ...rules, ...things } : null;

  /** A character's load, from these lines of the campaign, with their coin where the reader sees it. */
  const loadOf = (actorId: string, purse: Coins | null, lines: InventoryLine[] = pack?.lines ?? []): CarriedLoad =>
    pack ? readCarried({ campaign: campaignLoad(pack.setting.encumbrance, pack.mode, pack.treasure), lines, carrierId: actorId, purse, scores: scores?.get(actorId) ?? null }).load : { mode: 'none' };

  /** What makes that load, for its pop-up (#1885), read from the same. */
  const loadThingsOf = (actorId: string, purse: Coins | null) =>
    pack && readLoadThings({ campaign: campaignLoad(pack.setting.encumbrance, pack.mode, pack.treasure), lines: pack.lines, carrierId: actorId, purse });

  /** A give past the receiver's limit, in words (#1672): their load with the thing added, a container with what it holds, and their coin where the store holds it. */
  const overLimit = (to: NamedCarrier, line: InventoryLine, qty: number): string | null => {
    if (!pack || !to.actorId) return null;
    const theirs = { actorId: to.actorId, locationId: to.locationId, equipped: false };
    const whole = qty === line.qty;
    const rest = pack.lines.flatMap((l) => (l.id === line.id ? (whole ? [] : [{ ...l, qty: l.qty - qty }]) : whole && l.containerLineId === line.id ? [{ ...l, ...theirs }] : [l]));
    const lines = [...rest, { ...line, ...theirs, id: whole ? line.id : `${line.id}:given`, qty, containerLineId: null }];
    return overLimitWords(loadOf(to.actorId, stored?.pack?.purses.get(to.actorId) ?? null, lines));
  };

  // Whether the load can be told from what is here: read for this showing of the tab, with the score that moves the limit.
  const settled = pack !== null && (onStore || readFor === showings) && !(encumbrance?.scoreLimit && scores === null);

  return { pack, answered: failed || pack !== null, settled, busy, problem, run, readAgain, loadOf, loadThingsOf, overLimit };
}
