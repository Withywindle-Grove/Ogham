// The level-up preview's reader (the level-up loop, LU11, #833; spec docs/specs/level-up-loop.md, "The readers",
// `levelUpPreviewOf`; Seam 1; rulings lu-20, lu-21, lu-23, lu-24, lu-27; page 75, 75-E1 to E3). Invented classes,
// kindreds and patrons only (hard rule 2). In plain words:
//   1. A class that rolls its hit die: the die, its average, the score's modifier, the new maximum from the roll.
//   2. A class whose row sets the gain: no roll, the set gain and its level, and the score's modifier stopping as its
//      own What changes row.
//   3. What changes: every figure that differs between the two levels, old → new, with a spell level's spells a day
//      as its own row; figures that stay the same are not listed.
//   4. Abilities: New at their `fromLevel`, Changed where their uses or own table change, the kindred's too.
//   5. A patron's garb tier reached at the new spell level: New, given free into the pack.
//   6. Choices: a trait list's `atLevels` pick for the class, Learn a spell from `learnByLevel`, cantrips, expertise
//      points, each with how many; a book-only caster (no `learnByLevel`) has no Learn a spell.
//   7. The foot's words and the levels waiting.
import { describe, expect, it } from 'vitest';
import { readPatron } from './patrons.ts';
import { levelUpPreviewOf, levelsWaiting, previewFootWords, type LevelUpPreviewInput } from './levelUpPreview.ts';

const warden = {
  id: 'lantern-warden',
  name: 'Lantern Warden',
  hitDie: 'd6',
  source: 'p. 20',
  progression: [{ level: 1 }, { level: 9 }, { level: 10, hpGain: { fixed: 2, addCon: false } }],
  abilities: [
    { name: 'Lamp lore', notes: 'Knows how long any flame will burn.' },
    { name: 'Beacon call', fromLevel: 4, uses: { count: 1, per: 'day' }, notes: 'Your lantern’s light reaches twice as far for a turn.' },
    { name: 'Hark', notes: 'When wading.', byLevel: [{ level: 1, chance: '6+ on d6' }, { level: 4, chance: '5+ on d6' }] },
    { name: 'Steady flame', uses: { byLevel: [{ level: 1, count: 1 }, { level: 4, count: 2 }], per: 'day' }, notes: 'Keeps a flame alight in the wind.' },
  ],
};

const base = (over: Partial<LevelUpPreviewInput> = {}): LevelUpPreviewInput => ({
  from: 3,
  to: 4,
  klass: warden,
  race: null,
  hpMax: 22,
  filled: { from: {}, to: {} },
  nameOf: (key) => ({ hitDice: 'Hit dice', attack: 'Attack', 'saves.mire': 'Mire', spellSlots: 'Spell slots' })[key] ?? key,
  abilityName: (key) => (key === 'GRT' ? 'Grit' : key),
  traitLists: [],
  choices: {},
  patron: null,
  itemName: () => undefined,
  ...over,
});

describe('the hit points group', () => {
  // Purpose (story 57; 75-E1, RA): a rolled gain opens on the die's average; the score's modifier is counted.
  it('rolls the class die, from its average, with the score’s modifier', () => {
    const p = levelUpPreviewOf(base({ filled: { from: { 'abilityModifiers.GRT': { hp: 1 } }, to: { 'abilityModifiers.GRT': { hp: 1 } } } }));
    expect(p.hp.kind).toBe('roll');
    if (p.hp.kind !== 'roll') return;
    expect(p.hp.rule.dice).toBe('d6');
    expect(p.hp.average).toBe(3);
    expect(p.hp.rule.modifier).toEqual({ value: 1, ability: 'Grit' });
    expect(p.hp.before).toBe(22);
  });

  // Purpose (124-3b; clw-6): a kindred's two rolls reach the level up's hit points too.
  it("rolls twice where the kindred's ability says so", () => {
    const p = levelUpPreviewOf(base({ race: { abilities: [{ name: 'Marsh-born', note: 'Roll each hit die twice.', hitPointsTwice: true }] } }));
    expect(p.hp).toMatchObject({ kind: 'roll', rule: { twice: { name: 'Marsh-born' } } });
  });

  // Purpose (story 58; E44, 75-E3): a row with a set gain gives no roll and says why; the modifier it stops is a row.
  it('gives a set gain with no roll, and the modifier stopping is its own row', () => {
    const p = levelUpPreviewOf(base({ from: 9, to: 10, hpMax: 41, filled: { from: { 'abilityModifiers.GRT': { hp: 1 } }, to: { 'abilityModifiers.GRT': { hp: 1 } } } }));
    expect(p.hp).toEqual({ kind: 'set', gain: 2, fromLevel: 10, before: 41, after: 43 });
    expect(p.changes).toContainEqual({ key: 'hp-modifier', what: 'Grit adds to hit points', now: 'Yes', then: 'No, from level 10' });
  });
});

