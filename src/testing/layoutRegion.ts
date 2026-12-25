// The GM's Rules tile with something behind it (#1742; page 97, frames 97-G67 to 97-G69 and 97-G24), only with
// `&region=1` beside `&placePage=spot`: the harbour and the island each with Knowledge, rules and an encounter rule (the
// harbour's holds, the island's is superseded), the harbour with three short facts, and a chapter of adventuring rules in
// the setting, one part the GM's, with one more in the add-on. `&region=messy` adds the spec's messy data: 45-letter
// names, a fact and a section of 999, a rule the book keeps for the GM, a long list of headings and a wide table.
// `&region=run` is `1` with a class whose chance at a lock is a run of high faces, "5-6" on a d6 (#1958). Every name and
// number is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const blocks = (...list: unknown[]) => ({ blocks: list });

const HARBOUR_SECTIONS = [
  { heading: 'Where is this place?', text: 'A crescent of black piles and sunken boats below the salt cliffs of Saltwick Island. The only landing on the island; everywhere else the tide breaks on reefs.' },
  { heading: 'What is here?', text: 'Rotting jetties, a fish market, a ferry, and things that come up with the tide.' },
  { heading: 'Who is here?', text: 'A few net menders, a ferryman, and the harbour watch.' },
  {
    heading: 'What do they know?',
    text: blocks(
      { p: 'They know the bell buoy rang through the night before the fog came in.' },
      { p: 'Net menders:' },
      { list: ['Have seen lights moving under the water at low tide.', 'Will not row past the last pile after dark.'] },
      { p: 'The harbour watch:' },
      { list: ['Is paid by the lighthouse keeper, not the town.', 'Looks the other way for a silver piece.'] },
    ),
  },
];
const HARBOUR_RULES = [
  { id: 'rowing', name: 'Rowing the harbour', text: 'Rowing a skiff from one spot to the next (about 50 yards) takes one turn. Wading between spots takes two turns.' },
  {
    id: 'sinking',
    name: 'Sinking in the cold water',
    text: blocks(
      { p: 'Save on falling in, and each turn after, with these modifiers.' },
      { table: { title: 'Modifiers', columns: ['Carried', 'Modifier'], rows: [['Pack', '-2'], ['Long weapon', '-1'], ['Oiled cloak', '+3'], ['Cork float', '+2']] } },
      { p: 'A failed save deals 1d4 damage.' },
    ),
  },
  { id: 'harbour-encounters', name: 'Encounters in the harbour', encounter: true, text: 'Roll 1d20 for an encounter each time the party rows to a new spot.' },
];
const ISLAND = {
  gm: { sections: [{ heading: 'What does everyone say?', text: 'Nobody has kept the lamp in the lighthouse for seven winters, and it is lit.' }] },
  rules: [
    { id: 'island-encounters', name: 'Encounters on the island', encounter: true, text: 'Roll 1d6 each night.' },
    { id: 'salt-wind', name: 'The salt wind', text: 'Fires need shelter; a torch lasts half as long on the cliffs.' },
  ],
};
const HARBOUR_FACTS = [
  { lead: 'Ruler', text: 'The harbour watch, for the lighthouse keeper.' },
  { lead: 'Tides', text: 'Two a day; the bar dries at low water.' },
  { lead: 'Landing', text: 'A silver piece for each boat, paid at the first jetty.' },
];
const LONG = 'The drowned customs house of the lantern wardens';

/** What a character may try at a door (97-G69): a chance a class betters, one a score changes, a class's own skill. */
const DOOR_ACTIONS = [
  { name: 'Listen', icon: 'listen', die: 'd8', default: 1, fill: { classes: { 'marsh-listener': 2 } } },
  { name: 'Force a door', icon: 'door', die: 'd8', default: 2, fill: { ability: { from: 'STR', column: 'doors' } } },
  { name: 'Pick a lock', icon: 'lock', skill: 'locks' },
];
/** Dice of several kinds, a name of 45 letters, a figure past its die, one in the pack's words, one nobody has. */
const MESSY_ACTIONS = [
  { name: LONG, icon: 'travel', die: '%', default: 999 },
  { name: 'Climb the wet rope', die: 'd6', rollMode: 'equal-or-over', default: 5, fill: { classes: { 'marsh-listener': 3 } } },
  { name: 'Pick a lock', icon: 'lock', skill: 'locks' },
  { name: 'Read the tide marks', skill: 'tides' },
  { name: 'Fly', skill: 'nobody-has-it' },
];

