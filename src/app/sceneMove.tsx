// Move on through the time strip (piece 5b-0, ruled by the lead 2026-11-14; pt-f2): the Move on sheet sits beside the
// time strip (SceneTime), not inside it, but a move must run the strip's own advance, so that the checks and
// reminders that fall due during the move, the open rest flows and the lights reach the card exactly as Advance time
// does, and then put the move's encounter check on the card (dec-4 piece d). The strip listens; Move on sends. As
// sceneCard.tsx: without a listener (a players' screen, a test with the sheet alone) nothing is sent and the caller
// says so.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ChangeTarget } from '../core/undo.ts';
import type { Check } from '../modules/expedition/modes.ts';
import { timeWords, type MoveCheck } from '../modules/expedition/moveOn.ts';
import type { MethodChange, MethodNow } from '../modules/expedition/moveOnRows.ts';
import type { MoveOnRead } from '../modules/expedition/moveOnWays.ts';
import type { WayTaken } from '../modules/expedition/placeMove.ts';
import type { ChainEntry } from '../modules/expedition/placeRules.ts';
import type { ReadTable, TableRow } from '../modules/expedition/tables.ts';
import type { PackPlaceEntry } from '../modules/expedition/placeFromPack.ts';
import type { RestLength } from '../modules/expedition/sceneSuggestions.ts';
import type { ResolvedLoad } from '../modules/expedition/encounterPlay.ts';
import type { TableTap } from './EncounterTables.tsx';

/** The place a group stands at, for its own encounter check: its chain and the GM's switches on places' rules. */
export type Standing = Pick<MoveOnRead, 'hereChain' | 'switches'>;

/** One move, as Move on asks the strip to make it. */
export interface MoveRequest {
  /** The group that goes (#2692); absent: the party's own. */
  group?: number;
  /** While the party is split, where the group stands (`MoveOnRead`'s own): its check is its place's, and the words name it. */
  from?: Standing | null;
  /**
   * Where the link leads: the campaign's place, or null when the campaign hasn't made it yet (the strip makes it from
   * the pack first, place.fromPack, as the place picker does: its own line, ruled 2026-11-11 on #637's ⚑ 1).
   */
  to: {
    placeId: string | null;
    packId: string;
    entryId: string;
    name: string;
    /** The pack's entry to make it from, as Move on read it (`farEntryOf`, FB-3); absent: the strip reads it. */
    entry?: PackPlaceEntry | null;
  };
  /** The way's own time as the pack gives it; the strip turns it into this campaign's turns (moveTime). */
  time: { value: number; unit: string };
  /** An obstacle's extra turns (0 without one). */
  extraTurns: number;
  /** The way taken; null for a link with one amount and no named way. */
  way: WayTaken | null;
  /**
   * The check of the place a crossing passes (an obstacle's `through`), when that place has its own: the move's
   * encounter check uses it instead of the one in force here (frame 13, "with the breakwater’s chance").
   */
  throughCheck?: Check | null;
  /** The place the move goes into has its "none" in force (G-27, dg-4): the move asks for no check of its own. */
  intoNone?: boolean;
  /** The hex the move takes the party into (`hexEnteredOf`, #2805): its checks use that hex's table. Null or absent: no other hex. */
  hex?: ChainEntry | null;
  /** A crossing into an Area played another way (EB7): the method the move changes to, in the same request. */
  method?: MethodChange | null;
  /**
   * A shut lock the GM let them through (EB8, elb-6 A): the route's id and the lock's name, recorded open in the same
   * request (one Undo locks it again), and the toast's sentence ("The strongroom door is open.").
   */
  opens?: { route: string; label: string | null; words: string } | null;
  /**
   * What the move puts on the card, in the row's words (`thenWords`: "Lurkers, 1 in 6."): the toast's "Then …" (SL2b,
   * #1055; 81-4 T). Null or absent: the move puts no check.
   */
  then?: string | null;
  /**
   * The caller's ask the GM moves by (sl-1, SC1; #911): sent as `place.moveOn`'s `ask`, so that ask is answered Yes in
   * the move's own request and every other waiting ask No. Absent: a move of the GM's own.
   */
  ask?: string | null;
  /** Run once the party has moved (#2387: the marker set down in the room); the toast's Undo takes it back first. */
  after?: () => Promise<{ name: string; target: ChangeTarget | null } | null>;
}