describe('What changes', () => {
  // Purpose (stories 59, 60): every figure that moves, old → new; a figure that stays is left out.
  it('lists each figure that differs, and each spell level’s spells a day', () => {
    const p = levelUpPreviewOf(
      base({
        filled: {
          from: { hitDice: '3d6', attack: 2, 'saves.mire': 12, title: 'Wick', spellSlots: [2] },
          to: { hitDice: '4d6', attack: 3, 'saves.mire': 12, title: 'Wick', spellSlots: [2, 1] },
        },
      }),
    );
    expect(p.changes.map((c) => [c.what, c.now, c.then])).toEqual([
      ['Hit dice', '3d6', '4d6'],
      ['Attack', '2', '3'],
      // The level's word and its number stay on one line (124-4a): a space that does not break.
      ['Spells a day, level\u00a02', '0', '1'],
    ]);
    expect(p.source).toBe('p. 20');
  });
});

describe('Abilities and traits', () => {
  // Purpose (story 61; 75-E1): New at fromLevel, Changed where uses or the ability's own table move; others left out.
  it('marks a new ability New and a changed one Changed, with what changes', () => {
    const p = levelUpPreviewOf(base());
    expect(p.abilities.map((a) => [a.name, a.tag, a.change])).toEqual([
      ['Beacon call', 'New', null],
      ['Hark', 'Changed', '6+ on d6 → 5+ on d6'],
      ['Steady flame', 'Changed', '1 → 2 a day'],
    ]);
    expect(p.abilities[0]).toMatchObject({ uses: { count: 1, per: 'day' }, note: 'Your lantern’s light reaches twice as far for a turn.', from: 'class' });
  });

  // Purpose (#2021): a note in blocks goes to Read whole; a plain one keeps its links and styles there, and its row has
  // them as plain words; a level's own new words stand in place of the blocks; a note whose blocks have no words falls back.
  it('gives Read the blocks of a note, and a plain note as written', () => {
    const blocks = [{ h: 'The call' }, { p: 'Raise it.' }];
    const abilities = [
      { name: 'In blocks', fromLevel: 4, note: { blocks }, blurb: 'A light far off.' },
      { name: 'Plain', fromLevel: 4, note: 'Burn [[item:beacon-oil|beacon oil]].' },
      { name: 'New words', note: { blocks }, byLevel: [{ level: 1, far: '1' }, { level: 4, far: '1', note: 'Raise two.' }] },
      { name: 'No words', fromLevel: 4, note: { blocks: [{ tableRef: 'lost' }] }, notes: 'Plainly so.' },
    ];
    const read = levelUpPreviewOf(base({ klass: { ...warden, abilities } })).abilities;
    expect(read.map((a) => a.note)).toEqual(['A light far off.', 'Burn beacon oil.', 'Raise two.', 'Plainly so.']);
    expect(read.map((a) => a.words)).toEqual([
      { blocks: [{ kind: 'h', text: 'The call' }, { kind: 'p', text: 'Raise it.' }] },
      'Burn [[item:beacon-oil|beacon oil]].',
      'Raise two.',
      'Plainly so.',
    ]);
  });

  // Purpose (spec, "the kindred's too"): a kindred's ability that comes at the new level is New, marked as the kindred's.
  it('lists the kindred’s new ability too', () => {
    const p = levelUpPreviewOf(base({ race: { id: 'bog-folk', name: 'Bog folk', abilities: [{ name: 'Marsh sight', fromLevel: 4, notes: 'Sees through fen mist.' }] } }));
    expect(p.abilities.find((a) => a.name === 'Marsh sight')).toMatchObject({ tag: 'New', from: 'race' });
  });

  // Purpose (story 65, lu-27; 75-E3): a garb tier reached with the new spell level, New and given free into the pack;
  // its words for the record name the patron and tier, not the items (hard rule 5), as "The Heron Mother’s tier 3 garb",
  // with no comma of its own (#1378; level-up sitting C, 18 Dec 2026, question 6).
  it('puts a garb tier reached at the new spell level in, given free, as “The Heron Mother’s tier 3 garb”', () => {
    const patron = readPatron({
      packEntryId: 'heron-mother',
      name: 'The Heron Mother',
      data: { holyGarb: [{ atSpellLevel: 0, text: 'A reed cord', itemIds: ['reed-cord'] }, { atSpellLevel: 3, text: 'A silver-threaded stole', itemIds: ['silver-stole'] }] },
    });
    const p = levelUpPreviewOf(
      base({ patron, itemName: (id) => (id === 'silver-stole' ? 'Silver-threaded stole' : undefined), filled: { from: { spellSlots: [2, 1] }, to: { spellSlots: [2, 1, 1] } } }),
    );
    expect(p.abilities.find((a) => a.from === 'garb')).toEqual({
      key: 'garb:3',
      name: 'Silver-threaded stole',
      tag: 'New',
      from: 'garb',
      sub: 'The Heron Mother’s tier 3 garb. Given free, into your pack',
      note: 'A silver-threaded stole',
      uses: null,
      change: null,
      itemIds: ['silver-stole'],
      garb: 'The Heron Mother’s tier 3 garb',
    });
  });
});

