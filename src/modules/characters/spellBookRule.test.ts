// The setting's spell-book rule (spec magic-tab-spell-books, Implementation Decisions: The readers; seam A). Invented
// packs only (hard rule 2): the Fen Rules' "Book learning" option. What it checks:
//   * the rule is found by `ruleKey: "spell-books"` and its choice: standard, advanced, or none; on and off of a plain switch;
//   * the pack's words for the rule come with it (the Notice reads them, never the app's);
//   * the cap a level: standard, the caster's spells a day there; advanced, the table's figure by INT; none, no cap;
//   * the copy chance by INT at the table's edges and open ends; no roll under standard or none; nothing guessed.
import { describe, expect, it } from 'vitest';
import { readOptions } from '../library/options.ts';
import type { PackEntry } from '../library/packFile.ts';
import { ruleGroupsOf, type RuleSource } from '../library/ruleGroups.ts';
import { bookCapAt, copyCanFail, copyChanceOf, spellBookRuleOf, withFirstSpells } from './spellBookRule.ts';

const STANDARD = { id: 'standard', name: 'Standard books', notes: 'A book holds as many spells as you can memorise.' };
const ADVANCED = { id: 'advanced-books', name: 'Advanced books', notes: 'Copying can fail; the table says how many a level.', tableId: 'fen-book-learning', ability: 'INT', chanceColumn: 'Copy chance', capColumn: 'Spells a level' };

const LEARNING_TABLE = {
  id: 'fen-book-learning',
  name: 'Book learning',
  columns: ['Copy chance', 'Spells a level'],
  rows: [
    { key: '≤8', values: ['30%', '4'] },
    { key: '9-12', values: ['50%', '5'] },
    { key: '13-15', values: ['65%', '6'] },
    { key: '16-17', values: ['75%', '8'] },
    { key: '18+', values: ['90%', '—'] },
  ],
};

interface Entry extends PackEntry {
  packId: string;
}

/** A campaign with the Fen Rules attached, its spell-book option at `choice` (or no such option), and its table. */
function setting(choice: string | null, options: { ruleKey?: string; table?: Record<string, unknown>; choices?: { id: string; name: string }[] } = {}) {
  const choices = options.choices ?? [STANDARD, ADVANCED, { id: 'off', name: 'No spell books' }];
  const option = { id: 'fen-books', name: 'Book learning', ruleKey: options.ruleKey ?? 'spell-books', default: choices[0]!.id, choices };
  const all: Entry[] = [
    ...(choice === null ? [] : [{ kind: 'option' as const, packEntryId: option.id, packId: 'pack-fen', name: option.name, data: option }]),
    { kind: 'table' as const, packEntryId: 'fen-book-learning', packId: 'pack-fen', name: 'Book learning', data: options.table ?? LEARNING_TABLE },
  ];
  const source: RuleSource = { packId: 'pack-fen', name: 'Fen Rules', shortName: 'Fen Rules', kind: 'setting', rules: readOptions(all), choices: choice === null ? {} : { 'fen-books': choice } };
  return { all, ruleGroups: ruleGroupsOf([source]) };
}

describe('the setting’s spell-book rule', () => {
  // Purpose: standard books read with the pack's own name and words.
  it('reads standard books, with the pack’s words, from the campaign’s choice of the spell-books option', () => {
    const rule = spellBookRuleOf(setting('standard'));
    expect(rule.kind).toBe('standard');
    expect(rule.name).toBe('Standard books');
    expect(rule.words).toBe('A book holds as many spells as you can memorise.');
  });

  // Purpose: the choice's id says advanced.
  it('reads advanced books from a choice whose id says advanced', () => {
    const rule = spellBookRuleOf(setting('advanced-books'));
    expect(rule.kind).toBe('advanced');
    expect(rule.words).toBe('Copying can fail; the table says how many a level.');
  });

  // Purpose: with no rule to read, the app assumes none and has no words of its own.
  it('reads none when the choice is neither, when no pack has the option, or when the option has another ruleKey', () => {
    expect(spellBookRuleOf(setting('off')).kind).toBe('none');
    expect(spellBookRuleOf(setting(null)).kind).toBe('none');
    expect(spellBookRuleOf(setting('standard', { ruleKey: 'spell-lists' })).kind).toBe('none');
    expect(spellBookRuleOf(setting(null)).words).toBeNull();
  });
});

