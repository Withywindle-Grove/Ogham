// The invented pack of the copied spells (MGT2, #2140; hard rule 2: invented names only), used by copySpell.scenario.ts on
// both databases and by supabase/tests/mgt2-2140-copy-spell.test.ts. Its option "Book learning" is the campaign's rule
// for spell books: standard, advanced (a roll and a cap by INT) or none.
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';

/** What no player reads while the damp scroll is not known. */
export const COPY_SECRETS = ['Scroll of the sleeping fen', 'fen-sleep'] as const;

const SPELLS = [
  { id: 'glimmer', name: 'Glimmer', level: 1 },
  { id: 'reed-hum', name: 'Reed hum', level: 1 },
  { id: 'mud-wink', name: 'Mud wink', level: 1 },
  { id: 'fen-sleep', name: 'Fen sleep', level: 1 },
  { id: 'heron-eye', name: 'Heron eye', level: 2 },
  // On the class's list by its own words alone.
  { id: 'moth-word', name: 'Moth word', lists: { 'scribe-list': 1 } },
  { id: 'spark', name: 'Spark', level: 0 },
];

/** A class that copies spells from a scroll into its book. */
export const scribe = (id: string, scrollCopy: object, more: object = {}) => ({
  id,
  name: `Scribe ${id}`,
  spellcasting: { type: 'book', listId: 'scribe-list', scrollCopy },
  progression: [{ level: 1, spellSlots: [1] }, { level: 3, spellSlots: [2, 1] }],
  ...more,
});

const TABLE = {
  id: 'book-learning',
  name: 'Book learning',
  columns: ['Copy chance', 'Spells a level'],
  rows: [
    { key: '≤8', values: ['30%', '1'] },
    { key: '9-12', values: ['50%', '2'] },
    { key: '13+', values: ['65%', '—'] },
  ],
  // Players are sent a table only when its pack says so.
  gmOnly: false as unknown,
};

export type BookRule = 'standard' | 'advanced-books' | 'off' | 'on';

const ADVANCED = { name: 'Advanced books', tableId: 'book-learning', ability: 'INT', chanceColumn: 'copy chance', capColumn: 'Spells a level' };

/** The choices of a plain switch for the advanced rule; `bare`: its `on` names no table. */
export const switchChoices = (bare = false) => [{ id: 'off', name: 'Off' }, bare ? { id: 'on', name: 'On' } : { ...ADVANCED, id: 'on' }];

/** What a pack may say otherwise: the choices of its rule, its tables, and more patches. */
export interface CopyPackParts {
  choices?: object[];
  tables?: object[];
  patches?: object[];
  /** Things and classes beside the pack's own. */
  items?: object[];
  classes?: object[];
}

/** The advanced rule's table as a pack may hold it: open, open but changed by an option, or out of the players' reach. */
export const LEARNING_TABLES = {
  open: [TABLE],
  'changed by its own option': [{ ...TABLE, byOption: { 'kind-ink=on': { rows: [] } } }],
  closed: [{ ...TABLE, gmOnly: undefined }],
  missing: [],
};

/** A patch while Kind ink is on; `closed`: it names an entry that no pack has, so players are not sent it. */
export const inkPatch = (closed: boolean, kind: string, id: string, change: object) => ({
  id: `ink-${id}`, name: `Ink ${id}`, byOption: 'kind-ink=on', match: { kind, ids: closed ? [id, 'lost-to-the-fen'] : [id] }, change,
});

