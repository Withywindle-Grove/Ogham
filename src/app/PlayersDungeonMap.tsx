// The players' map in a dungeon (dungeon-maps DM6; sb-1; frame 82-6 of december/82, redrawn and approved 17 Dec 2026;
// #959). On a player's Scene, in the map's place, for a group whose marker stands on a level with a players' copy:
//   * the card shows the level's players' copy (sb-1: every square neither explored nor revealed painted dark on the
//     GM's device), or the drawing that the GM's device sent of a level with no map picture (#1865); a tap opens the
//     players' big map;
//   * the open map is PlayersBigMap.tsx's: the levels the party visited or was shown that have a copy (DM6), the fog
//     solid over every square this reader's groups haven't explored and nobody revealed, their markers, and the line
//     they suggest (scene-build SB23, #1794).
// Hard rule 5: players read only the copy (a `mapView` asset shown to every member); the original stays the GM's. The
// read comes again with the campaign's ticks (a move or a reveal ticks it; their log lines are the GM's alone) while the
// reader knows a level, and with a change of their groups' places while they know none (fix-959-db-red: a tap that
// touches no dungeon reads nothing, and no tap reads twice); the copy's link is made again when what they see changes,
// and once more a little later, after the GM's device has sent the new copy.
import { useContext, useEffect, useRef, useState } from 'react';
import { listenToCampaign } from '../core/storeTicks.ts';
import type { Db } from '../core/supabase.ts';
import { playersReadKey, readPlayersDungeons, type PlayersDungeon } from '../modules/expedition/playersMap.ts';
import { DrawnTile } from '../ui/DrawnTile.tsx';
import { MapTile } from '../ui/MapParts.tsx';
import { useTabShown } from '../ui/tabShown.ts';
import { PlayersBigMap, type TurnReach } from './PlayersBigMap.tsx';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { useCopyLink } from './useCopyLink.ts';
import { playersTile, usePlayersDrawing } from './usePlayersDrawing.ts';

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

/** The players' dungeon card (82-6, in the map's place) and the open map. `onOpenScene`: as `PlayersMapCard`'s (#1833). */
export function PlayersDungeonCard({ db, campaignId, dungeon, group, label, turn = null, onOpenScene }: { db: Db; campaignId: string; dungeon: PlayersDungeon; group: number; label: string; turn?: TurnReach | null; onOpenScene?: () => void }) {
  const suggested = useContext(PlayersSuggestionsContext)?.line ?? null;
  const [open, setOpen] = useState(false);
  const here = dungeon.levels[dungeon.at]!;
  const { level, name } = here;
  const drawn = usePlayersDrawing(here);
  const onOpen = onOpenScene ?? (() => setOpen(true));
  const card = useCopyLink(db, campaignId, level.viewAssetId, playersReadKey(level));
  return (
    <>
      {drawn ? (
        <DrawnTile level={playersTile(here, drawn, group)} label={label} onOpen={onOpen} {...(onOpenScene ? { opens: 'open the Scene' } : {})} />
      ) : (
        <MapTile source={{ src: card.src, alt: `${name}, the map`, failed: card.failed }} label={label} onOpen={onOpen} {...(onOpenScene ? { opens: 'open the Scene', failedNote: null } : {})} onRetry={card.retry} />
      )}
      {/* The caller's tap on a tile opens it too, with that line (97-P33). */}
      {(open || suggested?.looked) && (
        <PlayersBigMap
          db={db}
          campaignId={campaignId}
          dungeon={dungeon}
          group={group}
          turn={turn}
          onOpened={() => setOpen(true)}
          onClose={() => {
            setOpen(false);
            suggested?.endLook();
          }}
        />
      )}
    </>
  );
}
