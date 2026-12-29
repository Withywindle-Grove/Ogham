// The one list of cases for the weather that a campaign's rules sets give together (#2416; docs/specs/big-test-repairs.md,
// BT10 and "Shapes that the packs in use hold today"): the app's reader runs it in src/modules/expedition/
// joinedRules.test.ts, and the app and the database (private.weather_now) run it side by side in
// supabase/tests/weather-2416-any-pack.test.ts, so the two joins can't part. Every rule in the order has a case where the
// wrong order gives another answer. Three days into the expedition, in the season of the thaw. Invented packs.
import { FALLBACK_MODES, modeById, readExploration } from '../modules/expedition/modes.ts';
import { timeUnits } from '../modules/expedition/clock.ts';
import { weatherNow } from '../modules/expedition/procedure.ts';
import { wayOfExploring, type WayOfExploring } from '../modules/expedition/wayOfExploring.ts';

const DAY = 86_400;
/** The clock in every case. */
export const JOINED_WEATHER_AT = 3 * DAY;
/** When weather that is rolled once a day began: the last dawn before that, a quarter into its day (#2464), in days. */
const DAWN = 2.25;

/** One of the campaign's packs, lowest first. */
export interface JoinedWeatherPack {
  rules: Record<string, unknown>;
  /** Its optional rule "weather-effects", with this default. */
  option?: 'on' | 'off';
  /** The choices stored on its link. */
  choices?: Record<string, string>;
}

export interface JoinedWeatherCase {
  name: string;
  packs: JoinedWeatherPack[];
  /** The expedition's method. */
  mode: string;
  /** The way the party's place is explored; absent: the party is at no place. */
  way?: WayOfExploring;
  /** The table to roll and when that weather began, in days; null: no weather. */
  due: { table: string; from: number } | null;
}

const step = { id: 'wind', name: 'The wind', kind: 'roll', icon: 'weather', tableId: 'wind' };
const modes = [
  { id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, procedure: [], checks: [] },
  { id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, procedure: [], checks: [] },
  { id: 'row', name: 'Rowing', step: { value: 1, unit: 'day' }, procedure: [step], checks: [] },
];
/** The setting: ways of exploring, a wind on the water, no weather of its own. */
const reach = { id: 'reach', name: 'Reach rules', exploration: { modes } };
const tables = { thaw: 'thaw-sky', frost: 'frost-sky', gloam: 'gloam-sky' };
/** The homebrew rules that extend it, with seasons and weather and no ways of exploring. */
export const joiningRules = {
  id: 'reach-weather',
  name: 'Reach weather',
  extends: 'reach',
  seasons: [{ id: 'thaw', name: 'Thaw' }, { id: 'frost', name: 'Frost' }],
  specialSeasons: [
    { id: 'gloam', name: 'Gloam', source: 'p. 4', start: { text: 'At a new moon.', chance: { die: 'd20', on: [1] }, length: { roll: '1d6', unit: 'day' } }, weatherTableId: 'gloam-sky' },
    { id: 'longmist', name: 'Longmist', source: 'p. 4', start: { text: 'At first frost.', length: { value: 3, unit: 'day' } }, weatherFrom: 'frost', effects: 'Sound carries far.' },
  ],
  weather: { rollEvery: { value: 1, unit: 'day' }, tables, tags: { wet: { name: 'Wet', note: 'Tinder is damp.' } }, source: 'p. 5' },
};
const twoDays = { value: 2, unit: 'day' };
const thaw = { table: 'thaw-sky', from: DAWN };
const base = (weather: Record<string, unknown>) => ({ rules: { ...reach, weather } });
const over = (weather: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ rules: { id: 'over', extends: 'reach', weather, ...more } });

/** Every table that a case names. */
export const JOINED_WEATHER_TABLES = ['thaw-sky', 'frost-sky', 'gloam-sky', 'low-sky', 'own-sky', 'wind'];

