// Every dungeon's doors sent, and its held pictures made, wherever the GM is in the campaign (#1961; SB21; hard rule 5).
// Until a GM's device has sent a level's doors as the pack is now, players read a level with a hidden way as held: while
// that lasts, it tells them which levels hide something, also in a dungeon the party left. So the GM's device sends them
// when the campaign opens and after a pack update, not only where the party stands (GmPlacePage.tsx, DungeonMap.tsx: the
// dungeon open there keeps its own sender and its own pictures). Draws nothing, on no screen, and says nothing of a send
// that failed: the big map says it (`DOORS_FAILED_WORDS`). Mounted by SignedIn.tsx with the GM's campaign.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, loadDungeons, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { doorsToSend, loadDoorLevels, MOST_LEVELS, sendDoorsOfLevels, type DoorLevel, type SendDoorsInput } from '../modules/expedition/levelDoors.ts';
import { loadGroupDrawings, loadGroupViews, loadHeldAssets } from '../modules/expedition/playersMap.ts';
import { loadTakeBacks, type TakeBacks } from '../modules/expedition/takeBacks.ts';
import { useDoorsVersion } from './campaignLog.tsx';
import { gridsOnScreen, onScreenChange, TURN_MOST_MS } from './copySends.ts';
import { HeldPictures, HELD_RETRY_MS } from './HeldPictures.tsx';
import { registry } from './services.ts';

const gridsOf = (dungeon: BigMapLevels) => dungeon.levels.flatMap((l) => (l.grid ? [l.grid.id] : []));

/** What `work` gives; null when it breaks, and once it has had its time: a request that hangs must not keep the other dungeons waiting. */
async function inTime<T>(work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), TURN_MOST_MS)));
  return Promise.race([work.catch(() => null), late]).finally(() => clearTimeout(timer));
}

/** Sends the doors of each dungeon with a level whose doors the database does not hold as the pack is now: one set of
 *  reads and one send a pack. Gives back the grids whose doors did not go (`failed`: the others' went all the same), and
 *  whether some went. */
async function sendOwed(db: Db, user: CurrentUser, campaignId: string, levels: readonly DoorLevel[], live: () => boolean): Promise<{ failed: Set<string>; some: boolean }> {
  const failed = new Set<string>();
  let some = false;
  /** Of requests that were lost whole: one of their levels may be the cause, so each goes alone, after the other packs. */
  const alone: SendDoorsInput[] = [];
  const send = (asked: SendDoorsInput[]) => inTime(runCommand(registry, db, user, sendDoorsOfLevels, { campaignId, levels: asked }));
  const owed = levels.filter((l) => !l.sent);
  // Those the database holds already stay out: it has four seconds a request, and they would use them up at each try.
  const holds = new Set(levels.filter((l) => l.sent).map((l) => l.gridId));
  for (const packId of new Set(owed.map((l) => l.pack.packId))) {
    if (!live()) break;
    const own = owed.filter((l) => l.pack.packId === packId);
    const read = await inTime(loadDungeons(db, campaignId, packId, own.map((l) => l.pack.entryId)));
    const inputs = new Map<string, SendDoorsInput>();
    for (const level of own) {
      if (inputs.has(level.gridId)) continue;
      const dungeon = read && (await inTime(loadBigMapLevels(db, campaignId, level, read)));
      if (!dungeon) failed.add(level.gridId);
      // 'none': the pack has made the level a plain place; it has no doors to send. Nor has the grid of a second place made
      // for one level (two levels an update made one): the map uses the first (`loadLevelPlaces`). Neither is a failure.
      else if (dungeon !== 'none') for (const input of doorsToSend(campaignId, dungeon)) if (!holds.has(input.gridId)) inputs.set(input.gridId, input);
    }
    let left = [...inputs.values()];
    while (left.length > 0 && live()) {
      const asked = left.slice(0, MOST_LEVELS);
      left = left.slice(MOST_LEVELS);
      const went = await send(asked);
      const back = went?.ok ? asked.filter((l) => went.value.includes(l.gridId)) : asked;
      if (back.length < asked.length) {
        // Those given back may only not have been reached in time: again at once, as long as each request keeps some.
        some = true;
        left.push(...back);
      } else if (!went?.ok && asked.length > 1) alone.push(...asked);
      else for (const l of back) failed.add(l.gridId);
    }
  }
  for (const level of alone) {
    if (!live()) break;
    const went = await send([level]);
    if (went?.ok && went.value.length === 0) some = true;
    else failed.add(level.gridId);
  }
  return { failed, some };
}

/** The grids with a players' copy that the database holds back, a picture or a drawing that a take-back emptied (#1865);
 *  null when they can't be read. */
async function heldGrids(db: Db, campaignId: string): Promise<Set<string> | null> {
  const [assets, drawings] = await Promise.all([loadHeldAssets(db, campaignId), loadGroupDrawings(db, campaignId)]);
  if (!assets || !drawings) return null;
  const emptied = drawings.filter((d) => d.held);
  if (assets.size === 0 && emptied.length === 0) return new Set();
  const views = await loadGroupViews(db, campaignId);
  if (!views) return null;
  const pictures = views.filter((v) => v.assetId !== null);
  // A picture sent since took the drawing's place: that empty drawing is nobody's wait.
  const waits = emptied.filter((d) => !pictures.some((v) => v.gridId === d.gridId && v.group === d.group));
  return new Set([...pictures.filter((v) => assets.has(v.assetId!)), ...waits].map((v) => v.gridId));
}

