// A setting in the book's chapters (docs/specs/setting-switches.md, #378; mockup december/57), for the layout page only,
// with ?setting=1 (or ?setting=off: its Magic toolkit and the second setting's switched off; or ?setting=setup: its
// first chapter's choices are 57-3's, for New campaign's step 3, #379; or ?setting=none: every one of Advanced's own
// classes off, for 62-4's "No class is allowed: nobody can make a character.", ds4-words). Two settings attached to the
// campaign, invented, with messy data:
//   "Fen Rules, Advanced": 57-1's Adventuring chapter (an 85-letter rule, a fold of eight), 57-2's Kindreds chapter with a
//     follow-up, a rule the app cannot play, and 57-4's Magic chapter of twenty, one core rule with a long name; and what
//     page 57 does not draw (#377's flags): a fold named as its core rule, a chapter of pick-ones, one with no choices;
//     one rule with a page that can't change once the campaign starts, for its ⓘ (sitting C of #459);
//   "Fen Rules, Basic": no choices, 38 core rules, 999 items in its toolkit (57-4). Wren carries one of them.
//   Page 62 (62-1 to 62-4, approved 2026-12-04): Advanced's pick lists, "Allowed classes" of 12 under "Classes and
//     levels" (three off on the Rules tab, Reed-witch used by two characters) and "Allowed kindreds" of 10 under its
//     kindreds' core rule (two off); its two adventures after the last chapter, one with an 85-letter name, the other
//     allowed on the Rules tab with its own rule; and "Fen Rules, Marsh Country", an add-on that needs Advanced (its
//     `requires` only), with a 70-letter pick list of 999 classes, none allowed.
//   Page 134 (#595, #2634; approved 2027-01-02): "Advice for the party" and "Classes and levels" have the book's words,
//     "Spell lists and spells" has none; with ?setting=gone two rules hold a choice the pack no longer has (134-4).
//   With ?setting=joined (cl-2, #606): also "The Reed Zine, issue 2", which requires Advanced, its two classes in
//     Advanced's "Allowed classes" (one off, with a 70-letter name).
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Lantern Wardens may keep a second lantern lit while wading through deep or fast water';
const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const RIVER = 'Up the Slow River';
const ABBEY = 'The Drowned Abbey of Saint Ulla-under-the-Reeds and the Salt Road that leads away from it';
const LONG_LIST = 'Allowed classes of the Lantern Wardens’ long roll, kept since the first flood';
const CLASSES = ['Lantern Warden', 'Reed-witch', 'Eel-catcher', 'Mud friar', 'Lock keeper', 'Heron knight', 'Fen singer', 'Bog lurker', 'Toad speaker', 'Wick thief', 'Silt oracle', 'Moth caller'];
const MAGIC_CORE = [
  'Casting and memorising', 'Spell books', 'Turning the restless dead', 'Learning a new song', 'Scrolls', 'Wands and staves',
  'Reading a scroll by lantern light, from a boat, or while the fen mist is rising off the water', 'Wards', 'Oaths', 'Omens',
  'Bound spirits', 'Counter-songs', 'Songs in armour', 'Losing your voice', 'Songs over water',
];

