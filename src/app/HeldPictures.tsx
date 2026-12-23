// The players' pictures held back, made from the GM's place page (SB21; #1910). The database holds a level's players'
// copy back when it may show something they may not see (HO-1; M11, #1791); until a GM's device sends a new one, their
// card says the picture is on its way. The big map makes it when it opens; here the GM only stands in the dungeon.
// Mounted by GmPlacePage.tsx once the dungeon's doors are with the database, and not while the big map is open; for every
// other dungeon of the campaign by CampaignDoors.tsx (#1961). Draws nothing, on no screen: words about the wait would tell
// that something is hidden (hard rule 5).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadGridMoves, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { unfoundDoors } from '../modules/expedition/doorTies.ts';
import { copyCleared, copyWanted, loadGroupViews, loadHeldAssets, loadLiveReveals } from '../modules/expedition/playersMap.ts';
import { loadTakeBacks, tookBackBetween, type TakeBacks } from '../modules/expedition/takeBacks.ts';
import { loadRouteIds } from '../modules/expedition/renamedWays.ts';
import { loadWayReveals } from '../modules/expedition/wayStates.ts';
import { copiesIdle, copyFor, lastSendsOf, mapSendsSince, onMapSent, sendIsWrong } from './copySends.ts';
import { usePlayersCopies, type CopyRead } from './usePlayersCopies.ts';

/** What the copies are made from, read together after the doors went. */
interface HeldRead extends CopyRead {
  held: { copies: ReadonlySet<string>; since: number };
}

/** The wait before a held picture that failed is tried again: nobody watches it here, and each try fetches the map. */
export const HELD_RETRY_MS = 30_000;

const NONE_HELD: HeldRead['held'] = { copies: new Set(), since: 0 };

/**
 * The dungeon's copies to make, with what they are made from: those the database holds back, and those this device sent
 * that came out wrong (`sendIsWrong`). 'none' when there are none; 'old' when something was taken back since `asOf`, the
 * count from before `dungeon` was read: a picture made from it would be refused (#1925); null when it couldn't be read.
 */
async function readHeld(db: Db, campaignId: string, dungeon: BigMapLevels, asOf: TakeBacks | null, readAt: number): Promise<HeldRead | 'none' | 'old' | null> {
  const since = performance.now();
  const sends = lastSendsOf(campaignId);
  const levelOf = (gridId: string) => dungeon.levels.find((l) => l.grid?.id === gridId);
  const inDungeon = (at: string) => dungeon.levels.some((l) => l.grid && at.startsWith(`${l.grid.id}:`));
  const sentHere = () => [...sends.keys()].some(inDungeon);
  const assets = await loadHeldAssets(db, campaignId);
  if (!assets) return null;
  if (assets.size === 0 && !sentHere()) return 'none';
  const views = await loadGroupViews(db, campaignId);
  if (!views) return null;
  const here = views.filter((v) => v.assetId !== null && levelOf(v.gridId));
  if (!here.some((v) => assets.has(v.assetId!)) && !sentHere()) return 'none';
  // Without the count nothing can be sent: a failed read, tried again. The one `dungeon` came with is what the copies are
  // "as of": a newer count would let a take-back between the two through.
  const counted = asOf && (await loadTakeBacks(db, campaignId));
  if (!counted) return null;
  if (tookBackBetween(asOf, counted, dungeon.levels.flatMap((l) => (l.grid ? [l.grid.id] : [])))) return 'old';
  // The ways found are read again too: `dungeon` may be older than a way hidden again.
  const [moves, reveals, shown] = await Promise.all([loadGridMoves(db, campaignId), loadLiveReveals(db, campaignId), loadWayReveals(db, campaignId, dungeon.packId, loadRouteIds(db, dungeon.packId))]);
  if (!moves || !reveals || !shown) return null;
  const levels = dungeon.levels.map((l) => ({ ...l, unfound: unfoundDoors(l.grid?.doors ?? [], l.ties, shown) }));
  const held = new Set<string>();
  // A group's first copy that a closed big map could not send (`owed`) is no group's yet. Any other such send is of a
  // copy taken off since, or of a level the group no longer knows: nothing to make again.
  for (const [at, last] of sends)
    if (inDungeon(at) && !here.some((v) => copyFor(v.gridId, v.group) === at)) {
      const [gridId, group] = [at.slice(0, at.lastIndexOf(':')), Number(at.slice(at.lastIndexOf(':') + 1))];
      if (last.owed && copyWanted(copyCleared(moves, reveals, gridId, group))) held.add(at);
      else if (last.ended < readAt) sends.delete(at);
    }
  for (const v of here) {
    const at = copyFor(v.gridId, v.group);
    const last = sends.get(at);
    const wrong = !!last && sendIsWrong(last, copyCleared(moves, reveals, v.gridId, v.group), levels.find((l) => l.grid?.id === v.gridId)!.unfound);
    if (assets.has(v.assetId!) || wrong) held.add(at);
    // Right, with all of it read after the send ended, the dungeon's own ways too: a take-back from then on is the
    // database's to hold back.
    else if (last && last.ended < readAt) sends.delete(at);
  }
  return { levels, moves, reveals, views, asOf, readAt: since, groups: [...new Set([...held].map((at) => Number(at.slice(at.lastIndexOf(':') + 1))))], held: { copies: held, since } };
}

