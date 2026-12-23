// The Scene's top as words (plan dec-9-the-whole-scene rows S1, S4 and S9; page 16, approved 2026-11-14, st-1 to
// st-8): the band's session line, heading and date line, and the four facts with their states.
import { describe, expect, it } from 'vitest';
import { methodsOf, POINT_TO_POINT_ID, readExploration } from './modes.ts';
import type { PackPlace } from './placeTree.ts';
import {
  bandHeading,
  checkFact,
  noneCheckFact,
  noneSheetLines,
  checkRule,
  checkSheetLines,
  dateWords,
  departAreaName,
  departAreaOf,
  departLocationGroups,
  departOpenGroup,
  departMethodOf,
  departModeOf,
  departSheetModeOf,
  departSourceLine,
  partyInSettlement,
  placeMethodOf,
  partOfDayFact,
  partOfDayWords,
  showsDowntimeTop,
  showsTownTop,
  TOWN_STEP_LABEL,
  lightFact,
  lightTileOf,
  unlitWhy,
  NO_LIGHT_WORDS,
  lightLeftWords,
  lightRuleLines,
  lightSheetLines,
  regionOfChain,
  restEveryWords,
  restFact,
  restSheetLines,
  seasonIconOf,
  sessionLine,
  sessionStateOf,
  settingRule,
  weatherFact,
  type LightTypeRule,
} from './sceneTop.ts';

describe('the session state (S9)', () => {
  // Purpose: a campaign that never played has no session yet; one played before with none running is paused.
  it('reads none, paused and running from the scene', () => {
    expect(sessionStateOf({ session: null, played: false })).toBe('none');
    expect(sessionStateOf({ session: null })).toBe('none');
    expect(sessionStateOf({ session: null, played: true })).toBe('paused');
    expect(sessionStateOf({ session: { id: 's' }, played: true })).toBe('running');
  });
});

describe('the band (S1)', () => {
  // Purpose: the line above the heading names the session and the region where it is known; with no session yet, the campaign.
  it('names the session, the region where known, or the campaign', () => {
    expect(sessionLine({ state: 'running', campaignName: 'The Reed Marches', sessionNumber: 1, region: 'Saltwick Island' })).toBe('Session 1. Saltwick Island.');
    expect(sessionLine({ state: 'paused', campaignName: 'The Reed Marches', sessionNumber: 3, region: null })).toBe('Session 3.');
    expect(sessionLine({ state: 'none', campaignName: 'The Reed Marches', sessionNumber: null, region: 'Saltwick Island' })).toBe('The Reed Marches');
  });

  // Purpose: the heading is the place and the mode's own count while a session runs, the place alone while paused, and "No session yet" before the first.
  it('shows no turn count while no session runs', () => {
    const at = { place: 'The Drowned Harbour', modeName: 'Dungeon', step: 'turn 14', fallback: 'Dungeon, turn 14' };
    expect(bandHeading({ state: 'running', ...at })).toBe('The Drowned Harbour, turn 14');
    expect(bandHeading({ state: 'paused', ...at })).toBe('The Drowned Harbour');
    expect(bandHeading({ state: 'none', ...at })).toBe('No session yet');
  });

  // Purpose: without a named place the mode stands in for it; between expeditions the strip's own words stay (the town and downtime are S5's).
  it('falls back to the mode, and between expeditions to the strip words', () => {
    expect(bandHeading({ state: 'running', place: null, modeName: 'Dungeon', step: 'turn 2', fallback: 'x' })).toBe('Dungeon, turn 2');
    expect(bandHeading({ state: 'running', place: null, modeName: null, step: null, fallback: 'Downtime' })).toBe('Downtime');
  });

  // Purpose: the region on the session line is the nearest region the place sits in, by the pack's own type.
  it('finds the region in the place chain', () => {
    const entry = (name: string, type: string) => ({ packId: 'p', entryId: name, name, data: { type } });
    expect(regionOfChain([entry('The jetty', 'room'), entry('The Drowned Harbour', 'area'), entry('Saltwick Island', 'region')])).toBe('Saltwick Island');
    expect(regionOfChain([entry('The jetty', 'room')])).toBeNull();
    expect(regionOfChain(null)).toBeNull();
  });
});

describe('the date line (S1, frame TB)', () => {
  // Purpose: the date reads day, month and season; an extra day names its month; with no calendar start it is "Day N".
  it('words the date', () => {
    expect(dateWords({ date: { day: 14, month: 'Reedmonth', extraDay: null }, season: 'spring', dayNumber: 3 })).toBe('14 Reedmonth, spring');
    expect(dateWords({ date: { day: null, month: 'Reedmonth', extraDay: { id: 'x', name: 'Lantern Night' } }, season: null, dayNumber: 3 })).toBe('Lantern Night, after Reedmonth');
    expect(dateWords({ date: null, season: null, dayNumber: 14 })).toBe('Day 14');
  });

  // Purpose: each of the four seasons has its icon from the set, and a season the app can't place has none.
  it('gives a season its icon, and an unknown one none', () => {
    expect(seasonIconOf('Spring')).toBe('sprout');
    expect(seasonIconOf('high summer')).toBe('sunflower');
    expect(seasonIconOf('Autumn')).toBe('maple-leaf');
    expect(seasonIconOf('fall')).toBe('maple-leaf');
    expect(seasonIconOf('Winter')).toBe('snowflake-1');
    expect(seasonIconOf('the Wet')).toBeNull();
    expect(seasonIconOf(null)).toBeNull();
  });

  // Purpose: the light left counts whole hours to sunset, says dusk inside the last two, night after sunset, and nothing without a daylight rule.
  it('words the light left', () => {
    const sun = { sunrise: 6 * 60, sunset: 18 * 60 };
    expect(lightLeftWords(sun, 15 * 60 + 30)).toBe('2 hours of light left.');
    expect(lightLeftWords(sun, 16 * 60 + 30)).toBe('Dusk in 1 hour.');
    expect(lightLeftWords(sun, 17 * 60 + 30)).toBe('Dusk within the hour.');
    expect(lightLeftWords(sun, 19 * 60)).toBe('Night.');
    expect(lightLeftWords(sun, 5 * 60)).toBe('Night.');
    expect(lightLeftWords(null, 12 * 60)).toBeNull();
  });
});