/** The party's sheets behind the figures: a Strength each, and three classes, one that listens well, one with locks. */
function addFigures(world: FakeWorld, rules: Record<string, unknown>, run: boolean): void {
  rules.abilityModifiers = { STR: [{ range: '3-6', doors: -1 }, { range: '7-12', doors: 0 }, { range: '13-15', doors: 1 }, { range: '16-18', doors: 2 }] };
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-region-${id}`, pack_id: 'pack-river', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('hook', 'fill-scores', 'fill-scores', { kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers' });
  entry('hook', 'fill-skills', 'fill-skills', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['skills'] });
  entry('class', 'marsh-listener', 'Marsh Listener', { skills: { names: { tides: 'Tides' }, die: 'd8', byLevel: [{ level: 1, tides: 'by the moon' }] } });
  entry('class', 'latch-warden', 'Latch Warden', { skills: { names: { locks: 'Locks' }, die: run ? 'd6' : 'd8', byLevel: [{ level: 1, locks: run ? '5-6' : 5 }] } });
  entry('class', 'reed-hand', 'Reed Hand', {});
  const sheets: Record<string, [string, number]> = { Wren: ['marsh-listener', 13], Tam: ['reed-hand', 16], Ash: ['latch-warden', 10], Pell: ['reed-hand', 9], Orrin: ['reed-hand', 14], Briar: ['reed-hand', 5] };
  for (const actor of world.tables.actors) {
    const [classRef, strength] = sheets[String(actor.name).split(' ')[0]!] ?? ['latch-warden', 18];
    if (!actor.classes || (actor.classes as unknown[]).length === 0) actor.classes = [{ classRef, level: 1, xp: 0 }];
    else actor.classes = [{ ...(actor.classes as Record<string, unknown>[])[0], classRef }];
    actor.creation = { ...(actor.creation as Record<string, unknown> | null), scores: { STR: strength } };
  }
}

/** The setting's rules on a pursuit (#1679), with `&pursuit=1` beside `&region=1`: a part with its chance table, one without. */
export function addPursuit(world: FakeWorld): void {
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  const parts = [
    { heading: 'On open water', text: 'Whoever rows harder is away. Roll once for the whole boat.', tableId: 'row-for-it' },
    { heading: 'In the reeds', text: 'Pursuers lose a turn at each channel. Food thrown behind you holds a hungry thing for a turn.' },
  ];
  rules.pursuit = { note: 'Whoever is faster gets away.', parts, source: 'p. 15' };
  const rows = [['1 to 3', '50%'], ['4 to 9', '35%'], ['10 or more', '5%']].map(([size, chance], i) => ({ min: i + 1, max: i + 1, results: [size, chance] }));
  world.tables.library_entries.push({
    id: 'entry-region-row-for-it',
    pack_id: 'pack-river',
    kind: 'table',
    pack_entry_id: 'row-for-it',
    name: 'Chance to row away',
    data: { id: 'row-for-it', name: 'Chance to row away', die: 'd3', columns: ['Party size', 'Chance'], rows },
  });
}

/** Adds it all to the places the page has, and to its two setting packs. */
export function addRegion(world: FakeWorld, flag: '1' | 'messy' | 'run'): void {
  const messy = flag === 'messy';
  const place = (id: string) => world.tables.library_entries.find((e) => e.pack_id === 'pack-reed' && e.kind === 'location' && e.pack_entry_id === id);
  const put = (id: string, extra: Record<string, unknown>) => {
    const entry = place(id);
    if (entry) entry.data = { ...(entry.data as Record<string, unknown>), ...extra };
  };
  put('drowned-harbour', {
    facts: messy ? [...HARBOUR_FACTS, { lead: LONG, text: 'Its 999 steps go down.' }] : HARBOUR_FACTS,
    gm: { sections: messy ? [...HARBOUR_SECTIONS, { heading: LONG, text: 'Its 999 steps go down.' }] : HARBOUR_SECTIONS },
    rules: messy
      ? [...HARBOUR_RULES, { id: 'long', name: LONG, gmOnly: true, text: blocks({ table: { title: LONG, columns: ['Depth in feet', 'Turns to the surface', 'Damage a turn', 'Seen from the jetty'], rows: [['999', '999', '1d4', 'Never']] } }) }]
      : HARBOUR_RULES,
  });
  put('saltwick-island', ISLAND);

  // The setting's own chapter stands on its rules set, in the book's order (07, `gmReference`); the add-on's on their own.
  const part = (id: string, title: string, text: unknown, source: string, gmOnly = false, extra: Record<string, unknown> = {}) => ({ id, title, rulesFor: 'adventuring', ...(gmOnly ? { gmOnly: true } : {}), ...extra, entries: [{ text, source }] });
  const said = (title: string) => `${title}: what the book says of it stands here, whole.`;
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>;
  rules.gmReference = [
    ...(Array.isArray(rules.gmReference) ? (rules.gmReference as unknown[]) : []),
    part('turns', 'Turns and time', 'A turn is as long as a candle stub burns. The party explores one room, or walks one hall, in a turn.', 'p. 11'),
    part('light', 'Light', said('Light'), 'p. 11'),
    part('marching', 'Marching order', said('Marching order'), 'p. 11'),
    part(
      'doors',
      'Doors',
      blocks(
        { lead: 'Listening.', text: 'The GM rolls in secret. Each character may listen once at a door.' },
        { lead: 'Stuck doors.', text: 'Put your shoulder to it. If the door holds, whatever is behind it has heard you.' },
        { lead: 'Locked doors.', text: 'Only someone trained with picks can open a lock without its key.' },
      ),
      'p. 12',
      false,
      { actions: DOOR_ACTIONS },
    ),
    part('listeners', 'What listens', said('What listens'), 'p. 12', true),
    part('searching', 'Searching', said('Searching'), 'p. 13'),
    part('resting', 'Resting', said('Resting'), 'p. 13'),
    // Its table is named beside its words (#1947), nine columns wide.
    { id: 'lost', title: 'Getting lost', rulesFor: 'adventuring', entries: [{ text: said('Getting lost'), tableId: 'marsh-leads', source: 'p. 14' }] },
  ];
  const ways = ['Reeds', 'Mud', 'Open water', 'Causeway', 'Salt flats', 'Dunes', 'Old road', 'Harbour'];
  world.tables.library_entries.push({
    id: 'entry-region-marsh-leads',
    pack_id: 'pack-river',
    kind: 'table',
    pack_entry_id: 'marsh-leads',
    name: 'Where the marsh leads',
    data: { id: 'marsh-leads', name: 'Where the marsh leads', die: 'd100', columns: ways, rows: [1, 26, 51, 76].map((min, i) => ({ min, max: min + 24, results: ways.map((_, w) => (w === 0 && i === 3 ? '999+' : `${((i * 3 + w) % 9) + 1}+`)) })) },
  });
  const panel = (id: string, title: string, entries: Record<string, unknown>[]) =>
    world.tables.library_entries.push({ id: `entry-region-${id}`, pack_id: 'pack-fen', kind: 'gmReferencePanel', pack_entry_id: id, name: title, data: { id, title, rulesFor: 'adventuring', entries } });
  panel('swimming', 'Swimming and climbing', [{ text: said('Swimming and climbing'), source: 'p. 3' }]);
  addFigures(world, rules, flag === 'run');
  if (messy) {
    const steps = Array.from({ length: 12 }, (_, i) => ({ heading: `Step ${i + 988}`, text: 'Down, in the dark, one hand on the rope. The rope is older than the stair, and wetter.' }));
    panel('long', LONG, [{ ...steps[0], actions: MESSY_ACTIONS }, ...steps.slice(1)]);
    for (let i = 1; i <= 14; i += 1) panel(`more-${String(i).padStart(2, '0')}`, `Marsh lore, part ${i}`, [{ text: said(`Part ${i}`), source: 'p. 999' }]);
  }
}
