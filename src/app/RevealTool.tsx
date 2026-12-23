// Reveal on the GM's big map (dungeon-maps DM6; frame 82-4 of december/82; #959): the button after Key in the head and
// its pop-up. What it shows and hides: the head of DungeonMapReveal.tsx.
import { useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { BigMapLevels, GridMoveRow } from '../modules/expedition/bigMap.ts';
import { hideGridReveal, revealGrid } from '../modules/expedition/dungeonMaps.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { REVEAL_WORDS, revealChoices, type RevealChoice, type RevealRow } from '../modules/expedition/playersMap.ts';
import { RevealButton, RevealPopup } from '../ui/RevealParts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';

/** The Reveal button and its pop-up (82-4), for the level shown. */
export function RevealTool({
  db,
  user,
  campaignId,
  dungeon,
  index,
  reveals,
  moves,
  keyOf,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  dungeon: BigMapLevels;
  index: number;
  reveals: readonly RevealRow[];
  moves: readonly GridMoveRow[];
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** A reveal or hide was made or undone: the map reads again. */
  onChanged: () => void;
}) {
  const show = useToast();
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const level = dungeon.levels[index];
  if (!level?.grid) return null;

  /** Each step's Undo, newest first; stops at the first that can't be undone. */
  async function undoSteps(steps: readonly { name: string; target: ChangeTarget | null }[]) {
    for (const step of [...steps].reverse()) {
      const why = whyNotUndone(await undoLatest(registry, db, user, campaignId, step.name, step.target));
      if (why) {
        show({ text: why, error: true });
        break;
      }
    }
    onChanged();
  }

  async function act(kind: 'reveal' | 'hide', choices: RevealChoice[]) {
    setOpen(false);
    if (busy.current) return;
    busy.current = true;
    const steps: { name: string; target: ChangeTarget | null }[] = [];
    const named: string[] = [];
    const runs = choices.flatMap((c) =>
      kind === 'reveal'
        ? [{ c, run: () => runCommand(registry, db, user, revealGrid, { campaignId, gridId: c.gridId, label: c.label, squares: c.squares, whole: c.kind === 'level' }) }]
        : c.shown.map((r) => ({ c, run: () => runCommand(registry, db, user, hideGridReveal, { campaignId, revealId: r.id }) })),
    );
    for (const { c, run } of runs) {
      const done = await run();
      if (!done.ok) {
        show({ text: done.message, error: true });
        break;
      }
      steps.push({ name: kind === 'reveal' ? revealGrid.name : hideGridReveal.name, target: done.target ?? null });
      if (!named.includes(c.short)) named.push(c.short);
    }
    busy.current = false;
    onChanged();
    if (steps.length > 0) show({ text: kind === 'reveal' ? REVEAL_WORDS.shown(named) : REVEAL_WORDS.hidden(named), onUndo: () => void undoSteps(steps) });
  }

  return (
    <>
      <RevealButton onOpen={() => setOpen(true)} />
      {open && (
        <RevealPopup
          level={level.name}
          choices={revealChoices(dungeon, index, reveals, moves, keyOf)}
          onReveal={(choices) => void act('reveal', choices)}
          onHide={(choices) => void act('hide', choices)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
