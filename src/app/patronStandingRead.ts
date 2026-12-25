// The patron's standing as the screens read it (loop 9b; MP-4 #992's Pray read, shared by MP-5 #993's Serves tile and
// the patron's pop-up). One loader, `loadStanding` (patronStanding.ts); this file adds the campaign date it was set
// ("4 Thawmonth", "Day 14") and the tab's hook. Moved from `PrayScreen.tsx` so Pray and the pop-up say the same date.
import { useEffect, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import { loadStanding, type PatronStanding } from '../modules/characters/patronStanding.ts';
import { calendarStartOf, dateOnClock, monthsOf, startIndex } from '../modules/expedition/clock.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { campaignDay } from '../modules/expedition/sceneReading.ts';
import { dateWords } from '../modules/expedition/sceneTop.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';

/** The campaign date a standing was set, from the campaign clock's seconds: "4 Thawmonth", or "Day 14" with no calendar. */
export function sinceWords(since: number | null, setting: CampaignSetting, settings: Record<string, unknown> | null): string | null {
  if (since === null) return null;
  const units = campaignUnits(settings, setting.rulesSets);
  const months = monthsOf(setting.calendar);
  const start = startIndex(months, calendarStartOf(settings?.calendarStart) ?? calendarStartOf(setting.calendar?.defaultStart));
  const date = start ? dateOnClock(months, start, since, 0, units) : null;
  return dateWords({ date, season: null, dayNumber: campaignDay(since, units) });
}

/** The standing read with its date: the standing (null if unreadable) and, while disfavoured, the date it was set. */
export type StandingRead = { standing: PatronStanding | null; since: string | null };

/** Reads a character's standing and, while disfavoured, the campaign's settings for its date (Pray, the pop-up). */
export async function readStandingDated(db: Db, character: { id: string; campaignId: string }, setting: CampaignSetting): Promise<StandingRead> {
  const [standing, settings] = await Promise.all([loadStanding(db, character.id), loadCampaignSettings(db, character.campaignId)]);
  return { standing, since: standing && !standing.favoured ? sinceWords(standing.since, setting, settings) : null };
}

/** The standing read afresh as the patron's page opens; `onRead` takes it (the tab's setter, so the tile follows). */
export function usePatronStanding(db: Db, actorId: string, onRead: (standing: PatronStanding | null) => void) {
  useEffect(() => {
    let live = true;
    void loadStanding(db, actorId).then((read) => live && onRead(read));
    return () => {
      live = false;
    };
    // Read once as it opens; a new setter needn't start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, actorId]);
}

/**
 * The Serves tile's standing (MP-5; the mask beside the name): read once the tab opens, only where the tile shows
 * (`enabled`), so a caster with no patron costs no read. Undefined while it reads, null if unreadable (no mask). Its
 * setter takes the patron's page's fresher read, so the tile's mask follows.
 */
export function useServesStanding(db: Db, actorId: string, enabled: boolean): [PatronStanding | null | undefined, (standing: PatronStanding | null) => void] {
  const [standing, setStanding] = useState<PatronStanding | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void loadStanding(db, actorId).then((read) => {
      if (live) setStanding(read);
    });
    return () => {
      live = false;
    };
  }, [db, actorId, enabled]);
  return [standing, setStanding];
}
