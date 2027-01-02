// The GM's Travel, wired (scene-build SB10, #1681; piece 5b-0 of docs/plans/dec-7-5-place-page-and-map.md; pt-f2,
// pt-f3): TravelSheet fed with the ways from the place the party is in
// (moveOnWays.ts), and a move made through the time strip's own advance (sceneMove.tsx), so the checks and reminders
// that fall due in the move reach the card and the move's encounter check follows it. Mounted by the GM's
// place page (GmPlacePage.tsx), whose Travel opens it; in a dungeon the big map's Move on does.
// While the party is split it moves the page's group alone, and its title names the group (#2692).
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { WAY_LOG_WORDS } from '../core/moveWords.ts';
import type { Db } from '../core/supabase.ts';
import { hexEnteredOf, intoNoneOf, lockNameOf, methodChangeOf, throughOf, wayMoveOf, wayOf, type MethodNow } from '../modules/expedition/moveOnRows.ts';
import type { MoveOnRead } from '../modules/expedition/moveOnWays.ts';
import { farEntryOf, loadMoveOnChecked } from '../modules/expedition/moveOnOpen.ts';
import type { MoveCheck } from '../modules/expedition/moveOn.ts';
import { askedWayOf } from '../modules/expedition/callerAsk.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { loadSceneSuggestions, type SceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { travelRowsOf } from '../modules/expedition/travelRows.ts';
import type { WayMode } from '../modules/library/routes.ts';
import { setDoorState } from '../modules/expedition/dungeonTurn.ts';
import { openWay } from '../modules/expedition/placeMove.ts';
import { TravelSheet, type AskedRow } from '../ui/TravelSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { CallerNow } from './GmScenePage.tsx';
import { Portrait } from './Portrait.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { gmSceneMoveOnRows } from './useCampaignStore.ts';
import { useSceneMoveCheckOf, useSceneMoveMethod, useSceneMover, type MoveRequest } from './sceneMove.tsx';
import { registry } from './services.ts';

/** Why Move on can't read its ways (a toast; the sheet then closes). */
export const MOVE_ON_UNREAD = "Couldn't read the ways on from here. Check your connection and try again.";
/** The suggestions sent to the GM couldn't be read (SB16): the ways stand, and none glows. */
export const ASKED_UNREAD = "Couldn't check which way the players asked for.";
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
    // No time given (SB10): an obstacle's turns alone, or none.
    time: way.value === 0 ? { value: 0, unit: 'turn' } : { value: way.value, unit: way.unit },
    extraTurns: link.barrier?.extraTurns ?? 0,
    way: way.by ? { by: way.by, name: way.name } : null,
    throughCheck: throughOf(read, link.barrier?.through ?? null)?.check ?? null,
    intoNone: intoNoneOf(read, destinationId),
    hex: hexEnteredOf(read, destinationId),
    method: methodChangeOf(read, destinationId, method),
    opens: link.locked ? { route: link.route.id, label: lockName, words: WAY_LOG_WORDS.isOpen(lockName) } : null,
    // What follows the move, "Then …", for the toast's second line (SL2b, #1055; 81-4 T).
    then: wayMoveOf(read, destinationId, key, check, method).then,
  };
}

/**
 * The group a move takes (#2692). While the party is split, with where it stands, for its own encounter check; the
 * expedition has one method, so a crossing of one group does not change it for the others.
 */
export const forGroup = (read: MoveOnRead, group: number): Pick<MoveRequest, 'group' | 'from'> => ({ group, from: read.groups > 1 ? { hereChain: read.hereChain, switches: read.switches } : null });

/** A way with no time (SB10): the clock has no step to make, so the party is set down there as Set place does it. */
export const takesNoTime = (request: Pick<MoveRequest, 'time' | 'extraTurns'>): boolean => request.time.value === 0 && request.extraTurns === 0;

/**
 * Records a lock the GM let them through as open for the campaign, for a way with no time: no move holds it (EB8, elb-6 A;
 * `door.setState`, its Undo the log's). Null when it is open; else the refusal's words, and nobody moves.
 */
