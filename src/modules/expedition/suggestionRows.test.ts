// What a player may suggest, as rows, and a suggestion's words (scene-build SB16; #1690; 97-P14 to 97-P17, 97-G39).
// The tests, purpose first:
//   - Wait: with no hours in the campaign's clock only "a turn" stands; with them the hour, dusk and dawn have their
//     turns, and dusk and dawn have no number where the setting says nothing of the sun.
//   - Travel: a place not explored is "Unexplored" and nothing more, and no row has a map number (#2045); the time is the group's way of exploring's; the
//     rows stand in the order of the Scene's lists.
//   - The words of the caller's tile and of the GM's line.
import { describe, expect, it } from 'vitest';
import type { WayOn } from '../library/waysOn.ts';
import { restRuleOf, suggestionLine, suggestionQuote, suggestWayRows, sunToday, waitRows } from './suggestionRows.ts';
import type { Mode } from './modes.ts';

const UNITS = { minute: 60, turn: 600, hour: 3600, day: 86400 };
const SUN = { sunrise: 6 * 60, sunset: 18 * 60 };
const at = (hour: number, minute = 0) => hour * 3600 + minute * 60;

const way = (routeId: string, over: Partial<WayOn>): WayOn => ({ groupNumber: 1, routeId, to: null, number: null, elsewhere: false, areaName: null, ways: [{ by: '', name: '', value: 1, unit: 'turn' }], ...over });
const place = (name: string) => ({ placeId: `p-${name}`, name });

const said = { group: 1, rest: null, wait: null, way: null };

describe('what a player may wait for', () => {
  // Purpose (SB16): with no hours in the campaign's clock, only "a turn" shows.
  it('is a turn alone where the clock has no hours', () => {
    expect(waitRows({ turn: 600 }, 0, SUN).map((r) => r.name)).toEqual(['A turn']);
  });

  // Purpose (97-P15): the hour, dusk and dawn have their turns; at 16:00 dusk (18:00) is 12 turns away, dawn 84.
  it('gives each its turns', () => {
    expect(waitRows(UNITS, at(16), SUN).map((r) => `${r.name}|${r.words}`)).toEqual(['A turn|', 'An hour|6 turns', 'Until dusk|about 12 turns', 'Until dawn|about 84 turns']);
  });

  // Purpose: past dusk it is the next day's; at its very minute too; under half a turn away is still a turn.
  it('counts to the next dusk', () => {
    const dusk = (now: number) => waitRows(UNITS, now, SUN)[2]!.words;
    expect(dusk(at(19))).toBe('about 138 turns');
    expect(dusk(at(18))).toBe('about 144 turns');
    expect(dusk(at(17, 58))).toBe('about 1 turn');
  });

  // Purpose: a setting that says nothing of the sun gives dusk and dawn no number; the app makes none up.
  it('has no number for dusk and dawn where the setting gives none', () => {
    expect(waitRows(UNITS, at(16), null).map((r) => r.words)).toEqual(['', '6 turns', '', '']);
  });

  // Purpose: the sun is the setting's for the campaign's own date: the month the clock has reached picks the row.
  it('reads the sun of the campaign’s month', () => {
    const setting = {
      calendar: { months: [{ name: 'Reedmonth', days: 2 }, { name: 'Frostmonth', days: 30 }], defaultStart: { month: 1, day: 1 } }, // words: names
      rulesSets: [{ daylight: { byMonth: [{ month: 'Reedmonth', sunrise: '05:00', sunset: '21:00' }, { month: 'Frostmonth', sunrise: '08:00', sunset: '16:00' }] } }],
    };
    expect(sunToday(setting, undefined, at(12), UNITS)).toEqual({ sunrise: 300, sunset: 1260 });
    expect(sunToday(setting, undefined, 2 * UNITS.day, UNITS)).toEqual({ sunrise: 480, sunset: 960 });
    expect(sunToday(setting, { month: 2, day: 1 }, at(12), UNITS)).toEqual({ sunrise: 480, sunset: 960 });
    expect(sunToday({ calendar: null, rulesSets: [] }, undefined, 0, UNITS)).toBeNull();
  });
});

