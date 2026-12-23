// The players' map in a dungeon (dungeon-maps DM6; sb-1; frame 82-6 of december/82, redrawn and approved 17 Dec 2026;
// #959). On a player's Scene, in the map's place, for a group whose marker stands on a level with a players' copy:
//   * the card shows the level's players' copy (sb-1: every square neither explored nor revealed painted dark on the
//     GM's device); a tap opens the players' big map;
//   * the big map: the level buttons for the levels the party visited or was shown that have a copy (DM6), the copy,
//     the fog solid over every square this reader's groups haven't explored and nobody revealed, the doors touching what
//     they see (never a secret door), their own markers; no key, no room number, no legend; nothing moves (the
//     caller's path is #961); its foot says where the group is.
// Hard rule 5: players read only the copy (a `mapView` asset shown to every member); the original stays the GM's. The
// read comes again with the campaign's ticks (a move or a reveal ticks it; their log lines are the GM's alone) while the
// reader knows a level, and with a change of their groups' places while they know none (fix-959-db-red: a tap that
// touches no dungeon reads nothing, and no tap reads twice); the copy's link is made again when what they see changes,
// and once more a little later, after the GM's device has sent the new copy.
import { useEffect, useRef, useState } from 'react';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import { listenToCampaign } from '../core/storeTicks.ts';
import type { Db } from '../core/supabase.ts';
import { dimRuns } from '../modules/expedition/bigMap.ts';
import { playersReadKey, readPlayersDungeons, REVEAL_WORDS, type PlayersDungeon } from '../modules/expedition/playersMap.ts';
import { BigMap } from '../ui/DungeonMapParts.tsx';
import { MapCard, type MapSource } from '../ui/MapParts.tsx';
import { useTabShown } from '../ui/tabShown.ts';
import { COPY_WAIT_MS } from './DungeonMapReveal.tsx';

/** How long after a change the copy's link is made again: the GM's short wait, and time to send it. */
export const COPY_AGAIN_MS = COPY_WAIT_MS + 3000;

/**
 * Each of the reader's groups' dungeon (by group number), read while `on`: once as it starts, again with the campaign's
 * ticks while the reader knows a level, again with a change of `placesKey` (their groups' places; null: not read yet)
 * while they know none, and again with the device coming back. Null until read; a failed read keeps the last good one.
 */
export function usePlayersDungeons(db: Db, campaignId: string, on: boolean, placesKey: string | null = null): ReadonlyMap<number, PlayersDungeon> | null {
  // In a tab kept drawn while another shows (SB-5), it reads nothing and keeps what it read; it reads again as the tab
  // shows.
  const shown = useTabShown();
  const reading = on && shown;
  const [tick, setTick] = useState(0);
  const [read, setRead] = useState<ReadonlyMap<number, PlayersDungeon> | null>(null);
  // Whether the last read found a level the reader knows (with a copy or not).
  const knows = useRef(false);
  useEffect(() => {
    if (!reading) return;
    return listenToCampaign(
      db,
      campaignId,
      () => knows.current && setTick((n) => n + 1),
      () => setTick((n) => n + 1),
    );
  }, [db, campaignId, reading]);
  // Entering a level's place (Move on, its visit shown) is how a reader comes to know a level they didn't: the only
  // change read while they know none. While they know one, the tick that comes with the change reads instead.
  const lastPlaces = useRef(placesKey);
  useEffect(() => {
    if (placesKey === null) return;
    const before = lastPlaces.current;
    lastPlaces.current = placesKey;
    if (before !== null && before !== placesKey && !knows.current) setTick((n) => n + 1);
  }, [placesKey]);
  useEffect(() => {
    if (!reading) return;
    let live = true;
    void readPlayersDungeons(db, campaignId).then((found) => {
      if (!live || !found) return;
      knows.current = found.knows;
      setRead(found.dungeons);
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, reading, tick]);
  return on ? read : null;
}

/**
 * The copy's link for a level: made again when what players see of it changes, and once more a little later. None
 * while the copy is held back (`assetId` null, HO-1): the frame waits until the GM's device sends it again.
 */
function useCopyLink(db: Db, campaignId: string, assetId: string | null, readKey: string): { src: string | null; failed: boolean; retry: () => void } {
  const [round, setRound] = useState(0);
  const [link, setLink] = useState<{ key: string; src: string | null } | null>(null);
  const key = `${assetId}:${readKey}:${round}`;
  useEffect(() => {
    if (!assetId) return;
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
  const shown = assetId && link?.key === key ? link : null;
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
            // A found map (#1816): the copy itself holds what players see, and nothing says what it leaves out.
            dim: level.found ? [] : dimRuns(level.width, level.height, level.squares),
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
