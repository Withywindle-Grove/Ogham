// The players' map in a dungeon (dungeon-maps DM6; sb-1; frame 82-6 of december/82, redrawn and approved 17 Dec 2026;
// #959). On a player's Scene, in the map's place, for a group whose marker stands on a level with a players' copy:
//   * the card shows the level's players' copy (sb-1: every square neither explored nor revealed painted dark on the
//     GM's device); a tap opens the players' big map;
//   * the big map: the level buttons for the levels the party visited or was shown that have a copy (DM6), the copy,
//     the fog solid over every square this reader's groups haven't explored and nobody revealed, the doors touching what
//     they see (never a secret door), their own markers; no key, no room number, no legend; nothing moves (the
//     caller's path is #961); its foot says where the group is.
// Hard rule 5: players read only the copy (a `mapView` asset shown to every member); the original stays the GM's. The
// read comes again with the log and with the campaign's ticks (a move or a reveal ticks it), and the copy's link is
// made again when what they see changes, and once more a little later, after the GM's device has sent the new copy.
import { useEffect, useState } from 'react';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import { listenToCampaign } from '../core/storeTicks.ts';
import type { Db } from '../core/supabase.ts';
import { dimRuns } from '../modules/expedition/bigMap.ts';
import { loadPlayersDungeons, playersReadKey, REVEAL_WORDS, type PlayersDungeon } from '../modules/expedition/playersMap.ts';
import { BigMap } from '../ui/DungeonMapParts.tsx';
import { MapCard, type MapSource } from '../ui/MapParts.tsx';
import { useTabShown } from '../ui/tabShown.ts';
import { useLogVersion } from './campaignLog.tsx';
import { COPY_WAIT_MS } from './DungeonMapReveal.tsx';

/** How long after a change the copy's link is made again: the GM's short wait, and time to send it. */
export const COPY_AGAIN_MS = COPY_WAIT_MS + 3000;

/**
 * Each of the reader's groups' dungeon (by group number), read while `on`: again with the log, the campaign's ticks
 * and the device coming back. Null until read; a failed read keeps the last good one.
 */
export function usePlayersDungeons(db: Db, campaignId: string, on: boolean): ReadonlyMap<number, PlayersDungeon> | null {
  // In a tab kept drawn while another shows (SB-5), it reads nothing and keeps what it read; it reads again as the tab
  // shows.
  const shown = useTabShown();
  const reading = on && shown;
  const logVersion = useLogVersion();
  const [tick, setTick] = useState(0);
  const [read, setRead] = useState<ReadonlyMap<number, PlayersDungeon> | null>(null);
  useEffect(() => {
    if (!reading) return;
    return listenToCampaign(db, campaignId, () => setTick((n) => n + 1), () => setTick((n) => n + 1));
  }, [db, campaignId, reading]);
  useEffect(() => {
    if (!reading) return;
    let live = true;
    void loadPlayersDungeons(db, campaignId).then((found) => live && found && setRead(found));
    return () => {
      live = false;
    };
  }, [db, campaignId, reading, logVersion, tick]);
  return on ? read : null;
}

/** The copy's link for a level: made again when what players see of it changes, and once more a little later. */
function useCopyLink(db: Db, campaignId: string, assetId: string, readKey: string): { src: string | null; failed: boolean; retry: () => void } {
  const [round, setRound] = useState(0);
  const [link, setLink] = useState<{ key: string; src: string | null } | null>(null);
  const key = `${assetId}:${readKey}:${round}`;
  useEffect(() => {
    const path = assetPath(campaignId, assetId);
    let live = true;
    const fetchLink = () => {
      forgetFileLinks(path);
      void fileLinks(db, [path]).then((links) => live && setLink({ key, src: links.get(path) ?? null }));
    };
    fetchLink();
    const later = setTimeout(fetchLink, COPY_AGAIN_MS);
    return () => {
      live = false;
      clearTimeout(later);
    };
  }, [db, campaignId, assetId, key]);
  const shown = link?.key === key ? link : null;
  return { src: shown?.src ?? null, failed: !!shown && !shown.src, retry: () => setRound((n) => n + 1) };
}

/** The players' dungeon card (82-6, in the map's place) and its big map. `where` is the group's place, when shown. */
export function PlayersDungeonCard({ db, campaignId, dungeon, label, who, where }: { db: Db; campaignId: string; dungeon: PlayersDungeon; label: string; who: string; where: string | null }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const here = dungeon.levels[dungeon.at]!;
  const shown = (open && picked !== null ? dungeon.levels[picked] : undefined) ?? here;
  const card = useCopyLink(db, campaignId, here.level.viewAssetId, playersReadKey(here.level));
  const map = useCopyLink(db, campaignId, shown.level.viewAssetId, playersReadKey(shown.level));
  const cardSource: MapSource = { src: card.src, alt: `${here.name}, the map`, failed: card.failed };
  const level = shown.level;
  return (
    <>
      <MapCard source={cardSource} title={here.name} label={label} onOpen={() => setOpen(true)} onRetry={card.retry} />
      {open && (
        <BigMap
          dungeon=""
          level={shown.name}
          levels={dungeon.levels.map((l) => ({ name: l.name, current: l === shown }))}
          onLevel={setPicked}
          source={{ src: map.src, alt: `${shown.name}, the map`, failed: map.failed }}
          grid={{
            width: level.width,
            height: level.height,
            pixels: level.pixels,
            doors: level.doors,
            unfound: new Set<number>(),
            rooms: [],
            dim: dimRuns(level.width, level.height, level.squares, { whole: level.whole, squares: [] }),
            fog: 'dark',
          }}
          markers={level.markers}
          group={level.markers[0]?.group ?? 1}
          foot={where && shown === here ? { words: REVEAL_WORDS.where(who, where), past: false } : null}
          legend={false}
          onClose={() => {
            setOpen(false);
            setPicked(null);
          }}
          onRetry={map.retry}
        />
      )}
    </>
  );
}
