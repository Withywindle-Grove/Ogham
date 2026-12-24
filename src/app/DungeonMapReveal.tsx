// The Players' view and the players' copy on the GM's dungeon map (dungeon-maps DM6; sb-1; #959). DungeonMap.tsx puts the
// Players' view switch at the foot of the key's column and sends the copy from the GM's device. What is shown to the
// players, and hidden again, is the eyes' (mapEyes.tsx, #1792).
//   * Players' view (82-2 P): the switch is kept on this screen only (never stored); while on, the map is drawn from
//     the players' own read (public.level_for_players, as the page's group): only explored and revealed squares, the
//     rest dark; no room number, no secret door (a printed one painted over, #1593), their markers only; nothing moves.
//   * The players' copy (sb-1, hard rule 5): usePlayersCopies.ts.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadLevelForPlayers, type PlayersLevel } from '../modules/expedition/dungeonMaps.ts';
import { REVEAL_WORDS } from '../modules/expedition/playersMap.ts';
import { Switch } from '../ui/parts.tsx';

/** The Players' view switch, at the foot of the key's column: kept on this screen only. */
export function PlayersViewSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return <Switch label={REVEAL_WORDS.playersView} on={on} onChange={onChange} />;
}

/** What players see of a level: their squares, the doors touching them, their markers. */
export type PlayersSight = Pick<PlayersLevel, 'found' | 'squares' | 'looks' | 'markers'>;
/** A level players don't know: all of it dark. */
const NOTHING_SEEN: PlayersSight = { found: false, squares: [], looks: [], markers: [] };

/**
 * The level as players see it while Players' view is on (read as `group`): all dark when they don't know it (or the
 * read failed: nothing is shown on a guess); null while off or not read yet.
 */
export function usePlayersView(db: Db, gridId: string | null, group: number, on: boolean, round: string): PlayersSight | null {
  const [read, setRead] = useState<{ key: string; level: PlayersLevel | null } | null>(null);
  const key = `${gridId}:${group}:${round}`;
  useEffect(() => {
    if (!on || !gridId) return;
    let live = true;
    void loadLevelForPlayers(db, gridId, group).then((level) => live && setRead({ key, level }));
    return () => {
      live = false;
    };
  }, [db, gridId, group, on, key]);
  return on && read?.key === key ? (read.level ?? NOTHING_SEEN) : null;
}