describe('an option that is a plain switch for the advanced rule', () => {
  const OFF = { ...STANDARD, id: 'off' };
  const ON = { ...ADVANCED, id: 'on' };
  const wenna = { slots: [3, 1], scores: { INT: 14 } };

  // Purpose: `off` is the standard rule, with its cap and its words, and no roll.
  it('reads off as standard books', () => {
    const rule = spellBookRuleOf(setting('off', { choices: [OFF, ON] }));
    expect(rule).toMatchObject({ kind: 'standard', name: 'Standard books', words: STANDARD.notes });
    expect(bookCapAt(rule, 1, wenna)).toBe(3);
    expect(copyChanceOf(rule, wenna.scores)).toBeNull();
  });

  // Purpose: `on` is the advanced rule, read with its table as "advanced-books" is.
  it('reads on as advanced books, with the table’s chance and cap', () => {
    const rule = spellBookRuleOf(setting('on', { choices: [OFF, ON] }));
    expect(rule.kind).toBe('advanced');
    expect(copyChanceOf(rule, wenna.scores)).toBe(65);
    expect(bookCapAt(rule, 1, wenna)).toBe(6);
  });

  // Purpose: a pack that names no table still has the rule that rolls, with no chance and no cap guessed.
  it('reads on as advanced books with no chance and no cap, where the choice names no table', () => {
    const rule = spellBookRuleOf(setting('on', { choices: [OFF, { id: 'on', name: 'On' }] }));
    expect(rule.kind).toBe('advanced');
    expect(copyChanceOf(rule, wenna.scores)).toBeNull();
    expect(bookCapAt(rule, 1, wenna)).toBeNull();
  });

  // Purpose: one choice that says standard or advanced is enough to make the option no plain switch.
  it('reads on and off as no rule beside a choice that says standard or advanced', () => {
    expect(spellBookRuleOf(setting('off', { choices: [OFF, ADVANCED] })).kind).toBe('none');
    expect(spellBookRuleOf(setting('on', { choices: [ON, STANDARD] })).kind).toBe('none');
  });
});

describe('the cap a level', () => {
  // Wenna Rook can memorise 3 spells at level 1 and 1 at level 2, none at level 3.
  const wenna = { slots: [3, 1], scores: { INT: 14 } };

  // Purpose: a standard book holds what the caster can memorise at that level.
  it('under standard books, is the caster’s spells a day at that level (0 where she has none)', () => {
    const standard = spellBookRuleOf(setting('standard'));
    expect(bookCapAt(standard, 1, wenna)).toBe(3);
    expect(bookCapAt(standard, 2, wenna)).toBe(1);
    expect(bookCapAt(standard, 3, wenna)).toBe(0);
  });

  // Purpose: an advanced book's cap comes from the table, and a row may give none.
  it('under advanced books, is the table’s figure for her INT at every level, and no cap where the row says none', () => {
    const advanced = spellBookRuleOf(setting('advanced-books'));
    expect(bookCapAt(advanced, 1, wenna)).toBe(6);
    expect(bookCapAt(advanced, 3, wenna)).toBe(6);
    expect(bookCapAt(advanced, 1, { slots: [3], scores: { INT: 18 } })).toBeNull();
    expect(bookCapAt(advanced, 1, { slots: [3], scores: { INT: 8 } })).toBe(4);
  });

  // Purpose: no rule means no cap, and cantrips are never capped.
  it('is no cap with no spell-book rule, and none for cantrips (level 0) under any rule', () => {
    expect(bookCapAt(spellBookRuleOf(setting('off')), 1, wenna)).toBeNull();
    expect(bookCapAt(spellBookRuleOf(setting(null)), 1, wenna)).toBeNull();
    expect(bookCapAt(spellBookRuleOf(setting('standard')), 0, wenna)).toBeNull();
    expect(bookCapAt(spellBookRuleOf(setting('advanced-books')), 0, wenna)).toBeNull();
  });
});

