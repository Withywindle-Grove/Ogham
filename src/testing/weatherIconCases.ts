// The one list of cases for which icon a weather shows (#2459; std-29): the rolled row's own, else the first of its tags
// that names one, else none (the tile draws the cloud). The app's reader runs it in
// src/modules/expedition/weather.test.ts; scenarios/weatherIcons.scenario.ts rolls each row on the stand-in and on the
// real database. Every weather is invented.
import type { WeatherIcon } from '../modules/expedition/modes.ts';

export interface WeatherIconCase {
  what: string;
  /** The row's words, tags and icon, as a pack writes them. */
  row: { result: string; tags?: string[]; icon?: unknown };
  /** What the roll keeps of the row's own icon. */
  kept: WeatherIcon | null;
  /** What the weather shows; null: the cloud. */
  shows: WeatherIcon | null;
}

export const WEATHER_ICON_TAGS = { drizzle: { name: 'Drizzle', icon: 'rain' }, gale: { name: 'Gale', icon: 'wind' }, murk: { name: 'Murk', icon: 'lantern' }, damp: { name: 'Damp' }, rime: { name: 'Rime', icon: 'cold' } };

export const WEATHER_ICON_CASES: WeatherIconCase[] = [
  { what: "the row's own icon, with no effect", row: { result: 'Open sky', icon: 'clear' }, kept: 'clear', shows: 'clear' },
  { what: "the row's icon wins over a tag's", row: { result: 'Sleet on the wind', tags: ['drizzle'], icon: 'snow' }, kept: 'snow', shows: 'snow' },
  { what: "no icon on the row: the first of its tags' icons", row: { result: 'Wet gusts', tags: ['damp', 'gale', 'drizzle'] }, kept: null, shows: 'wind' },
  { what: "a tag's icon may be one of the two new words", row: { result: 'White reeds', tags: ['rime'] }, kept: null, shows: 'cold' },
  { what: 'neither names one', row: { result: 'Dull', tags: ['damp', 'unknown-tag'] }, kept: null, shows: null },
  { what: 'another word on the row reads as none, so the tag shows', row: { result: 'Lamplight', tags: ['drizzle'], icon: 'lantern' }, kept: null, shows: 'rain' },
  { what: 'another word on the row and on the tag', row: { result: 'Gloom', tags: ['murk'], icon: 'Rain' }, kept: null, shows: null },
  { what: 'an icon that is no word', row: { result: 'Still', icon: 3 }, kept: null, shows: null },
  { what: 'each other word: cloudy', row: { result: 'Grey', icon: 'cloudy' }, kept: 'cloudy', shows: 'cloudy' },
  { what: 'rain', row: { result: 'Pouring', icon: 'rain' }, kept: 'rain', shows: 'rain' },
  { what: 'storm', row: { result: 'Thunder', icon: 'storm' }, kept: 'storm', shows: 'storm' },
  { what: 'fog', row: { result: 'Mist', icon: 'fog' }, kept: 'fog', shows: 'fog' },
  { what: 'wind', row: { result: 'Gusts', icon: 'wind' }, kept: 'wind', shows: 'wind' },
  { what: 'cold', row: { result: 'Hard frost', icon: 'cold' }, kept: 'cold', shows: 'cold' },
  { what: 'heat', row: { result: 'Baking', icon: 'heat' }, kept: 'heat', shows: 'heat' },
];
