// A setting in the book's chapters (docs/specs/setting-switches.md, #378; mockup december/57), for the layout page only,
// with ?setting=1 (or ?setting=off: its Magic toolkit and the second setting's switched off; or ?setting=setup: its
// first chapter's choices are 57-3's, for New campaign's step 3, #379). Two settings attached to the
// campaign, invented, with messy data:
//   "Fen Rules, Advanced": 57-1's Adventuring chapter (an 85-letter rule, a fold of eight), 57-2's Kindreds chapter with a
//     follow-up, a rule the app cannot play, and 57-4's Magic chapter of twenty, one core rule with a long name; and what
//     page 57 does not draw (#377's flags): a fold named as its core rule, a chapter of pick-ones, one with no choices;
//     one rule with a page that can't change once the campaign starts, for its ⓘ (sitting C of #459);
//   "Fen Rules, Basic": no choices, 38 core rules, 999 items in its toolkit (57-4). Wren carries one of them.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Lantern Wardens may keep a second lantern lit while wading through deep or fast water';
const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const MAGIC_CORE = [
  'Casting and memorising', 'Spell books', 'Turning the restless dead', 'Learning a new song', 'Scrolls', 'Wands and staves',
  'Reading a scroll by lantern light, from a boat, or while the fen mist is rising off the water', 'Wards', 'Oaths', 'Omens',
  'Bound spirits', 'Counter-songs', 'Songs in armour', 'Losing your voice', 'Songs over water',
];

export function addSetting(world: FakeWorld, { gm, campaign, carrier, state }: { gm: string; campaign: string; carrier: string; state: string }) {
  const attach = (id: string, name: string, meta: Record<string, unknown>, choices: Record<string, string>, priority: number) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-03T09:00:00Z' });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, option_choices: choices, overrides: {}, priority });
  };
  const off = state === 'off';
  const setUp = state === 'setup';
  let rows = 0;
  // The rows' ids keep the file's order: the app reads entries by id.
  const entry = (pack: string, kind: string, id: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `${pack}-${String((rows += 1)).padStart(4, '0')}`, pack_id: pack, kind, pack_entry_id: id, name: String(data.name ?? id), data: { id, name: id, ...data } });
  const many = (pack: string, kind: string, count: number, part: string) => {
    for (let n = 1; n <= count; n += 1) entry(pack, kind, `${part}-${kind.toLowerCase()}-${n}`, { part });
  };
  const ADVANCED = 'fen-advanced';
  const rule = (id: string, name: string, data: Record<string, unknown>) => entry(ADVANCED, 'option', id, { name, default: 'off', changeLater: 'allow', choices: onOff, notes: 'What it changes at the table.', ...data });
  const core = (group: string, names: readonly string[]) => names.map((name, n) => ({ id: `${group}-${n + 1}`, name, kind: 'rules', group, blurb: 'What the book says about it.', source: `p. ${n + 12}` }));

  attach(ADVANCED, 'Fen Rules, Advanced', {
    $groups: [
      { id: 'characters', name: 'Player characters' },
      { id: 'kindreds', name: 'Kindreds' },
      { id: 'equipment', name: 'Equipment' },
      { id: 'adventuring', name: 'Adventuring' },
      { id: 'other-fights', name: 'Other fight matters', parentId: 'adventuring' },
      { id: 'magic', name: 'Magic' },
      { id: 'travel', name: 'Travel' },
      { id: 'treasure', name: 'Treasure' },
    ],
    $parts: [
      ...core('characters', ['Making characters']),
      ...core('kindreds', ['Kindreds and their traits']),
      ...core('equipment', ['Weapons and armour']),
      ...core('adventuring', ['Time, weight and moving']),
      { id: 'advice', name: 'Advice for the party', kind: 'toolkit', group: 'adventuring', startsOn: true },
      { id: 'wounds', name: 'Wounds, healing and death', kind: 'rules', group: 'adventuring', blurb: 'What happens at no hit points.' },
      ...core('magic', MAGIC_CORE),
      { id: 'spells', name: 'Spell lists and spells', kind: 'toolkit', group: 'magic', startsOn: true },
      ...core('travel', ['Roads and rivers']),
      ...core('treasure', ['Finding treasure']),
      { id: 'hoards', name: 'Hoards', kind: 'toolkit', group: 'treasure' },
    ],
  }, { '$part:hoards': 'on', ...(off ? { '$part:spells': 'off' } : {}) }, 4);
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
  many(ADVANCED, 'race', 10, 'kindreds-1');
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
  world.tables.inventory_lines.push({ id: 'line-basic-item', campaign_id: campaign, actor_id: carrier, location_id: null, name: 'Reed punt', category: 'gear', qty: 1, stack: 1, approval: 'approved', item_data: {}, source_pack_id: BASIC, source_entry_id: 'things-item-1', version: 1 });
}
