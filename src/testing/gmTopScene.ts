// What the GM's top tiles read (#1677), for the layout page (tests/layout/gmTopTiles.spec.ts). Invented words only.
//   &sky=due|in|session|messy  with &outdoors=1 and &daylight=1: the setting's weather table (page 97, 97-G8 to 97-G10):
//       `due` today's roll still to make, `in` drizzle rolled, `session` drizzle rolled before this session began (it stands),
//       `messy` a long name, rolled, with a long effect, and a long name of one word (#2108)
//   &sky=hundred  the same as `messy` on a d100, so its ranges are wide (#2108)
//   &special=1  with &sky=: the pack has four special seasons (#2432), one with a table of its own, one of the calendar's
//   &gmNotes=1  places with the GM's notes, one with a long name and a long first line; `one` a single short one; `many`
//       28 of them, the first with a name of one long word and a page of notes; `unread` the notes' read failing (#2517)
import type { FakeWorld } from './fakeDb.ts';

const ROWS = [
  { roll: '1', result: 'Clear' },
  { roll: '2', result: 'Overcast' },
  { roll: '3', result: 'Mist', tags: ['mist'] },
  { roll: '4', result: 'Drizzle', tags: ['drizzle'] },
  { roll: '5', result: 'Downpour', tags: ['downpour', 'slowed'] },
  { roll: '6', result: 'Gale', tags: ['gale'] },
];
/** Four special seasons, the longest name of 11 letters: the shapes a pack writes (a table of its own; `weatherFrom`). */
const SPECIAL = [
  { id: 'cindermoult', name: 'Cindermoult', source: 'p. 9', weatherTableId: 'cinder-sky', start: { text: 'On the first hot day after midsummer, if the marsh has not flooded.', length: { roll: '1d6', unit: 'day' } }, effects: 'Ash falls from a clear sky. Torches burn half as long.' },
  { id: 'longdusk', name: 'Longdusk', source: 'p. 9', weatherFrom: 'any', start: { text: 'When the lanterns are lit before noon.', length: { value: 3, unit: 'day' } } },
  { id: 'brume', name: 'Brume', source: 'p. 10', weatherFrom: 'any', start: { chance: { die: 'd20', on: [1] }, length: { value: 1, unit: 'day' } }, effects: 'Sound carries far.' },
  { id: 'gloam', name: 'Gloam', source: 'p. 10', weatherFrom: 'any' },
];
const CINDER = [
  { roll: '1', result: 'Red haze', tags: ['mist'] },
  { roll: '2', result: 'Still air' },
  { roll: '3', result: 'Ash fall', tags: ['drizzle'] },
  { roll: '4', result: 'Low sun' },
  { roll: '5', result: 'Warm wind' },
  { roll: '6', result: 'Black frost', tags: ['slowed'] },
];
const MESSY = 'Freezing fog rolling in off the Lantern Coast';
const TAGS = {
  mist: { name: 'Missiles −1 beyond 30 ft', note: 'Shapes only past a stone’s throw', icon: 'fog' },
  drizzle: { name: 'Missiles −1', note: 'A fine rain all day. Bows and slings take −1 to hit beyond short range', icon: 'rain' },
  downpour: { name: 'Missiles −2', note: 'Bowstrings are soaked through', icon: 'rain' },
  slowed: { name: 'Travel is slowed', note: 'The tracks run like streams' },
  gale: { name: 'No missiles', note: 'Nothing thrown or shot lands where it was sent', icon: 'wind' },
};

/** Call it once the expedition has started; `rules` the setting's rules set. */
export function harbourSky(world: FakeWorld, campaign: string, expedition: string, rules: Record<string, unknown>, sky: string, special = false) {
  const hundred = sky === 'hundred';
  const messy = sky === 'messy' || hundred;
  const long = [...ROWS.slice(0, 3), { ...ROWS[3]!, result: 'Thunderstorm' }, { roll: '5-6', result: MESSY, tags: Object.keys(TAGS) }];
  const rows = hundred ? long.map((row, i) => ({ ...row, roll: ['1-10', '11-40', '41-80', '81-95', '96-100'][i]! })) : messy ? long : ROWS;
  world.tables.library_entries.push({ id: 'entry-harbour-sky', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'harbour-sky', name: 'Harbour sky', data: { id: 'harbour-sky', name: 'Harbour sky', die: hundred ? '1d100' : '1d6', rows } });
  rules.weather = { tables: { any: 'harbour-sky' }, tags: TAGS };
  if (special) {
    world.tables.library_entries.push({ id: 'entry-cinder-sky', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'cinder-sky', name: 'Cinder sky', data: { id: 'cinder-sky', name: 'Cinder sky', die: '1d6', rows: CINDER } });
    rules.specialSeasons = SPECIAL;
  }
  if (sky === 'due') return;
  const row = rows[messy ? 4 : 3]!;
  // Before every session, or after this one began.
  const at = sky === 'session' ? '2020-01-01T09:00:00Z' : new Date(Date.now() + 1000).toISOString();
  // A day of weather is read by the hour that its row starts at (#2421), as the app stores it: this day's, so by the clock.
  const now = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds);
  world.tables.weather_rolls.push({
    id: 'weather-sky', campaign_id: campaign, expedition_id: expedition, period: 0, starts_at: now, table_id: 'harbour-sky', roll: hundred ? '96' : messy ? '5' : '4', result: row.result, tags: row.tags ?? [],
    entered_by: null, entered_at: at, updated_at: at, corrected_by: null, undone: false, version: 1,
  });
}

/** The campaign's places with the GM's notes: `flag` is what the address asks for (above). */
export function harbourNotes(world: FakeWorld, campaign: string, flag: string) {
  if (flag === 'unread') world.failTable('place_notes', 'Failed to fetch');
  const long = 'Nobody in the taproom will say who was in the tower that night, or why the rope was wet. ';
  const many = [
    ['notes-ledger', 'Theunpronounceablelanternwardenswatchtowerbytheoldcauseway', long.repeat(40).trim(), '2026-12-22T20:10:00Z'],
    ...Array.from({ length: 24 }, (_, i) => [`notes-cellar-${i}`, `Cellar ${i === 0 ? 0 : 975 + i}`, 'Dry.', `2026-12-${String(17 - Math.floor(i / 2)).padStart(2, '0')}T20:10:00Z`] as const),
  ] as const;
  const noted: readonly (readonly [string, string, string, string])[] = flag === 'one' ? [['notes-mill', 'The sunken mill', 'Dry.', '2026-12-18T20:10:00Z']] : [
    ...(flag === 'many' ? many : []),
    ['notes-stair', 'The drowned stair', 'The third step is loose. Someone oiled it on purpose, and they will hear it if nobody falls.', '2026-12-20T20:10:00Z'],
    ['notes-chapel', 'The chapel of the Lantern Wardens under the causeway at Reedmouth', 'Rang nine times. The keeper swears it was eight, the ferryman says ten, and nobody in the taproom will say who was in the tower that night or why the rope was wet.', '2026-12-19T20:10:00Z'],
    ['notes-mill', 'The sunken mill', 'Owes the party a favour since the flood.', '2026-12-18T20:10:00Z'],
  ];
  for (const [id, name, traps, at] of noted) {
    world.tables.places.push({ id, campaign_id: campaign, name, players_name: '', description: '', undone: false, version: 1, updated_at: at });
    world.tables.place_notes.push({ id, campaign_id: campaign, traps, puzzles: '', encounters: '', treasure: '', doors: '', undone: false, version: 1, updated_at: at });
  }
}
