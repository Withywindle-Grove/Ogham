// Reveal, the Players' view and the players' copy on the GM's big map (dungeon-maps DM6; sb-1; frames 82-2 P and 82-4
// of december/82, redrawn and approved 17 Dec 2026; #959). DungeonMap.tsx puts these in its seams: Reveal after Key in
// the head (`tools`), the Players' view switch in the foot (`footSlot`), and the copy sent from the GM's device.
//   * Reveal: map.reveal for each ticked row not shown (a room's squares, or a whole level: what can be reached without
//     an unfound secret door, #1785), map.hide for each reveal of a ticked row shown; the toast names them, with Undo (each, newest first). The log's Undo of each line does the same.
//   * Players' view (82-2 P): the switch is kept on this screen only (never stored); while on, the map is drawn from
//     the players' own read (public.level_for_players, as the page's group): only explored and revealed squares, the
//     rest dark; no room number, no secret door (a printed one painted over, #1593), their markers only; nothing moves.
//   * The players' copy (sb-1, hard rule 5): after each change of explored or revealed squares on a level, a short
//     wait gathers several, then the GM's device paints every square neither explored nor revealed dark on a copy of
//     the level's picture and sends it (map.sendView; the first one tied to the grid with map.setView). Players read
//     only that copy: the original map copy stays the GM's (the database refuses to show it while it has a grid).
import { useCallback, useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { BigMapLevel, BigMapLevels, GridMoveRow, LevelGridRow } from '../modules/expedition/bigMap.ts';
import { hideGridReveal, loadLevelForPlayers, revealGrid, sendLevelView, setLevelView, type PlayersLevel, type Square } from '../modules/expedition/dungeonMaps.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { COPY_ASSET_NAME, copyCleared, copyGroups, copyKey, copyShrank, copyWanted, doorsTakenBack, loadLiveReveals, makePlayersCopy, REVEAL_WORDS, revealChoices, wholeRooms, type GroupViewRow, type RevealChoice, type RevealRow } from '../modules/expedition/playersMap.ts';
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

// The players' copy (sb-1) --------------------------------------------------------------------------------------------

/** How long changes gather before a copy is sent (sb-1, "a short wait gathers several"). */
export const COPY_WAIT_MS = 1500;

/**
 * Makes the players' copy of a level's picture; null when it couldn't. Tests give their own. `unfound`: the indexes
 * of the grid's secret doors not found yet, each painted over with wall (#1593). `rooms`: the level is shown whole, and
 * what it leaves out is painted with the map's own rock, never taken from these squares (#1816).
 */
export type CopyMaker = (grid: LevelGridRow, cleared: Square[], campaignId: string, db: Db, unfound: ReadonlySet<number>, rooms: Square[] | null) => Promise<Blob | null>;

/** The fog's colour, from the design token (`--fog`); null when the page has no tokens. */
function fogColour(): string | null {
  if (typeof document === 'undefined') return null;
  return getComputedStyle(document.documentElement).getPropertyValue('--fog').trim() || null;
}

/** The app's copy: the GM's own picture fetched through its link, painted on a canvas. */
export const makeCopyOnDevice: CopyMaker = async (grid, cleared, campaignId, db, unfound, rooms) => {
  const fill = fogColour();
  const path = assetPath(campaignId, grid.assetId);
  const link = (await fileLinks(db, [path])).get(path);
  if (!fill || !link) return null;
  try {
    const answer = await fetch(link);
    if (!answer.ok) return null;
    return await makePlayersCopy(await answer.blob(), grid, cleared, fill, unfound, rooms);
  } catch {
    return null;
  }
};

/** A group's copy of a grid, as this device keeps it: "<grid>:<group>". */
const copyFor = (gridId: string, group: number) => `${gridId}:${group}`;

/** The wait before a failed copy is tried again. */
export const COPY_RETRY_MS = 2000;

/** The words on the GM's map while a copy failed and waits to be tried again. */
export const COPY_FAILED_WORDS = 'The players’ map didn’t send. Trying again.';

/** What this device sent for a grid and group while the map is open: the key, the squares clear, the secret doors not
 * found yet and the copy's asset. */
interface SentCopy {
  key: string;
  cleared: Square[];
  unfound: ReadonlySet<number>;
  assetId: string;
}

/**
 * Sends each group's players' copy of each level whose explored or revealed squares changed (sb-1; HO-2: one copy a
 * group, with that group's explored squares and every revealed one, read only by that group's players), so a copy
 * never keeps a square its players no longer see (hard rule 5; review of PR 972, findings 1 and 2):
 * - a copy is made for each group with a live move on the level, and for every group while anything of it is revealed;
 * - a growth waits a short time (several changes, one copy); a shrink (an Undo, Hide again, a found secret door hidden
 *   again) is sent at once;
 * - a change taken back inside the wait drops the waiting copy; one taken back while its copy is being sent sends again;
 * - a group's copy of a level it no longer knows at all gets an all-dark copy;
 * - on open, each group's copy is sent once at once (another device may have sent since);
 * - a send that fails is tried again after a short wait, and `failed` is true until it goes.
 * Closing the map sends what waits. `onTied` runs when a first copy was tied to its grid and group (the map reads
 * again). The database's own half: a take-back holds the copy back until it is sent again (HO-1).
 */
export function usePlayersCopies({
  db,
  user,
  campaignId,
  levels,
  moves,
  reveals,
  views,
  groups,
  make = makeCopyOnDevice,
  onTied,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  levels: readonly BigMapLevel[] | null;
  moves: readonly GridMoveRow[] | null;
  reveals: readonly RevealRow[] | null;
  /** Each group's copy of each level, as read (HO-2). */
  views: readonly GroupViewRow[] | null;
  /** The campaign's groups (a reveal is every group's). */
  groups: readonly number[] | null;
  make?: CopyMaker;
  onTied: () => void;
}): { failed: boolean } {
  // Keyed by grid and group (`copyFor`).
  const waiting = useRef(new Map<string, { grid: LevelGridRow; group: number; tied: string | null; name: string; cleared: Square[]; unfound: ReadonlySet<number>; rooms: Square[] | null; key: string }>());
  const sent = useRef(new Map<string, SentCopy>());
  // The copies being sent now: a change is held against these first, so one taken back during a send is not dropped.
  const flying = useRef(new Map<string, Omit<SentCopy, 'assetId'>>());
  // The grids and groups a copy went to: an all-dark copy is owed only to these.
  const went = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sending = useRef(false);
  const again = useRef(false);
  const open = useRef(true);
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
      flying.current = new Map(jobs.map((job) => [copyFor(job.grid.id, job.group), job]));
      const now = latest.current;
      let tied = false;
      let failures = 0;
      for (const job of jobs) {
        const at = copyFor(job.grid.id, job.group);
        const viewAssetId = job.tied ?? sent.current.get(at)?.assetId ?? null;
        // A newer state waits for this copy, or there is nothing to take back (it never went): this one isn't sent.
        const overtaken = () => waiting.current.has(at) || (!copyWanted(job.cleared) && !viewAssetId && !went.current.has(at));
        if (overtaken()) {
          flying.current.delete(at);
          continue;
        }
        const image = await now.make(job.grid, job.cleared, now.campaignId, now.db, job.unfound, job.rooms);
        if (overtaken()) {
          flying.current.delete(at);
          continue;
        }
        const out = image ? await runCommand(registry, now.db, now.user, sendLevelView, { campaignId: now.campaignId, gridId: job.grid.id, viewAssetId, name: job.name, image }) : null;
        let ok = !!out?.ok;
        if (ok) went.current.add(at);
        if (out?.ok && out.value !== job.tied) {
          const set = await runCommand(registry, now.db, now.user, setLevelView, { campaignId: now.campaignId, gridId: job.grid.id, group: job.group, assetId: out.value });
          ok = set.ok;
          tied = tied || set.ok;
        }
        if (out?.ok && ok) sent.current.set(at, { key: job.key, cleared: job.cleared, unfound: job.unfound, assetId: out.value });
        else {
          failures += 1;
          // A copy this device remembered but no live tie holds (the tie undone from another device): the database
          // refuses to show it again, so the next try makes a fresh copy and ties it.
          if (!job.tied && viewAssetId) sent.current.delete(at);
          // Tried again later, unless a newer change already waits for this grid and group.
          if (!waiting.current.has(at)) waiting.current.set(at, job);
        }
        flying.current.delete(at);
      }
      sending.current = false;
      if (open.current) {
        setFailed(failures > 0);
        if (tied) now.onTied();
      }
      if (again.current) {
        again.current = false;
        void run();
      } else if (failures > 0 && !timer.current) timer.current = setTimeout(() => void run(), COPY_RETRY_MS);
    };
    return run();
  }, []);

  useEffect(() => {
    if (!levels || !moves || !reveals || !views || !groups) return;
    let atOnce = false;
    for (const level of levels) {
      const grid = level.grid;
      if (!grid) continue;
      const { unfound } = level;
      const rooms = wholeRooms(reveals, grid.id, level.rooms);
      const tiedTo = (group: number) => views.find((v) => v.gridId === grid.id && v.group === group)?.assetId ?? null;
      // The groups to look at: those that should have a copy now, those with one, those this device sent, and those
      // waiting (a change taken back inside the wait drops its copy).
      const here = (keys: Iterable<string>) => [...keys].filter((k) => k.startsWith(`${grid.id}:`)).map((k) => Number(k.slice(grid.id.length + 1)));
      const withCopy = views.filter((v) => v.gridId === grid.id && v.assetId).map((v) => v.group);
      for (const group of new Set([...copyGroups(moves, reveals, grid.id, groups), ...withCopy, ...here(sent.current.keys()), ...here(waiting.current.keys()), ...here(flying.current.keys())])) {
        const at = copyFor(grid.id, group);
        const tied = tiedTo(group);
        const cleared = copyCleared(moves, reveals, grid.id, group);
        const before = flying.current.get(at) ?? sent.current.get(at);
        // A level a group never knew has no copy to send; one it no longer knows gets an all-dark copy.
        if (!copyWanted(cleared) && !tied && !before) {
          waiting.current.delete(at);
          continue;
        }
        const key = copyKey(cleared, grid.width, grid.height, unfound, rooms !== null);
        if (before?.key === key) {
          waiting.current.delete(at);
          continue;
        }
        waiting.current.set(at, { grid, group, tied, name: COPY_ASSET_NAME, cleared, unfound, rooms, key });
        // Against the copy players hold too: a growth may overtake a take-back that is still being sent, or this
        // device's first copy, sent at once in place of one it didn't make.
        const held = [before, sent.current.get(at)].filter((copy) => copy !== undefined);
        if (before ? held.some((copy) => copyShrank(copy.cleared, cleared) || doorsTakenBack(copy.unfound, unfound)) || (!!tied && !sent.current.has(at)) : !!tied) atOnce = true;
      }
    }
    if (waiting.current.size === 0) return;
    if (atOnce) return void flush();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), COPY_WAIT_MS);
  }, [levels, moves, reveals, views, groups, flush]);

  // Closing the map sends what waits; the closed map is told nothing of it.
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      void flush();
    };
  }, [flush]);
  return { failed };
}