/** Whether a copy of the dungeon that this device sent ended after `readAt`. */
const sentSince = (campaignId: string, dungeon: BigMapLevels, readAt: number) =>
  [...lastSendsOf(campaignId)].some(([at, last]) => last.ended !== Infinity && last.ended >= readAt && dungeon.levels.some((l) => l.grid && at.startsWith(`${l.grid.id}:`)));

export function HeldPictures({
  db,
  user,
  campaignId,
  dungeon,
  asOf,
  readAt,
  onReadAgain,
  onEnd,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The dungeon the GM stands in, its doors sent: a new one after each change of the log. */
  dungeon: BigMapLevels;
  /** The take-backs counted before the dungeon was read (#1925); null when they couldn't be. */
  asOf: TakeBacks | null;
  /** When the dungeon's read began (`performance.now()`). */
  readAt: number;
  /** Reads the dungeon again, with its count: something was taken back since. */
  onReadAgain: () => void;
  /** None of the dungeon's is held any more (true), or one could not be made (false): then nothing is tried again from here. */
  onEnd?: (made: boolean) => void;
}) {
  const [read, setRead] = useState<HeldRead | null>(null);
  // Read again after each send (a take-back during it), and a while after a failure; each change of the log reads too.
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const later = useCallback(() => {
    if (onEnd) return onEnd(false);
    clearTimeout(timer.current);
    // Without the dungeon's count, reading the rest again would not help.
    timer.current = setTimeout(asOf ? again : onReadAgain, HELD_RETRY_MS);
  }, [again, asOf, onReadAgain, onEnd]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // A closed big map's send that the page no longer waits for may still land, with an old picture.
  useEffect(() => onMapSent(campaignId, again), [campaignId, again]);
  const started = useRef(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      // The big map that has just closed may still be sending: what it sends is not held any more.
      if (!started.current) await copiesIdle(campaignId);
      if (!live) return;
      started.current = true;
      const since = performance.now();
      const found = await readHeld(db, campaignId, dungeon, asOf, readAt);
      if (!live) return;
      if (found === null) later();
      else if (found === 'old') onReadAgain();
      // The closed big map sent one more while this was read: read again when it has ended.
      else if (mapSendsSince(campaignId, since)) void copiesIdle(campaignId).then(() => live && again());
      // Nothing is held. What went since the dungeon was read is held against a later read, which here no change of the
      // log brings; a send that hangs has no end to wait for.
      else if (onEnd && (found === 'none' || found.held.copies.size === 0)) {
        if (sentSince(campaignId, dungeon, readAt)) onReadAgain();
        else onEnd(true);
      } else setRead(found === 'none' ? null : found);
    };
    void load();
    return () => {
      live = false;
    };
  }, [db, campaignId, dungeon, asOf, readAt, round, again, later, onReadAgain, onEnd]);
  usePlayersCopies({
    db,
    user,
    campaignId,
    read,
    heldOnly: read?.held ?? NONE_HELD,
    onSent: again,
    onFailed: later,
    onReadAgain,
  });
  return null;
}