export const JOINED_WEATHER_CASES: JoinedWeatherCase[] = [
  { name: 'no pack with weather: none', packs: [{ rules: reach }], mode: 'trudge', due: null },
  { name: 'rules that extend the setting give it their weather', packs: [{ rules: reach }, { rules: joiningRules }], mode: 'trudge', due: thaw },
  { name: 'also from point to point', packs: [{ rules: reach }, { rules: joiningRules }], mode: 'app:point-to-point', due: thaw },
  { name: 'also in the plain ways, where no pack has ways of exploring', packs: [{ rules: { id: 'reach' } }, { rules: joiningRules }], mode: 'wilderness', due: thaw },
  { name: 'a pack under the setting gives it weather, with no `extends`', packs: [{ rules: { id: 'low', weather: { tables: { any: 'low-sky' } } } }, { rules: reach }], mode: 'trudge', due: { table: 'low-sky', from: DAWN } },
  { name: 'on the water the wind stays, rolled as often as the weather', packs: [{ rules: reach }, { rules: joiningRules }], mode: 'row', due: { table: 'wind', from: DAWN } },
  { name: 'on the water with no weather: the wind at each step, as before', packs: [{ rules: reach }], mode: 'row', due: { table: 'wind', from: DAWN } },

  // Field by field.
  { name: 'joined: the beat of the rules on top, the table below them', packs: [base({ tables: { thaw: 'low-sky' } }), over({ rollEvery: twoDays })], mode: 'trudge', due: { table: 'low-sky', from: 2 } },
  { name: 'joined: the table on top, the beat below', packs: [base({ tables: { thaw: 'low-sky' }, rollEvery: twoDays }), over({ tables: { thaw: 'thaw-sky' } })], mode: 'trudge', due: { table: 'thaw-sky', from: 2 } },
  { name: 'joined: a table for another season leaves this one', packs: [base({ tables: { thaw: 'low-sky' } }), over({ tables: { frost: 'frost-sky' } })], mode: 'trudge', due: { table: 'low-sky', from: DAWN } },
  { name: 'rules that extend nothing below them take the whole place', packs: [base({ tables: { thaw: 'low-sky' }, rollEvery: twoDays }), { rules: { id: 'over', weather: { tables: { any: 'thaw-sky' } } } }], mode: 'trudge', due: thaw },
  { name: 'of three packs the last wins', packs: [{ rules: reach }, over({ tables: { thaw: 'low-sky' } }), { rules: joiningRules }], mode: 'trudge', due: thaw },
  { name: 'of two rules sets with one id only the higher is read', packs: [base({ tables: { any: 'low-sky' } }), { rules: reach }], mode: 'trudge', due: null },

  // The option.
  { name: 'the option on by a choice: its weather joins', packs: [{ rules: reach }, { rules: { id: 'over', extends: 'reach', byOption: { 'weather-effects=on': { weather: joiningRules.weather } } }, option: 'off', choices: { 'weather-effects': 'on' } }], mode: 'trudge', due: thaw },
  { name: 'the option off: it does not', packs: [{ rules: reach }, { rules: { id: 'over', extends: 'reach', byOption: { 'weather-effects=on': { weather: joiningRules.weather } } }, option: 'off' }], mode: 'trudge', due: null },
  { name: 'an option below, off, still switches the joined weather off', packs: [{ ...base({ tables: { any: 'low-sky' }, onlyWithOption: 'weather-effects' }), option: 'off' }, over({ tables: { thaw: 'thaw-sky' } })], mode: 'trudge', due: null },
  { name: 'an option on top takes the place of the one below, under either name', packs: [{ ...base({ tables: { any: 'thaw-sky' }, option: 'weather-effects=off' }), option: 'on' }, over({ onlyWithOption: 'weather-effects:on' })], mode: 'trudge', due: thaw },
  { name: 'a list of options: any of them', packs: [{ ...base({ tables: { any: 'thaw-sky' }, option: ['no-such-rule', 'weather-effects=on'] }), option: 'on' }], mode: 'trudge', due: thaw },

  // The way of exploring.
  { name: 'a way with its own weather keeps it', packs: [{ rules: { ...reach, exploration: { modes: [{ ...modes[1], weather: { tables: { any: 'own-sky' }, rollEvery: twoDays } }] } } }, { rules: joiningRules }], mode: 'trudge', due: { table: 'own-sky', from: 2 } },
  { name: 'in a dungeon: none', packs: [{ rules: reach }, { rules: joiningRules }], mode: 'delve', due: null },
  { name: 'begun in a dungeon, now outdoors: the day’s weather', packs: [{ rules: reach }, { rules: joiningRules }], mode: 'delve', way: 'wilderness', due: thaw },
  { name: 'begun outdoors, now in a dungeon: none', packs: [{ rules: reach }, { rules: joiningRules }], mode: 'trudge', way: 'dungeon', due: null },
  { name: 'a turn-by-turn way for point-to-point Areas is no dungeon', packs: [{ rules: { ...reach, exploration: { modes: [{ ...modes[0], forArea: 'pointToPoint' }] } } }, { rules: joiningRules }], mode: 'delve', due: thaw },
];

/** What the app has due in a case: the step of the weather, its start in seconds and the table to roll; null for none. */
export function joinedWeatherDue(c: JoinedWeatherCase, rulesSets: readonly Record<string, unknown>[], choices: Readonly<Record<string, string>>) {
  const rules = readExploration(rulesSets);
  const mode = modeById(rules.modes, c.mode) ?? modeById(FALLBACK_MODES, c.mode) ?? FALLBACK_MODES[0]!;
  const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
  const way = wayOfExploring({ chain: [], known: c.way ?? null, method: mode });
  return weatherNow({ rules, mode, way, units, startedAt: 0, now: JOINED_WEATHER_AT, situation: { choices, season: 'thaw' } });
}

/** The case's answer in the same shape as `due`. */
export const dueInDays = (now: ReturnType<typeof joinedWeatherDue>) => now && { table: now.tableId, from: now.startsAt / DAY };
