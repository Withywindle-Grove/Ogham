// The GM's device tells the database which door of each level of a dungeon is which way of the pack (map.sendDoors; SB21,
// #1791, #1802): when a map file is added, when the GM's place page stands on the level, and when the GM opens its map.
// Until then players are sent no door and no painted copy of a level with a hidden way they have not found.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { BigMapLevels } from '../modules/expedition/bigMap.ts';
import { doorsToSend, sendDoors } from '../modules/expedition/levelDoors.ts';
import { registry } from './services.ts';

/** On the GM's map while a level's doors did not go. */
export const DOORS_FAILED_WORDS = 'The doors didn’t send. Players may not see this dungeon’s doors or map yet. Open the map again.';

/** Sends the doors of every level that keeps a grid; false when one did not go. The same again changes nothing. */
export async function sendLevelDoors(db: Db, user: CurrentUser, campaignId: string, dungeon: BigMapLevels): Promise<boolean> {
  const sent = await Promise.all(doorsToSend(campaignId, dungeon).map((input) => runCommand(registry, db, user, sendDoors, input)));
  return sent.every((one) => one.ok);
}

/** Sends a dungeon's doors once read, and again when a later read gives others or the last send failed. */
export function useSentDoors(db: Db, user: CurrentUser, campaignId: string, dungeon: BigMapLevels | null): { failed: boolean } {
  const last = useRef('');
  const [failed, setFailed] = useState(false);
  const latest = useRef(user);
  useEffect(() => {
    latest.current = user;
  });
  useEffect(() => {
    if (!dungeon) return;
    const key = JSON.stringify(doorsToSend(campaignId, dungeon));
    if (key === last.current) return;
    last.current = key;
    void sendLevelDoors(db, latest.current, campaignId, dungeon).then((went) => {
      if (last.current !== key) return;
      if (!went) last.current = '';
      setFailed(!went);
    });
  }, [db, campaignId, dungeon]);
  return { failed };
}
