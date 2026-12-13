// The players' Move on (sl-1, sl-3; docs/specs/scene-loop.md SC2, #914; page 81, 81-1 head, 81-2, 81-3 A, 81-3 B,
// 81-P1 head, 81-P2, approved 2026-12-09). It replaces the players' "Where to?" list on the Scene (plan
// dec-9-the-players-scene, row P2, whose read it keeps).
//
// Reads the players' ways (`campaign_ways_on` through `loadWaysOn`), which sends nothing a player may not have: no
// hidden way, no unshown far end's name, no obstacle, no pack id, and no way at all before something of the place the
// group is at has been shown to it (mc-28b). Move on beside the place's name opens the sheet of ways, the GM's sheet
// less its two GM rows. A tap moves nothing: the caller's tap asks the GM (request.send, kind `moveOn`), with Undo;
// another player's tap says who the caller is; with no caller, that the GM chooses one (sb-1); in the GM's view as a
// player it sends nothing.
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';
import { playersDestinationsOf, WHERE_TO_WORDS, type PlayersDestination, type PlayersWay } from '../modules/expedition/playersWays.ts';
import { loadWaysOn, type WayOn } from '../modules/library/waysOn.ts';
import { moveOnPromptOf } from '../modules/requests/moveOnAsk.ts';
import { sendRequest, withdrawRequest } from '../modules/requests/requests.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { StepIcon } from '../ui/icons.tsx';
import { AreaRows, DestinationRow, WayLine } from '../ui/MoveOnParts.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { RefreshFailedRow } from '../ui/WhereToParts.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { usePlayersScene } from './useCampaignStore.ts';

/** The players' ways as last read well, and how the newest read went. */
export interface WaysRead {
  /** The last list read well; null until one has been. */
  ways: readonly WayOn[] | null;
  /** The newest read failed (the list above, if any, is an older one). */
  failed: boolean;
  /** Read again (PL9's Try again). */
  retry: () => void;
}

/** Ways read for a screen emptied by a refusal: none. */
const NO_WAYS: readonly WayOn[] = Object.freeze([]);

/**
 * The reader's ways on, so the list follows the GM. A failed read keeps the last good list (PL9: nothing is emptied and
 * nothing is guessed). Reads nothing when `enabled` is false (the GM, who has Move on). With `storeUser` (a player's
 * own Scene, perf P2) they come from the campaign store, read again on the campaign's tick; a refused read empties
 * them. Without it (the GM's view as a player, ⚑ 17) they are read here, again whenever the log moves.
 */
export function usePlayersWaysOn(db: Db, campaignId: string, enabled: boolean, storeUser: string | null = null): WaysRead {
  const scene = usePlayersScene(db, enabled ? storeUser : null, campaignId);
  const own = useWaysRead(db, campaignId, enabled && storeUser === null);
  if (storeUser === null) return own;
  return { ways: scene.status === 'refused' ? NO_WAYS : (scene.value?.ways ?? null), failed: scene.failed, retry: scene.retry };
}

/** The ways on read on their own, when the Scene opens and again whenever the log moves (a piece shown, a move made). */
function useWaysRead(db: Db, campaignId: string, enabled: boolean): WaysRead {
  const logVersion = useLogVersion();
  const [version, setVersion] = useState(0);
  const [read, setRead] = useState<{ ways: readonly WayOn[] | null; failed: boolean }>({ ways: null, failed: false });
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void loadWaysOn(db, campaignId).then((ways) => {
      if (!current) return;
      setRead((was) => (ways ? { ways, failed: false } : { ways: was.ways, failed: true }));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, enabled, logVersion, version]);
  return { ...read, retry: () => setVersion((v) => v + 1) };
}

/** The words of the players' Move on (06's words and voice guide), in one place. */
export const PLAYERS_MOVE_ON_WORDS = {
  /** The sheet with no way the player may read (SC2: before anything is shown too). */
  none: 'No way on from here that you know of.',
  /** The caller's toast (81-3 A). */
  asked: (place: string) => `Asked the GM: ${place}`,
  /** Its second line: the way and its time, then who moves (81-3 A; a full stop for the frame's middle dot, words rule 11). */
  askedLine: (way: PlayersWay) => `${way.word}, ${way.time}. The GM moves the party.`,
  /** Another player's tap (81-3 B): the caller's name over who taps for the party. */
  callerMoves: (name: string) => `${name} moves the party`,
  callerTaps: (name: string) => `${firstName(name)} is the caller. ${possessiveOf(firstName(name))} tap tells the GM where the party wants to go.`,
  /** No caller (sb-1): nothing is sent. */
  noCaller: 'The GM chooses a caller',
  noCallerWords: "The caller's tap tells the GM where the party wants to go. Ask your GM to choose one.",
  /** The GM's view as a player (⚑ 17 of the GM's view): nothing is sent. */
  viewTitle: 'Only the caller asks',
  viewWords: "The caller's own tap tells you where the party wants to go. In a player's view a tap sends nothing.",
} as const;

/** "Wenna" from "Wenna Rook": the first word of a name. */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** "Wenna's", "Jess'" for a name ending in s. */
function possessiveOf(name: string): string {
  return /s$/i.test(name) ? `${name}’` : `${name}’s`;
}

/** The caller as Move on needs them: their character, whose player alone asks (sl-1). */
export interface MoveOnCaller {
  id: string;
  name: string;
  ownerUserId: string | null;
}

type Told = { kind: 'caller'; name: string } | { kind: 'none' } | { kind: 'view' } | null;