describe('the facts (S4)', () => {
  // Purpose: the weather fact is due while today's weather is to roll, says it when it is in, and is absent without a weather rule.
  it('follows the weather', () => {
    expect(weatherFact({ kind: 'due', table: 'Marsh weather, spring' })).toMatchObject({ value: 'To roll', sub: 'Marsh weather, spring.', state: 'due' });
    expect(weatherFact({ kind: 'in', result: 'Drizzle', line: 'Wet.' })).toMatchObject({ value: 'Drizzle', sub: 'Wet.', state: 'quiet' });
    expect(weatherFact({ kind: 'none' })).toBeNull();
    // A session's roll due over the day's weather (SB6; #1677) reads as due.
    expect(weatherFact({ kind: 'in', again: true, result: 'Drizzle', line: 'Wet.' })).toMatchObject({ value: 'To roll', state: 'due' });
  });

  // Purpose: the light fact names the light that runs out first and its time; a group in the dark is "No light", dark and with the warning sign.
  it('follows the light of one group', () => {
    const lit = lightFact({ stepWord: 'turn', groups: [{ group: 1, name: 'Group 1', dark: false, lights: [{ name: 'Wren’s lantern', stepsLeft: 9 }, { name: 'Ash’s torch', stepsLeft: 4 }] }] });
    expect(lit).toMatchObject({ value: 'Ash’s torch', sub: '4 turns left.', state: 'quiet', warn: false });
    const dark = lightFact({ stepWord: 'turn', groups: [{ group: 1, name: 'Group 1', dark: true, lights: [] }] });
    expect(dark).toMatchObject({ value: 'No light', state: 'dark', warn: true });
    // Nothing lit and nobody in the dark (a day mode in daylight): nothing to state.
    expect(lightFact({ stepWord: 'turn', groups: [{ group: 1, name: 'Group 1', dark: false, lights: [] }] })).toBeNull();
  });

  // Purpose: with a split party the light fact names the group that needs the GM and lists the others, or counts the groups lit.
  it('follows the light of a split party', () => {
    const g1 = { group: 1, name: 'Group 1', dark: false, lights: [{ name: 'Ash’s torch', stepsLeft: 4 }] };
    const g2lit = { group: 2, name: 'Group 2', dark: false, lights: [{ name: 'Bram’s torch', stepsLeft: 6 }] };
    const g2dark = { group: 2, name: 'Group 2', dark: true, lights: [] };
    expect(lightFact({ stepWord: 'turn', groups: [g1, g2lit] })).toMatchObject({ value: '2 groups lit', sub: 'Group 1: 4 turns. Group 2: 6 turns.', state: 'quiet' });
    expect(lightFact({ stepWord: 'turn', groups: [g1, g2dark] })).toMatchObject({ value: 'Group 2 dark', sub: 'Group 1: Ash’s torch, 4 turns.', state: 'dark', warn: true });
  });

  // Purpose: the rest fact counts down to the next rest and is due when it falls due; absent without a rest rule.
  it('follows the rest of one group', () => {
    expect(restFact({ stepWord: 'turn', day: false, ruleWords: '1 turn in 6.', groups: [{ group: 1, name: 'Group 1', open: false, stepsLeft: 4 }] })).toMatchObject({ value: 'In 4 turns', sub: '1 turn in 6.', state: 'quiet' });
    expect(restFact({ stepWord: 'turn', day: false, ruleWords: '1 turn in 6.', groups: [{ group: 1, name: 'Group 1', open: true, stepsLeft: 0 }] })).toMatchObject({ value: 'Rest due', state: 'due' });
    expect(restFact({ stepWord: 'day', day: true, ruleWords: null, groups: [{ group: 1, name: 'Group 1', open: true, stepsLeft: 0 }] })).toMatchObject({ value: 'Rest day', state: 'due' });
    expect(restFact({ stepWord: 'turn', day: false, ruleWords: null, groups: [] })).toBeNull();
  });

  // Purpose (SB8, #1670): where the GM switched Resting off nothing falls due, so the fact says so and counts nothing; a
  // rest that was called there still shows.
  it('says that resting is off here, but shows a called rest', () => {
    const at = (open: boolean) => restFact({ stepWord: 'turn', day: false, ruleWords: '1 turn in 6.', off: true, groups: [{ group: 1, name: 'Group 1', open, stepsLeft: 4 }] });
    expect(at(false)).toMatchObject({ value: 'Off here', sub: 'Resting is switched off for this place.', state: 'quiet' });
    expect(at(true)).toMatchObject({ value: 'Rest due', state: 'due' });
  });

  // Purpose: with a split party the rest fact names the group whose rest is due, or the group whose rest comes first.
  it('follows the rest of a split party', () => {
    const due = restFact({ stepWord: 'turn', day: false, ruleWords: null, groups: [{ group: 1, name: 'Group 1', open: true, stepsLeft: 0 }, { group: 2, name: 'Group 2', open: false, stepsLeft: 3 }] });
    expect(due).toMatchObject({ value: 'Group 1 due', sub: 'Group 2: in 3 turns.', state: 'due' });
    const quiet = restFact({ stepWord: 'turn', day: false, ruleWords: null, groups: [{ group: 1, name: 'Group 1', open: false, stepsLeft: 4 }, { group: 2, name: 'Group 2', open: false, stepsLeft: 3 }] });
    expect(quiet).toMatchObject({ value: 'In 3 turns', sub: 'Group 2 first. Group 1: in 4 turns.', state: 'quiet' });
  });

  // Purpose: the rest rule's small line is its length in its period, in numerals.
  it('words the rest rule', () => {
    expect(restEveryWords({ every: { value: 6, unit: 'turns' }, length: { value: 1, unit: 'turn' } })).toBe('1 turn in 6.');
    expect(restEveryWords({ every: { value: 6, unit: 'days' }, length: null })).toBe('Every 6 days.');
    expect(restEveryWords(null)).toBeNull();
  });

  // Purpose: the encounter check fact says when it is rolled on one line and its chance with its die, named by its own name.
  it('states the encounter check', () => {
    const chance = { die: 'd6', on: [1] };
    expect(checkFact({ name: null, eachMove: true, every: null, chance, fallbackUnit: 'turn' })).toMatchObject({ label: 'Encounter check', value: 'On every move', sub: '1 in 6', die: 'd6', state: 'quiet' });
    expect(checkFact({ name: 'Wandering things', eachMove: false, every: { value: 2, unit: 'turns' }, chance: null, fallbackUnit: 'turn' })).toMatchObject({ label: 'Wandering things', value: 'Every 2 turns', sub: null, die: null });
  });

  // Purpose (G-27, dg-3, dg-17 finding 1): at a place whose "none" is in force the tile reads "None here" with the
  // small line "Its own rule.": no die, and no place name, so a long name is never cut at 375 px.
  it('states a place with no encounters', () => {
    expect(noneCheckFact()).toMatchObject({ id: 'check', label: 'Encounter check', value: 'None here', sub: 'Its own rule.', die: null, state: 'quiet', warn: false });
  });

  // Purpose (SB8; #1680's hand-off to #1670): where the GM's Encounters switch holds the check back, the words name the
  // switch, not a rule of the place's own.
  it('says when encounters are switched off there', () => {
    expect(noneCheckFact(true)).toMatchObject({ id: 'check', value: 'Off here', sub: 'Encounters are switched off for this place.', die: null, state: 'quiet' });
  });

  // Purpose (G-27 piece B): a player's tap on that tile reads the GM's words, with the place as the player knows it
  // (its whole name, which the tile leaves out): "None here. Worn steps' own rule."
  it('says whose rule it is in the pop-up, by the name the player knows', () => {
    expect(noneSheetLines('Worn steps')).toEqual([{ label: 'None here.', words: 'Worn steps’ own rule.' }]);
    expect(noneSheetLines('The Quay')).toEqual([{ label: 'None here.', words: 'The Quay’s own rule.' }]);
  });
});