describe('Choices', () => {
  const knacks = { packEntryId: 'fen-knack', name: 'Fen knack', data: { atLevels: [1, 4, 8], forClasses: ['lantern-warden'], entries: [{ id: 'reed-step', name: 'Reed-step' }, { id: 'eel-grip', name: 'Eel grip' }] } };
  const others = { packEntryId: 'smith-knack', name: 'Smith knack', data: { atLevels: [4], forClasses: ['smith'], entries: [{ id: 'anvil', name: 'Anvil' }] } };

  // Purpose (stories 63, lu-23): a trait list whose atLevels holds the new level, for this class, is one pick.
  it('asks for the class’s atLevels trait list pick', () => {
    const p = levelUpPreviewOf(base({ traitLists: [knacks, others] }));
    expect(p.choices).toEqual([{ kind: 'trait', key: 'trait:fen-knack', listId: 'fen-knack', name: 'Fen knack', count: 1, sub: 'Pick 1 of 2. You pick at levels 1, 4 and 8' }]);
  });

  // Purpose (#2569, the picture check): a list picked from at one level only says "level 4", not "levels 4".
  it('names the one level of a list in the singular', () => {
    const once = { ...knacks, data: { ...knacks.data, atLevels: [4] } };
    expect(levelUpPreviewOf(base({ traitLists: [once] })).choices[0]?.sub).toBe('Pick 1 of 2. You pick at level 4');
  });

  // Purpose (lu-24, story 64): a caster with learnByLevel learns a spell; a book-only caster gets no row.
  it('asks to learn a spell from learnByLevel, and not for a book-only caster', () => {
    const caster = { ...warden, spellcasting: { learnByLevel: [{ level: 4, count: 2 }] } };
    expect(levelUpPreviewOf(base({ klass: caster })).choices).toEqual([{ kind: 'spell', key: 'spell', name: 'Learn 2 spells', count: 2, sub: 'Pick 2 for your book' }]);
    const bookOnly = { ...warden, spellcasting: { type: 'book' } };
    expect(levelUpPreviewOf(base({ klass: bookOnly })).choices).toEqual([]);
  });

  // Purpose (mg-3, G-208, lv-1): a new level-0 spell and new expertise points are each a choice, with how many; the
  // level-0 group is named "Level 0" (the sheet puts the pack's own word for it in its place).
  it('asks for new level-0 spells and expertise points', () => {
    const k = {
      ...warden,
      spellcasting: { known: { byLevel: [{ level: 1, count: 2 }, { level: 4, count: 3 }] } },
      skills: { names: { SW: 'Scale walls' }, points: { atStart: 2, perLevel: 1, base: 1, best: 4, name: 'Expertise' } },
    };
    expect(levelUpPreviewOf(base({ klass: k })).choices.map((c) => [c.kind, c.name, c.count])).toEqual([
      ['known', 'Level 0', 1],
      ['expertise', 'Expertise', 1],
    ]);
  });
});

describe('the foot and the levels waiting', () => {
  // Purpose (lu-25, story 66; 75-E1, E2): the foot says what is left, else Ready.
  it('says what is left', () => {
    expect(previewFootWords({ rollLeft: true, choicesLeft: 1 })).toBe('Still to do: your roll and 1 choice');
    expect(previewFootWords({ rollLeft: false, choicesLeft: 2 })).toBe('Still to do: 2 choices');
    expect(previewFootWords({ rollLeft: false, choicesLeft: 0 })).toBe('Ready');
  });

  // Purpose (story 69): XP past two levels gives two levels waiting, in order.
  it('lists each level the XP reaches', () => {
    const table = [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }, { level: 3, xp: 3000 }, { level: 4, xp: 6000 }, { level: 5, xp: 12000 }];
    expect(levelsWaiting(2, 6457, table)).toEqual([3, 4]);
    expect(levelsWaiting(3, 5999, table)).toEqual([]);
  });
});
