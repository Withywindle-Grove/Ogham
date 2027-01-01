// The encounter checks of a town (#2277; docs/specs/town.md, TWN13; twn-54): the time and the table of each, and when it is
// due. Invented rules only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readBetweenAdventures } from './betweenAdventures.ts';
import { timeUnits } from './clock.ts';
import { readTownRolls, townCheckKey, townChecksDue, townChecksOf, type TownRoll } from './townChecks.ts';

const HOUR = 3600;
const DAY = 24 * HOUR;
const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const HOURS = { dawn: 7 * HOUR, dusk: 20 * HOUR, first: null };
const chance = (...on: number[]) => ({ die: 'd6', on });

const checksOf = (checks: object[], own: unknown = {}, time?: object) => {
  const read = readBetweenAdventures([{ betweenAdventures: { checks, ...(time ? { time } : {}) } }]);
  return townChecksOf(read.checks, read.time, own);
};
const check = (id: string, parts: string[], more: object = {}) => ({ id, name: id, parts, ...more });
const TWO = [check('noon', ['morning', 'afternoon']), check('bell', ['night'])];

describe('the checks of a town (townChecksOf)', () => {
  // Purpose: a check is by night when its parts hold night or dusk, once a day with no part or with every part, else by day.
  it.each([
    [['morning'], 'day'],
    [['morning', 'afternoon'], 'day'],
    [['night'], 'night'],
    [['afternoon', 'night'], 'night'],
    [['dusk'], 'night'],
    [[], 'whole'],
    [['morning', 'afternoon', 'night'], 'whole'],
  ])('%j is %s', (parts, time) => {
    expect(checksOf([check('a', parts)]).map((c) => c.time)).toEqual([time]);
  });

  // Purpose: the pack's own parts of the day count, by their own ids.
  it("reads every part of the pack's own day as once a day", () => {
    const time = { startsAt: 6, parts: [{ id: 'eel', name: 'Eel light', hours: 14 }, { id: 'night', name: 'Lamp light', hours: 10 }] };
    expect(checksOf([check('a', ['eel', 'night']), check('b', ['eel'])], {}, time).map((c) => c.time)).toEqual(['whole', 'day']);
  });

  // Purpose: a check's own table comes first, then the town's own for that part of the day, then the town's; else none.
  it('takes the table of the check, else the town’s own', () => {
    const own = { tableId: 'town-day', atNight: { tableId: 'town-night' } };
    const named = check('lamps', ['night'], { onHit: { tableId: 'lamps' } });
    expect(checksOf([...TWO, named], own).map((c) => c.tableId)).toEqual(['town-day', 'town-night', 'lamps']);
    expect(checksOf(TWO, { tableId: 'town-day' }).map((c) => c.tableId)).toEqual(['town-day', 'town-day']);
    expect(checksOf(TWO, { tableRef: 'other-pack:far-table' })[0]!.tableId).toBe('far-table');
    expect(checksOf(TWO, undefined).map((c) => c.tableId)).toEqual([null, null]);
  });

  // Purpose: the town's own chance stands before the setting's, by night its night chance first.
  it('takes the chance of the town, else the setting’s', () => {
    const checks = TWO.map((c) => ({ ...c, chance: chance(5) }));
    expect(checksOf(checks, { chance: chance(1), atNight: { chance: chance(1, 2) } }).map((c) => c.chance?.on)).toEqual([[1], [1, 2]]);
    expect(checksOf(checks, { chance: chance(1) }).map((c) => c.chance?.on)).toEqual([[1], [1]]);
    expect(checksOf(checks).map((c) => c.chance?.on)).toEqual([[5], [5]]);
  });
});

describe('when a check is due (townChecksDue)', () => {
  const due = (at: number, { checks = TWO, rolls = [] }: { checks?: object[]; rolls?: TownRoll[] } = {}) => townChecksDue(checksOf(checks), { townId: 'town', rolls, now: at, hours: HOURS, units }).map((c) => c.id);
  const rolled = (checkId: string, at: number, townId = 'town'): TownRoll => ({ townId, checkId, at });

  // Purpose: the day check from dawn and the night check from dusk, by the GM's own hours; the night runs past midnight.
  it.each([
    [DAY + 7 * HOUR - 1, ['bell']],
    [DAY + 7 * HOUR, ['noon']],
    [DAY + 20 * HOUR - 1, ['noon']],
    [DAY + 20 * HOUR, ['bell']],
    [2 * DAY + HOUR, ['bell']],
  ])('at %i: %j', (at, ids) => {
    expect(due(at)).toEqual(ids);
  });

  // Purpose: once each: a roll ends it for its own dawn or dusk, also after midnight, and not for the next one.
  it('ends with a roll, until the next dawn or dusk', () => {
    const noon = rolled('noon', DAY + 8 * HOUR);
    expect(due(DAY + 9 * HOUR, { rolls: [noon] })).toEqual([]);
    expect(due(2 * DAY + 9 * HOUR, { rolls: [noon] })).toEqual(['noon']);
    const bell = rolled('bell', DAY + 21 * HOUR);
    expect(due(2 * DAY + 3 * HOUR, { rolls: [bell] })).toEqual([]);
    expect(due(2 * DAY + 21 * HOUR, { rolls: [bell] })).toEqual(['bell']);
  });

  // Purpose: a roll of another check, or in another town, ends nothing here.
  it('asks for its own roll in its own town', () => {
    expect(due(DAY + 9 * HOUR, { rolls: [rolled('bell', DAY + 8 * HOUR), rolled('noon', DAY + 8 * HOUR, 'other')] })).toEqual(['noon']);
  });

  // Purpose: a check with no difference between day and night is due once a day, from dawn to dawn.
  it('is due once a day, from dawn, with no part of the day', () => {
    const checks = [check('street', [])];
    const rolls = [rolled('street', DAY + 8 * HOUR)];
    expect(due(DAY + 22 * HOUR, { checks })).toEqual(['street']);
    expect(due(2 * DAY + 6 * HOUR, { checks, rolls })).toEqual([]);
    expect(due(2 * DAY + 7 * HOUR, { checks, rolls })).toEqual(['street']);
  });

  // Purpose: no check never glows; a check only for active days is due like any other (twn-54: the GM decides).
  it('never comes due with no check, and does not ask who is active', () => {
    expect(due(DAY + 9 * HOUR, { checks: [] })).toEqual([]);
    expect(due(DAY + 9 * HOUR, { checks: [check('noon', ['morning'], { onlyWhen: 'active' })] })).toEqual(['noon']);
  });
});

describe('a roll as the GM reads it', () => {
  // Purpose: the database's rows become rolls; an answer from before the ticket has none.
  it('reads the rows', () => {
    expect(readTownRolls([{ town_id: 'town', check_id: 'noon', at_seconds: 60 }])).toEqual([{ townId: 'town', checkId: 'noon', at: 60 }]);
    expect(readTownRolls(undefined)).toEqual([]);
    expect(townCheckKey('town', 'noon')).toBe('town:town:noon');
  });
});