export async function leaveLockOpen(db: Db, user: CurrentUser, campaignId: string, packId: string, opens: MoveRequest['opens']): Promise<string | null> {
  if (!opens) return null;
  const result = await runCommand(registry, db, user, setDoorState, { campaignId, packId, route: opens.route, state: 'open', seen: 'locked', label: opens.label ?? '' });
  return result.ok ? null : result.message;
}

/**
 * The GM's Travel for the expedition under way, at hand when it opens where the page read it ahead, else read then (and read again when the log changes).
 * A tap on a way makes the move at once (sl-9: no second step; the strip's toast carries its Undo), and Yes on a way
 * whose obstacle the GM decides makes it after the question; No closes the sheet and moves nothing (nothing
 * is logged in this cut: what a No records is 4b's). While the party is split, the page's group goes and the others stay (#2692).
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
  readWays,
  group,
  groupLabel = null,
  mode,
  units,
  callerNow,
  onClose,
  onNoTime,
  onBlocked,
  onMoved,
  onElsewhere,
}: {
  db: Db;
  /** The GM, for Open the way's command and its Undo. */
  user: CurrentUser;
  campaignId: string;
  expeditionId: string;
  /** The log's version: a change elsewhere reads the ways again. */
  version?: number;
  /** The ways on, at hand or read now (`useTravelAhead`, #2314); absent: read here as the sheet opens. */
  readWays?: () => Promise<MoveOnRead | null>;
  onClose: () => void;
  /** The page's group: the one that goes. */
  group: number;
  /** Its name while the party is split ("Group 2"); null: the party is together. */
  groupLabel?: string | null;
  /** How the group explores here: which of a way's times Travel shows. */
  mode: WayMode;
  units: TimeUnits;
  callerNow: Pick<CallerNow, 'people' | 'caller'>;
  /**
   * A way with no time was tapped: the caller moves the party there, and no time passes. Once it knows the move can be
   * made, and before it makes it, it calls `openLock`: false when the way's lock was refused (said here; nobody moves).
   */
  onNoTime: (to: MoveRequest['to'], openLock: () => Promise<boolean>) => void;
  /** The move can't be sent: the words for the caller's pop-up. */
  onBlocked: (words: string) => void;
  /** The move was sent through the strip (the sheet is closed by the caller). */
  onMoved?: () => void;
  /** With no ways on, Somewhere else (#2177): the caller closes the sheet and opens the place picker. */
  onElsewhere: () => void;
}) {
  const show = useToast();
  const mover = useSceneMover();
  // The expedition's method, for a crossing into an Area played another way (EB7): the step says so, the move sends it.
  const partyMethod = useSceneMoveMethod();
  const logChanged = useLogChanged();
  const [read, setRead] = useState<MoveOnRead | null | 'unread'>(null);
  const split = read !== null && read !== 'unread' && read.groups > 1;
  const check = useSceneMoveCheckOf(group, split ? read : null);
  const [suggestions, setSuggestions] = useState<SceneSuggestion[] | null>([]);
  // A way opened here, or its Undo, reads the list again (EB8).
  const [opened, setOpened] = useState(0);
  const opening = useRef(false);
  useEffect(() => {
    let current = true;
    // From the GM's Scene's slice where it holds Move on's rows (FB-3, #1369): the ways' reads start at once, checked.
    void (readWays ?? (() => loadMoveOnChecked(db, campaignId, expeditionId, gmSceneMoveOnRows(db, user.id, campaignId), undefined, group)))().then((found) => current && setRead(found ?? 'unread'));
    void loadSceneSuggestions(db, campaignId).then((found) => current && setSuggestions(found));
    return () => {
      current = false;
    };
  }, [db, user.id, campaignId, expeditionId, version, opened, readWays, group]);
  useEffect(() => {
    if (read !== 'unread') return;
    show({ text: MOVE_ON_UNREAD, error: true });
    onClose();
  }, [read, show, onClose]);
  // Once per opening of the sheet: a later re-read that finds the same failure does not say it again.
  const saidUnread = useRef(false);
  useEffect(() => {
    if (suggestions !== null || saidUnread.current) return;
    saidUnread.current = true;
    show({ text: ASKED_UNREAD, error: true });
  }, [suggestions, show]);
  if (read === null || read === 'unread') return null;
  const method = split ? null : partyMethod;

  /**
   * End expedition, Move on's last row at a Location the pack marks a way out (B10; p2p-22): the party leaves through the
   * strip, as the menu's End expedition ends it (its own command, its toast with Undo).
   */
  async function leave() {
    const strip = mover();
    // A refusal the app knows at once (92-T): the caller's pop-up, not a toast (page 92 part 2).
    if (!strip) return onBlocked(MOVE_ON_NO_STRIP);
    if (await strip.leave()) onMoved?.();
  }

  async function go(destinationId: string, key: string) {
    if (read === null || read === 'unread') return;
    const request = moveRequestOf(read, destinationId, key, method, check);
    if (!request) return;
    if (takesNoTime(request)) return onNoTime(request.to, () => openTheLock(request.opens));
    const strip = mover();
    if (!strip) return onBlocked(MOVE_ON_NO_STRIP);
    // The sheet closes as the move is sent: the page shows the new place at the tap (#2302). A refusal takes it back.
    await strip.move({ ...request, ...forGroup(read, group) }, onMoved);
  }

  /** Leaves the lock open first (`leaveLockOpen`). Refused, it says why and nobody moves. */
  async function openTheLock(opens: MoveRequest['opens']): Promise<boolean> {
    if (read === null || read === 'unread' || opening.current) return false;
    opening.current = true;
    const refused = await leaveLockOpen(db, user, campaignId, read.here.packId, opens);
    opening.current = false;
    if (refused) show({ text: refused, error: true });
    return !refused;
  }

  /**
   * Open the way (EB8, elb-7 A; 69-12 C): at once; the list reads again either way, and the way's row shows it open,
   * so no toast (page 92 part 2, 92-7: a result the screen shows); its Undo is the log's (`way.open`). A refusal keeps
   * the error toast: the sheet's row gives no button (nfg-7h).
   */
  async function openTheWay(route: string, to: string) {
    if (read === null || read === 'unread' || opening.current) return;
    opening.current = true;
    const result = await runCommand(registry, db, user, openWay, { campaignId, packId: read.here.packId, route, label: to });
    opening.current = false;
    setOpened((n) => n + 1);
    logChanged();
    if (!result.ok) show({ text: result.message, error: true });
  }

  /** The newest way asked of the GM for this group that is still on from here (SB16): one row glows at a time. */
  function askedRow(from: MoveOnRead): AskedRow | null {
    for (const { group: of, to, way, actorId } of suggestions ?? []) {
      const asked = to === 'gm' && of === group && way ? askedWayOf(from, { way: `${way.routeId}|${way.by}`, by: way.by }) : null;
      if (!asked) continue;
      // The caller passes a player's on; with no caller, the circle is the player's own.
      const who = callerNow.people.find((p) => p.id === (callerNow.caller ?? actorId));
      const name = who?.name ?? 'the caller';
      return { id: asked.destinationId, key: asked.key, by: name, circle: <Portrait db={db} campaignId={campaignId} assetId={who?.portraitAssetId ?? null} name={name} initials={who?.initials} size="small" /> };
    }
    return null;
  }

  return (
    <TravelSheet
      groupLabel={groupLabel}
      rows={travelRowsOf(read, mode, units)}
      asked={askedRow(read)}
      moveOf={(id, key) => wayMoveOf(read, id, key, check, method)}
      onMove={(id, key) => void go(id, key)}
      onAnswer={(id, key, yes) => (yes ? void go(id, key) : onClose())}
      onElsewhere={onElsewhere}
      onEnd={read.wayOut ? () => void leave() : undefined}
      onOpenWay={(route, to) => void openTheWay(route, to)}
      onClose={onClose}
    />
  );
}
