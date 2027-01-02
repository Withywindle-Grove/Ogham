// The GM's view as a player (C15f), and his own character's page, for the page of a town (#2248): the one read that a
// player's store makes, made as that player, now and with every log line. A failed read keeps the last good one.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadSceneAsPlayer, type PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import { useLogVersion } from './campaignLog.tsx';

/** `waits`: the first answer is not back yet. With `on` false nothing is read. */
export function useSceneAsPlayer(db: Db, campaignId: string, on: boolean, asPlayer?: string): { scene: PlayersScene | null; waits: boolean } {
  const logVersion = useLogVersion();
  const [read, setRead] = useState<{ scene: PlayersScene | null; tried: boolean }>({ scene: null, tried: false });
  useEffect(() => {
    if (!on) return;
    let live = true;
    void loadSceneAsPlayer(db, campaignId, asPlayer).then((scene) => live && setRead((was) => ({ scene: scene ?? was.scene, tried: true })));
    return () => {
      live = false;
    };
  }, [db, campaignId, on, asPlayer, logVersion]);
  return { scene: on ? read.scene : null, waits: on && !read.tried };
}