describe("the town's and downtime's top (S5)", () => {
  // Purpose: the town's top shows only with no expedition open in adventure time; downtime's only in downtime.
  it('decides the town top and the downtime top in one place each', () => {
    expect(showsTownTop({ expedition: null, campaignMode: 'adventure' })).toBe(true);
    expect(showsTownTop({ expedition: { id: 'x' }, campaignMode: 'adventure' })).toBe(false);
    expect(showsTownTop({ expedition: null, campaignMode: 'downtime' })).toBe(false);
    expect(showsDowntimeTop({ expedition: null, campaignMode: 'downtime' })).toBe(true);
    expect(showsDowntimeTop({ expedition: { id: 'x' }, campaignMode: 'downtime' })).toBe(false);
    expect(showsDowntimeTop({ expedition: null, campaignMode: 'adventure' })).toBe(false);
  });

  // Purpose: the town's step has its own words, whatever the step's length (ic-5).
  it('reads Advance time', () => {
    expect(TOWN_STEP_LABEL).toBe('Advance time');
  });

  // Purpose: the part of the day says now and next, and its tap is said as Advance time; the date line's words end in a stop.
  it('says the part of the day and the next', () => {
    expect(partOfDayFact('morning', 'afternoon')).toMatchObject({ id: 'part', label: 'Part of the day', value: 'Morning', sub: 'Afternoon comes next.', state: 'quiet', tap: 'Advance time' });
    expect(partOfDayFact('night', 'morning')).toMatchObject({ value: 'Night', sub: 'Morning comes next.' });
    expect(partOfDayWords('afternoon')).toBe('Afternoon.');
  });

  // Purpose: the Depart sheet starts on the GM's pick, else the newest expedition's mode, else the setting's first.
  it("starts the sheet on the GM's pick, else the last mode, else the first", () => {
    const modes = [{ id: 'quay' }, { id: 'cellars' }];
    expect(departModeOf(modes, 'cellars', 'quay')?.id).toBe('cellars');
    expect(departModeOf(modes, null, 'cellars')?.id).toBe('cellars');
    expect(departModeOf(modes, 'gone', 'gone')?.id).toBe('quay');
    expect(departModeOf([], null, null)).toBeUndefined();
  });

  // fno-1 (Francis, "A", 2026-11-15): the Depart sheet starts on the town way when no expedition has ever been started
  // and whenever the party is in a settlement; the GM's own pick still wins. The town way is a mode whose step is a part
  // of the day (07 Settlements). Invented modes: "Lantern crawl" by turns, "Market rounds" by parts of the day.
  const crawl = { id: 'crawl', step: { value: 1, unit: 'turn' } };
  const rounds = { id: 'rounds', step: { value: 1, unit: 'partOfDay' } };
  const trek = { id: 'trek', step: { value: 1, unit: 'day' } };

  // Purpose: a campaign that has never started an expedition opens the Depart sheet on the town way, not the setting's first mode.
  it('starts on the town way when no expedition was ever started', () => {
    expect(departSheetModeOf([crawl, rounds, trek], { picked: null, last: null, inSettlement: false })?.id).toBe('rounds');
  });

  // Purpose: once an expedition has been started, outside a settlement the sheet starts on the newest expedition's mode, as before.
  it('keeps the last mode outside a settlement once an expedition was started', () => {
    expect(departSheetModeOf([crawl, rounds, trek], { picked: null, last: 'trek', inSettlement: false })?.id).toBe('trek');
  });

  // Purpose: a party in a settlement opens the sheet on the town way even when the last expedition used another mode.
  it('starts on the town way while the party is in a settlement', () => {
    expect(departSheetModeOf([crawl, rounds, trek], { picked: null, last: 'crawl', inSettlement: true })?.id).toBe('rounds');
  });

  // Purpose: the GM's own pick on the sheet always wins over the town way.
  it("keeps the GM's pick over the town way", () => {
    expect(departSheetModeOf([crawl, rounds, trek], { picked: 'crawl', last: null, inSettlement: true })?.id).toBe('crawl');
  });

  // Purpose: a setting with no town way falls back to today's rule (the last mode, else the first).
  it('falls back to the last mode, else the first, without a town way', () => {
    expect(departSheetModeOf([crawl, trek], { picked: null, last: null, inSettlement: true })?.id).toBe('crawl');
    expect(departSheetModeOf([crawl, trek], { picked: null, last: 'trek', inSettlement: true })?.id).toBe('trek');
    expect(departSheetModeOf([], { picked: null, last: null, inSettlement: false })).toBeUndefined();
  });

  // Purpose: "parts of the day" (plural) also reads as the town way, and the first such mode is the one taken.
  it('takes the first mode whose step is a part of the day', () => {
    const evening = { id: 'evening', step: { value: 2, unit: 'partsOfDay' } };
    expect(departSheetModeOf([crawl, evening, rounds], { picked: null, last: null, inSettlement: false })?.id).toBe('evening');
  });

  // Point to point (plan scene-point-to-point, piece B8; p2p-6): offered beside the setting's modes (`methodsOf`).
  // Purpose: given the methods, the Depart sheet can start on point to point (the GM's pick, or the method of the
  // newest expedition), while the town's own current mode, read from the setting's modes alone, never becomes it.
  it('starts the sheet on point to point when it is picked or was the last method', () => {
    const modes = readExploration([{ exploration: { modes: [crawl, trek] } }]).modes;
    const methods = methodsOf(modes);
    expect(departSheetModeOf(methods, { picked: POINT_TO_POINT_ID, last: 'trek', inSettlement: false })?.id).toBe(POINT_TO_POINT_ID);
    expect(departSheetModeOf(methods, { picked: null, last: POINT_TO_POINT_ID, inSettlement: false })?.id).toBe(POINT_TO_POINT_ID);
    expect(departSheetModeOf(methods, { picked: 'crawl', last: POINT_TO_POINT_ID, inSettlement: false })?.id).toBe('crawl');
    // Point to point's step is never a part of the day: it is not the town way.
    expect(departSheetModeOf(methods, { picked: null, last: null, inSettlement: true })?.id).toBe('crawl');
    expect(departModeOf(modes, null, POINT_TO_POINT_ID)?.id).toBe('crawl');
  });

  // Purpose: the party is in a settlement only when every group between expeditions stands at a settlement place (marked
  // a settlement, Safe or Hostile); a group at an ordinary place, a group with no place, or no groups at all is not.
  it('reads the party as in a settlement only when every group is at one', () => {
    const town = { settlement: { size: 'small', population: null }, safety: null };
    const safe = { settlement: null, safety: 'safe' as const };
    const ford = { settlement: null, safety: null };
    expect(partyInSettlement([{ place: town }, { place: safe }])).toBe(true);
    expect(partyInSettlement([{ place: town }, { place: ford }])).toBe(false);
    expect(partyInSettlement([{ place: town }, { place: null }])).toBe(false);
    expect(partyInSettlement([])).toBe(false);
  });
});