/**
 * The move's toast's second line (SL2b, #1055; 81-4 T, la-6), under "Moved to <place>": "<way>, <time>. Then <what
 * follows>." (a full stop for the frame's middle dot, words rule 11, as the caller's toast, 81-3 A), each part only
 * when it applies. A way with no name has no word; an obstacle's extra turns count in the
 * time ("4 turns", where the way's own unit is the turn; else the way's time and the extra turns).
 */
export function moveToastLine(request: Pick<MoveRequest, 'way' | 'time' | 'extraTurns' | 'then'>): string {
  const { value, unit } = request.time;
  const extra = request.extraTurns;
  const time = extra === 0 ? timeWords(value, unit) : /^turns?$/i.test(unit.trim()) ? timeWords(value + extra, 'turn') : `${timeWords(value, unit)} and ${timeWords(extra, 'turn')}`;
  const way = request.way?.name ? `${request.way.name}, ${time}` : time;
  return request.then ? `${way}. Then ${request.then.replace(/\.$/, '')}.` : `${way}.`;
}

/** Said where Next turn can't run from outside the band: no session runs, or no expedition is under way. */
export const NEXT_TURN_HELD = 'Next turn runs during a session on an expedition. Start or resume the session first.';

/** Said where an encounter check can't run from the page's tile, for the same two reasons. */
export const CHECK_HELD = 'An encounter check runs during a session on an expedition. Start or resume the session first.';

/** What the strip offers Move on. */
export interface SceneMover {
  /**
   * Runs the move through the strip's advance; false when it was refused (the strip says why). `shown` is called as the
   * move is sent: the page shows the new place then (#2302), so a sheet need not stay for the answer.
   */
  move: (request: MoveRequest, shown?: () => void) => Promise<boolean>;
  /** The check a move asks of a group of a split party, from where it stands (#2692); `useSceneMoveCheck` is the first group's. */
  checkOf: (group: number, from: Standing) => MoveCheck | null;
  /**
   * The party leaves (B10, p2p-22: Move on's "End expedition" at a Location the pack marks a way out): the expedition
   * ends as the menu's End expedition ends it, its own command, its toast with Undo. False when it didn't end.
   */
  leave: () => Promise<boolean>;
  /**
   * The band's own Next turn (the mode's main advance, with its procedure): the Move on tile's step (#1669) and the big
   * dungeon map run it. False when it didn't run (the strip says why, from the tapped button).
   */
  next: (button?: Element | null) => boolean;
  /** The setting's tables, a row's one-line description and the read of the resolved rows (#2368), for the Encounter tile's sheet (#1678). */
  encounterTables: () => { tables: ReadonlyMap<string, ReadTable>; describe: (row: TableRow) => string | null; loadResolved: ResolvedLoad };
  /** The Encounter tile's tap where no table is in play (#1678): opens the check that is due where it waits. False with none due, or with a table for the tile's sheet. */
  openCheckWithNoTable: (group: number) => boolean;
  /**
   * The Encounter tile's table (#1678): the GM tapped the row rolled for the group, from the table `from` the sheet began
   * with. It answers the check that is due, else a check now; with no wandering check at all the row is kept as rolled by hand. False when it was refused (the strip says
   * why, from the tapped row).
   */
  rollEncounter: (group: number, tap: TableTap, from: string, row?: Element | null) => boolean;
  /** The Move on tile while no session runs (97-G40): Start or Resume session, one tap. */
  beginSession: () => void;
  /** Start expedition from a town's page (#2254): the sheet that the ⋯ menu's row opens, by its rule (`GmSceneNow.depart`). */
  depart: () => void;
  /** The Weather tile (#1669): the weather's sheet. */
  weather: () => void;
  /** The GM takes a player's suggestion of a rest (SB26, #1805): a sleep starts the group's night, the shorter one opens the Rest sheet. */
  rest: (group: number, length: RestLength) => void;
}