describe('the ways a player may suggest', () => {
  // Purpose (97-P16; hard rule 5; #2045): a place not explored says no more than that, also where the data still holds its
  // map number (a copy kept on the device); one out of the Areas the group knows is "Elsewhere"; no name has a number.
  it('says no more of a place than the group knows, and no map number', () => {
    const rows = suggestWayRows([way('r1', { number: '3' }), way('r2', { elsewhere: true }), way('r3', {}), way('r4', { number: '2', to: place('The fish market') })], 1, 'dungeon', UNITS);
    expect(rows.map((r) => r.place)).toEqual(['Elsewhere', 'The fish market', 'Unexplored', 'Unexplored']);
  });

  // Purpose: by name, never by map number, whose order would tell it (#2045); only the group's own ways.
  it('stands in the order of the names, the group’s own only', () => {
    const rows = suggestWayRows([way('c', { number: '1', to: place('The weir') }), way('d', { number: '2', to: place('The barn') }), way('e', { to: place('The attic'), groupNumber: 2 })], 1, 'dungeon', UNITS);
    expect(rows.map((r) => r.place)).toEqual(['The barn', 'The weir']);
  });

  // Purpose (SB16; #1661's `mode`): the time is the one for how the group explores; a way timed for another is not there.
  it('takes the time of the group’s way of exploring', () => {
    const road = way('r', { number: '4', ways: [{ by: 'walk', name: 'Walking', value: 1, unit: 'turn', mode: 'dungeon' }, { by: 'walk', name: 'Walking', value: 1, unit: 'hour', mode: 'wilderness' }] });
    expect(suggestWayRows([road], 1, 'dungeon', UNITS).map((r) => r.words)).toEqual(['walking, 1 turn']);
    expect(suggestWayRows([road], 1, 'wilderness', UNITS).map((r) => r.words)).toEqual(['walking, 6 turns']);
  });

  // Purpose: each way of moving is a row of its own, with what a tap sends.
  it('gives a row to each way of moving', () => {
    const rows = suggestWayRows([way('r', { number: '2', to: place('The wreck'), ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }] })], 1, 'dungeon', UNITS);
    expect(rows).toEqual([
      { way: { routeId: 'r', by: 'row' }, place: 'The wreck', words: 'rowing, 1 turn' },
      { way: { routeId: 'r', by: 'swim' }, place: 'The wreck', words: 'swimming, 3 turns' },
    ]);
  });

  // Purpose: a way with no time says so; a day or more reads in days, not in turns; a unit the clock lacks stays the pack's.
  it('says each time as it can be read', () => {
    const words = (ways: WayOn['ways']) => suggestWayRows([way('r', { ways })], 1, 'wilderness', UNITS)[0]!.words;
    expect(words([])).toBe('no time given');
    expect(words([{ by: '', name: '', value: 2, unit: 'day' }])).toBe('2 days');
    expect(words([{ by: '', name: '', value: 30, unit: 'minute' }])).toBe('3 turns');
    expect(words([{ by: '', name: '', value: 5, unit: 'minute' }])).toBe('5 minutes');
    expect(suggestWayRows([way('r', { ways: [{ by: '', name: '', value: 2, unit: 'hour' }] })], 1, 'wilderness', { turn: 600 })[0]!.words).toBe('2 hours');
  });

  // Purpose (sf-9): where the ways lead into more than one Area, a row says which; with one Area it is not said.
  it('names the Area only where there is more than one', () => {
    const market = way('a', { number: '2', areaName: 'The Drowned Harbour' });
    expect(suggestWayRows([market], 1, 'dungeon', UNITS)[0]!.words).toBe('1 turn');
    expect(suggestWayRows([market, way('b', { elsewhere: true })], 1, 'dungeon', UNITS).map((r) => r.words)).toEqual(['1 turn', '1 turn, in the Drowned Harbour']);
  });
});

describe('a suggestion’s words', () => {
  const ways = [way('market', { number: '2', to: place('2. The fish market') }), way('three', { number: '3' }), way('off', { elsewhere: true })];

  // Purpose (97-P17, 97-G39): the caller reads the player's words, the GM what the party will do. The ways here are the
  // GM's, whose read alone has the map numbers (#2045); the test below has a player's.
  it.each([
    [{ ...said, rest: 'due' as const }, '“Let’s rest.”', 'Party will rest.'],
    [{ ...said, rest: 'morning' as const }, '“Let’s rest until morning.”', 'Party will rest until morning.'],
    [{ ...said, wait: 'turn' as const }, '“Let’s wait a turn.”', 'Party will wait a turn.'],
    [{ ...said, wait: 'dusk' as const }, '“Let’s wait until dusk.”', 'Party will wait until dusk.'],
    [{ ...said, way: { routeId: 'market', by: '' } }, '“Let’s go to the fish market.”', 'Party will travel to the fish market.'],
    [{ ...said, way: { routeId: 'three', by: '' } }, '“Let’s go to Location 3.”', 'Party will travel to Location 3.'],
    [{ ...said, way: { routeId: 'off', by: '' } }, '“Let’s go to a place not yet explored.”', 'Party will travel to a place not yet explored.'],
    // A way the reader's list no longer holds, and a line on the map alone.
    [{ ...said, way: { routeId: 'gone', by: '' } }, '“Let’s move on.”', 'Party will move on.'],
    [said, '“Let’s move on.”', 'Party will move on.'],
  ])('%o', (what, quote, line) => {
    expect(suggestionQuote(what, ways)).toBe(quote);
    expect(suggestionLine(what, ways)).toBe(line);
  });

  // Purpose (#2045): with a player's ways, which have no number, the caller's tile says no more than "not yet explored".
  it('names no number in the caller’s tile', () => {
    expect(suggestionQuote({ ...said, way: { routeId: 'three', by: '' } }, [way('three', {})])).toBe('“Let’s go to a place not yet explored.”');
  });

  // Purpose: with the party split, one way has a group at each end; the line names where the group that suggests it would
  // go, not where it stands.
  it('names the far end of the group that suggests it', () => {
    const both = [way('causeway', { to: place('The wreck') }), way('causeway', { groupNumber: 2, to: place('The jetty') })];
    const what = { ...said, way: { routeId: 'causeway', by: '' } };
    expect(suggestionLine(what, both)).toBe('Party will travel to the wreck.');
    expect(suggestionLine({ ...what, group: 2 }, both)).toBe('Party will travel to the jetty.');
  });
});

describe('the rule over the Rest sheet’s button', () => {
  const mode = (rest: object | null) => ({ rest }) as unknown as Mode;
  const every = { value: 6, unit: 'turn' };

  // Purpose (97-P14): the book's own words and page; with none, what the rule comes to; no rest rule, nothing.
  it('is the setting’s words, else what the rule comes to', () => {
    expect(restRuleOf(mode({ every, length: null, condition: null, note: 'Stop for a turn in six.', source: 'River Rules, p. 12' }))).toEqual({ words: 'Stop for a turn in six.', source: 'River Rules, p. 12' });
    expect(restRuleOf(mode({ every, length: { value: 1, unit: 'turn' }, condition: 'weary', note: null }))).toEqual({ words: 'Rest 1 turn every 6 turns.', source: null });
    expect(restRuleOf(mode(null))).toBeNull();
    expect(restRuleOf(null)).toBeNull();
  });
});
