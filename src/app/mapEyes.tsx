// The eyes of the GM's dungeon map (spec scene-build, SB20; pts-22, pts-25; #1792): one a room of the key, one for the
// level. A tap shows it to the players at once (map.reveal), a tap on an open eye hides it again (map.hide). No toast:
// the eye glows once and the log keeps the Undo (92-6). What the party explored stays shown, so there the tap says why.
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { exploredOn, type BigMapLevels, type GridMoveRow } from '../modules/expedition/bigMap.ts';
import { BIG_MAP_WORDS } from '../modules/expedition/bigMapWords.ts';
import { hideGridReveal, revealGrid } from '../modules/expedition/dungeonMaps.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { loadLiveReveals, revealChoices, type RevealChoice, type RevealRow } from '../modules/expedition/playersMap.ts';
import type { MapEye } from '../ui/GmDungeonMap.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';

/**
 * The campaign's live reveals for the eyes, read again with `round` (the map's own reads); null until read or when the
 * read failed. Read apart from the map, so an eye turns soon after its tap; a players' picture is never painted from
 * it, only from the map's one read (`MapRead.reveals`, #1925).
 */
export function useLiveReveals(db: Db, campaignId: string, round: string): RevealRow[] | null {
  const [rows, setRows] = useState<RevealRow[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadLiveReveals(db, campaignId).then((read) => live && setRows(read));
    return () => {
      live = false;
    };
  }, [db, campaignId, round]);
  return rows;
}

export function useMapEyes({
  db,
  user,
  campaignId,
  group,
  dungeon,
  index,
  reveals,
  moves,
  keyOf,
  explain,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The page's group: a room is explored where this group walked it, not another (a split party). */
  group: number;
  dungeon: BigMapLevels | null;
  index: number;
  /** Null: not read, so no eye says a thing it does not know. */
  reveals: readonly RevealRow[] | null;
  moves: readonly GridMoveRow[];
  keyOf: (entryId: string) => readonly MapKeyRow[];
  explain: (title: string, why: string, button?: Element | null) => void;
  onChanged: () => void;
}): { level: MapEye | null; room: (key: string | null) => MapEye | null } {
  const { glow, glowClass } = useTapGlow();
  const [busy, setBusy] = useState(false);
  const gridId = dungeon?.levels[index]?.grid?.id;
  const name = dungeon?.levels[index]?.name ?? '';
  const choices = dungeon && reveals ? revealChoices(dungeon, index, reveals, moves, keyOf) : [];
  const keys = (squares: readonly (readonly [number, number])[]) => new Set(squares.map(([x, y]) => `${x},${y}`));
  const explored = gridId ? keys(exploredOn(moves, gridId, group)) : new Set<string>();
  const lit = new Set([...explored, ...keys((reveals ?? []).filter((r) => r.gridId === gridId).flatMap((r) => r.squares))]);
  const all = (choice: RevealChoice, seen: ReadonlySet<string>) => choice.squares.length > 0 && [...keys(choice.squares)].every((s) => seen.has(s));

  async function change(choice: RevealChoice, shown: boolean, button: Element | null) {
    if (busy) return explain('Still saving…', '', button);
    setBusy(true);
    const runs = shown
      ? choice.shown.map((r) => () => runCommand(registry, db, user, hideGridReveal, { campaignId, revealId: r.id }))
      : [() => runCommand(registry, db, user, revealGrid, { campaignId, gridId: choice.gridId, label: choice.label, squares: choice.squares, whole: choice.kind === 'level' })];
    for (const run of runs) {
      const done = await run();
      if (!done.ok) {
        explain(done.message, '', button);
        break;
      }
      glow(choice.id);
    }
    setBusy(false);
    onChanged();
  }

  const eyeOf = (choice: RevealChoice | undefined): MapEye | null => {
    if (!choice) return null;
    const whole = choice.kind === 'level';
    const shown = whole ? choice.shown.length > 0 && !choice.more : all(choice, lit);
    return {
      label: whole ? BIG_MAP_WORDS.levelEye : BIG_MAP_WORDS.roomEye(choice.name),
      shown,
      className: glowClass('gm-map__eye', choice.id),
      onTap: (button) => {
        if (!shown && choice.why) return explain(BIG_MAP_WORDS.levelStays(name), choice.why, button);
        if (shown && !whole) {
          const why = all(choice, explored) ? BIG_MAP_WORDS.explored(choice.name) : choice.shown.length === 0 || levelShows ? BIG_MAP_WORDS.byLevel(choice.name) : null;
          if (why) return explain(why.title, why.why, button);
        }
        void change(choice, shown, button);
      },
    };
  };
  const levelChoice = choices.find((c) => c.kind === 'level');
  const levelShows = !!levelChoice && levelChoice.shown.length > 0;
  return { level: eyeOf(levelChoice), room: (key) => eyeOf(choices.find((c) => c.id === `room:${key}`)) };
}
