// The campaign's settings on the GM's Scene (#2304, parent #2298). They stay outside the campaign store (pa-9). Each
// part of his Scene (the time strip, the page, the marching order, the weather, the status book) read them again with
// every line of the log; now they read them again only after a line about the campaign's own row, which holds them.
import { useEffect, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import { useLogVersion, useVersionOf } from './campaignLog.tsx';

type Settings = Awaited<ReturnType<typeof loadCampaignSettings>>;

/**
 * The settings as last read well (`value` null: never yet), or null while the first read is out. A read that fails keeps
 * the last good one and is tried again with the next line of the log. `on` false: nothing is read. `again`: read at
 * once when it changes (Try again, and a change of the part made on this page).
 */
export function useGmSettings(db: Db, campaignId: string, on: boolean, again = 0): { value: Settings } | null {
  const lines = useVersionOf('campaign');
  const logVersion = useLogVersion();
  const [held, setHeld] = useState<{ value: Settings; failed: boolean } | null>(null);
  const retry = held?.failed ? logVersion : 0;
  useEffect(() => {
    if (!on) return;
    let current = true;
    void loadCampaignSettings(db, campaignId).then((value) => current && setHeld((had) => ({ value: value ?? had?.value ?? null, failed: value === null })));
    return () => {
      current = false;
    };
  }, [db, campaignId, on, again, lines, retry]);
  return on ? held : null;
}
