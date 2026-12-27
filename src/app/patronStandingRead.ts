// The patron's standing as the screens read it (loop 9b; MP-4 #992's Pray read, shared by the Patron tile and the
// patron's page). One loader, `loadStanding` (patronStanding.ts); this file adds the campaign date it was set
// ("4 Thawmonth", "Day 14") and the tab's hook. Moved from `PrayScreen.tsx` so Pray and the pop-up say the same date.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { servedPatronOf, withheldLevels, type Withheld } from '../modules/characters/magicTabView.ts';
import type { Patron } from '../modules/characters/patrons.ts';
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

/** A divine caster's patron and its standing, read once for the whole Player screen (`useServedPatron`). */
export interface ServedPatron {
  /** Null for a caster with none in play: nothing is withheld, and nothing is read. */
  patron: Patron | null;
  /** Undefined while it is read, null if unreadable. */
  standing: PatronStanding | null | undefined;
  /** The levels it withholds; `unread` while the standing is not known, and no spell of the patron's is cast then. */
  withheld: Withheld;
  /** Takes a fresher read (the patron's page), and each standing the GM saves. */
  setStanding: (standing: PatronStanding | null) => void;
  /** Reads it again, after a read that failed. */
  again: () => void;
}

/**
 * The one read of the patron's standing: the Player screen's, handed to the Magic tab, the pinned spells and the light
 * ring, so they agree on what is withheld. A caster with no patron costs no read. Read again when `refresh` changes (the
 * tab shown, a try again) and by `again`; a later read that fails keeps the standing last read.
 */
export function useServedPatron(db: Db, character: Pick<MyCharacter, 'id' | 'creation'>, klass: Record<string, unknown> | null, setting: CampaignSetting | null, refresh: string): ServedPatron {
  const patron = useMemo(() => servedPatronOf(klass, character.creation, (setting?.all ?? []).filter((e) => e.kind === 'patron')), [klass, character.creation, setting]);
  const [read, setRead] = useState<{ actorId: string; standing: PatronStanding | null } | null>(null);
  const [tries, setTries] = useState(0);
  const actorId = character.id;
  const setStanding = useCallback((next: PatronStanding | null) => setRead((last) => ({ actorId, standing: next ?? (last?.actorId === actorId ? last.standing : null) })), [actorId]);
  const serves = patron !== null;
  useEffect(() => {
    if (!serves) return;
    let live = true;
    void loadStanding(db, actorId).then((next) => live && setStanding(next));
    return () => {
      live = false;
    };
  }, [db, actorId, serves, setStanding, refresh, tries]);
  const again = useCallback(() => setTries((n) => n + 1), []);
  const standing = read?.actorId === actorId ? read.standing : undefined;
  return { patron, standing, withheld: withheldLevels(patron, standing), setStanding, again };
}
