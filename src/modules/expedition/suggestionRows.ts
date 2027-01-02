// What a player may suggest, as rows, and a suggestion's words (scene-build SB16; #1690; page 97, 97-P14 to 97-P17,
// 97-G39, approved 2026-12-21; phone frames 97-Q5, 97-Q8 by Claude). Pure: the reads are waysOn.ts's and
// sceneSuggestions.ts's, src/app/SuggestSheets.tsx draws the rows, src/app/PlayersSuggestions.tsx and
// src/app/GmSuggestions.tsx the words. Everything here is made of the players' own read of the ways, so it says no more
// of a place than a player knows: a place not yet explored is its map's number.
import type { SetIconName } from '../../ui/iconSet.ts';
import type { RouteWay, WayMode } from '../library/routes.ts';
import type { WayOn } from '../library/waysOn.ts';
import { toSeconds, type TimeUnits } from './clock.ts';
import { nextDawnOrDusk, type DawnAndDusk } from './dawns.ts';
import { inSentence, wayTimeWords } from './moveOn.ts';
import { UNTIMED_WAY } from './moveOnWays.ts';
import { inPlaceOrder, nameWithoutKey } from './placeTree.ts';
import type { SceneSuggestion, SuggestedWay, WaitFor } from './sceneSuggestions.ts';
import { lengthWords, NO_TIME_GIVEN, waysInMode } from './travelRows.ts';

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`;

/** One length to wait (97-P15). */
export interface WaitRow {
  wait: WaitFor;
  icon: SetIconName;
  name: string;
  /** "6 turns", "about 12 turns"; empty where nothing says how long it is. */
  words: string;
}

/**
 * What a player may suggest to wait for: a turn; with hours in the campaign's clock, an hour, until dusk and until dawn
 * too, each with its turns. Dusk and dawn are the campaign's own (`hours`, dawnAndDusk.ts; twn-53, #2431), never the
 * setting's sunset and sunrise, which are about light; with `hours` null, while the setting is not read, they have no number.
 */
export function waitRows(units: TimeUnits, now: number, hours: DawnAndDusk | null): WaitRow[] {
  const { day, hour, turn } = units;
  const rows: WaitRow[] = [{ wait: 'turn', icon: 'hourglass', name: 'A turn', words: '' }];
  if (!hour) return rows;
  rows.push({ wait: 'hour', icon: 'hourglass', name: 'An hour', words: turn && hour % turn === 0 ? plural(hour / turn, 'turn') : '' });
  if (!day) return rows;
  // At the very second it is the next day's: nobody waits for what is now.
  const until = (what: 'dusk' | 'dawn') => (hours && turn ? `about ${plural(Math.max(1, Math.round((nextDawnOrDusk(now, what, hours, units) - now) / turn)), 'turn')}` : '');
  rows.push({ wait: 'dusk', icon: 'sunset', name: 'Until dusk', words: until('dusk') }, { wait: 'dawn', icon: 'sunrise', name: 'Until dawn', words: until('dawn') });
  return rows;
}

/** One way on, as a player's Travel lists it (97-P16). */
export interface SuggestWayRow {
  way: SuggestedWay;
  /** "The Fish Market"; "Unexplored" while it is not explored. No map number: it is the GM's (sfm-3, #2045). */
  place: string;
  /** "rowing, 1 turn, in the harbour". */
  words: string;
}

/** A far end not explored, no more than that. "Elsewhere" is out of the Areas the group knows. */
const unknownPlace = (link: WayOn) => (link.elsewhere ? 'Elsewhere' : 'Unexplored');

/** A way's time in turns, as the frame counts it ("6 turns" of an hour); a day or more in its days and hours. */
function timeIn(way: RouteWay, units: TimeUnits): string {
  if (way.value === 0) return NO_TIME_GIVEN;
  const seconds = toSeconds({ value: way.value, unit: way.unit }, units);
  if (seconds === null) return wayTimeWords(way);
  const { turn, day = 86400 } = units;
  return turn && seconds < day && seconds % turn === 0 ? plural(seconds / turn, 'turn') : lengthWords(seconds, units);
}

const inLine = (word: string) => word.charAt(0).toLocaleLowerCase() + word.slice(1);

/**
 * A group's ways on, a row a way, in the order of the Scene's lists of places, with the time of the group's way of
 * exploring. Where the ways lead into more than one Area, a row says which its place is in, by its players' name.
 */
export function suggestWayRows(ways: readonly WayOn[], group: number, mode: WayMode, units: TimeUnits): SuggestWayRow[] {
  const own = ways.filter((link) => link.groupNumber === group);
  const areas = new Set(own.map((link) => (link.elsewhere ? '' : link.areaName)));
  const rows = own.flatMap((link) =>
    waysInMode(link, mode).map((way) => ({
      key: null,
      name: link.to?.name ?? unknownPlace(link),
      row: {
        way: { routeId: link.routeId, by: way.by },
        place: link.to?.name ?? unknownPlace(link),
        words: [way.name ? inLine(way.name) : null, way === UNTIMED_WAY ? NO_TIME_GIVEN : timeIn(way, units), areas.size > 1 && link.areaName ? `in ${inSentence(link.areaName)}` : null].filter(Boolean).join(', '),
      },
    })),
  );
  return inPlaceOrder(rows).map(({ row }) => row);
}

/**
 * A way's far end inside a sentence, "the fish market" of "2. The fish market"; null where the ways don't list it. A way
 * with a group at each end is listed once for each, so it is the suggesting group's that counts. A place not
 * explored is "Location 3" in the GM's line (`numbered`) and "a place not yet explored" in the caller's tile, also where
 * the ways still hold its number: a device's copy from before #2045, or the GM's own read.
 */
function placeInSentence(ways: readonly WayOn[], way: SuggestedWay, group: number, numbered: boolean): string | null {
  const link = ways.find((w) => w.routeId === way.routeId && w.groupNumber === group);
  if (!link) return null;
  if (link.to) return inSentence(nameWithoutKey(link.number ?? '', link.to.name) || link.to.name);
  return numbered && link.number ? `Location ${link.number}` : 'a place not yet explored';
}

type Said = Pick<SceneSuggestion, 'group' | 'rest' | 'wait' | 'way' | 'place'>;

const REST = { due: 'rest', morning: 'sleep' } as const;
const WAIT = { turn: 'wait a turn', hour: 'wait an hour', dusk: 'wait until dusk', dawn: 'wait until dawn' } as const;

/** What it says: "rest", "wait until dusk", or `go` with where; with only a line on the map, or a way not listed, `on`. */
function doing(said: Said, ways: readonly WayOn[], go: string, on: string, numbered: boolean): string {
  if (said.rest) return REST[said.rest];
  if (said.wait) return WAIT[said.wait];
  // A place of its own, no way to it (#2255): from a town.
  if (said.place) return `${go} ${inSentence(said.place.name)}`;
  const place = said.way && placeInSentence(ways, said.way, said.group, numbered);
  return place ? `${go} ${place}` : on;
}

/** The caller's tile (97-P17): “Let’s go to the fish market.” */
export const suggestionQuote = (said: Said, ways: readonly WayOn[]): string => `“Let’s ${doing(said, ways, 'go to', 'move on', false)}.”`;

/** The GM's line (97-G39): "Party will travel to the fish market." */
export const suggestionLine = (said: Said, ways: readonly WayOn[]): string => `Party will ${doing(said, ways, 'travel to', 'move on', true)}.`;

export type SuggestKind = 'rest' | 'wait' | 'travel';

/** Which sheet a suggestion opens, and the mark of each. */
export const kindOf = (said: Said): SuggestKind => (said.rest ? 'rest' : said.wait ? 'wait' : 'travel');
export const SUGGEST_ICONS = { rest: 'night-sleep', wait: 'hourglass', travel: 'leather-boot' } as const satisfies Record<SuggestKind, SetIconName>;
