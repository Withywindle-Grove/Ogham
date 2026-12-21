// The shared log words (LW4, spec log-words-rest, Seam A): a command's own sentence gets core's helpers that the cases
// of more than one module use, through the words describeEntry hands it, and they read as core's cases read them.
// Invented names only: Wren, Ash, the Lantern Warden's lamp, Bog lurker's tooth.
import { describe, expect, it } from 'vitest';
import { describeEntry, type LogEntry, type LogEvent, type LogNames, type LogWords } from './events.ts';

const none = new Map<string, string>();
const names: LogNames = {
  me: 'user-gm',
  people: new Map([['user-sam', 'Sam']]),
  characters: new Map([['actor-wren', 'Wren']]),
  companies: new Map([['company-1', 'The Reed Walkers']]),
  fields: new Map([['field-1', 'Oath']]),
  packs: new Map([['pack-1', 'Marsh rules']]),
  items: new Map([['line-tooth', 'Bog lurker’s tooth']]),
  places: none,
  lights: new Map([['light-1', { who: 'Ash', name: 'Lantern' }]]),
  statuses: new Map([['status-1', { who: 'Ash', name: 'Weary' }]]),
  coinAmount: (key, n) => `${n} ${key}s`,
};

const ev = (part: Partial<LogEvent>): LogEvent => ({
  id: 'event-1',
  seq: 1,
  type: 'test.kind',
  level: 'simple',
  actorUserId: 'user-sam',
  targetTable: 'inventory_lines',
  targetId: 'line-tooth',
  before: null,
  after: null,
  fiat: false,
  reason: null,
  revertsEventId: null,
  requestId: null,
  createdAt: '2026-12-21T10:00:00.000Z',
  ...part,
});

/** The words describeEntry hands a kind's own sentence, for one entry. */
function wordsFor(entry: LogEntry): LogWords {
  let got: LogWords | null = null;
  describeEntry(entry, names, {
    sentenceOf: (kind) =>
      kind === entry.main.type
        ? (_entry, words) => {
            got = words;
            return 'mine';
          }
        : undefined,
  });
  return got!;
}

describe('the shared log words a command’s sentence gets (LW4)', () => {
  // Purpose: the names of the entry's character, item, party, field, pack and homebrew entry read as core's cases name them.
  it('names the entry’s things, with each fallback', () => {
    const words = wordsFor({ main: ev({}), events: [ev({})] });
    expect(words.item()).toBe('Bog lurker’s tooth');
    expect(words.item({ name: 'Lantern Warden’s lamp' })).toBe('Lantern Warden’s lamp');
    expect(words.item({}, 'line-gone')).toBe('an item');
    expect(words.company('company-1')).toBe('The Reed Walkers');
    expect(words.company('company-gone')).toBe('a party');
    expect(words.character()).toBe('a character');
    expect(words.field()).toBe('a field');
    expect(words.pack()).toBe('setting rules');
    expect(words.entryName()).toBe('an entry');
    const wren = wordsFor({ main: ev({ targetTable: 'actors', targetId: 'actor-wren' }), events: [] });
    expect(wren.character()).toBe('Wren');
    const oath = wordsFor({ main: ev({ targetTable: 'field_definitions', targetId: 'field-1' }), events: [] });
    expect(oath.field()).toBe('Oath');
    const rules = wordsFor({ main: ev({ targetTable: 'campaign_packs', targetId: 'pack-1' }), events: [] });
    expect(rules.pack()).toBe('Marsh rules');
    const brew = wordsFor({ main: ev({ targetTable: 'library_entries', after: { data: { name: 'Marsh hag' } } }), events: [] });
    expect(brew.entryName()).toBe('Marsh hag');
  });

  // Purpose: counts read "Rope ×3" and, in the item's own words, "2 torches"; one of a thing names it alone.
  it('counts things as core’s cases count them', () => {
    const words = wordsFor({ main: ev({}), events: [] });
    expect(words.counted('Rope', 3)).toBe('Rope ×3');
    expect(words.counted('Rope', 1)).toBe('Rope');
    expect(words.pieces('Torch', { unitName: 'torch', pluralName: 'torches' }, 2)).toBe('2 torches');
    expect(words.pieces('Torch', { unitName: 'torch' }, 1)).toBe('torch');
    expect(words.pieces('Torch', {}, 2)).toBe('Torch ×2');
  });

  // Purpose: a light and a status are named with whose they are, and a status made by the change by its own name.
  it('names lights and statuses with their owner', () => {
    const lit = wordsFor({ main: ev({ targetTable: 'character_lights', targetId: 'light-1' }), events: [] });
    expect(lit.lightName()).toBe('Ash’s lantern');
    expect(lit.lightName(ev({ targetId: 'light-gone', after: { name: 'Torch' } }))).toBe('a torch');
    const weary = wordsFor({ main: ev({ targetTable: 'character_statuses', targetId: 'status-1' }), events: [] });
    expect(weary.statusName()).toBe('Weary on Ash');
    expect(weary.statusName(undefined, 'off')).toBe('Weary off Ash');
    expect(weary.statusName(ev({ targetId: 'status-new', after: { name: 'Soaked', actor_id: 'actor-wren' } }))).toBe('Soaked on Wren');
  });

  // Purpose: the coin a purse change moved reads in the setting's words, and "some coin" when no purse moved.
  it('says how much coin moved', () => {
    const purse = ev({ targetTable: 'purses', targetId: 'purse-1', before: { coins: { heron: 5 } }, after: { coins: { heron: 2 } } });
    expect(wordsFor({ main: purse, events: [purse] }).coinAmount()).toBe('3 herons');
    expect(wordsFor({ main: ev({}), events: [ev({})] }).coinAmount()).toBe('some coin');
  });

  // Purpose: the plain word helpers read as core's: lists, capitals, changed columns, facts and rule groups.
  it('gives the plain word helpers', () => {
    const words = wordsFor({ main: ev({}), events: [] });
    expect(words.listWords(['HP', 'notes', 'portrait'])).toBe('HP, notes and portrait');
    expect(words.listWords([])).toBe('details');
    expect(words.capital('wren')).toBe('Wren');
    expect(words.changedWords({ notes: 'x', hp_current: 3 })).toEqual(['HP', 'notes']);
    expect(words.isObj({})).toBe(true);
    expect(words.isObj([])).toBe(false);
    expect(words.factsBetween(['magic', 'cursed'], ['magic'])).toEqual(['cursed']);
    const pick = ev({ targetTable: 'campaigns', before: { settings: { ruleGroups: { 'light-rules': 'a' } } }, after: { settings: { ruleGroups: { 'light-rules': 'b', rest_rules: 'c' } } } });
    expect(words.ruleGroupsChanged({ main: pick, events: [pick] })).toEqual({ added: ['rest rules'], removed: [], changed: ['light rules'] });
  });

  // Purpose: core's own cases read the same helpers: an Undo of a character change lists its columns with listWords
  // and changedWords, and names the character, as before LW4.
  it('reads the same in core’s own cases', () => {
    const undo = ev({ type: 'event.undo', targetTable: 'actors', targetId: 'actor-wren', before: { hp_current: 4, notes: 'a' }, after: { hp_current: 3, notes: 'b' } });
    expect(describeEntry({ main: undo, events: [undo] }, names)).toMatch(/^Sam undid a change to Wren’s HP and notes/);
  });
});
