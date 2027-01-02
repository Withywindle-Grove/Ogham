// The invented pack of the picks a class or a kindred gives after a character was made (#2803; hard rule 2: invented names
// only), used by newPicks.scenario.ts on both databases and by supabase/tests/new-picks-2803.test.ts.
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';

const SPELLS = ['dim-lamp', 'fog-bell', 'heron-eye', 'long-dusk', 'soft-step', 'green-sleep', 'slow-drip', 'frog-friend', 'tar-hand', 'wick-spark', 'wick-hush', 'lost-tune'];
const SLOTS = [{ level: 1, hitDice: '1d8', spellSlots: [1] }, { level: 3, hitDice: '3d8', spellSlots: [2, 1] }];

const klass = (id: string, spellcasting: object, more: object = {}) => ({ id, name: `Keeper ${id}`, progression: SLOTS, spellcasting, ...more });

/** What an update of the pack may say otherwise: more patches. */
export interface NewPicksParts {
  patches?: object[];
}

const pack = ({ patches = [] }: NewPicksParts) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Reedwater Keepers', version: '1.1.0' },
  rulesSets: [{ id: 'reed-rules', name: 'Reed rules', abilities: [{ key: 'INT', short: 'Wits', name: 'Wits' }] }],
  options: [
    { id: 'deep-lore', name: 'Deep lore', default: 'off', on: 'on', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
    { id: 'reed-books', name: 'Reed books', ruleKey: 'spell-books', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On', tableId: 'book-learning', ability: 'INT', chanceColumn: 'Copy chance', capColumn: 'Spells a level' }] },
  ],
  spells: [
    ...SPELLS.map((id) => ({ id, name: id.replace('-', ' ') })),
    // On no list's levels: each names the class it is for. The lower one is there only while the rule is on.
    { id: 'mist-word', name: 'Mist word', option: 'deep-lore=on', lists: { 'own-words': 1 } },
    { id: 'mud-word', name: 'Mud word', lists: { 'own-words': 2 } },
  ],
  spellLists: [
    { id: 'lamp-lore', name: 'Lamp lore', levels: [{ level: 0, spells: ['wick-spark', 'wick-hush'] }, { level: 1, spells: ['dim-lamp', 'fog-bell', 'tar-hand'] }, { level: 2, spells: ['heron-eye', 'long-dusk'] }] },
    { id: 'moss-knacks', name: 'Moss knacks', levels: [{ level: 1, spells: ['soft-step', 'green-sleep', 'slow-drip'] }] },
  ],
  tables: [
    { id: 'book-learning', name: 'Book learning', gmOnly: false, columns: ['Copy chance', 'Spells a level'], rows: [{ key: '≤12', values: ['50%', '2'] }, { key: '13+', values: ['65%', '—'] }] },
    { id: 'bog-roll', name: 'Random bog knack', gmOnly: false, die: 'd2', columns: ['d2', 'Bog knack'], rows: [{ min: 1, max: 1, result: 'Frogs', spells: ['frog-friend'] }, { min: 2, max: 2, result: 'Tar', spells: ['tar-hand'] }] },
  ],
  classes: [
    klass('plain', { type: 'known', listId: 'lamp-lore' }),
    klass('books', { type: 'book', listId: 'lamp-lore', firstSpells: { choose: 1 } }),
    // Two spells at creation from the list's first level.
    klass('lamps', { type: 'known', listId: 'lamp-lore', firstSpells: { choose: 2 } }),
    // The same, and one more at level 3, from the levels cast then.
    klass('learns', { type: 'known', listId: 'lamp-lore', firstSpells: { choose: 1 }, learnByLevel: [{ level: 3, count: 1 }] }),
    // Its book counts the new spells of each spell level (#2631): at level 3 as many as its spells a day rise, one of each.
    klass('climbs', { type: 'known', listId: 'lamp-lore', firstSpells: { choose: 1 }, learnByLevel: [{ level: 3, count: 2 }] }),
    klass('powers', { listId: 'moss-knacks', known: { listLevel: 1, memorise: 'all', byLevel: [{ level: 1, count: 2 }] } }),
    klass('switched', { type: 'known', listId: 'lamp-lore', known: { option: 'deep-lore=on', memorise: 'all', byLevel: [{ level: 1, count: 1 }, { level: 3, count: 2 }] } }),
    // First spells by a field that no function knows yet.
    klass('newer', { type: 'known', listId: 'lamp-lore', firstSpells: { choose: 1, byMoonlight: 1 } }),
    // Powers of a level that its list has only once an add-on's patch appends it.
    klass('appended', { listId: 'moss-knacks', known: { listLevel: 0, memorise: 'all', byLevel: [{ level: 1, count: 1 }] } }),
    klass('own-words', { type: 'known', firstSpells: { choose: 1 } }),
    // Spells by level, and neither first spells nor powers known by level: First spells is no step of it.
    klass('by-level', { type: 'known', listId: 'lamp-lore', learnByLevel: [{ level: 2, count: 1 }] }),
    klass('two-lists', { type: 'known', listId: ['lamp-lore', 'moss-knacks'], firstSpells: { choose: 1 } }),
  ],
  races: [{ id: 'bog-folk', name: 'Bog folk', firstSpells: { rollTable: 'bog-roll' } }, { id: 'dry-folk', name: 'Dry folk' }],
  patrons: [{ id: 'heron-of-the-weir', name: 'Heron of the Weir', followers: { classes: ['lamps'] }, spells: { swap: [{ level: 1, replaces: 'dim-lamp', with: 'soft-step' }] } }],
  patches,
});

export function newPicksPack(more: NewPicksParts = {}): ReadPack {
  const read = readPackJson(JSON.stringify(pack(more)));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
