// What the GM's page on Scene draws from (#2301, parent #2298): the campaign store's one read of his Scene
// (public.scene_for_gm, `useGmScene`), as a player's page draws from theirs. Read beside it, because that read does not
// carry them: the setting's rules (kept on the device), the campaign's settings (the caller, the calendar), and, on a
// day of travel, the travel rows with their GM's part (fm-1). The page never waits for the rules or the travel rows: a
// new place is drawn with the store's answer. Only its first draw waits for the settings, one small row sent beside
// the store's read, so it never says "No caller" by mistake.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { campsOn } from '../modules/expedition/campPlay.ts';
import { modeById, readExploration } from '../modules/expedition/modes.ts';
import type { GroupPlace } from '../modules/expedition/placePlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import type { GmScene } from '../modules/expedition/sceneForGm.ts';
import type { PlayersTime } from '../modules/expedition/sceneForPlayers.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { loadTravelGroups } from '../modules/expedition/travelPlay.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useLogVersion } from './campaignLog.tsx';
import { loadCampaignSetting, useRulesEpoch } from './campaignSetting.ts';
import { useGmSettings } from './gmSettings.tsx';
import type { Loaded } from './PartyGroups.tsx';
import { loadTravelView, loadTurnTravellers, type TravelView } from './travelView.ts';
import type { StoreRead } from './useCampaignStore.ts';

type Settings = NonNullable<Loaded['settings']>;

/**
 * A read beside the page, made again whenever `again` changes. Every answer newer than the one held is taken, though a
 * later read is out already: log lines that keep coming never hold it back. A failed read keeps the last good one.
 */
function useReadBeside<T>(read: (() => Promise<T | null>) | null, again: string): { value: T | null; failed: boolean } {
  const [held, setHeld] = useState<{ of: typeof read; value: T | null } | null>(null);
  const marks = useRef({ sent: 0, taken: 0 });
  useEffect(() => {
    if (!read) return;
    const mark = ++marks.current.sent;
    const settle = (value: T | null) => {
      if (mark < marks.current.taken) return;
      marks.current.taken = mark;
      setHeld((had) => {
        const last = had?.of === read ? had : null;
        return last && (value === null || value === last.value) ? last : { of: read, value };
      });
    };
    void read().then(settle, () => settle(null));
  }, [read, again]);
  const answer = read !== null && held?.of === read ? held : null;
  return { value: answer?.value ?? null, failed: answer?.value === null };
}

/** What an expedition's mode asks for beside the store: the day's travel, or the turn's travellers. */
interface Trip {
  expeditionId: string;
  travel: TravelView | null;
  turnTravellers: Map<number, Traveller[]>;
}

/** The trip's part of the page, from the store's time part; null when a read of it failed. */
async function loadTrip(db: Db, campaignId: string, userId: string, expeditionId: string, time: PlayersTime, setting: CampaignSetting, settings: Settings): Promise<Trip | null> {
  const viewer = { userId, gm: true };
  const mode = modeById(readExploration(setting.rulesSets).modes, time.scene.expedition?.mode ?? '');
  const byDay = mode?.pace === 'day' && mode.wild.travel;
  // The store's travel rows lack the GM's part (a place not shown yet that a group is on its way to), so his are read here.
  const rows = byDay ? await loadTravelGroups(db, campaignId, expeditionId) : time.travel;
  if (!rows) return null;
  // The way is left out: the page puts each group's way over the view itself (`travelAsExplored`).
  const stored = { travel: rows, lost: time.lost, weather: time.weather, loads: time.loads, switches: time.switches };
  const [travel, turnTravellers] = await Promise.all([
    loadTravelView(db, campaignId, time.scene, setting, settings, time.members, time.marchers, viewer, stored),
    mode?.perStep ? loadTurnTravellers(db, campaignId, setting, settings, time.members, time.marchers, viewer, time.loads) : new Map<number, Traveller[]>(),
  ]);
  return { expeditionId, travel, turnTravellers };
}

const NO_PLACES: Map<number, GroupPlace> = new Map();

/**
 * The GM's page: null while its first read is out, 'error' when that got no answer (or was refused). `refreshFailed`: a
 * later read failed, and the page shows what it had. `userId` null: not his page, and nothing is read.
 */
export function useGmPartyPage(db: Db, userId: string | null, campaignId: string, scene: StoreRead<GmScene>, version: number): { loaded: Loaded | null | 'error'; refreshFailed: boolean } {
  const logVersion = useLogVersion();
  const rulesEpoch = useRulesEpoch(campaignId);
  const readSetting = useCallback(() => loadCampaignSetting(db, userId ?? '', campaignId), [db, userId, campaignId]);
  const { value: setting, failed: settingFailed } = useReadBeside(userId === null ? null : readSetting, `${version}:${logVersion}:${rulesEpoch}`);
  const settingsRead = useGmSettings(db, campaignId, userId !== null, version);
  const answered = settingsRead !== null;
  const settings = settingsRead?.value ?? null;

  const time = scene.value?.place.time ?? null;
  const expeditionId = time?.scene.expedition?.id ?? null;
  const [tripRead, setTrip] = useState<{ trip: Trip | null; failed: boolean }>({ trip: null, failed: false });
  const marks = useRef({ sent: 0, taken: 0 });
  useEffect(() => {
    if (userId === null || !time || !expeditionId || !setting || !settings) return;
    const mark = ++marks.current.sent;
    void loadTrip(db, campaignId, userId, expeditionId, time, setting, settings).then((read) => {
      if (mark < marks.current.taken) return;
      marks.current.taken = mark;
      setTrip((had) => ({ trip: read ?? had.trip, failed: read === null }));
    });
  }, [db, userId, campaignId, time, expeditionId, setting, settings]);
  const trip = tripRead.trip?.expeditionId === expeditionId ? tripRead.trip : null;

  const loaded = useMemo((): Loaded | null | 'error' => {
    if (scene.status === 'refused') return 'error';
    const place = scene.value?.place;
    // An older copy on the device has no pieces: it counts as not read, so no eye is drawn shut that may be open.
    if (!place?.time || !place.groupPlaces || !place.meeting) return scene.failed ? 'error' : null;
    if (!answered) return null;
    const { scene: now, members, marchers, camps } = place.time;
    return {
      members,
      marchers,
      expedition: now.expedition,
      places: now.expedition ? place.groupPlaces : NO_PLACES,
      lastPlaces: now.expedition ? NO_PLACES : place.groupPlaces,
      meeting: place.meeting,
      recent: place.recentRows,
      setting,
      settingFailed,
      settings,
      travel: trip?.travel ?? null,
      camps: trip?.travel ? campsOn(camps, trip.travel.day) : new Map(),
      now: now.clock?.seconds ?? 0,
      townMode: now.expedition?.mode ?? now.lastMode ?? null,
      adventure: now.campaignMode !== 'downtime',
      units: setting ? campaignUnits(settings, setting.rulesSets) : null,
      turnTravellers: trip?.turnTravellers ?? null,
      // A player's parts: none on the GM's page.
      scene: new Map(),
      towns: new Map(),
      townsHere: new Set(),
      placeRules: [],
      pictures: new Map(),
    };
  }, [scene.status, scene.value, scene.failed, answered, setting, settingFailed, settings, trip]);
  return { loaded, refreshFailed: scene.failed || tripRead.failed };
}