describe('the Depart sheet of p2p-5 (plan scene-point-to-point B7; page 24, DP1)', () => {
  const place = (entryId: string, name: string, type: string, parentId: string | null, more: Partial<PackPlace> = {}): PackPlace => ({
    packId: 'pack-isle',
    packName: 'Saltwick Isle',
    packKind: 'adventure',
    entryId,
    name,
    type,
    parentId,
    key: null,
    hex: null,
    settlement: false,
    terrain: null,
    ...more,
  });
  const isle = place('isle', 'Saltwick Island', 'region', null);
  const harbour = place('harbour', 'The Drowned Harbour', 'area', 'isle');
  const anchorage = place('anchorage', 'The Anchorage', 'location', 'harbour');
  const jetty = place('jetty', 'The Jetty', 'location', 'harbour', { key: '1' });
  const steps = place('steps', 'The Jetty Steps', 'location', 'jetty');
  const beach = place('beach', 'The Shingle Beach', 'area', 'isle');
  const landing = place('landing', 'The Landing', 'location', 'beach');
  const hex = place('hex-0412', 'Oath Isle', 'location', 'isle', { hex: '0412', key: '0412' });
  const room = place('vault', 'The Vault', 'room', 'harbour');
  const lone = place('rock', 'The Lone Rock', 'location', null);
  const crawl = { id: 'crawl', name: 'Crawl', step: { value: 1, unit: 'turn' } };
  const trek = { id: 'trek', name: 'Trek', step: { value: 1, unit: 'day' } };
  const rounds = { id: 'rounds', step: { value: 1, unit: 'partOfDay' } };

  // Purpose: only a Location fills in a method, Point to point; a hex, a room, an Area or no place gives none.
  it('a Location gives Point to point; any other place gives none', () => {
    expect(placeMethodOf(anchorage)).toBe(POINT_TO_POINT_ID);
    for (const other of [hex, room, harbour, isle, null, undefined]) expect(placeMethodOf(other)).toBeNull();
  });

  // Purpose (FX2-13, 72-G1): the line under the method says the method is the place's own way in and which kind of
  // pack gave it; a name keeps its own "The" (words rule 13) and takes the mark alone after a final s.
  it('says where a method a pack gave came from', () => {
    const steps = place('steps', 'The Drowned Steps', 'location', 'harbour');
    expect(departSourceLine('Point to point', steps)).toBe('Point to point is The Drowned Steps’ own way in, from the adventure.');
    expect(departSourceLine('Point to point', anchorage)).toBe('Point to point is The Anchorage’s own way in, from the adventure.');
    expect(departSourceLine('By boat', { ...anchorage, packKind: 'setting', packName: 'Fen Almanac' })).toBe('By boat is The Anchorage’s own way in, from the setting.');
    expect(departSourceLine('By boat', { ...anchorage, packKind: 'homebrew', packName: 'Fen Almanac' })).toBe('By boat is The Anchorage’s own way in, from Fen Almanac.');
  });

  // Purpose: the pick (the GM's tap, or the one the place filled in) shows at once, before Where? too; with none, the
  // method is unset until a place is picked, then today's start (the town way where nothing was started before, else
  // the newest expedition's way).
  it('shows the pick at once; else unset until a place is picked, then the start of fno-1', () => {
    const methods = methodsOf(readExploration([{ exploration: { modes: [crawl, trek] } }]).modes);
    expect(departMethodOf(methods, { picked: null, placed: false, last: 'trek', inSettlement: false })).toBeNull();
    expect(departMethodOf(methods, { picked: 'crawl', placed: false, last: 'trek', inSettlement: false })?.id).toBe('crawl');
    expect(departMethodOf(methods, { picked: POINT_TO_POINT_ID, placed: true, last: 'trek', inSettlement: false })?.id).toBe(POINT_TO_POINT_ID);
    expect(departMethodOf(methods, { picked: null, placed: true, last: 'trek', inSettlement: false })?.id).toBe('trek');
    expect(departMethodOf([crawl, rounds], { picked: null, placed: true, last: null, inSettlement: false })?.id).toBe('rounds');
    expect(departMethodOf([], { picked: null, placed: true, last: null, inSettlement: false })).toBeNull();
  });

  // Purpose: Where? lists only Locations, each under its Area's name, the groups in the pack's own order; a Location
  // inside a Location stays in its Area's group (in the Locations' order, Q1: no number first); an Area, a Region, a hex
  // or a room is never a row.
  it('groups Locations under their Area, in the pack tree order', () => {
    const groups = departLocationGroups([isle, harbour, anchorage, jetty, steps, room, beach, landing, hex]);
    expect(groups.map((g) => [g.name, g.locations.map((p) => p.name)])).toEqual([
      ['The Drowned Harbour', ['The Anchorage', 'The Jetty Steps', 'The Jetty']],
      ['The Shingle Beach', ['The Landing']],
    ]);
    expect(departAreaName([isle, harbour, jetty, steps], steps)).toBe('The Drowned Harbour');
    expect(departAreaName([isle, harbour, room], room)).toBeNull();
  });

  // Purpose (Q1, F1 a): a group's Locations have the ones with no map number first, in the pack's order, then by number
  // as numbers (0 before 1, 2 before 10); a Location inside a numbered Location takes its own number's place.
  it("orders each group's Locations by map number, those with none first", () => {
    const shed = place('shed', 'The Shed', 'location', 'harbour', { key: '10' });
    const wreck = place('wreck', 'The Wreck', 'location', 'harbour', { key: '2' });
    const zero = place('zero', 'The Breakwater', 'location', 'harbour', { key: '0' });
    const inner = place('inner', 'The Inner Steps', 'location', 'jetty', { key: '3' });
    const groups = departLocationGroups([isle, harbour, shed, jetty, inner, wreck, anchorage, steps, zero]);
    expect(groups.map((g) => g.locations.map((p) => p.name))).toEqual([['The Anchorage', 'The Jetty Steps', 'The Breakwater', 'The Jetty', 'The Wreck', 'The Inner Steps', 'The Shed']]);
  });

  // Purpose: a Location with no Area above it heads its group with the nearest place above it, else the pack's name;
  // packs with no Locations give no groups (the sheet then keeps today's picker); a loop in a pack ends the walk.
  it('falls back to the place above, then the pack, and gives nothing without Locations', () => {
    const cove = place('cove', 'Smugglers’ Cove', 'location', 'isle');
    expect(departLocationGroups([isle, cove, lone]).map((g) => [g.name, g.locations.map((p) => p.name)])).toEqual([
      ['Saltwick Island', ['Smugglers’ Cove']],
      ['Saltwick Isle', ['The Lone Rock']],
    ]);
    expect(departLocationGroups([isle, harbour, room, hex])).toEqual([]);
    expect(departLocationGroups([])).toEqual([]);
    const a = place('a', 'Loop A', 'location', 'b');
    const b = place('b', 'Loop B', 'area', 'a');
    // The loop's places are no pack's roots, so the walk never reaches them; the rest still lists, and nothing hangs.
    expect(departLocationGroups([a, b, anchorage]).flatMap((g) => g.locations.map((p) => p.name))).toEqual(['The Anchorage']);
  });

  // Purpose (sf-2, ⚑ 10): the group that starts open is the Area of the newest place played that a group lists (a
  // Location's Area, or an Area stood at before p2p-2), skipping a typed place or one no group lists; else the first.
  it('opens the Area last played, else the first', () => {
    const all = [isle, harbour, anchorage, jetty, beach, landing, room, lone];
    const groups = departLocationGroups(all);
    const visit = (p: PackPlace | null) => ({ pack: p ? { packId: p.packId, entryId: p.entryId, type: p.type, parentId: p.parentId ?? '', key: p.key ?? '' } : null });
    expect(departOpenGroup(groups, all, [visit(null), visit(room), visit(landing), visit(jetty)])).toBe('pack-isle:beach');
    expect(departOpenGroup(groups, all, [visit(harbour)])).toBe('pack-isle:harbour');
    expect(departOpenGroup(groups, all, [visit(lone)])).toBe('pack:pack-isle');
    expect(departOpenGroup(groups, all, [])).toBe('pack-isle:harbour');
    expect(departOpenGroup([], all, [visit(jetty)])).toBeNull();
  });

  // Purpose (the review of #124): reopened with a Location ticked, its Area opens, not the Area last played; a
  // ticked place no group lists leaves the Area last played open.
  it("opens the ticked Location's Area first", () => {
    const all = [isle, harbour, anchorage, jetty, beach, landing, room, lone];
    const groups = departLocationGroups(all);
    const visit = (p: PackPlace) => ({ pack: { packId: p.packId, entryId: p.entryId, type: p.type, parentId: p.parentId ?? '', key: p.key ?? '' } });
    expect(departOpenGroup(groups, all, [visit(jetty)], landing)).toBe('pack-isle:beach');
    expect(departOpenGroup(groups, all, [visit(landing)], room)).toBe('pack-isle:beach');
    expect(departOpenGroup(groups, all, [visit(landing)], null)).toBe('pack-isle:beach');
  });

  // Purpose (sf-2; DP3 B): a row's Area at its right is its Area, else the place above it, else the pack's name.
  it("names a row's Area, else the place above, else the pack", () => {
    const all = [isle, harbour, jetty, steps, hex, lone];
    expect(departAreaOf(all, steps)).toBe('The Drowned Harbour');
    expect(departAreaOf(all, hex)).toBe('Saltwick Island');
    expect(departAreaOf(all, lone)).toBe('Saltwick Isle');
  });
});

