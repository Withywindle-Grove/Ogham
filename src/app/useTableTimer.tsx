// The GM's timer, read and kept live while the Scene shows (scene-build SB19; #1687): once when `active` begins and after
// each change of the timer, never on a tick of the Scene.
import { useCallback } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadCampaignTimer } from '../modules/expedition/timers.ts';
import { useTimerVersion } from './campaignLog.tsx';
import { useLiveRead, type LiveRead } from './liveRead.ts';
import { holdTimer, type TableTimer } from './tableTimer.ts';

export function useTableTimer(db: Db, campaignId: string, active: boolean): LiveRead<TableTimer> {
  const load = useCallback(() => loadCampaignTimer(db, campaignId), [db, campaignId]);
  return useLiveRead({ load, hold: holdTimer, active, version: useTimerVersion() });
}