describe('the number of first spells (#2632)', () => {
  const TABLE = { ...LEARNING_TABLE, columns: ['Copy chance', 'Spells a level', 'First spells'], rows: [{ key: '≤8', values: ['30%', '4', '1'] }, { key: '9-15', values: ['50%', '5', '3'] }, { key: '16-17', values: ['75%', '8', '4'] }, { key: '18+', values: ['90%', '—', '—'] }] };
  const byTable = (choice = 'advanced-books', column: string | undefined = 'first spells') => spellBookRuleOf(setting(choice, { table: TABLE, choices: [STANDARD, { ...ADVANCED, ...(column ? { firstSpellsColumn: column } : {}) }] }));
  const mage = (casting: Record<string, unknown> = {}) => ({ hitDie: 'd4', spellcasting: { listId: 'lamp-lore', type: 'book', firstSpells: { choose: 2, given: ['glimmer'] }, learnByLevel: [{ level: 2, count: 1 }], ...casting } });
  const choose = (klass: Record<string, unknown>) => (klass.spellcasting as { firstSpells?: { choose?: number } }).firstSpells?.choose;

  // Purpose: the count is the table's row for the score, at the edges, and nothing else of the class changes.
  it('is the advanced table’s figure for the caster’s score, in place of the class’s own number', () => {
    expect([3, 8, 9, 15, 16, 17].map((INT) => choose(withFirstSpells(byTable(), mage(), { INT })))).toEqual([1, 1, 3, 3, 4, 4]);
    expect(withFirstSpells(byTable(), mage(), { INT: 9 })).toEqual(mage({ firstSpells: { choose: 3, given: ['glimmer'] } }));
  });

  // Purpose: the class's own number stands where the campaign or the table gives none.
  it('leaves the class as it is under standard books, with no column named, no score, and a cell with no number', () => {
    const klass = mage();
    expect(withFirstSpells(byTable('standard'), klass, { INT: 9 })).toBe(klass);
    expect(withFirstSpells(spellBookRuleOf(setting('advanced-books')), klass, { INT: 9 })).toBe(klass);
    expect(withFirstSpells(byTable(), klass, {})).toBe(klass);
    expect(withFirstSpells(byTable(), klass, { INT: 18 })).toBe(klass);
  });

  // Purpose: only a caster who picks first spells for a book is asked: not a divine one, one with none to pick, or no caster.
  it('is only for a caster from a book who picks first spells', () => {
    for (const klass of [mage({ type: 'divine' }), mage({ firstSpells: { given: ['glimmer'] } }), mage({ firstSpells: { choose: 0 } }), { hitDie: 'd8' }]) expect(withFirstSpells(byTable(), klass, { INT: 9 })).toBe(klass);
  });

  // Purpose: a class that begins to cast later learns the table's number at that level; its later levels stay.
  it('goes on the level at which a late caster begins', () => {
    const late = withFirstSpells(byTable(), mage({ fromLevel: 4, firstSpells: { given: [] }, learnByLevel: [{ level: 4, count: 1 }, { level: 5, count: 1 }] }), { INT: 9 });
    expect((late.spellcasting as { learnByLevel: unknown }).learnByLevel).toEqual([{ level: 4, count: 3 }, { level: 5, count: 1 }]);
    expect(choose(late)).toBeUndefined();
  });
});

