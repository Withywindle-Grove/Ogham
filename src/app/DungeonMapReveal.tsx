// Reveal, the Players' view and the players' copy on the GM's big map (dungeon-maps DM6; sb-1; frames 82-2 P and 82-4
// of december/82, redrawn and approved 17 Dec 2026; #959). DungeonMap.tsx puts these in its seams: Reveal after Key in
// the head (`tools`), the Players' view switch in the foot (`footSlot`), and the copy sent from the GM's device.
//   * Reveal: map.reveal for each ticked row not shown (a room's squares, or a whole level), map.hide for each ticked
//     row shown; the toast names them, with Undo (each, newest first). The log's Undo of each line does the same.
//   * Players' view (82-2 P): the switch is kept on this screen only (never stored); while on, the map is drawn from
//     the players' own read (public.level_for_players, as the page's group): only explored and revealed squares, the
//     rest dark; no room number, no secret door, their markers only; nothing moves.
//   * The players' copy (sb-1, hard rule 5): after each change of explored or revealed squares on a level, a short
//     wait gathers several, then the GM's device paints every square neither explored nor revealed dark on a copy of
//     the level's picture and sends it (map.sendView; the first one tied to the grid with map.setView). Players read
//     only that copy: the original map copy stays the GM's (the database refuses to show it while it has a grid).
import { useCallback, useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { BigMapLevel, GridMoveRow, LevelGridRow } from '../modules/expedition/bigMap.ts';
import { hideGridReveal, loadLevelForPlayers, revealGrid, sendLevelView, setLevelView, type PlayersLevel, type Square } from '../modules/expedition/dungeonMaps.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { COPY_ASSET_NAME, copyCleared, copyKey, copyShrank, copyWanted, loadLiveReveals, makePlayersCopy, REVEAL_WORDS, revealChoices, type RevealChoice, type RevealRow } from '../modules/expedition/playersMap.ts';
import { Switch } from '../ui/parts.tsx';
import { RevealButton, RevealPopup } from '../ui/RevealParts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';

/** The campaign's live reveals, read again with `round` (the map's own reads); null until read or when the read failed. */
export function useLiveReveals(db: Db, campaignId: string, round: string): RevealRow[] | null {
  const [read, setRead] = useState<{ round: string; rows: RevealRow[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    void loadLiveReveals(db, campaignId).then((rows) => live && setRead({ round, rows }));
    return () => {
      live = false;
    };
  }, [db, campaignId, round]);
  return read?.rows ?? null;
}

/** The Reveal button and its pop-up (82-4), for the level shown. */
export function RevealTool({
  db,
  user,
  campaignId,
  levels,
  index,
  reveals,
  keyOf,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  levels: readonly BigMapLevel[];
  index: number;
  reveals: readonly RevealRow[];
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** A reveal or hide was made or undone: the map reads again. */
  onChanged: () => void;
}) {
  const show = useToast();
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const level = levels[index];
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
    for (const c of choices) {
      const done =
        kind === 'reveal'
          ? await runCommand(registry, db, user, revealGrid, { campaignId, gridId: c.gridId, label: c.label, squares: c.squares })
          : await runCommand(registry, db, user, hideGridReveal, { campaignId, revealId: c.shown!.id });
      if (!done.ok) {
        show({ text: done.message, error: true });
        break;
      }
      steps.push({ name: kind === 'reveal' ? revealGrid.name : hideGridReveal.name, target: done.target ?? null });
      named.push(c.short);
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
          choices={revealChoices(levels, index, reveals, keyOf)}
          onReveal={(choices) => void act('reveal', choices)}
          onHide={(choices) => void act('hide', choices)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** The Players' view switch (82-2 P), in the foot: kept on this screen only. */
export function PlayersViewSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return <Switch label={REVEAL_WORDS.playersView} on={on} onChange={onChange} />;
}

/** What players see of a level: their squares (or the whole level), the doors touching them, their markers. */
export type PlayersSight = Pick<PlayersLevel, 'squares' | 'whole' | 'doors' | 'markers'>;
/** A level players don't know: all of it dark. */
const NOTHING_SEEN: PlayersSight = { squares: [], whole: false, doors: [], markers: [] };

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

// The players' copy (sb-1) --------------------------------------------------------------------------------------------

/** How long changes gather before a copy is sent (sb-1, "a short wait gathers several"). */
export const COPY_WAIT_MS = 1500;

/** Makes the players' copy of a level's picture; null when it couldn't. Tests give their own. */
export type CopyMaker = (grid: LevelGridRow, cleared: Square[] | 'whole', campaignId: string, db: Db) => Promise<Blob | null>;

/** The fog's colour, from the design token (`--fog`); null when the page has no tokens. */
function fogColour(): string | null {
  if (typeof document === 'undefined') return null;
  return getComputedStyle(document.documentElement).getPropertyValue('--fog').trim() || null;
}

/** The app's copy: the GM's own picture fetched through its link, painted on a canvas. */
export const makeCopyOnDevice: CopyMaker = async (grid, cleared, campaignId, db) => {
  const fill = fogColour();
  const path = assetPath(campaignId, grid.assetId);
  const link = (await fileLinks(db, [path])).get(path);
  if (!fill || !link) return null;
  try {
    const answer = await fetch(link);
    if (!answer.ok) return null;
    return await makePlayersCopy(await answer.blob(), grid, cleared, fill);
  } catch {
    return null;
  }
};

/** The wait before a failed copy is tried again. */
export const COPY_RETRY_MS = 2000;

/** The words on the GM's map while a copy failed and waits to be tried again. */
export const COPY_FAILED_WORDS = 'The players’ map didn’t send. Trying again.';

/** What this device sent for a grid while the map is open: the key, the squares clear and the copy's asset. */
interface SentCopy {
  key: string;
  cleared: Square[] | 'whole';
  assetId: string;
}

/**
 * Sends the players' copy of each level whose explored or revealed squares changed (sb-1), so the copy never keeps a
 * square players no longer see (hard rule 5; review of PR 972, finding 1):
 * - a growth waits a short time (several changes, one copy); a shrink (an Undo, Hide again) is sent at once;
 * - a change taken back inside the wait drops the waiting copy;
 * - a level with a copy that players no longer know at all gets an all-dark copy;
 * - on open, each level with a copy is sent once at once (another device may have sent since);
 * - a send that fails is tried again after a short wait, and `failed` is true until it goes.
 * Closing the map sends what waits. `onTied` runs when a first copy was tied to its grid (the map reads again). The
 * database's own half (a take-back hides the copy from players) is Home One's (finding 1 c-f).
 */
export function usePlayersCopies({
  db,
  user,
  campaignId,
  levels,
  moves,
  reveals,
  make = makeCopyOnDevice,
  onTied,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  levels: readonly BigMapLevel[] | null;
  moves: readonly GridMoveRow[] | null;
  reveals: readonly RevealRow[] | null;
  make?: CopyMaker;
  onTied: () => void;
}): { failed: boolean } {
  const waiting = useRef(new Map<string, { grid: LevelGridRow; name: string; cleared: Square[] | 'whole'; key: string }>());
  const sent = useRef(new Map<string, SentCopy>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sending = useRef(false);
  const again = useRef(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ db, user, campaignId, make, onTied });
  useEffect(() => {
    latest.current = { db, user, campaignId, make, onTied };
  });

  const flush = useCallback(() => {
    const run = async (): Promise<void> => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (sending.current) {
        // A send is under way: what waits goes when it ends (never dropped).
        again.current = true;
        return;
      }
      if (waiting.current.size === 0) return;
      sending.current = true;
      const jobs = [...waiting.current.values()];
      waiting.current.clear();
      const now = latest.current;
      let tied = false;
      let failures = 0;
      for (const job of jobs) {
        const viewAssetId = job.grid.viewAssetId ?? sent.current.get(job.grid.id)?.assetId ?? null;
        const image = await now.make(job.grid, job.cleared, now.campaignId, now.db);
        const out = image ? await runCommand(registry, now.db, now.user, sendLevelView, { campaignId: now.campaignId, gridId: job.grid.id, viewAssetId, name: job.name, image }) : null;
        let ok = !!out?.ok;
        if (out?.ok && out.value !== job.grid.viewAssetId) {
          const set = await runCommand(registry, now.db, now.user, setLevelView, { campaignId: now.campaignId, gridId: job.grid.id, assetId: out.value });
          ok = set.ok;
          tied = tied || set.ok;
        }
        if (out?.ok && ok) sent.current.set(job.grid.id, { key: job.key, cleared: job.cleared, assetId: out.value });
        else {
          failures += 1;
          // Tried again later, unless a newer change already waits for this grid.
          if (!waiting.current.has(job.grid.id)) waiting.current.set(job.grid.id, job);
        }
      }
      sending.current = false;
      setFailed(failures > 0);
      if (tied) now.onTied();
      if (again.current) {
        again.current = false;
        void run();
      } else if (failures > 0 && !timer.current) timer.current = setTimeout(() => void run(), COPY_RETRY_MS);
    };
    return run();
  }, []);

  useEffect(() => {
    if (!levels || !moves || !reveals) return;
    let atOnce = false;
    for (const level of levels) {
      const grid = level.grid;
      if (!grid) continue;
      const cleared = copyCleared(moves, reveals, grid.id);
      const before = sent.current.get(grid.id);
      // A level players never knew has no copy to send; one they no longer know gets an all-dark copy.
      if (!copyWanted(cleared) && !grid.viewAssetId && !before) {
        waiting.current.delete(grid.id);
        continue;
      }
      const key = copyKey(cleared, grid.width, grid.height);
      if (before?.key === key) {
        waiting.current.delete(grid.id);
        continue;
      }
      waiting.current.set(grid.id, { grid, name: COPY_ASSET_NAME, cleared, key });
      if (before ? copyShrank(before.cleared, cleared) : !!grid.viewAssetId) atOnce = true;
    }
    if (waiting.current.size === 0) return;
    if (atOnce) return void flush();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), COPY_WAIT_MS);
  }, [levels, moves, reveals, flush]);

  // Closing the map sends what waits.
  useEffect(() => () => void flush(), [flush]);
  return { failed };
}
