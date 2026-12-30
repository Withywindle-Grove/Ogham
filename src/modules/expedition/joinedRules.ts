// What a campaign's rules sets say together of the seasons and the weather (#2416; tsr-9, tsr-23): any pack in force may
// say it, so a homebrew pack's weather counts beside the modes of the setting it extends. The rule for rules sets on
// top of each other (ov-1, eq-4; town.ts reads the town's lists so): lowest first, a set replaces what is below it, and
// one that `extends` a set below joins it. The seasons join by id, the weather field by field, its tables by season and
// its tags by id; the set on top wins. The sets come as the campaign plays them, `byOption` applied. The database joins
// the same way (private.weather_every); src/testing/joinedWeatherCases.ts holds the two together. Pure.
import { specText } from '../library/optionGate.ts';

type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const fieldsOf = (value: unknown): Fields => (isRecord(value) ? value : {});

/** The entries with an id: the upper list's in the place of the lower one's of the same id, its new ones last. */
function joinedById(below: unknown[], above: unknown[]): unknown[] {
  const idOf = (entry: unknown) => words(fieldsOf(entry).id);
  const over = new Map(above.map((entry) => [idOf(entry), entry]));
  const known = new Set(below.map(idOf));
  return [...below.map((entry) => over.get(idOf(entry)) ?? entry), ...above.filter((entry) => !known.has(idOf(entry)))];
}

function joinedWeather(below: Fields, above: Fields): Fields {
  const base = { ...below };
  // `option` and `onlyWithOption` are one field under two names: the one above takes the place of either.
  if (specText(above.option) || specText(above.onlyWithOption)) {
    delete base.option;
    delete base.onlyWithOption;
  }
  return {
    ...base,
    ...above,
    tables: { ...fieldsOf(below.tables), ...fieldsOf(above.tables) },
    tags: { ...fieldsOf(below.tags), ...fieldsOf(above.tags) },
  };
}

/** Whether the rules set's own `gmOnly` list names that section: players' devices then never get it (07, GM-only sections). */
const keptFromPlayers = (set: Fields, section: string) => Array.isArray(set.gmOnly) && set.gmOnly.includes(section);

/**
 * The seasons, the special seasons and the weather block as written, joined across the rules sets, lowest first. Special
 * seasons that a pack keeps from players are left out, on the GM's device too: the one that is on is kept in the
 * campaign's settings, which every member's device reads, so putting one on would give its id away (hard rule 5).
 */
export function joinedRules(rulesSets: readonly Fields[]): { seasons: unknown[]; specialSeasons: unknown[]; weather: Fields | null } {
  const joined = { seasons: [] as unknown[], specialSeasons: [] as unknown[], weather: null as Fields | null };
  const below = new Set<string>();
  for (const set of rulesSets) {
    const joins = below.has(words(set.extends));
    for (const list of ['seasons', 'specialSeasons'] as const) {
      const said = set[list];
      if (list === 'specialSeasons' && keptFromPlayers(set, list)) continue;
      if (Array.isArray(said) && said.length > 0) joined[list] = joins ? joinedById(joined[list], said) : said;
    }
    if (isRecord(set.weather)) joined.weather = joins && joined.weather ? joinedWeather(joined.weather, set.weather) : set.weather;
    if (words(set.id)) below.add(words(set.id));
  }
  return joined;
}
