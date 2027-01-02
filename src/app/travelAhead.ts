// Travel's list read ahead of its tap (#2314): the ways on from the party's place, read once the page has its place and
// nothing has happened for a moment, and kept while nothing they are worked out from has changed. A line of the log
// about any of that drops the list the moment it is heard, so a way that is locked now is never offered as open. The
// GM's alone: the list holds what players may not read, in this page's memory, and goes with the page.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { isOwnRequest, onOwnWrite } from '../core/ownWrites.ts';
import { loadMoveOnChecked } from '../modules/expedition/moveOnOpen.ts';
import type { MoveOnRead } from '../modules/expedition/moveOnWays.ts';
import type { LocationsAtHand } from '../modules/expedition/placeRules.ts';
import { useRulesEpoch } from './campaignSetting.ts';
import { onLineHeard } from './heardLines.ts';
import { changesTravel } from './logTableCounts.ts';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { gmSceneMoveOnRows } from './useCampaignStore.ts';

/** How long nothing has happened before the list is read ahead: the page's own reads after a move go first. */
export const TRAVEL_QUIET = 600;
/** A command of this device has answered and its lines are not in yet: how long the list waits for them, then for the rest of them. */
const LINES_WAIT = 5000;
const LINES_REST = 300;

/** The places of one pack as the campaign's entries at hand hold them; null when the pack's format version is not known. Pure. */
export function locationsAtHand(read: AtHandRead | null, packId: string): LocationsAtHand | null {
  const version = read?.packs.find((p) => p.packId === packId)?.formatVersion;
  if (!read || version === undefined) return null;
  return { version, byId: new Map(read.entries.flatMap((e) => (e.kind === 'location' && e.packId === packId ? [[e.packEntryId, e] as const] : []))) };
}

export interface TravelAhead {
  /** The ways on: the list at hand, else read now. */
  read: () => Promise<MoveOnRead | null>;
  /** Goes up when a list at hand was dropped, so an open sheet reads again. */
  version: number;
}

type Kept = { read: Promise<MoveOnRead | null> };

export function useTravelAhead({ db, userId, campaignId, expeditionId, group, placeId, entries }: { db: Db; userId: string; campaignId: string; expeditionId: string | null; group: number; placeId: string | null; entries: AtHandRead | null }): TravelAhead {
  const [version, setVersion] = useState(0);
  const epoch = useRulesEpoch(campaignId);
  const atHand = useRef(entries);
  useEffect(() => {
    atHand.current = entries;
  }, [entries]);
  const load = useCallback(
    () => (expeditionId === null ? Promise.resolve(null) : loadMoveOnChecked(db, campaignId, expeditionId, gmSceneMoveOnRows(db, userId, campaignId), (packId) => locationsAtHand(atHand.current, packId), group)),
    [db, userId, campaignId, expeditionId, group],
  );
  const take = useRef<(() => Promise<MoveOnRead | null>) | null>(null);

  useEffect(() => {
    if (expeditionId === null || placeId === null) return;
    let kept: Kept | null = null;
    // Whether a key's carrier is on the list: only then does a thing that changes hands change it.
    let keys = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // This device's commands that answered since the list was read: until when each one's lines may still come.
    const waiting = new Map<string, number>();
    // Those that answered before it was read: the list has what they changed.
    const seen = new Set<string>();
    const heardAt = new Map<string, number>();

    const begin = (): Kept => {
      for (const id of waiting.keys()) seen.add(id);
      waiting.clear();
      const mine: Kept = { read: load() };
      kept = mine;
      keys = true;
      mine.read.then(
        (found) => {
          if (kept !== mine) return;
          // A read that failed is not kept: the tap reads again.
          if (!found) kept = null;
          else keys = found.keys.size > 0 || found.ways.some((way) => way.locked);
        },
        () => void (kept === mine && (kept = null)),
      );
      return mine;
    };
    const usable = () => kept !== null && [...waiting.values()].every((until) => until <= Date.now());
    const plan = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (kept === null) begin();
      }, TRAVEL_QUIET);
    };
    const drop = () => {
      if (kept !== null) setVersion((v) => v + 1);
      kept = null;
    };

    take.current = () => {
      if (!usable()) return begin().read;
      return kept!.read.then((found) => found ?? begin().read);
    };
    const stopOwn = onOwnWrite((id = '') => {
      const heard = heardAt.get(id);
      waiting.set(id, heard === undefined ? Date.now() + LINES_WAIT : heard + LINES_REST);
      plan();
    });
    const stopLines = onLineHeard(campaignId, (event) => {
      const id = event?.requestId;
      if (id) {
        heardAt.set(id, Date.now());
        if (waiting.has(id)) waiting.set(id, Date.now() + LINES_REST);
      }
      // A command that failed or had no answer is not this page's own any more: its change came after the read.
      if (!(id && seen.has(id) && isOwnRequest(id)) && changesTravel(event, keys)) drop();
      plan();
    });
    plan();
    return () => {
      clearTimeout(timer);
      stopOwn();
      stopLines();
      take.current = null;
    };
  }, [campaignId, expeditionId, placeId, load, epoch]);

  const read = useCallback(() => (take.current ?? load)(), [load]);
  return { read, version };
}
