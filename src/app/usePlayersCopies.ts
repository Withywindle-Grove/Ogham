// The players' copy of a level's picture (sb-1; #959, #1910, #1925; hard rule 5): after each change of explored or
// revealed squares, the GM's device paints a copy with every square neither explored nor revealed dark, and sends it
// (map.sendView; a group's first one is tied with map.setView). Players read only that copy. Used by the GM's big map
// (DungeonMap.tsx) and, for the copies the database holds back, by the place page (HeldPictures.tsx). On a level that the
// app draws (#1865; crosshatch-maps CM5) the copy is the drawing of what the group may know, sent at the same moments.
import { useCallback, useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { sourceKey, type LevelSource } from '../modules/expedition/levelPictures.ts';
import { readPackPicture } from '../modules/expedition/placeMap.ts';
import type { BigMapLevel, GridMoveRow } from '../modules/expedition/bigMap.ts';
import type { LevelGridRow } from '../modules/expedition/levelGrids.ts';
import { sendLevelView, setLevelView, type Square } from '../modules/expedition/dungeonMaps.ts';
import { takeBacksOf, type TakeBacks } from '../modules/expedition/takeBacks.ts';
import { COPY_ASSET_NAME, copyCleared, copyGroups, copyKey, copyShrank, copyWanted, doorsTakenBack, makePlayersCopy, wholeRooms, type GroupDrawingRow, type GroupViewRow, type RevealRow } from '../modules/expedition/playersMap.ts';
import { playersDrawing } from '../modules/expedition/drawnViews.ts';
import { sendLevelDrawing } from '../modules/expedition/drawnGrid.ts';
import type { LevelDrawing } from '../modules/expedition/levelDrawing.ts';
import { copyFor, lastSendsOf, takeTurn, type LastSend } from './copySends.ts';
import { cutPicture } from './cutPicture.ts';
import { registry } from './services.ts';

/** How long changes gather before a copy is sent (sb-1, "a short wait gathers several"). */
export const COPY_WAIT_MS = 1500;

/**
 * Makes the players' copy of a level's picture (`source`, the players' own: #2044); 'none' when players have no picture of
 * the level, null when it couldn't. Tests give their own. `unfound`: the indexes
 * of the grid's secret doors not found yet, each painted over with wall (#1593). `rooms`: the level is shown whole, and
 * what it leaves out is painted with the map's own rock, never taken from these squares (#1816).
 */
export type CopyMaker = (grid: LevelGridRow, cleared: Square[], campaignId: string, db: Db, unfound: ReadonlySet<number>, rooms: Square[] | null, source: LevelSource) => Promise<Blob | 'none' | null>;

/** The fog's colour, from the design token (`--fog`); null when the page has no tokens. */
function fogColour(): string | null {
  if (typeof document === 'undefined') return null;
  return getComputedStyle(document.documentElement).getPropertyValue('--fog').trim() || null;
}

/**
 * The app's copy, painted on a canvas: of the pack's blank picture, cut to the level's squares, or of the picture kept
 * with the grid where the pack says that players may have it (`levelSources`). A blank picture that isn't there is never
 * replaced by the kept one (hard rule 5).
 */
export const makeCopyOnDevice: CopyMaker = async (grid, cleared, campaignId, db, unfound, rooms, source) => {
  // A level that the app draws has no picture to paint: its players' drawing goes another way (#1865).
  if (source.from === 'nothing' || source.from === 'drawing') return 'none';
  const fill = fogColour();
  if (source.from === 'pack') {
    const blank = await readPackPicture(db, source.path);
    if (blank === 'missing') return 'none';
    const cut = fill && blank !== 'failed' ? await cutPicture(blank, source.part, grid) : null;
    return fill && cut ? makePlayersCopy(cut.image, grid, cleared, fill, unfound, rooms) : null;
  }
  if (!grid.assetId) return 'none';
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

/** The wait before a failed copy is tried again. */
export const COPY_RETRY_MS = 2000;

/** The words on the GM's map while a copy failed and waits to be tried again. */
export const COPY_FAILED_WORDS = 'The players’ map didn’t send. Trying again.';

/**
 * What the copies are painted from: one read, whole. The take-backs are counted before any of the rest is read, so a
 * read without its count is no read (#1925).
 */
export interface CopyRead {
  levels: readonly BigMapLevel[];
  moves: readonly GridMoveRow[];
  /** Null when they couldn't be read: nothing is painted then. */
  reveals: readonly RevealRow[] | null;
  /** Each group's copy of each level (HO-2). */
  views: readonly GroupViewRow[];
  /** Each group's drawing of each level that the app draws (#1865). */
  drawings: readonly GroupDrawingRow[];
  /** The hidden ways the GM showed: a drawing has their steps. */
  shownWays: ReadonlySet<string>;
  /** The campaign's groups (a reveal is every group's). */
  groups: readonly number[];
  asOf: TakeBacks;
  /** When the read of `views` began, or before it (`performance.now()`): a send that ended later is not in it. */
  readAt: number;
}

/** What a copy shows and what it was painted as of: the key, the squares clear, the secret doors not found yet. */
interface Painted {
  key: string;
  cleared: Square[];
  unfound: ReadonlySet<number>;
  asOf: number;
}

/** What this device sent for a grid and group while the screen is open, and when the send ended (`performance.now()`). */
interface SentCopy extends Painted {
  /** Null: players have no picture of the level, and none is tied. `DRAWN`: a drawing went. */
  assetId: string | null;
  ended: number;
}

/** In an asset's place: the group has a drawing of the level, or had one (#1865). */
const DRAWN = 'drawing';

/** A copy that waits to be sent. */
interface CopyJob extends Painted {
  grid: LevelGridRow;
  group: number;
  /** The group's copy as its read found it, and when that read began. */
  tied: string | null;
  readAt: number;
  rooms: Square[] | null;
  source: LevelSource;
  /** What is sent on a level that the app draws; null: a picture is made. */
  drawing: LevelDrawing | null;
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
 * - a copy is sent again at once when something was taken back on its level since, even where its own squares and doors
 *   stay as they were: the database holds back every copy the take-back may touch (#1925);
 * - a send that fails is tried again after a short wait, with the copy it started, and `failed` is true until it goes;
 * - a send the database refuses as stale (something was taken back since the read it was painted from, or another device
 *   has sent since; #1925) is never tried again as it is: `onReadAgain` runs, and the copy is painted from that read.
 * - a level that players have no picture of (`none`; #2044) gets no copy, and one they had is taken off;
 * - on a level that the app draws the same rules send its drawing (#1865): the same drawing is not sent again.
 * Closing the map sends what waits; one that then fails or is refused is left to the place page (`lastSendsOf`).
 * `onReadAgain` also runs when the big map tied a first copy to its grid and group. The database's own half: a
 * take-back holds the copy back until it is sent again (HO-1).
 * With `heldOnly` (the GM's place page, `HeldPictures`, #1910) only those copies are made. That page drops what waits
 * when it goes, and what failed: each is made from a fresh read, as `onSent`, `onFailed` and `onReadAgain` ask for one.
 */
export function usePlayersCopies({
  db,
  user,
  campaignId,
  read,
  make = makeCopyOnDevice,
  heldOnly,
  onSent,
  onFailed,
  onReadAgain,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Null before a read. The same object until the next read. */
  read: CopyRead | null;
  make?: CopyMaker;
  /** Only these copies (`copyFor`), as a read begun at `since` found them; left out, every copy that changed. */
  heldOnly?: { copies: ReadonlySet<string>; since: number };
  /** With `heldOnly`: every copy went, or one did not (one refused as stale is `onReadAgain`'s). */
  onSent?: () => void;
  onFailed?: () => void;
  onReadAgain: () => void;
}): { failed: boolean; none: ReadonlySet<string> } {
  // Keyed by grid and group (`copyFor`).
  const waiting = useRef(new Map<string, CopyJob>());
  const sent = useRef(new Map<string, SentCopy>());
  // The copies being sent now: a change is held against these first, so one taken back during a send is not dropped.
  const flying = useRef(new Map<string, CopyJob>());
  // The copy a try of a picture started and could not send: used again for the same picture only.
  const begun = useRef(new Map<string, { key: string; assetId: string }>());
  // The grids and groups a copy went to: an all-dark copy is owed only to these.
  const went = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sending = useRef(false);
  const again = useRef(false);
  const open = useRef(true);
  const [failed, setFailed] = useState(false);
  const [none, setNone] = useState<ReadonlySet<string>>(new Set());
  const onlyHeld = heldOnly !== undefined;
  const latest = useRef({ db, user, campaignId, make, onlyHeld, onSent, onFailed, onReadAgain });
  useEffect(() => {
    latest.current = { db, user, campaignId, make, onlyHeld, onSent, onFailed, onReadAgain };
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
      let refused = false;
      let failures = 0;
      const has = new Map<string, boolean>();
      // The place page has gone: its copy stays held (#1910).
      const dropped = () => now.onlyHeld && !open.current;
      // Who does not try a failed one again: what it was made from is old by then.
      const leaves = () => now.onlyHeld || !open.current;
      for (const job of jobs) {
        const at = copyFor(job.grid.id, job.group);
        // The group's copy now: the one this screen sent since the job's read began, else the one that read found (another
        // device may have sent, or untied it, since this one's last send).
        const last = sent.current.get(at);
        const copy = last && last.ended > job.readAt ? last.assetId : job.tied;
        const viewAssetId = copy === DRAWN ? null : copy;
        // A newer state waits for this copy, or there is nothing to take back (it never went): this one isn't sent.
        const overtaken = () => dropped() || waiting.current.has(at) || (!copyWanted(job.cleared) && !copy && !went.current.has(at));
        if (overtaken()) {
          flying.current.delete(at);
          continue;
        }
        const mine: LastSend = { cleared: job.cleared, unfound: job.unfound, ended: Infinity, owed: false, byMap: !now.onlyHeld };
        /** The send's end: what went is kept, a stale one is read anew, and a failed one is tried again. */
        const ends = (ok: boolean, stale: boolean, assetId: string) => {
          if (ok) sent.current.set(at, { key: job.key, cleared: job.cleared, unfound: job.unfound, asOf: job.asOf, assetId, ended: performance.now() });
          else if (stale) {
            // Painted before a take-back, or another device has sent or untied since: only a fresh read says what to paint.
            sent.current.delete(at);
            refused = true;
          } else {
            failures += 1;
            // Tried again later, unless a newer change already waits for this grid and group.
            if (!waiting.current.has(at) && !leaves()) waiting.current.set(at, job);
          }
        };
        /** `began`: a send left this device. */
        const landed = (ok: boolean, stale: boolean, began: boolean) => {
          const crossed = began && sends.get(at) !== mine;
          sends.set(at, { ...mine, ended: performance.now(), owed: crossed || stale || (!ok && leaves()) });
          flying.current.delete(at);
        };
        if (job.drawing) {
          sends.set(at, mine);
          has.set(job.grid.id, true);
          const out = await runCommand(registry, now.db, now.user, sendLevelDrawing, { campaignId: now.campaignId, gridId: job.grid.id, group: job.group, drawing: job.drawing, asOf: job.asOf });
          const stale = !out.ok && out.reason === 'stale';
          if (out.ok) went.current.add(at);
          ends(out.ok, stale, DRAWN);
          landed(out.ok, stale, true);
          continue;
        }
        const image = await now.make(job.grid, job.cleared, now.campaignId, now.db, job.unfound, job.rooms, job.source).catch(() => null);
        if (overtaken()) {
          flying.current.delete(at);
          continue;
        }
        if (image) sends.set(at, mine);
        if (image) has.set(job.grid.id, image !== 'none');
        if (image === 'none') {
          const off = viewAssetId ? await runCommand(registry, now.db, now.user, setLevelView, { campaignId: now.campaignId, gridId: job.grid.id, group: job.group, assetId: null, asOf: job.asOf }) : null;
          const stale = off?.ok === false && off.reason === 'stale';
          if (!off || off.ok) {
            went.current.delete(at);
            sent.current.set(at, { key: job.key, cleared: job.cleared, unfound: job.unfound, asOf: job.asOf, assetId: null, ended: performance.now() });
          } else if (stale) refused = true;
          else {
            failures += 1;
            if (!waiting.current.has(at) && !leaves()) waiting.current.set(at, job);
          }
          sends.set(at, { ...mine, ended: performance.now(), owed: false });
          flying.current.delete(at);
          continue;
        }
        const before = begun.current.get(at);
        const started = before?.key === job.key ? before.assetId : null;
        const onStarted = (assetId: string) => void begun.current.set(at, { key: job.key, assetId });
        const out = image ? await runCommand(registry, now.db, now.user, sendLevelView, { campaignId: now.campaignId, gridId: job.grid.id, viewAssetId, asOf: job.asOf, name: COPY_ASSET_NAME, image, started, onStarted, wanted: () => !dropped() }) : null;
        let ok = !!out?.ok;
        let stale = out?.ok === false && out.reason === 'stale';
        if (ok) went.current.add(at);
        if (out?.ok && !viewAssetId) {
          const set = await runCommand(registry, now.db, now.user, setLevelView, { campaignId: now.campaignId, gridId: job.grid.id, group: job.group, assetId: out.value, asOf: job.asOf, again: started !== null });
          ok = set.ok;
          stale = !set.ok && set.reason === 'stale';
          tied = tied || set.ok;
        }
        if (ok || stale) begun.current.delete(at);
        ends(ok, stale, out?.ok ? out.value : '');
        landed(ok, stale, !!image);
      }
      sending.current = false;
      endTurn();
      if (open.current) {
        setFailed(failures > 0);
        if (has.size > 0) setNone((was) => new Set([...was].filter((id) => !has.get(id)).concat([...has].flatMap(([id, any]) => (any ? [] : [id])))));
        if (refused || (tied && !now.onlyHeld)) now.onReadAgain();
        if (failures > 0) now.onFailed?.();
        else if (!refused) now.onSent?.();
      }
      if (again.current) {
        again.current = false;
        void run();
      } else if (failures > 0 && !leaves() && !timer.current) timer.current = setTimeout(() => void run(), COPY_RETRY_MS);
    };
    return run();
  }, []);

  useEffect(() => {
    if (!read?.reveals) return;
    const { levels, moves, reveals, views, drawings, shownWays, groups, asOf, readAt } = read;
    let atOnce = false;
    for (const level of levels) {
      const grid = level.grid;
      if (!grid) continue;
      const { unfound } = level;
      const source = level.pictures.players;
      const takeBacks = takeBacksOf(asOf, grid.id);
      const rooms = wholeRooms(reveals, grid.id, level.rooms);
      const drawn = source.from === 'drawing' ? level.squares : null;
      // No squares to draw it from: nothing is made, and what is held back stays so.
      if (source.from === 'drawing' && !drawn) continue;
      const drawingsHere = drawn ? drawings.filter((d) => d.gridId === grid.id).map((d) => d.group) : [];
      const tiedTo = (group: number) => views.find((v) => v.gridId === grid.id && v.group === group)?.assetId ?? (drawingsHere.includes(group) ? DRAWN : null);
      // The groups to look at: those that should have a copy now, those with one, those this device sent, and those
      // waiting (a change taken back inside the wait drops its copy).
      const here = (keys: Iterable<string>) => [...keys].filter((k) => k.startsWith(`${grid.id}:`)).map((k) => Number(k.slice(grid.id.length + 1)));
      const withCopy = views.filter((v) => v.gridId === grid.id && v.assetId).map((v) => v.group);
      for (const group of new Set([...copyGroups(moves, reveals, grid.id, groups), ...withCopy, ...drawingsHere, ...here(sent.current.keys()), ...here(waiting.current.keys()), ...here(flying.current.keys())])) {
        const at = copyFor(grid.id, group);
        const tied = tiedTo(group);
        const cleared = copyCleared(moves, reveals, grid.id, group);
        // A copy that is tied after this device took it off (an Undo of that): taken off again.
        const last = sent.current.get(at);
        if (last?.assetId === null && tied && last.ended < readAt) sent.current.delete(at);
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
        const drawing = drawn ? playersDrawing({ grid, squares: drawn, unfound }, shownWays, moves, reveals, group) : null;
        const key = drawing ? JSON.stringify(drawing) : `${copyKey(cleared, grid.width, grid.height, unfound, rooms !== null)}:${sourceKey(source)}`;
        const takenBack = !!before && before.asOf !== takeBacks;
        if (before?.key === key && !takenBack) {
          waiting.current.delete(at);
          continue;
        }
        waiting.current.set(at, { grid, group, tied, readAt, cleared, unfound, rooms, source, drawing, key, asOf: takeBacks });
        // Against the copy players hold too: a growth may overtake a take-back that is still being sent, or this
        // device's first copy, sent at once in place of one it didn't make.
        const held = [before, sent.current.get(at)].filter((copy) => copy !== undefined);
        if (before ? takenBack || held.some((copy) => copyShrank(copy.cleared, cleared) || doorsTakenBack(copy.unfound, unfound)) || (!!tied && !sent.current.has(at)) : !!tied) atOnce = true;
      }
    }
    if (waiting.current.size === 0) return;
    if (atOnce) return void flush();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), COPY_WAIT_MS);
  }, [campaignId, read, heldOnly, flush]);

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
  return { failed, none };
}
