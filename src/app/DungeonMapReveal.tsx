// Reveal, the Players' view and the players' copy on the GM's big map (dungeon-maps DM6; sb-1; frames 82-2 P and 82-4
// of december/82, redrawn and approved 17 Dec 2026; #959). DungeonMap.tsx puts these in its seams: Reveal after Key in
// the head (`tools`; RevealTool.tsx), the Players' view switch in the foot (`footSlot`), and the copy sent from the GM's device.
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
import type { BigMapLevel, GridMoveRow, LevelGridRow } from '../modules/expedition/bigMap.ts';
import { loadLevelForPlayers, sendLevelView, setLevelView, type PlayersLevel, type Square } from '../modules/expedition/dungeonMaps.ts';
import { COPY_ASSET_NAME, copyCleared, copyGroups, copyKey, copyShrank, copyWanted, doorsTakenBack, loadLiveReveals, makePlayersCopy, REVEAL_WORDS, wholeRooms, type GroupViewRow, type RevealRow } from '../modules/expedition/playersMap.ts';
import { Switch } from '../ui/parts.tsx';
import { registry } from './services.ts';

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
export const copyFor = (gridId: string, group: number) => `${gridId}:${group}`;

/** The wait before a failed copy is tried again. */
export const COPY_RETRY_MS = 2000;

/** How long a sender waits for the one before it: past this, that one's request hangs, and players would wait for ever. */
export const TURN_MOST_MS = 60_000;
/** Each campaign's newest sender of copies on this device (the big map, or the place page): they take turns (#1910). */
const turns = new Map<string, { ends: Promise<void>; byMap: boolean; began: number }>();
/** Who hears of each end of a big map's sending, however late it lands (the place page, #1910). */
const mapEnds = new Set<(campaignId: string) => void>();
/** Runs `then` each time a big map's sending of the campaign's copies ends; gives back how to stop. */
export function onMapSent(campaignId: string, then: () => void): () => void {
  const hear = (of: string) => void (of === campaignId && then());
  mapEnds.add(hear);
  return () => void mapEnds.delete(hear);
}
/** Ends when no copy of the campaign is being made on this device. */
export async function copiesIdle(campaignId: string): Promise<void> {
  const turn = turns.get(campaignId)?.ends;
  if (!turn) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([turn, new Promise<void>((done) => (timer = setTimeout(done, TURN_MOST_MS)))]);
  clearTimeout(timer);
}
/**
 * Whether the big map (closed by now) is sending a copy, or sent one after `since`: a read begun then is too old. A send
 * past `TURN_MOST_MS` hangs, and counts no more: the place page would wait for it for ever.
 */
export function mapSendsSince(campaignId: string, since: number): boolean {
  const turn = turns.get(campaignId);
  if (turn?.byMap && performance.now() - turn.began < TURN_MOST_MS) return true;
  return [...lastSendsOf(campaignId).values()].some((last) => last.byMap && last.ended !== Infinity && last.ended > since);
}
/** Waits for this device's copies under way, then holds the turn until the function it gives back is called. */
async function takeTurn(campaignId: string, byMap: boolean): Promise<() => void> {
  const before = copiesIdle(campaignId);
  let end = () => {};
  const mine = { ends: new Promise<void>((done) => (end = done)), byMap, began: Infinity };
  turns.set(campaignId, mine);
  await before;
  mine.began = performance.now();
  return () => {
    if (turns.get(campaignId) === mine) turns.delete(campaignId);
    end();
    if (byMap) for (const hear of mapEnds) hear(campaignId);
  };
}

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

/** What this device last tried to show a group, kept past the screen that sent it (#1910). */
interface LastSend {
  cleared: readonly Square[];
  unfound: ReadonlySet<number>;
  /** When the send ended (`performance.now()`); Infinity while it is under way. */
  ended: number;
  /**
   * To be made again: it failed, and the screen that sent it does not try again; or another send of the same copy was
   * under way beside it (one that hung for a while), so which picture players hold can't be told.
   */
  owed: boolean;
  /** The big map sent it, not the place page. */
  byMap: boolean;
}
const lastSends = new Map<string, Map<string, LastSend>>();
/** The campaign's last sends by copy (`copyFor`). */
export function lastSendsOf(campaignId: string): Map<string, LastSend> {
  let sends = lastSends.get(campaignId);
  if (!sends) lastSends.set(campaignId, (sends = new Map()));
  return sends;
}

/** Forgets what this device sent and whose turn it is; for tests. */
export function forgetCopies() {
  turns.clear();
  lastSends.clear();
}

/**
 * Whether a copy this device sent must be made again, now that `cleared` and `unfound` are read: it failed, or it shows
 * a square or a door it may not. The database holds a copy back at a take-back, but a send that ends after one shows the
 * old picture again (public.send_level_view can't tell), so what was sent is compared with a read made after it. Pure.
 */
