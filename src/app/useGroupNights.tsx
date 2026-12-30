// The groups' open nights on the GM's Scene (scene-build SB26; #1805): the database's one reading of them, for the tile
// that ends one and for every tap an open night blocks.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadGroupNights, type GroupNight } from '../modules/expedition/groupNights.ts';
import { useLogVersion, useNightsVersion } from './campaignLog.tsx';

const NONE: ReadonlyMap<number, GroupNight> = new Map();

/**
 * The open nights by group; none until read, and none while not `active`. Read as the Scene opens and with a line about a
 * night. Once one stands, with every line too: the move of the clock or the camp that ends it has no line about the
 * night. So a turn with no night open reads nothing more. A read that failed keeps the last answer, and the next line
 * reads again. `put`: a command's own answer shows at once (`null`: that group's night is over).
 */
export function useGroupNights(db: Db, campaignId: string, active: boolean): { nights: ReadonlyMap<number, GroupNight>; put: (group: number, night: GroupNight | null) => void } {
  const about = useNightsVersion();
  const line = useLogVersion();
  const [read, setRead] = useState<{ of: string; nights: ReadonlyMap<number, GroupNight> } | null>(null);
  const newest = useRef(0);
  /** One stands, or the last read failed: a line of any kind reads again. */
  const again = useRef(false);
  /** The line about a night that has just been read for is a line of any kind too: one read serves both. */
  const justRead = useRef(false);
  const load = useCallback(() => {
    const mine = (newest.current += 1);
    void loadGroupNights(db, campaignId).then((nights) => {
      if (mine !== newest.current) return;
      again.current = nights === null || nights.size > 0;
      if (nights) setRead({ of: campaignId, nights });
    });
  }, [db, campaignId]);
  useEffect(() => {
    if (active) load();
    justRead.current = active;
    return () => {
      // Whatever is on its way is older than what comes next.
      newest.current += 1;
    };
  }, [active, load, about]);
  useEffect(() => {
    if (active && again.current && !justRead.current) load();
    justRead.current = false;
  }, [active, load, about, line]);
  const put = useCallback(
    (group: number, night: GroupNight | null) => {
      newest.current += 1;
      again.current = true;
      setRead((was) => {
        const nights = new Map(was?.of === campaignId ? was.nights : []);
        if (night) nights.set(group, night);
        else nights.delete(group);
        return { of: campaignId, nights };
      });
    },
    [campaignId],
  );
  return { nights: active && read?.of === campaignId ? read.nights : NONE, put };
}