/**
 * Move on for players (SC2; 81-1 head, 81-2): the accent with the footprints, beside the place's name on its tile
 * (full width under the name on a phone). A tap opens "From <here>, where to?" over "Move on": a row a destination,
 * its place as players read it ("4. Unexplored", its way under it; its name once explored), its ways as way buttons
 * with their times, headed by Area where the ways lead into more than one; no "Somewhere else…" and no "End
 * expedition" (the GM's rows). While the first read is out, still bars; a failed read says so with Try again, keeping
 * the last list. A tap on a way moves nothing: the caller's sends the ask, with "Asked the GM: <place>" and Undo,
 * which withdraws it (81-3 A); another player's opens "<Caller> moves the party" (81-3 B); with no caller, "The GM
 * chooses a caller" (sb-1); in the GM's view as a player (`viewing`), a pop-up and nothing sent.
 */
export function PlayersMoveOn({
  db,
  user,
  campaignId,
  read,
  group,
  here,
  caller,
  viewing = false,
  lineAbove = false,
  accent = true,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  read: WaysRead;
  group: number;
  /** Where the party is, as the place's tile names it; null before anything of it is shown. */
  here: string | null;
  caller: MoveOnCaller | null;
  /** The GM's view as a player: a tap sends nothing. */
  viewing?: boolean;
  /** The screen's Error line shows over the Scene: the failed read's row is left out (P8 #731 ⚑2). */
  lineAbove?: boolean;
  /**
   * The screen's one accent: false while something else holds it (a prompt in the slot) and on a split player's
   * second card, where Move on is plain (review of PR 1056, finding 2).
   */
  accent?: boolean;
}) {
  const show = useToast();
  const [open, setOpen] = useState(false);
  const [told, setTold] = useState<Told>(null);
  const destinations = read.ways ? playersDestinationsOf(read.ways, group) : [];

  async function ask(destination: PlayersDestination, way: PlayersWay, from: MoveOnCaller) {
    const place = keyedName(destination.number, destination.name);
    const prompt = moveOnPromptOf({ to: destination.id, place, way: way.key, word: way.word, time: way.time, by: way.by });
    const sent = await runCommand(registry, db, user, sendRequest, {
      character: { id: from.id, campaignId, ownerUserId: from.ownerUserId },
      kind: 'moveOn',
      text: place,
      prompt,
      callerId: from.id,
    });
    if (!sent.ok) return show({ text: sent.message, error: true });
    show({
      text: PLAYERS_MOVE_ON_WORDS.asked(place),
      detail: PLAYERS_MOVE_ON_WORDS.askedLine(way),
      onUndo: () =>
        void runCommand(registry, db, user, withdrawRequest, { request: sent.value }).then((gone) => {
          if (!gone.ok) show({ text: gone.message, error: true });
        }),
    });
  }

  function tap(destination: PlayersDestination, key: string) {
    const way = destination.ways.find((w) => w.key === key);
    if (!way) return;
    setOpen(false);
    if (viewing) return setTold({ kind: 'view' });
    if (!caller) return setTold({ kind: 'none' });
    if (caller.ownerUserId !== user.id) return setTold({ kind: 'caller', name: caller.name });
    void ask(destination, way, caller);
  }

  const failed = read.failed && !lineAbove;
  return (
    <>
      <button type="button" className={`${accent ? 'button-primary' : 'button-secondary'} players-move-on`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <StepIcon name="travel" size={20} />
        Move on
      </button>
      {open && (
        <Dialog label={here ? `From ${here}, where to?` : 'Where to?'} over="Move on" onClose={() => setOpen(false)} wide>
          {read.ways === null ? (
            failed ? (
              <RefreshFailedRow words={WHERE_TO_WORDS.failed} onRetry={read.retry} />
            ) : (
              <SkeletonRows rows={2} label="Loading the ways" />
            )
          ) : (
            <>
              {failed && <RefreshFailedRow words={WHERE_TO_WORDS.stale(null)} onRetry={read.retry} />}
              {destinations.length === 0 && <p className="move-sheet__none">{PLAYERS_MOVE_ON_WORDS.none}</p>}
              <div className="move-sheet__rows">
                <AreaRows rows={destinations} level={3}>
                  {(d) => <DestinationRow key={d.id} number={d.number} name={d.name} sub={d.wayLine ? <WayLine>{d.wayLine}</WayLine> : undefined} ways={d.ways} onWay={(key) => tap(d, key)} />}
                </AreaRows>
              </div>
            </>
          )}
        </Dialog>
      )}
      {told?.kind === 'caller' && (
        <Dialog label={PLAYERS_MOVE_ON_WORDS.callerMoves(told.name)} over="Move on" onClose={() => setTold(null)}>
          <p>{PLAYERS_MOVE_ON_WORDS.callerTaps(told.name)}</p>
        </Dialog>
      )}
      {told?.kind === 'none' && (
        <Dialog label={PLAYERS_MOVE_ON_WORDS.noCaller} over="Move on" onClose={() => setTold(null)}>
          <p>{PLAYERS_MOVE_ON_WORDS.noCallerWords}</p>
        </Dialog>
      )}
      {told?.kind === 'view' && (
        <Dialog label={PLAYERS_MOVE_ON_WORDS.viewTitle} over="Move on" onClose={() => setTold(null)}>
          <p>{PLAYERS_MOVE_ON_WORDS.viewWords}</p>
        </Dialog>
      )}
    </>
  );
}
