// What a player may suggest, as rows, and a suggestion's words (scene-build SB16; #1690; page 97, 97-P14 to 97-P17,
// 97-G39, approved 2026-12-21; phone frames 97-Q5, 97-Q8 by Claude). Pure: the reads are waysOn.ts's and
// sceneSuggestions.ts's, src/app/SuggestSheets.tsx draws the rows, src/app/PlayersSuggestions.tsx and
// src/app/GmSuggestions.tsx the words. Everything here is made of the players' own read of the ways, so it says no more
// of a place than a player knows: a place not yet explored is its map's number.
import type { SetIconName } from '../../ui/iconSet.ts';
import type { RouteWay, WayMode } from '../library/routes.ts';
import type { WayOn } from '../library/waysOn.ts';
import { calendarStartOf, dateOnClock, monthsOf, startIndex, toSeconds, type TimeUnits } from './clock.ts';
import { daylightOf, daylightOn, type Daylight } from './daylight.ts';
import { inSentence, wayTimeWords } from './moveOn.ts';
import { UNTIMED_WAY } from './moveOnWays.ts';
import { inPlaceOrder, nameWithoutKey } from './placeTree.ts';
import type { Mode } from './modes.ts';
import { minuteOfDay } from './sceneReading.ts';
import type { SceneSuggestion, SuggestedWay, WaitFor } from './sceneSuggestions.ts';
import { restRuleWords } from './statusPlay.ts';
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

/** When the sun rises and sets on the campaign's day at `at`, by the setting's own daylight; null where it gives none. */
export function sunToday(setting: { calendar: Record<string, unknown> | null; rulesSets: readonly Record<string, unknown>[] }, calendarStart: unknown, at: number, units: TimeUnits): Daylight | null {
  const months = monthsOf(setting.calendar);
  const start = startIndex(months, calendarStartOf(calendarStart) ?? calendarStartOf(setting.calendar?.defaultStart));
  const date = start && units.day ? dateOnClock(months, start, at, 0, units) : null;
  return daylightOn(daylightOf(setting.rulesSets), { date, season: date?.season ?? null });
}

/**
 * What a player may suggest to wait for: a turn; with hours in the campaign's clock, an hour, until dusk and until dawn
 * too, each with its turns. Dusk and dawn have a number only where the setting says when the sun sets and rises.
 */
export function waitRows(units: TimeUnits, now: number, sun: Daylight | null): WaitRow[] {
  const { day, hour, turn } = units;
  const rows: WaitRow[] = [{ wait: 'turn', icon: 'hourglass', name: 'A turn', words: '' }];
  if (!hour) return rows;
  rows.push({ wait: 'hour', icon: 'hourglass', name: 'An hour', words: turn && hour % turn === 0 ? plural(hour / turn, 'turn') : '' });
  if (!day) return rows;
  const until = (minute: number | undefined) => {
    if (minute === undefined || !turn) return '';
    const minutes = day / 60;
    // At the very minute it is the next day's: nobody waits for what is now.
    const left = (minute - minuteOfDay(now, units) + minutes) % minutes || minutes;
    return `about ${plural(Math.max(1, Math.round((left * 60) / turn)), 'turn')}`;
  };
  rows.push({ wait: 'dusk', icon: 'sunset', name: 'Until dusk', words: until(sun?.sunset) }, { wait: 'dawn', icon: 'sunrise', name: 'Until dawn', words: until(sun?.sunrise) });
  return rows;
}

/** The setting's rule for a rest, over the Rest sheet's button (97-P14). */
export interface RestRule {
  words: string;
  source: string | null;
}

/** The mode's own words for its rest, else what the rule comes to; null where the mode has none. */
export function restRuleOf(mode: Mode | null): RestRule | null {
  if (!mode?.rest) return null;
  return { words: restRuleWords(mode, null)[0]!, source: mode.rest.source ?? null };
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
 * with a group at each end is listed once for each, so it is the suggesting group's that counts. A number is there on the
 * GM's device only (#2045): "Location 3" in the GM's line, "a place not yet explored" in the caller's tile.
 */
function placeInSentence(ways: readonly WayOn[], way: SuggestedWay, group: number): string | null {
  const link = ways.find((w) => w.routeId === way.routeId && w.groupNumber === group);
  if (!link) return null;
  if (link.to) return inSentence(nameWithoutKey(link.number ?? '', link.to.name) || link.to.name);
  return link.number ? `Location ${link.number}` : 'a place not yet explored';
}

type Said = Pick<SceneSuggestion, 'group' | 'rest' | 'wait' | 'way'>;

const REST = { due: 'rest', morning: 'rest until morning' } as const;
const WAIT = { turn: 'wait a turn', hour: 'wait an hour', dusk: 'wait until dusk', dawn: 'wait until dawn' } as const;

/** What it says: "rest", "wait until dusk", or `go` with where; with only a line on the map, or a way not listed, `on`. */
function doing(said: Said, ways: readonly WayOn[], go: string, on: string): string {
  if (said.rest) return REST[said.rest];
  if (said.wait) return WAIT[said.wait];
  const place = said.way && placeInSentence(ways, said.way, said.group);
  return place ? `${go} ${place}` : on;
}

/** The caller's tile (97-P17): “Let’s go to the fish market.” */
export const suggestionQuote = (said: Said, ways: readonly WayOn[]): string => `“Let’s ${doing(said, ways, 'go to', 'move on')}.”`;

/** The GM's line (97-G39): "Party will travel to the fish market." */
export const suggestionLine = (said: Said, ways: readonly WayOn[]): string => `Party will ${doing(said, ways, 'travel to', 'move on')}.`;

export type SuggestKind = 'rest' | 'wait' | 'travel';

/** Which sheet a suggestion opens, and the mark of each. */
export const kindOf = (said: Said): SuggestKind => (said.rest ? 'rest' : said.wait ? 'wait' : 'travel');
export const SUGGEST_ICONS = { rest: 'night-sleep', wait: 'hourglass', travel: 'leather-boot' } as const satisfies Record<SuggestKind, SetIconName>;
