// The rows of the GM's Travel (#1681; docs/specs/scene-build.md, SB10; page 97, frame 97-G26), from Move on's read
// (`loadMoveOn`, moveOnWays.ts): each way on from here with its time for the group's way of exploring, and what is in the
// way. No reading here and no screen: `TravelSheet` (src/ui/TravelSheet.tsx) draws them, src/app/MoveOn.tsx wires them.
import { travelFor, type Route, type RouteWay, type WayMode } from '../library/routes.ts';
import { toSeconds, type TimeUnits } from './clock.ts';
import { inSentence, obstacleNameOf, wayTimeWords } from './moveOn.ts';
import { lockNameOf, throughNameOf } from './moveOnRows.ts';
import { UNTIMED_WAY, wayKeyOf, type MoveOnRead, type WayFromHere } from './moveOnWays.ts';
import { inPlaceOrder, keyedName } from './placeTree.ts';
import { WAY_WORDS } from './wayStates.ts';

/** One way on, as Travel lists it. */
export interface TravelRow {
  /** The far end's pack id, and the way's key (`wayKeyOf`): what a tap sends. */
  id: string;
  key: string;
  /** "2. The Fish Market" (`keyedName`). */
  place: string;
  /** "10 minutes, through the harbour gate, locked"; a way not open yet: the pack's words for it. */
  words: string;
  /** A shut lock is in the way: the row shows a door. */
  locked: boolean;
  /** The way waits for the GM to open it (`onlyAfter`): its route. The row is no tap; Open the way stands on it. */
  opens: string | null;
}

export const NO_TIME_GIVEN = 'no time given';

const some = (count: number, unit: string) => (count > 0 ? [`${count} ${unit}${count === 1 ? '' : 's'}`] : []);

/** A length of time in the campaign's days, hours and minutes: "10 minutes", "1 hour 30 minutes", "2 days". */
export function lengthWords(seconds: number, units: TimeUnits): string {
  const { day = 86400, hour = 3600, minute = 60 } = units;
  const inDay = seconds % day;
  const inHour = inDay % hour;
  const said = [...some(Math.floor(seconds / day), 'day'), ...some(Math.floor(inDay / hour), 'hour'), ...some(Math.floor(inHour / minute), 'minute'), ...some(inHour % minute, 'second')];
  return said.join(' ') || NO_TIME_GIVEN;
}

/**
 * The ways of moving a route gives in this way of exploring (`travelFor`): the one timed for it; else each way with no
 * mode, so Rowing and Swimming both stand; with neither, the route itself, with no time.
 */
export function waysInMode(route: Pick<Route, 'ways'>, mode: WayMode): RouteWay[] {
  const first = travelFor(route, mode);
  if (!first) return [UNTIMED_WAY];
  return first.mode ? [first] : route.ways.filter((way) => way.mode === undefined);
}

/** A way's whole time, an obstacle's extra turns in it; a time the campaign's units can't read stays as the pack says it. */
function timeOf(way: RouteWay, extraTurns: number, units: TimeUnits): string {
  const own = way.value === 0 ? 0 : toSeconds({ value: way.value, unit: way.unit }, units);
  return own === null ? wayTimeWords(way) : lengthWords(own + extraTurns * (units.turn ?? 0), units);
}

/** What stands in the way: a shut lock ("through the harbour gate, locked"), else an obstacle ("past the weir’s gap"). */
function inTheWay(read: MoveOnRead, link: WayFromHere): string | null {
  if (link.locked) {
    const lock = lockNameOf(read, link.barrier);
    return lock ? `through ${inSentence(lock)}, locked` : 'locked';
  }
  return link.barrier ? `past ${inSentence(obstacleNameOf(link.barrier, throughNameOf(read, link.barrier.through)) ?? 'an obstacle')}` : null;
}

/**
 * "to the Salt Moor": the Area a way leads to, where it leaves the one the party stands in (#2362); with no name for it,
 * "out of the harbour". A far end that is itself an Area has said its name already, and so has the party's own place.
 */
function toArea(read: MoveOnRead, farEnd: string): string | null {
  const from = read.hereArea;
  const area = read.farEnds.get(farEnd)?.area;
  if (!from || farEnd === from || area?.entryId === from || area?.entryId === read.here.entryId) return null;
  const type = read.farChains.get(farEnd)?.[0]?.data.type;
  if (type === 'area' || type === 'region') return null;
  if (area) return `to ${inSentence(area.name)}`;
  // The chain is the party's place, then the places it sits in.
  const name = read.hereChain[1]?.name.trim();
  return name ? `out of ${inSentence(name)}` : null;
}

/** A way in a line: "rowing" of "Rowing". */
const inLine = (word: string) => word.charAt(0).toLocaleLowerCase() + word.slice(1);

/**
 * The GM's ways on, one row a way, in the order of the Scene's lists of places (`inPlaceOrder`); the ways to one place in
 * the pack's order. A way the players are not sent says so: hidden, and not opened by the GM since (#805 A).
 */
export function travelRowsOf(read: MoveOnRead, mode: WayMode, units: TimeUnits): TravelRow[] {
  const rows = read.ways.flatMap((link) => {
    const far = read.farEnds.get(link.farEnd);
    const name = far?.name ?? link.farEnd;
    const { route } = link;
    const at = { id: link.farEnd, place: keyedName(far?.number, name) };
    const listed = (row: TravelRow) => ({ key: far?.number ?? null, name, row });
    if (link.closed) return [listed({ ...at, key: `${route.id}|`, words: inLine(WAY_WORDS.notOpen(route.onlyAfter?.note ?? '')).replace(/\.$/, ''), locked: true, opens: route.id })];
    const around = [inTheWay(read, link), toArea(read, link.farEnd), route.hidden && !route.onlyAfter ? 'hidden from players' : null];
    return waysInMode(route, mode).map((way) =>
      listed({
        ...at,
        key: wayKeyOf(route.id, way),
        words: [way.name ? inLine(way.name) : null, timeOf(way, link.barrier?.extraTurns ?? 0, units), ...around].filter(Boolean).join(', '),
        locked: link.locked === true,
        opens: null,
      }),
    );
  });
  return inPlaceOrder(rows).map(({ row }) => row);
}