export function addSetting(world: FakeWorld, { gm, campaign, carrier, state }: { gm: string; campaign: string; carrier: string; state: string }) {
  // As the app stores them: a library row's id is the database's own, never the pack's `meta.id` (which `requires`
  // and cross-pack keys name). Equal ids once hid a bug (retro of the creation loop, finding 1; layoutSetting.test.ts).
  const row = (metaId: string) => `pack-${metaId}`;
  const attach = (id: string, name: string, meta: Record<string, unknown>, choices: Record<string, string>, priority: number) => {
    world.tables.packs.push({ id: row(id), owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-03T09:00:00Z' });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: row(id), option_choices: choices, overrides: {}, priority });
  };
  const off = state === 'off';
  const setUp = state === 'setup';
  const none = state === 'none';
  const gone: Record<string, string> = state === 'gone' ? { carrying: 'by-the-bundle', charging: 'with-a-long-spear' } : {};
  let rows = 0;
  // The rows' ids keep the file's order: the app reads entries by id.
  const entry = (pack: string, kind: string, id: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `${pack}-${String((rows += 1)).padStart(4, '0')}`, pack_id: row(pack), kind, pack_entry_id: id, name: String(data.name ?? id), data: { id, name: id, ...data } });
  const many = (pack: string, kind: string, count: number, part: string) => {
    for (let n = 1; n <= count; n += 1) entry(pack, kind, `${part}-${kind.toLowerCase()}-${n}`, { part });
  };
  const ADVANCED = 'fen-advanced';
  const rule = (id: string, name: string, data: Record<string, unknown>) => entry(ADVANCED, 'option', id, { name, default: 'off', changeLater: 'allow', choices: onOff, notes: 'What it changes at the table.', ...data });
  const core = (group: string, names: readonly string[]) => names.map((name, n) => ({ id: `${group}-${n + 1}`, name, kind: 'rules', group, blurb: 'What the book says about it.', source: `p. ${n + 12}` }));

  attach(ADVANCED, 'Fen Rules, Advanced', {
    $groups: [
      { id: 'characters', name: 'Player characters' },
      { id: 'allowed-classes', name: 'Allowed classes', parentId: 'characters', mode: 'pickMany', of: 'classes' },
      { id: 'kindreds', name: 'Kindreds' },
      { id: 'allowed-kindreds', name: 'Allowed kindreds', parentId: 'kindreds', mode: 'pickMany', of: 'races' },
      { id: 'equipment', name: 'Equipment' },
      { id: 'adventuring', name: 'Adventuring' },
      { id: 'other-fights', name: 'Other fight matters', parentId: 'adventuring' },
      { id: 'magic', name: 'Magic' },
      { id: 'travel', name: 'Travel' },
      { id: 'treasure', name: 'Treasure' },
    ],
    $parts: [
      ...core('characters', ['Making characters']),
      { id: 'classes', name: 'Classes and levels', kind: 'rules', group: 'characters', blurb: 'Each character has a class: what they are trained to do, how hard they are to kill, and what they gain with each level.', source: 'p. 20' },
      ...core('kindreds', ['Kindreds and their traits']),
      ...core('equipment', ['Weapons and armour']),
      ...core('adventuring', ['Time, weight and moving']),
      { id: 'advice', name: 'Advice for the party', kind: 'toolkit', group: 'adventuring', startsOn: true, blurb: 'What a careful party does before it goes into the fen: who carries the light, who walks last, and when to turn back.', notes: 'Read it to new players before the first expedition, or let them find it out.', source: 'p. 148' },
      { id: 'wounds', name: 'Wounds, healing and death', kind: 'rules', group: 'adventuring', blurb: 'What happens at no hit points.' },
      ...core('magic', MAGIC_CORE),
      { id: 'spells', name: 'Spell lists and spells', kind: 'toolkit', group: 'magic', startsOn: true },
      ...core('travel', ['Roads and rivers']),
      ...core('treasure', ['Finding treasure']),
      { id: 'hoards', name: 'Hoards', kind: 'toolkit', group: 'treasure' },
      { id: 'river', name: RIVER, kind: 'adventure' },
      { id: 'abbey', name: ABBEY, kind: 'adventure' },
    ],
  }, {
    '$part:hoards': 'on',
    '$part:river': 'on',
    'rising-water': 'on',
    ...gone,
    ...Object.fromEntries((none ? CLASSES.map((name) => name.toLowerCase().replace(/ /g, '-')) : ['reed-witch', 'eel-catcher', 'mud-friar']).map((id) => [`$pick:${id}`, 'off'])),
    ...Object.fromEntries(['kindreds-1-race-3', 'kindreds-1-race-4'].map((id) => [`$pick:${id}`, 'off'])),
    ...(off ? { '$part:spells': 'off' } : {}),
  }, 4);
  if (setUp) rule('making', 'Making characters', { group: 'characters', default: 'standard', choices: [{ id: 'quick', name: 'Quick' }, { id: 'standard', name: 'Standard' }, { id: 'in-order', name: 'Rolled in order', short: 'In order' }] });
  rule('armour-up', 'Armour counts up', { group: 'characters', default: 'on' });
  rule('past-life', 'Skills from a past life', setUp ? { group: 'characters' } : { part: 'characters-1' });
  rule('weapon-training', 'Weapon training', setUp ? { group: 'characters' } : { part: 'characters-1' });
  rule('two-callings', 'Two callings at once', { group: 'characters', manual: true });
  rule('open-callings', 'Open every calling to every kindred', { group: 'kindreds' });
  rule('human-knack', 'Humans gain a knack', { group: 'kindreds', requires: { 'open-callings': 'on' } });
  rule('armour-weight', 'Armour weight', { group: 'equipment', default: 'light', choices: [{ id: 'light', name: 'Light' }, { id: 'detailed', name: 'Detailed' }] });
  rule('carrying', 'Carrying', { part: 'adventuring-1', default: 'light', choices: [{ id: 'light', name: 'Light' }, { id: 'detailed', name: 'Detailed' }] });
  rule('long-road', 'The long road back', { part: 'wounds', source: 'p. 6', changeLater: 'lock' });
  for (const [id, name, on] of [
    ['two-weapons', 'Two weapons at once', true], ['second-lantern', LONG, true], ['charging', 'Charging in', false], ['mud', 'Fighting in mud', false],
    ['reeds', 'Fighting in reeds', false], ['boat-fights', 'Fighting from a boat', false], ['nets', 'Nets and lines', false], ['mercy', 'Asking for mercy', false],
  ] as const) rule(id, name, { group: 'other-fights', default: on ? 'on' : 'off' });
  rule('strict-books', 'Stricter spell books', { part: 'magic-2' });
  rule('turning-limits', 'Limits on turning', { part: 'magic-3' });
  rule('slow-scrolls', 'Slower scrolls', { part: 'magic-5' });
  rule('loud-songs', 'Songs carry far', { part: 'magic-15' });
  rule('pace', 'Pace', { part: 'travel-1', default: 'quick', choices: [{ id: 'quick', name: 'Quick' }, { id: 'careful', name: 'Careful' }] });
  rule('boats', 'Boats', { part: 'travel-1', default: 'hired', choices: [{ id: 'hired', name: 'Hired' }, { id: 'built', name: 'Built' }] });
  many(ADVANCED, 'table', 3, 'hoards');
  for (let n = 1; n <= 10; n += 1) entry(ADVANCED, 'race', `kindreds-1-race-${n}`, { name: `Kindred ${n}`, part: 'kindreds-1', group: 'allowed-kindreds' });
  for (const name of CLASSES) entry(ADVANCED, 'class', name.toLowerCase().replace(/ /g, '-'), { name, part: 'classes', group: 'allowed-classes' });
  rule('rising-water', 'Rising water', { part: 'river', notes: 'The river climbs a step each day of rain.' });
  entry(ADVANCED, 'location', 'river-reach', { part: 'river', type: 'site' });
  for (let n = 1; n <= 14; n += 1) entry(ADVANCED, 'location', `river-${n}`, { part: 'river', type: 'area', parentId: 'river-reach' });
  for (let n = 1; n <= 17; n += 1) entry(ADVANCED, 'location', `abbey-${n}`, { part: 'abbey', type: 'area' });
  // Reed-witch is off and two characters are of it (62-1's Warning line).
  for (const actor of world.tables.actors.filter((a) => a.campaign_id === campaign && a.kind === 'pc').slice(0, 2)) actor.classes = [{ classRef: 'reed-witch', level: 1, xp: 0 }];
  many(ADVANCED, 'gmReferencePanel', 2, 'advice');
  many(ADVANCED, 'table', 6, 'advice');
  many(ADVANCED, 'spellList', 4, 'spells');
  many(ADVANCED, 'spell', 312, 'spells');

  const BASIC = 'fen-basic';
  attach(BASIC, 'Fen Rules, Basic', {
    $parts: [...core('basic', Array.from({ length: 38 }, (_, n) => `Core rule ${n + 1}`)), { id: 'things', name: 'Monsters, treasure and tables', kind: 'toolkit', startsOn: true }],
  }, off ? { '$part:things': 'off' } : {}, 5);
  many(BASIC, 'statBlock', 214, 'things');
  many(BASIC, 'item', 999, 'things');
  // An add-on: it names Advanced only as the pack it needs, so it is "Written for Fen Rules, Advanced." (Q3).
  const MARSH = 'fen-marsh';
  attach(MARSH, 'Fen Rules, Marsh Country', {
    requires: [{ packId: ADVANCED }],
    $groups: [{ id: 'marsh-folk', name: 'Marsh folk' }, { id: 'long-roll', name: LONG_LIST, parentId: 'marsh-folk', mode: 'pickMany', of: 'classes' }],
    $parts: [{ id: 'roll', name: 'The long roll', kind: 'rules', group: 'marsh-folk', blurb: 'Who may be raised from the marsh.' }],
  }, {}, 6);
  entry(MARSH, 'option', 'marsh-guides', { name: 'Marsh guides', part: 'roll', default: 'off', changeLater: 'allow', choices: onOff });
  for (let n = 1; n <= 999; n += 1) entry(MARSH, 'class', `roll-${n}`, { name: `Roll warden ${n}`, part: 'roll', group: 'long-roll' });
  // ?setting=joined (cl-2, #606): a supplement that requires Advanced, its two classes joining "Allowed classes", one with
  // a 70-letter name and off (a supplement's member starts off, CL-1 B), the other allowed on its own link.
  if (state === 'joined') {
    const REED = 'reed-two';
    attach(REED, 'The Reed Zine, issue 2', { shortName: 'Reed Zine 2', requires: [{ packId: ADVANCED }] }, { '$pick:heron-caller': 'on' }, 7);
    entry(REED, 'class', 'causeway-warden', { name: 'Warden of the Long Drowned Causeway beyond the Salt Road and the Abbey', group: 'allowed-classes', source: 'p. 4' });
    entry(REED, 'class', 'heron-caller', { name: 'Heron caller', group: 'allowed-classes', source: 'p. 9' });
  }
  world.tables.inventory_lines.push({ id: 'line-basic-item', campaign_id: campaign, actor_id: carrier, location_id: null, name: 'Reed punt', category: 'gear', qty: 1, stack: 1, approval: 'approved', item_data: {}, source_pack_id: row(BASIC), source_entry_id: 'things-item-1', version: 1 });
  // 62-4's line counts every attached pack ("Count every pack", ruled 4 December): with none, the page's other packs'
  // classes are switched off by an option nobody has, so no pack allows a class. They stay in the stack, so Advanced's
  // list still leaves its Lantern Warden to them ("0 of 11").
  if (none) {
    for (const line of world.tables.library_entries) {
      if (line.kind === 'class' && line.pack_id !== row(ADVANCED) && line.pack_id !== row(MARSH)) line.data = { ...(line.data as Record<string, unknown>), onlyWithOption: 'layout-no-classes' };
    }
  }
}