describe("a player's tap on a fact (plan dec-9-the-players-scene P10; page 18, PL8)", () => {
  // Purpose: the Light pop-up lists each lit light with the time it has left, a light that never runs out by its name
  // alone, a group in the dark as "No light." and one with nothing lit as "Nothing lit."; groups are named only where
  // the player has more than one.
  it('says each light and its time left, the dark and nothing lit', () => {
    const lit = { group: 1, name: 'Group 1', dark: false, lights: [{ name: 'Ash’s torch', stepsLeft: 4 }, { name: 'Glow-worm jar', stepsLeft: null }] };
    expect(lightSheetLines([lit], 'turn')).toEqual([
      { label: 'Ash’s torch.', words: '4 turns left.' },
      { label: 'Glow-worm jar.', words: '' },
    ]);
    expect(lightSheetLines([{ group: 1, name: 'Group 1', dark: true, lights: [] }], 'turn')[0]!.label).toBe('No light.');
    expect(lightSheetLines([lit, { group: 2, name: 'Group 2', dark: false, lights: [] }], 'turn').map((l) => l.label)).toEqual(['Group 1: Ash’s torch.', 'Group 1: Glow-worm jar.', 'Group 2: Nothing lit.']);
  });

  // Purpose (pp-15, ⚑ 5 ruled A): the Light pop-up's rule is "The rule." a lit light type with `notes`, the words as the
  // pack writes them; none in the dark, with nothing lit, for a type with no notes or one the setting doesn't hold; one
  // line for two lights of one type; with two types each line is led by its type's name.
  it('gives "The rule." a lit light type with notes, and none without', () => {
    const types: Record<string, LightTypeRule> = {
      torch: { name: 'Torch', notes: ' Lights a 30-foot circle. ', packId: 'pack-fen' },
      lamp: { name: 'Reed lamp', notes: 'Lights a [[item:reed-oil|flask]]’s worth.', packId: 'pack-reed' },
      bare: { name: 'Glow-worm jar', notes: '', packId: 'pack-fen' },
      list: { name: 'Odd lamp', notes: ['Not words'], packId: 'pack-fen' },
    };
    const typeOf = (id: string) => types[id];
    const group = (lights: { name: string; stepsLeft: number | null; typeId?: string | null }[], dark = false) => ({ group: 1, name: 'Group 1', dark, lights });
    expect(lightRuleLines([group([{ name: 'Ash’s torch', stepsLeft: 4, typeId: 'torch' }, { name: 'Wren’s torch', stepsLeft: 2, typeId: 'torch' }])], typeOf)).toEqual([
      { label: 'The rule.', text: 'Lights a 30-foot circle.', home: 'pack-fen' },
    ]);
    expect(lightRuleLines([group([{ name: 'Ash’s torch', stepsLeft: 4, typeId: 'torch' }, { name: 'Wren’s reed lamp', stepsLeft: 2, typeId: 'lamp' }])], typeOf)).toEqual([
      { label: 'Torch: The rule.', text: 'Lights a 30-foot circle.', home: 'pack-fen' },
      { label: 'Reed lamp: The rule.', text: 'Lights a [[item:reed-oil|flask]]’s worth.', home: 'pack-reed' },
    ]);
    // None: in the dark, nothing lit, no type, a type with no notes or notes that aren't words, a type not held.
    expect(lightRuleLines([group([], true)], typeOf)).toEqual([]);
    expect(lightRuleLines([group([])], typeOf)).toEqual([]);
    const without = [
      { name: 'Ash’s torch', stepsLeft: 4, typeId: null },
      { name: 'Jar', stepsLeft: null, typeId: 'bare' },
      { name: 'Odd', stepsLeft: 1, typeId: 'list' },
      { name: 'Gone', stepsLeft: 1, typeId: 'unknown' },
      { name: 'Old', stepsLeft: 1 },
    ];
    expect(lightRuleLines([group(without)], typeOf)).toEqual([]);
    // A type with notes beside ones without is the only type: no name before its line.
    expect(lightRuleLines([group([...without, { name: 'Ash’s torch', stepsLeft: 4, typeId: 'torch' }])], typeOf).map((l) => l.label)).toEqual(['The rule.']);
  });

  // Purpose (the audit of #86, Francis's pick 5): a group in the dark reads "No light." then "Nobody in the group has a
  // light lit, so they are in darkness. Light one from a pack.", with no bracket after it.
  it('says the dark in plain words, with no bracket', () => {
    expect(lightSheetLines([{ group: 1, name: 'Group 1', dark: true, lights: [] }], 'turn')).toEqual([
      { label: 'No light.', words: 'Nobody in the group has a light lit, so they are in darkness. Light one from a pack.' },
    ]);
  });

  // Purpose: the Rest pop-up says when the next rest falls, whole; the small line that only repeats the rule is left
  // to "The rule", and one that says more ("You pushed on.") stays.
  it('says when the next rest falls', () => {
    const rule = 'One turn in six.';
    expect(restSheetLines(restFact({ groups: [{ group: 1, name: 'Group 1', open: false, stepsLeft: 4 }], ruleWords: rule, stepWord: 'turn', day: false })!, rule)).toEqual([{ label: 'Next.', words: 'In 4 turns.' }]);
    expect(restSheetLines(restFact({ groups: [{ group: 1, name: 'Group 1', open: false, stepsLeft: 4 }], ruleWords: rule, stepWord: 'turn', day: false, pushedOn: true })!, rule)).toEqual([{ label: 'Next.', words: 'Rest due. You pushed on.' }]);
  });

  // Purpose: the Encounter check pop-up says when it is rolled and its chance; a check with no chance has no chance line.
  it('says when the check is rolled and its chance', () => {
    const fact = checkFact({ name: null, eachMove: true, every: null, chance: { die: 'd6', on: [1] }, fallbackUnit: 'turn' });
    expect(checkSheetLines(fact)).toEqual([
      { label: 'When.', words: 'On every move.' },
      { label: 'Chance.', words: '1 in 6.' },
    ]);
    expect(checkSheetLines(checkFact({ name: null, eachMove: true, every: null, chance: null, fallbackUnit: 'turn' }))).toHaveLength(1);
  });

  // Purpose: a rule shows the pack's words and then its page as the setting's; with no words there is no rule at all,
  // not even a source line.
  it('ends a rule with its source, and has none without words', () => {
    expect(settingRule(['The party rests one turn in every six.'], 'Fen Rules, p. 50')).toEqual([
      { kind: 'p', lead: '', text: 'The party rests one turn in every six.' },
      { kind: 'source', text: 'From your setting: Fen Rules, p. 50' },
    ]);
    expect(settingRule([null], 'Fen Rules, p. 50')).toEqual([]);
  });

  // Purpose: the check's words a player reads are the note of the procedure step that runs it, and only while the rules
  // set opens its procedures to players; the check's own note (the GM's) is never among them.
  it('reads the check step’s words only where the procedures are open to players', () => {
    const [mode] = readExploration([
      {
        exploration: {
          playerReadable: true,
          modes: [
            {
              id: 'creep',
              name: 'Creeping',
              step: { value: 1, unit: 'turn' },
              procedure: [{ id: 'wander-step', name: 'Wandering', kind: 'check', checkId: 'wander', note: 'The GM rolls for what wanders the fen.', source: 'Fen Rules, p. 40' }],
              checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, note: 'Only the GM reads this.' }],
            },
          ],
        },
      },
    ]).modes;
    expect(checkRule(mode!, 'wander', true)).toEqual([
      { kind: 'p', lead: '', text: 'The GM rolls for what wanders the fen.' },
      { kind: 'source', text: 'From your setting: Fen Rules, p. 40' },
    ]);
    expect(checkRule(mode!, 'wander', false)).toEqual([]);
    expect(JSON.stringify(checkRule(mode!, 'wander', true))).not.toContain('Only the GM');
  });
});