export const sendIsWrong = (last: Pick<LastSend, 'cleared' | 'unfound' | 'owed'>, cleared: readonly Square[], unfound: ReadonlySet<number>): boolean =>
  last.owed || copyShrank(last.cleared, cleared) || doorsTakenBack(last.unfound, unfound);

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
 * Closing the map sends what waits; one that then fails is left to the place page (`lastSendsOf`). `onTied` runs when a first copy was tied to its grid and group (the map reads
 * again). The database's own half: a take-back holds the copy back until it is sent again (HO-1).
 * With `heldOnly` (the GM's place page, `HeldPictures`, #1910) only those copies are made. That page drops what waits
 * when it goes, and what failed: each is made from a fresh read, as `onSent` and `onFailed` ask for one.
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
  heldOnly,
  onSent,
  onFailed,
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
  /** Only these copies (`copyFor`), as a read begun at `since` found them; left out, every copy that changed. */
  heldOnly?: { copies: ReadonlySet<string>; since: number };
  /** With `heldOnly`: every copy went, or one did not. */
  onSent?: () => void;
  onFailed?: () => void;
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
  const onlyHeld = heldOnly !== undefined;
  const latest = useRef({ db, user, campaignId, make, onlyHeld, onSent, onFailed, onTied });
  useEffect(() => {
    latest.current = { db, user, campaignId, make, onlyHeld, onSent, onFailed, onTied };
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
      const now = latest.current;
      const endTurn = await takeTurn(now.campaignId, !now.onlyHeld);
      const jobs = [...waiting.current.values()];
      waiting.current.clear();
      flying.current = new Map(jobs.map((job) => [copyFor(job.grid.id, job.group), job]));
      const sends = lastSendsOf(now.campaignId);
      let tied = false;
      let failures = 0;
      // The place page has gone: its copy stays held (#1910).
      const dropped = () => now.onlyHeld && !open.current;
      // Who does not try a failed one again: what it was made from is old by then.
      const leaves = () => now.onlyHeld || !open.current;
      for (const job of jobs) {
        const at = copyFor(job.grid.id, job.group);
        const viewAssetId = job.tied ?? sent.current.get(at)?.assetId ?? null;
        // A newer state waits for this copy, or there is nothing to take back (it never went): this one isn't sent.
        const overtaken = () => dropped() || waiting.current.has(at) || (!copyWanted(job.cleared) && !viewAssetId && !went.current.has(at));
        if (overtaken()) {
          flying.current.delete(at);
          continue;
        }
        const image = await now.make(job.grid, job.cleared, now.campaignId, now.db, job.unfound, job.rooms).catch(() => null);
        if (overtaken()) {
          flying.current.delete(at);
          continue;
        }
        const mine: LastSend = { cleared: job.cleared, unfound: job.unfound, ended: Infinity, owed: false, byMap: !now.onlyHeld };
        if (image) sends.set(at, mine);
        const out = image ? await runCommand(registry, now.db, now.user, sendLevelView, { campaignId: now.campaignId, gridId: job.grid.id, viewAssetId, name: job.name, image, wanted: () => !dropped() }) : null;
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
          if (!waiting.current.has(at) && !leaves()) waiting.current.set(at, job);
        }
        const crossed = !!image && sends.get(at) !== mine;
        sends.set(at, { ...mine, ended: performance.now(), owed: crossed || (!(out?.ok && ok) && leaves()) });
        flying.current.delete(at);
      }
      sending.current = false;
      endTurn();
      if (open.current) {
        setFailed(failures > 0);
        if (tied) now.onTied();
        if (failures > 0) now.onFailed?.();
        else now.onSent?.();
      }
      if (again.current) {
        again.current = false;
        void run();
      } else if (failures > 0 && !leaves() && !timer.current) timer.current = setTimeout(() => void run(), COPY_RETRY_MS);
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
        const before = flying.current.get(at) ?? (heldOnly ? undefined : sent.current.get(at));
        // A level a group never knew has no copy to send; one it no longer knows gets an all-dark copy.
        if (!copyWanted(cleared) && !tied && !before) {
          waiting.current.delete(at);
          continue;
        }
        // One that went after that read began is judged by the next read (`onSent`).
        const endedAt = lastSendsOf(campaignId).get(at)?.ended ?? 0;
        if (heldOnly && (!heldOnly.copies.has(at) || (endedAt !== Infinity && endedAt > heldOnly.since))) {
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
  }, [campaignId, levels, moves, reveals, views, groups, heldOnly, flush]);

  // Closing the map sends what waits; the closed map is told nothing of it. The place page drops it.
  useEffect(() => {
    open.current = true;
    const jobs = waiting.current;
    return () => {
      open.current = false;
      if (onlyHeld) {
        jobs.clear();
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
      } else void flush();
    };
  }, [flush, onlyHeld]);
  return { failed };
}
