// The GM's Move on, wired (piece 5b-0 of docs/plans/dec-7-5-place-page-and-map.md, ruled by the lead 2026-11-14;
// dec-4 pieces b and d; pt-f2, pt-f3). 4a's MoveOnSheet fed with the ways from the place the party is in
// (moveOnWays.ts), and a move made through the time strip's own advance (sceneMove.tsx), so the checks and reminders
// that fall due in the move reach the card and the move's encounter check follows it. Mounted by the redesigned
// place page (5b), whose Move on opens it; no screen mounts it before then (po-2: each thing once, in its final place).
// The split party's pop-up (pt-f3 point 3) is the caller's to draw (`onBlocked`): it has no approved picture yet.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { WAY_LOG_WORDS } from '../core/moveWords.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { destinationsOf, intoNoneOf, lockNameOf, methodChangeOf, throughOf, wayMoveOf, wayOf, type MethodNow } from '../modules/expedition/moveOnRows.ts';
import { moveBlocked, type MoveOnRead } from '../modules/expedition/moveOnWays.ts';
import { farEntryOf, loadMoveOnChecked } from '../modules/expedition/moveOnOpen.ts';
import { inSentence, type MoveCheck } from '../modules/expedition/moveOn.ts';
import { openWay } from '../modules/expedition/placeMove.ts';
import { WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { MoveOnSheet } from '../ui/MoveOnParts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { gmSceneMoveOnRows } from './useCampaignStore.ts';
import { useSceneMoveCheck, useSceneMoveMethod, useSceneMover, type MoveRequest } from './sceneMove.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';

/** Why Move on can't read its ways (a toast; the sheet then closes). */
export const MOVE_ON_UNREAD = "Couldn't read the ways on from here. Check your connection and try again.";
/**
 * The players' own read failed (cs-22): the sheet stays open, and each "Players read" line goes by the far end's map
 * number, as they would read it in a known Area (`playersLineOf`).
 */
export const MOVE_ON_PLAYERS_UNREAD = "Couldn't check what the players read. Those lines go by map number.";
/** No time strip is listening (Move on outside Scene). */
export const MOVE_ON_NO_STRIP = 'Move on works on Scene, beside the time strip.';

/**
 * The move a way makes, as the strip takes it (`SceneMover.move`): the far end, the way's time, the obstacle's extra
 * turns, the crossing's check and method, and a shut lock left open (EB8, elb-6 A: only after the GM's Yes). Null when
 * the read has no such way; `check`, the strip's, gives the toast its "then …" (SL2b). Move on's tap and the caller's ask (sl-1, #911) send the same.
 */
export function moveRequestOf(read: MoveOnRead, destinationId: string, key: string, method: MethodNow | null, check: MoveCheck | null = null): MoveRequest | null {
  const found = wayOf(read, destinationId, key);
  const far = read.farEnds.get(destinationId);
  if (!found || !far) return null;
  const { link, way } = found;
  const lockName = link.locked ? lockNameOf(read, link.barrier) : null;
  return {
    // A place not made yet goes with its pack entry as Move on read it, so the strip makes it without a read (FB-3).
    to: { placeId: far.placeId, packId: read.here.packId, entryId: far.entryId, name: far.name, ...(far.placeId ? {} : { entry: farEntryOf(read, destinationId) }) },
    time: { value: way.value, unit: way.unit },
    extraTurns: link.barrier?.extraTurns ?? 0,
    way: way.by ? { by: way.by, name: way.name } : null,
    throughCheck: throughOf(read, link.barrier?.through ?? null)?.check ?? null,
    intoNone: intoNoneOf(read, destinationId),
    method: methodChangeOf(read, destinationId, method),
    opens: link.locked ? { route: link.route.id, label: lockName, words: WAY_LOG_WORDS.isOpen(lockName) } : null,
    // The row's own "Then …" words, for the toast's second line (SL2b, #1055; 81-4 T).
    then: wayMoveOf(read, destinationId, key, check, method).then,
  };
}

/**
 * The GM's Move on sheet for the expedition under way, read afresh each time it opens (and when the log changes).
 * A tap on a way makes the move at once (sl-9: no second step; the strip's toast carries its Undo), and Yes on a way
 * whose obstacle the GM decides makes it after the question; No closes the sheet and moves nothing (nothing
 * is logged in this cut: what a No records is 4b's). While the party is split, a move is not sent: `onBlocked` gets the refusal's words.
 * At a Location the pack marks a way out, the list ends with "End expedition" (B10), which ends it through the strip.
 * A shut lock's Yes sends the move with the lock left open, in the same request (EB8, elb-6 A); Open the way on a way not
 * open yet opens it at once, with Undo (elb-7 A), and the list reads again.
 */
export function MoveOnWiring({
  db,
  user,
  campaignId,
  expeditionId,
  version = 0,
  onClose,
  onElsewhere,
  onBlocked,
  onMoved,
}: {
  db: Db;
  /** The GM, for Open the way's command and its Undo. */
  user: CurrentUser;
  campaignId: string;
  expeditionId: string;
  /** The log's version: a change elsewhere reads the ways again. */
  version?: number;
  onClose: () => void;
  /** Somewhere else…: the place picker (the free jump). */
  onElsewhere: () => void;
  /** The party is split: the words for the caller's pop-up (pt-f3 point 3; no disabled button, no hiding). */
  onBlocked: (words: string) => void;
  /** The move was sent through the strip (the sheet is closed by the caller). */
  onMoved?: () => void;
}) {
  const show = useToast();
  const mover = useSceneMover();
  const check = useSceneMoveCheck();
  // The expedition's method, for a crossing into an Area played another way (EB7): the step says so, the move sends it.
  const method = useSceneMoveMethod();
  const logChanged = useLogChanged();
  const [read, setRead] = useState<MoveOnRead | null | 'unread'>(null);
  // A way opened here, or its Undo, reads the list again (EB8).
  const [opened, setOpened] = useState(0);
  const opening = useRef(false);
  useEffect(() => {
    let current = true;
    // From the GM's Scene's slice where it holds Move on's rows (FB-3, #1369): the ways' reads start at once, checked.
    void loadMoveOnChecked(db, campaignId, expeditionId, gmSceneMoveOnRows(db, user.id, campaignId)).then((found) => current && setRead(found ?? 'unread'));
    return () => {
      current = false;
    };
  }, [db, user.id, campaignId, expeditionId, version, opened]);
  useEffect(() => {
    if (read !== 'unread') return;
    show({ text: MOVE_ON_UNREAD, error: true });
    onClose();
  }, [read, show, onClose]);
  const playersUnread = read !== null && read !== 'unread' && read.playersUnread;
  // Once per opening of the sheet: a later re-read that finds the same failure does not say it again.
  const saidUnread = useRef(false);
  useEffect(() => {
    if (!playersUnread || saidUnread.current) return;
    saidUnread.current = true;
    show({ text: MOVE_ON_PLAYERS_UNREAD, error: true });
  }, [playersUnread, show]);
  if (read === null || read === 'unread') return null;

  /**
   * End expedition, Move on's last row at a Location the pack marks a way out (B10; p2p-22): the party leaves through the
   * strip, as the menu's End expedition ends it (its own command, its toast with Undo).
   */
  async function leave() {
    const strip = mover();
    if (!strip) return show({ text: MOVE_ON_NO_STRIP, error: true });
    if (await strip.leave()) onMoved?.();
  }

  async function go(destinationId: string, key: string) {
    if (read === null || read === 'unread') return;
    const blocked = moveBlocked(read.groups);
    if (blocked) return onBlocked(blocked);
    const strip = mover();
    if (!strip) return show({ text: MOVE_ON_NO_STRIP, error: true });
    const request = moveRequestOf(read, destinationId, key, method, check);
    if (!request) return;
    const sent = await strip.move(request);
    if (sent) onMoved?.();
  }

  /** Open the way (EB8, elb-7 A; 69-12 C): at once, the toast with Undo; the list reads again either way. */
  async function openTheWay(destinationId: string, route: string) {
    if (read === null || read === 'unread' || opening.current) return;
    const to = destinationsOf(read).find((d) => d.id === destinationId)?.closed?.to ?? null;
    opening.current = true;
    const result = await runCommand(registry, db, user, openWay, { campaignId, packId: read.here.packId, route, label: to ?? '' });
    opening.current = false;
    setOpened((n) => n + 1);
    logChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    show({
      text: WAY_WORDS.opened(to),
      onUndo: () =>
        // The way's row the command answered (FX3-15, #938).
        void (result.target ? undoLatest(registry, db, user, campaignId, openWay.name, result.target) : Promise.resolve({ kind: 'nothing' as const })).then((undone) => {
          setOpened((n) => n + 1);
          logChanged();
          const notUndone = whyNotUndone(undone);
          if (notUndone) show({ text: notUndone, error: true });
        }),
    });
  }

  return (
    <MoveOnSheet
      here={inSentence(read.here.name)}
      destinations={destinationsOf(read)}
      moveOf={(id, key) => wayMoveOf(read, id, key, check, method)}
      onMove={(id, key) => void go(id, key)}
      onAnswer={(id, key, yes) => (yes ? void go(id, key) : onClose())}
      onElsewhere={onElsewhere}
      onEnd={read.wayOut ? () => void leave() : undefined}
      onOpenWay={(id, route) => void openTheWay(id, route)}
      onClose={onClose}
    />
  );
}