describe('the copy chance', () => {
  const advanced = spellBookRuleOf(setting('advanced-books'));

  // Purpose: the chance is the table's row for the score, at every edge.
  it('reads the advanced table’s row for the caster’s INT, at each edge of a range and at the open ends', () => {
    expect(copyChanceOf(advanced, { INT: 14 })).toBe(65);
    expect(copyChanceOf(advanced, { INT: 13 })).toBe(65);
    expect(copyChanceOf(advanced, { INT: 15 })).toBe(65);
    expect(copyChanceOf(advanced, { INT: 12 })).toBe(50);
    expect(copyChanceOf(advanced, { INT: 16 })).toBe(75);
    expect(copyChanceOf(advanced, { INT: 3 })).toBe(30);
    expect(copyChanceOf(advanced, { INT: 8 })).toBe(30);
    expect(copyChanceOf(advanced, { INT: 9 })).toBe(50);
    expect(copyChanceOf(advanced, { INT: 18 })).toBe(90);
    expect(copyChanceOf(advanced, { INT: 25 })).toBe(90);
  });

  // Purpose: no roll where the rule or the data gives none.
  it('has no roll under standard books or none, and none when the caster has no INT or the table no row for it', () => {
    expect(copyChanceOf(spellBookRuleOf(setting('standard')), { INT: 14 })).toBeNull();
    expect(copyChanceOf(spellBookRuleOf(setting('off')), { INT: 14 })).toBeNull();
    expect(copyChanceOf(advanced, {})).toBeNull();
    const gappy = spellBookRuleOf(setting('advanced-books', { table: { ...LEARNING_TABLE, rows: [{ key: '9-12', values: ['50%', '5'] }] } }));
    expect(copyChanceOf(gappy, { INT: 14 })).toBeNull();
  });

  // Purpose: a copy can fail only where the database keeps a failure (#2225): with a chance to read, or with no table on
  // this device, which then can't tell; never where the open table gives the score no chance.
  it('lets a copy fail with a chance or an absent table, and not where the table gives the score none', () => {
    const rows = (row: object) => spellBookRuleOf(setting('advanced-books', { table: { ...LEARNING_TABLE, rows: [row] } }));
    expect(copyCanFail(advanced, { INT: 14 })).toBe(true);
    expect(copyCanFail(rows({ key: '9-12', values: ['50%', '5'] }), { INT: 14 })).toBe(false);
    expect(copyCanFail(rows({ key: '13-15', values: ['—', '6'] }), { INT: 14 })).toBe(false);
    expect(copyCanFail(advanced, {})).toBe(false);
    const all = setting('advanced-books');
    expect(copyCanFail(spellBookRuleOf({ ...all, all: all.all.filter((e) => e.kind !== 'table') }), { INT: 14 })).toBe(true);
    for (const choice of ['standard', 'off', null]) expect(copyCanFail(spellBookRuleOf(setting(choice)), { INT: 14 })).toBe(false);
  });

  // Purpose: an unreadable value gives nothing, never a guess.
  it('never guesses from a cell it can’t read, a missing table or a column the choice doesn’t name', () => {
    const odd = spellBookRuleOf(setting('advanced-books', { table: { ...LEARNING_TABLE, rows: [{ key: '13-15', values: ['most', '6'] }, { key: '16-17', values: ['140%', '6'] }] } }));
    expect(copyChanceOf(odd, { INT: 14 })).toBeNull();
    expect(copyChanceOf(odd, { INT: 16 })).toBeNull();
    const noTable = spellBookRuleOf(setting('advanced-books', { table: { name: 'Empty', rows: [] } }));
    expect(noTable.kind).toBe('advanced');
    expect(copyChanceOf(noTable, { INT: 14 })).toBeNull();
    const otherColumns = spellBookRuleOf(setting('advanced-books', { table: { ...LEARNING_TABLE, columns: ['Chance', 'Most'] } }));
    expect(copyChanceOf(otherColumns, { INT: 14 })).toBeNull();
  });
});