const pack = (rule: BookRule, more: CopyPackParts) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heronmere Scribes', version: '1.0.0' },
  rulesSets: [{ id: 'scribe-rules', name: 'Scribe rules', itemCategories: [{ id: 'scroll', name: 'Scrolls', singular: 'Scroll' }, { id: 'book', name: 'Books', singular: 'Book' }] }],
  options: [
    {
      id: 'fen-books',
      name: 'Book learning',
      ruleKey: 'spell-books',
      replaces: ['old-learning'],
      default: rule,
      choices: more.choices ?? [{ id: 'standard', name: 'Standard books' }, { ...ADVANCED, id: 'advanced-books' }, { id: 'off', name: 'No rule' }],
    },
    { id: 'kind-ink', name: 'Kind ink', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
  ],
  tables: more.tables ?? LEARNING_TABLES.open,
  spells: SPELLS,
  spellLists: [{ id: 'scribe-list', name: 'Scribe spells', levels: [{ level: 1, spells: ['glimmer', 'reed-hum', 'mud-wink', 'fen-sleep'] }, { level: 2, spells: ['heron-eye'] }] }],
  classes: [
    // Kind ink makes a failure of this one last to the next level only; its scroll stays under a patch of the same choice.
    scribe('never', { onFailure: 'never' }, { byOption: { 'kind-ink=on': { spellcasting: { scrollCopy: { onFailure: 'nextLevel' } } } } }),
    scribe('next-level', { onFailure: 'nextLevel' }),
    scribe('again', {}),
    scribe('keeps', { consumesScroll: false }),
    scribe('slow', { when: 'downtime' }),
    ...(more.classes ?? []),
  ],
  patches: [{ id: 'kind-ink-scroll', name: 'Kind ink scroll', byOption: 'kind-ink=on', match: { kind: 'class', ids: ['never'] }, change: { 'spellcasting.scrollCopy.consumesScroll': false } }, ...(more.patches ?? [])],
  items: [
    { id: 'reed-scroll', name: 'Reed scroll', category: 'scroll', stack: 10, spells: ['reed-hum'] },
    { id: 'long-scroll', name: 'Long scroll', category: 'scroll', stack: 10, spells: ['mud-wink', 'heron-eye', 'moth-word', 'spark'] },
    { id: 'marsh-book', name: 'Marsh book', category: 'book', spells: ['reed-hum', 'mud-wink'] },
    { id: 'plain-scroll', name: 'Plain scroll', category: 'scroll', stack: 10 },
    { id: 'item-01', name: COPY_SECRETS[0], category: 'scroll', appearsAs: 'Damp scroll', startsUnidentified: true, stack: 10, spells: ['fen-sleep'] },
    ...(more.items ?? []),
  ],
});

const ADD_ON = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Marsh addenda', version: '1.0.0' },
  options: [
    {
      id: 'marsh-books',
      name: 'Marsh books',
      extends: 'old-learning',
      choices: [{ id: 'standard-marsh', name: 'Marsh standard' }, { id: 'advanced-marsh', name: 'Marsh advanced', tableId: 'book-learning', ability: 'INT', chanceColumn: 'Copy chance', capColumn: 'Spells a level' }],
    },
  ],
};

/** A supplement of the setting: a class that follows the setting's rule for spell books, and an optional rule of its own in a part. */
const SUPPLEMENT = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'marsh-almanac', name: 'Marsh almanac', version: '1.0.0', requires: ['heronmere-scribes'] },
  parts: [{ id: 'small-charms', name: 'Small charms', kind: 'rules' }],
  options: [{ id: 'charms', name: 'Small charms', part: 'small-charms', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
  classes: [scribe('almanac', {}, { byOption: { 'heronmere-scribes:fen-books=on': { spellcasting: { scrollCopy: { onFailure: 'never' } } } } })],
  // One more spell a day of level 1, and a change of a list, which the database does not read.
  patches: [{ id: 'charmed', name: 'Charmed', byOption: 'charms=on', match: { kind: 'class', ids: ['keeps'] }, change: { progression: [{ level: 1, spellSlots: [3, 1] }], 'spellcasting.charms': { append: ['spark'] } } }],
};

const readOf = (json: object): ReadPack => {
  const read = readPackJson(JSON.stringify(json));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

export const copyPack = (rule: BookRule, more: CopyPackParts = {}): ReadPack => readOf(pack(rule, more));

/** An add-on that gives "Book learning" two more choices, written before that option was renamed. */
export const copyAddOn = (): ReadPack => readOf(ADD_ON);

export const copySupplement = (): ReadPack => readOf(SUPPLEMENT);