// Two contexts, as sceneCard.tsx keeps one: the mover's ref (read at the moment of use) and the check (state, so the
// sheet's words follow the strip as it loads and changes).
const MoverContext = createContext<RefObject<SceneMover | null> | null>(null);
const CheckContext = createContext<{ check: MoveCheck | null; setCheck: (check: MoveCheck | null) => void; method: MethodNow | null; setMethod: (method: MethodNow | null) => void } | null>(null);

const sameCheck = (a: MoveCheck | null, b: MoveCheck | null) => JSON.stringify(a) === JSON.stringify(b);
// The strip builds its method afresh each render: what a crossing reads of it (the ids, names, marks and paces) decides
// whether it changed, so a new object with the same words never starts another render.
const methodKey = (m: MethodNow | null) =>
  m === null ? '' : JSON.stringify([m.current, m.rulesUnread ?? false, m.methods.map((x) => [x.id, x.name]), m.modes.map((x) => [x.id, x.forArea ?? null, x.pace])]);
const sameMethod = (a: MethodNow | null, b: MethodNow | null) => a === b || methodKey(a) === methodKey(b);

export function SceneMoveProvider({ children }: { children: ReactNode }) {
  const moverRef = useRef<SceneMover | null>(null);
  const [check, setCheckNow] = useState<MoveCheck | null>(null);
  const [method, setMethodNow] = useState<MethodNow | null>(null);
  const setCheck = useCallback((next: MoveCheck | null) => setCheckNow((was) => (sameCheck(was, next) ? was : next)), []);
  const setMethod = useCallback((next: MethodNow | null) => setMethodNow((was) => (sameMethod(was, next) ? was : next)), []);
  const shared = useMemo(() => ({ check, setCheck, method, setMethod }), [check, setCheck, method, setMethod]);
  return (
    <MoverContext.Provider value={moverRef}>
      <CheckContext.Provider value={shared}>{children}</CheckContext.Provider>
    </MoverContext.Provider>
  );
}

/**
 * The time strip offers its mover, the check a move asks for now and the expedition's method (EB7: for a crossing's
 * step; null mover: it offers none, e.g. on a player's device or the compact strip). Each render's newest functions are
 * offered; the check and the method are shared only when they change.
 */
export function useSceneMoverListener(mover: SceneMover | null, check: MoveCheck | null, method: MethodNow | null = null): void {
  const moverRef = useContext(MoverContext);
  const setCheck = useContext(CheckContext)?.setCheck;
  const setMethod = useContext(CheckContext)?.setMethod;
  useEffect(() => {
    if (!moverRef || !mover) return;
    moverRef.current = mover;
    return () => {
      if (moverRef.current === mover) moverRef.current = null;
    };
  }, [moverRef, mover]);
  useEffect(() => {
    if (setCheck && mover) setCheck(check);
  }, [setCheck, mover, check]);
  useEffect(() => {
    if (setMethod && mover) setMethod(method);
  }, [setMethod, mover, method]);
}

/** The strip's mover now, or null when no strip is listening. Read at the moment of use, never kept. */
export function useSceneMover(): () => SceneMover | null {
  const moverRef = useContext(MoverContext);
  return useCallback(() => moverRef?.current ?? null, [moverRef]);
}

/** The check each move asks for after it, as the strip last said (null: none, or no strip). */
export function useSceneMoveCheck(): MoveCheck | null {
  return useContext(CheckContext)?.check ?? null;
}

/**
 * The check a move of this group asks for (#2692): `useSceneMoveCheck`'s, or while the party is split (`from`: where the
 * group stands) its own place's, asked of the strip again when the strip's own changes.
 */
export function useSceneMoveCheckOf(group: number, from: Standing | null): MoveCheck | null {
  const mover = useSceneMover();
  const check = useSceneMoveCheck();
  const [own, setOwn] = useState<MoveCheck | null>(null);
  useEffect(() => {
    let current = true;
    // After this commit's effects: the strip offers its newest functions in one of them.
    if (from) void Promise.resolve().then(() => current && setOwn(mover()?.checkOf(group, from) ?? null));
    return () => {
      current = false;
    };
  }, [mover, group, from, check]);
  return from ? own : check;
}

/** The expedition's method and the methods offered, as the strip last said (EB7); null: no strip, or none yet. */
export function useSceneMoveMethod(): MethodNow | null {
  return useContext(CheckContext)?.method ?? null;
}