/** One dungeon's held pictures, made from a read of its own, within `most` ms. `onEnd`: the grids done with, and whether
 *  all went. */
function DungeonPictures({ db, user, campaignId, level, most, onEnd }: { db: Db; user: CurrentUser; campaignId: string; level: DoorLevel; most: number; onEnd: (gridIds: readonly string[], made: boolean) => void }) {
  const [read, setRead] = useState<{ dungeon: BigMapLevels; asOf: TakeBacks | null; readAt: number } | null>(null);
  const [round, setRound] = useState(0);
  const onReadAgain = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const readAt = performance.now();
      // Counted first and alone, as the big map does (`loadMapRead`; hard rule 5).
      const asOf = await loadTakeBacks(db, campaignId);
      const dungeon = asOf && (await loadBigMapLevels(db, campaignId, level));
      if (!live) return;
      if (!dungeon || dungeon === 'none') onEnd([level.gridId], dungeon === 'none');
      else setRead({ dungeon, asOf, readAt });
    };
    void load();
    return () => {
      live = false;
    };
  }, [db, campaignId, level, round, onEnd]);
  const ended = useCallback((made: boolean) => onEnd([level.gridId, ...(read ? gridsOf(read.dungeon) : [])], made), [level, read, onEnd]);
  const end = useRef(ended);
  useEffect(() => {
    end.current = ended;
  });
  useEffect(() => {
    const timer = setTimeout(() => end.current(false), most);
    return () => clearTimeout(timer);
  }, [most]);
  return read && <HeldPictures db={db} user={user} campaignId={campaignId} {...read} onReadAgain={onReadAgain} onEnd={ended} />;
}

/** Runs `again` a while after a failure (`failed`): each failure after another waits twice as long, as nobody watches and
 *  one may never go. A failure while a try is due already counts for nothing. `afresh`: no try is due, and the next
 *  failure waits the shortest again. */
function useRetry(again: () => void): { failed: () => void; afresh: () => void } {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const failures = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useMemo(
    () => ({
      failed: () => {
        if (timer.current !== undefined) return;
        timer.current = setTimeout(() => {
          timer.current = undefined;
          again();
        }, HELD_RETRY_MS * 2 ** Math.min(failures.current, 5));
        failures.current += 1;
      },
      afresh: () => {
        clearTimeout(timer.current);
        timer.current = undefined;
        failures.current = 0;
      },
    }),
    [again],
  );
}

export function CampaignDoors({ db, user, campaignId }: { db: Db; user: CurrentUser; campaignId: string }) {
  const version = useDoorsVersion();
  const open = useSyncExternalStore(onScreenChange, gridsOnScreen);
  // The levels with a held picture, made one dungeon at a time.
  const [held, setHeld] = useState<readonly DoorLevel[]>([]);
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);
  // Apart: a picture that never goes must not put off the doors, which players wait for (hard rule 5).
  const doors = useRetry(again);
  const pictures = useRetry(again);
  /** The grids whose picture failed, the longest ago first: they come after the others and in this order, or one that
   *  hangs would take every turn. */
  const lastFailed = useRef(new Set<string>());
  const begunFor = useRef<number | null>(null);
  const latest = useRef(user);
  useEffect(() => {
    latest.current = user;
  });
  useEffect(() => {
    let live = true;
    // Something changed: what failed before says nothing of it.
    if (begunFor.current !== version) {
      begunFor.current = version;
      doors.afresh();
      pictures.afresh();
    }
    const run = async () => {
      const levels = await inTime(loadDoorLevels(db, campaignId));
      const sent = levels && (await sendOwed(db, latest.current, campaignId, levels, () => live));
      if (!live) return;
      // Some went, so the next failure is no repeat of the last: it waits the shortest.
      if (sent && (sent.some || sent.failed.size === 0)) doors.afresh();
      if (!sent || sent.failed.size > 0) doors.failed();
      if (!sent || levels.length === 0) return;
      const { failed } = sent;
      const grids = await inTime(heldGrids(db, campaignId));
      if (!live) return;
      if (!grids) return pictures.failed();
      // Without its doors a level's picture would be held back again.
      const wait = levels.filter((l) => grids.has(l.gridId) && !failed.has(l.gridId));
      if (wait.length === 0) pictures.afresh();
      const order = [...lastFailed.current];
      const late = (l: DoorLevel) => order.indexOf(l.gridId);
      setHeld(wait.sort((a, b) => late(a) - late(b)));
    };
    void run();
    return () => {
      live = false;
    };
  }, [db, campaignId, version, round, doors, pictures]);
  const onEnd = useCallback(
    (gridIds: readonly string[], made: boolean) => {
      setHeld((now) => now.filter((l) => !gridIds.includes(l.gridId)));
      for (const id of gridIds) {
        lastFailed.current.delete(id);
        if (!made) lastFailed.current.add(id);
      }
      if (!made) pictures.failed();
    },
    [pictures],
  );
  // Time for each picture, and twice for the turn of one that hangs: asked for before the read and before the send.
  const next = held.find((l) => !open.has(l.gridId));
  return next ? <DungeonPictures key={next.gridId} db={db} user={user} campaignId={campaignId} level={next} most={TURN_MOST_MS * (held.length + 2)} onEnd={onEnd} /> : null;
}
