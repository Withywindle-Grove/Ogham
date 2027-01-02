// Whether an encounter broke a camp's night, for the GM's camp card (#2793; csw-1): the same rule as Next day's
// (`nightBroke`), so the card offers Slept well just when Next day will ask for it. The GM's alone: the night's check is
// hidden from players, so their card never asks and never says.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { CampRow } from '../modules/expedition/campPlay.ts';
import { checksOf, nightBroke, nightChecksOf } from '../modules/expedition/nightCheck.ts';
import { loadCheckResults, type CheckResult } from '../modules/expedition/reminderPlay.ts';
import { useVersionOf } from './campaignLog.tsx';
import type { CampInfo } from './campView.ts';

const RETRY_MS = 10_000;

/**
 * `broken` is null while the answer is not known: the first read is out, or it failed (`failed`, cs-55) and is tried again
 * every ten seconds. A later read that fails keeps the last answer. Nothing is read, and the answer is false, for a player,
 * and for a camp with no night check or no Sleep step to mark.
 */
export function useCampBroken({ db, gm, info, camp }: { db: Db; gm: boolean; info: CampInfo; camp: CampRow }): { broken: boolean | null; failed: boolean } {
  const nightChecks = nightChecksOf(info.steps);
  const asks = gm && !camp.quick && nightChecks.size > 0 && info.steps.some((s) => s.part === 'sleep');
  const version = useVersionOf('checks');
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!asks) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const found = await loadCheckResults(db, camp.campaignId, 24).catch(() => null);
      if (!current) return;
      setFailed(!found);
      if (found) setResults(found);
      else timer = setTimeout(() => void read(), RETRY_MS);
    };
    void read();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [db, asks, camp.campaignId, version]);
  if (!asks) return { broken: false, failed: false };
  return { broken: results && nightBroke(checksOf(results, camp.expeditionId), nightChecks, camp), failed: failed && !results };
}
