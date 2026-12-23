// Reveal, the Players' view and the players' copy on the GM's big map (dungeon-maps DM6; sb-1; frames 82-2 P and 82-4
// of december/82, redrawn and approved 17 Dec 2026; #959). DungeonMap.tsx puts these in its seams: Reveal after Key in
// the head (`tools`; RevealTool.tsx), the Players' view switch in the foot (`footSlot`), and the copy sent from the GM's device.
//   * Reveal: map.reveal for each ticked row not shown (a room's squares, or a whole level: what can be reached without
//     an unfound secret door, #1785), map.hide for each reveal of a ticked row shown; the toast names them, with Undo (each, newest first). The log's Undo of each line does the same.
//   * Players' view (82-2 P): the switch is kept on this screen only (never stored); while on, the map is drawn from
//     the players' own read (public.level_for_players, as the page's group): only explored and revealed squares, the
//     rest dark; no room number, no secret door (a printed one painted over, #1593), their markers only; nothing moves.
//   * The players' copy (sb-1, hard rule 5): usePlayersCopies.ts.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadLevelForPlayers, type PlayersLevel } from '../modules/expedition/dungeonMaps.ts';
import { REVEAL_WORDS } from '../modules/expedition/playersMap.ts';
import { Switch } from '../ui/parts.tsx';

/** The Players' view switch (82-2 P), in the foot: kept on this screen only. */
export function PlayersViewSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return <Switch label={REVEAL_WORDS.playersView} on={on} onChange={onChange} />;
}

/** What players see of a level: their squares, the doors touching them, their markers. */
export type PlayersSight = Pick<PlayersLevel, 'found' | 'squares' | 'doors' | 'markers'>;
/** A level players don't know: all of it dark. */
const NOTHING_SEEN: PlayersSight = { found: false, squares: [], doors: [], markers: [] };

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
