// Tests for the pack checker's notes on monsters at the table (spec monsters-at-the-table, piece A, MT-1;
// scripts/pack-additions.mjs, `monsterNotes`, and the rule text checks of a stat block's `spread`). Invented packs only.
import { describe, expect, it } from 'vitest';
import { additionNotes } from './pack-additions.mjs';
import { ruleTextErrors } from './pack-rule-text.mjs';

/** An invented setting that writes the new fields the way 07 says. */
const good = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-rules', name: 'Fen rules', version: '0.1.0' },
  rulesSets: [{ id: 'fen', name: 'Fen', monsterHitDie: 'd8' }],
  tables: [
    {
      id: 'fen-encounters',
      name: 'Fen encounters',
      die: 'd6',
      rows: [
        { min: 1, max: 3, result: 'Reed drake', count: '1d4', statBlockOneOf: ['reed-drake-hatchling', 'fen-rules:reed-drake-grown'] },
        { min: 4, max: 6, result: 'Silt-crabs', count: '1d6', statBlockId: 'silt-crab' },
      ],
    },
  ],
  statBlocks: [
    { id: 'reed-drake-hatchling', name: 'Reed drake, hatchling', hp: '1d8', hpAverage: 4, fields: {} },
    { id: 'reed-drake-grown', name: 'Reed drake, grown', hp: '6d8', fields: {}, imageId: 'fen-reed-drake', spread: { blocks: [{ p: 'It waits in the reeds.' }, { source: 'p. 14' }] } },
    { id: 'silt-crab', name: 'Silt-crab', fields: {}, hitDiceChoices: [{ count: 4 }, { count: 8 }, { count: 12, add: 2 }] },
  ],
});

const monsterLines = (file) => additionNotes(file).filter((n) => /statBlockOneOf|statBlockIds|statBlockId and|hitDiceChoices|monsterHitDie/.test(n));

describe('the checker on monsters at the table', () => {
  // Purpose: a pack that writes the four fields the way 07 says gets no note and no error.
  it('finds nothing wrong with the fields written as 07 says', () => {
    expect(monsterLines(good())).toEqual([]);
    expect(ruleTextErrors(good())).toEqual([]);
  });

  // Purpose: a row naming its creatures more than one way is warned about, since the app reads one.
  it('warns on a row that names its creatures more than one way', () => {
    const file = good();
    file.tables[0].rows[0].statBlockId = 'silt-crab';
    file.tables[0].rows[1].statBlockIds = ['reed-drake-hatchling'];
    file.tables[0].rows[1].statBlockOneOf = ['reed-drake-grown'];
    expect(monsterLines(file)).toEqual([
      'tables: "fen-encounters", row 1 gives statBlockId and statBlockOneOf; a row names its creatures one way: statBlockId (one), statBlockIds (all of them) or statBlockOneOf (one of a family).',
      'tables: "fen-encounters", row 2 gives statBlockId and statBlockIds and statBlockOneOf; a row names its creatures one way: statBlockId (one), statBlockIds (all of them) or statBlockOneOf (one of a family).',
    ]);
  });

  // Purpose: an id the pack lacks in statBlockOneOf is noted (a plain id, or one naming this pack), and a value that isn't a list of ids too.
  it('notes an unknown id and a malformed list in statBlockOneOf', () => {
    const file = good();
    file.tables[0].rows[0].statBlockOneOf = ['reed-drake-hatchling', 'reed-drake-elder', 'fen-rules:reed-drake-ghost', 'mire-zine:reed-drake-far'];
    file.tables[0].rows[1] = { min: 4, max: 6, result: 'Silt-crabs', count: '1d6', statBlockOneOf: 'silt-crab' };
    expect(monsterLines(file)).toEqual([
      'tables: "fen-encounters", row 1: statBlockOneOf names "reed-drake-elder", which isn\'t a stat block of this pack; the card shows it as Not in your packs.',
      'tables: "fen-encounters", row 1: statBlockOneOf names "fen-rules:reed-drake-ghost", which isn\'t a stat block of this pack; the card shows it as Not in your packs.',
      'tables: "fen-encounters", row 2: statBlockOneOf should be a list of stat block ids ("reed-drake-young"), one per kind of the family.',
    ]);
  });

  // Purpose: a pack that needs other packs may name their kinds by plain id, so the checker alone says nothing of them.
  it('leaves a plain id alone in a pack that needs other packs', () => {
    const file = good();
    file.meta.requires = [{ packId: 'mire-base', minVersion: '0.1' }];
    file.tables[0].rows[0].statBlockOneOf = ['reed-drake-elder'];
    expect(monsterLines(file)).toEqual([]);
  });

  // Purpose: a Hit Dice choice whose count isn't a whole number of 1 or more, or whose add isn't whole, is noted.
  it('notes a malformed Hit Dice choice', () => {
    const file = good();
    file.statBlocks[2].hitDiceChoices = [{ count: 0 }, { count: 2.5 }, { count: 4, add: '2' }, 6];
    expect(monsterLines(file)).toEqual([
      'statBlocks: "silt-crab", hitDiceChoices 1: count 0 isn\'t a whole number of 1 or more; the app leaves it out.',
      'statBlocks: "silt-crab", hitDiceChoices 2: count 2.5 isn\'t a whole number of 1 or more; the app leaves it out.',
      'statBlocks: "silt-crab", hitDiceChoices 3: add "2" isn\'t a whole number; the app leaves it out.',
      'statBlocks: "silt-crab", hitDiceChoices 4 should be { "count", "add"? }; the app leaves it out.',
    ]);
    file.statBlocks[2].hitDiceChoices = '4, 8 or 12';
    expect(monsterLines(file)).toEqual(['statBlocks: "silt-crab": hitDiceChoices should be a list like [{ "count": 4 }, { "count": 8, "add": 2 }].']);
  });

  // Purpose: Hit Dice choices in a pack that names no monster hit die are noted (the app could give no dice), and a die that isn't one die too.
  it('notes Hit Dice choices with no monster hit die, and a die that is not one die', () => {
    const file = good();
    delete file.rulesSets[0].monsterHitDie;
    expect(monsterLines(file)).toEqual(['statBlocks: "silt-crab" has hitDiceChoices, but no rules set of this pack names a monsterHitDie ("d8"), so the app can give no dice for them.']);
    file.rulesSets[0].monsterHitDie = '2d8';
    expect(monsterLines(file)).toEqual(['rulesSets: "fen": monsterHitDie should be one die ("d8").']);
  });

  // Purpose: a stat block's spread is checked as a class's is: what the reader leaves out is named.
  it("names what a stat block's spread leaves out", () => {
    const file = good();
    file.statBlocks[0].spread = { blocks: [{ lead: 'Armour' }, 7] };
    file.statBlocks[2].spread = 12;
    expect(ruleTextErrors(file)).toEqual([
      'statBlocks[0].spread: block 1 (lead "Armour") has no text; left out.',
      'statBlocks[0].spread: block 2 (7) isn\'t a block; left out.',
      'statBlocks[2].spread: The text (12) is neither words nor { "blocks": [ … ] }; left out.',
    ]);
  });
});