describe("the GM's Light tile (GP5 #1389; pp93-1, frames 93-21; seam 4)", () => {
  // Invented lights and lengths (hard rule 2): a reed lamp of 30 turns, a rushlight of 5.
  const lantern = { name: 'Wren’s reed lamp', light: 'Reed lamp', carrier: 'Wren', stepsLeft: 22, fraction: 22 / 30, typeId: 'reed-lamp' };
  const torch = { name: 'Ash’s rushlight', light: 'Rushlight', carrier: 'Ash', stepsLeft: 4, fraction: 4 / 5, typeId: 'rushlight' };
  const lastTorch = { name: 'Moss’s rushlight', light: 'Rushlight', carrier: 'Moss', stepsLeft: 1, fraction: 1 / 5, typeId: 'rushlight' };

  // Purpose: while anyone in the group carries a lit light the tile is lit, its spoken name counts the lights, and the
  // pop-up lists each light with its carrier, the share of its burn left and its turns left.
  it('is lit while a light burns, and lists each light', () => {
    const tile = lightTileOf({ group: 1, name: 'Group 1', dark: false, lights: [lantern, torch] }, 'turn');
    expect(tile.state).toBe('lit');
    expect(tile.label).toBe('Light: the party has 2 lit lights. Show them');
    expect(tile.title).toBe('Lights in the party');
    expect(tile.rows).toEqual([
      { name: 'Reed lamp', carrier: 'Wren', fraction: 22 / 30, endless: false, words: '22 turns left', last: false, lit: true },
      { name: 'Rushlight', carrier: 'Ash', fraction: 4 / 5, endless: false, words: '4 turns left', last: false, lit: true },
    ]);
    expect(lightTileOf({ group: 1, name: 'Group 1', dark: false, lights: [torch] }, 'turn').label).toBe('Light: the party has 1 lit light. Show them');
  });

  // Purpose: a light on its last turn says "Last turn", marked so the GM can warn its carrier; a light that never runs out "burns on".
  it('marks the last turn, and a light that burns on', () => {
    const tile = lightTileOf({ group: 1, name: 'Group 1', dark: false, lights: [lastTorch, { ...lantern, stepsLeft: null, fraction: null }] }, 'turn');
    expect(tile.rows[0]).toMatchObject({ name: 'Rushlight', carrier: 'Moss', words: 'Last turn', last: true });
    expect(tile.rows[1]).toMatchObject({ name: 'Reed lamp', words: 'burns on', endless: true, last: false });
  });

  // Purpose: with no light in the group the tile is dark, says so in its spoken name and title, says what it means,
  // and lists each light that is out or burnt out (an empty ring) so the GM knows why.
  it('is dark with no light, and says why', () => {
    const tile = lightTileOf(
      {
        group: 1,
        name: 'Group 1',
        dark: true,
        lights: [],
        unlit: [
          { light: 'Reed lamp', carrier: 'Wren', why: 'out' },
          { light: 'Rushlight', carrier: 'Ash', why: 'burnt' },
          { light: 'Spark of the Fen', carrier: 'Moss', why: 'ended' },
        ],
      },
      'turn',
    );
    expect(tile.state).toBe('dark');
    expect(tile.label).toBe('Light: no light in the party. Show why');
    expect(tile.title).toBe('No light in the party');
    expect(tile.rows.map((r) => [r.name, r.carrier, r.words, r.fraction, r.lit])).toEqual([
      ['Reed lamp', 'Wren', 'out', 0, false],
      ['Rushlight', 'Ash', 'burnt out', 0, false],
      ['Spark of the Fen', 'Moss', 'ended', 0, false],
    ]);
    expect(tile.dark).toBe(NO_LIGHT_WORDS);
  });

  // Purpose: a light put out and a burnt-out one after the lit ones, in a group that is still lit; no darkness words while lit.
  it('lists the lights that are out after the lit ones', () => {
    const tile = lightTileOf({ group: 1, name: 'Group 1', dark: false, lights: [torch], unlit: [{ light: 'Reed lamp', carrier: 'Wren', why: 'out' }] }, 'turn');
    expect(tile.state).toBe('lit');
    expect(tile.rows.map((r) => r.words)).toEqual(['4 turns left', 'out']);
    expect(tile.dark).toBeNull();
  });

  // Purpose: the tile reads one group only (a split party: the page's group), so another group's light never lights it.
  it('reads only the page’s group of a split party', () => {
    const groups = [
      { group: 1, name: 'Group 1', dark: false, lights: [torch] },
      { group: 2, name: 'Group 2', dark: true, lights: [], unlit: [{ light: 'Reed lamp', carrier: 'Wren', why: 'burnt' as const }] },
    ];
    const second = lightTileOf(groups.find((g) => g.group === 2)!, 'turn');
    expect(second.state).toBe('dark');
    expect(second.rows.map((r) => r.carrier)).toEqual(['Wren']);
    expect(lightTileOf(groups[0]!, 'turn').rows.map((r) => r.carrier)).toEqual(['Ash']);
  });

  // Purpose (gpp-18): nothing lit and nobody in the dark (a day mode in daylight) reads as no light in the quiet look,
  // not the dark one, with no darkness words; the same group in the dark takes the dark look.
  it('reads no light in daylight in the quiet look, without the darkness words', () => {
    const tile = lightTileOf({ group: 1, name: 'Group 1', dark: false, lights: [] }, 'day');
    expect(tile.state).toBe('quiet');
    expect(tile.label).toBe('Light: no light in the party. Show why');
    expect(tile.rows).toEqual([]);
    expect(tile.dark).toBeNull();
    expect(lightTileOf({ group: 1, name: 'Group 1', dark: true, lights: [] }, 'day').state).toBe('dark');
  });

  // Purpose: the turns left count in the mode’s own step word ("3 days left", "Last day").
  it('counts in the mode’s step', () => {
    const tile = lightTileOf({ group: 1, name: 'Group 1', dark: false, lights: [{ ...torch, stepsLeft: 3 }, { ...lastTorch }] }, 'day');
    expect(tile.rows.map((r) => r.words)).toEqual(['3 days left', 'Last day']);
  });
});

