// The players' copies this device sends, kept past the screen that sent them (#1910): the big map and the GM's place page
// take turns, and each reads what the other last sent. The sending itself: usePlayersCopies.ts.
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { copyShrank, doorsTakenBack } from '../modules/expedition/playersMap.ts';

/** A group's copy of a grid, as this device keeps it: "<grid>:<group>". */
export const copyFor = (gridId: string, group: number) => `${gridId}:${group}`;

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
export async function takeTurn(campaignId: string, byMap: boolean): Promise<() => void> {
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

/** The grids of the dungeon whose place page or big map is open on this device: its pictures are made from there (#1961). */
let onScreen: ReadonlySet<string> = new Set();
const screenHears = new Set<() => void>();
const setOnScreen = (grids: ReadonlySet<string>) => {
  onScreen = grids;
  for (const hear of screenHears) hear();
};
/** Says that these grids' dungeon is open on this device; gives back how to say that it has closed. */
export function openOnScreen(gridIds: readonly string[]): () => void {
  setOnScreen(new Set([...onScreen, ...gridIds]));
  return () => setOnScreen(new Set([...onScreen].filter((id) => !gridIds.includes(id))));
}
export const gridsOnScreen = () => onScreen;
export function onScreenChange(then: () => void): () => void {
  screenHears.add(then);
  return () => void screenHears.delete(then);
}

/** What this device last tried to show a group, kept past the screen that sent it (#1910). */
export interface LastSend {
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
  onScreen = new Set();
  lastSends.clear();
}

/**
 * Whether a copy this device sent must be made again, now that `cleared` and `unfound` are read: it failed, or it shows
 * a square or a door it may not. The database refuses a picture painted before a take-back (#1925); what was sent is
 * compared with a read made after it all the same, for a change it does not count. Pure.
 */
export const sendIsWrong = (last: Pick<LastSend, 'cleared' | 'unfound' | 'owed'>, cleared: readonly Square[], unfound: ReadonlySet<number>): boolean =>
  last.owed || copyShrank(last.cleared, cleared) || doorsTakenBack(last.unfound, unfound);