describe('why a light not lit now is listed on the Light tile of the GM (unlitWhy; review of PR 1405, finding 6)', () => {
  const item = { outAt: null, litAt: null, leftSeconds: null, lineId: 'line-rush', spellId: null };

  // Purpose: a light the database marked burnt out (outAt set) reads "burnt", whatever it kept.
  it('burnt out when the database marked it', () => {
    expect(unlitWhy({ ...item, outAt: 3000 })).toBe('burnt');
  });

  // Purpose: a light whose time ran out before the clock's move reached the database (litAt still set, no outAt) reads "burnt".
  it('burnt out when it is still marked lit but no longer burns', () => {
    expect(unlitWhy({ ...item, litAt: 0 })).toBe('burnt');
  });

  // Purpose: a spell's light (no item line, a spell id) that ran out reads "ended", not burnt out.
  it('ended for the light of a spell', () => {
    expect(unlitWhy({ ...item, lineId: null, spellId: 'spell-glimmer', outAt: 3000 })).toBe('ended');
    expect(unlitWhy({ ...item, lineId: null, spellId: 'spell-glimmer', litAt: 0 })).toBe('ended');
  });

  // Purpose: a light put out keeps its time left and reads "out".
  it('out when put out with time kept', () => {
    expect(unlitWhy({ ...item, leftSeconds: 1800 })).toBe('out');
  });

  // Purpose: a row never lit (no time kept, never out) is no light to list.
  it('null for a row never lit', () => {
    expect(unlitWhy(item)).toBeNull();
  });

  // Purpose: the order of the rules: burnt out is tried before put out, so a row that says both (burnt marks and time
  // kept) reads "burnt" where the "out" rule alone would read "out"; likewise a spell's light reads "ended".
  it('burnt out wins over put out when the row says both', () => {
    expect(unlitWhy({ ...item, outAt: 3000, leftSeconds: 1800 })).toBe('burnt');
    expect(unlitWhy({ ...item, litAt: 0, leftSeconds: 1800 })).toBe('burnt');
    expect(unlitWhy({ ...item, lineId: null, spellId: 'spell-glimmer', outAt: 3000, leftSeconds: 1800 })).toBe('ended');
  });
});
