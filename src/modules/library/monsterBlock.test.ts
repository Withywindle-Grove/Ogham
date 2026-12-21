// Spec monsters-at-the-table, piece A (MT-1): a stat block's hit-points plan (its five kinds and a picked choice), the
// setting's monster hit die, and the block's book entry (`spread`) and picture (`imageId`), kept for the GM alone.
// Invented creatures only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { describeEntry } from './describe.ts';
import { choiceDice, hpPlan, monsterHitDieOf, readDie, readHitDiceChoices, statBlockBook } from './monsterBlock.ts';
import { PLAYER_FACING, readPackJson } from './packFile.ts';

describe('the hit-points plan', () => {
  // Purpose: dice with a printed average give that average, unmarked, so the sheet says "Average." with the book's figure.
  it('gives dice and the printed average', () => {
    expect(hpPlan({ hp: '2d8+1', hpAverage: 10 }, 'd8')).toEqual({ kind: 'dice', dice: '2d8+1', average: 10, averageWorkedOut: false });
    // The average written after the dice, as "2d8+1 (10)", reads the same.
    expect(hpPlan({ hp: '2d8+1 (10)' }, null)).toEqual({ kind: 'dice', dice: '2d8+1', average: 10, averageWorkedOut: false });
  });

  // Purpose: dice with no printed average get one worked out, rounded down and marked, so the sheet can say so (state J).
  it('works out an average the block does not print, rounded down, and marks it', () => {
    expect(hpPlan({ hp: '3d8' }, null)).toEqual({ kind: 'dice', dice: '3d8', average: 13, averageWorkedOut: true });
    expect(hpPlan({ hp: '1d4-3' }, null)).toEqual({ kind: 'dice', dice: '1d4-3', average: 0, averageWorkedOut: true });
  });

  // Purpose: a fixed number needs no roll (state K), whether written as a number, as digits, or as an average alone.
  it('gives a fixed number with no roll', () => {
    expect(hpPlan({ hp: 12 }, 'd8')).toEqual({ kind: 'fixed', value: 12 });
    expect(hpPlan({ hp: '0' }, 'd8')).toEqual({ kind: 'fixed', value: 0 });
    expect(hpPlan({ hpAverage: 999 }, 'd8')).toEqual({ kind: 'fixed', value: 999 });
  });

  // Purpose: a block whose page says its hit points vary keeps its own words (state L), never a figure the app made up.
  it('gives the block its own words when its hit points vary', () => {
    expect(hpPlan({ hp: 'By the size of the swarm', hpVaries: true }, 'd8')).toEqual({ kind: 'varies', words: 'By the size of the swarm' });
    expect(hpPlan({ hpVaries: true }, 'd8')).toEqual({ kind: 'varies', words: '' });
  });

  // Purpose: with nothing to go on, the plan says so, and the foe is added with no hit points set ("Set max").
  it('gives none when the block has nothing to go on', () => {
    expect(hpPlan({}, 'd8')).toEqual({ kind: 'none' });
    expect(hpPlan({ hp: 'lots' }, 'd8')).toEqual({ kind: 'none' });
  });

  // Purpose: a range line asks "How many Hit Dice?" with the pack's choices and the setting's die, and its own hp and
  // hpAverage are ignored (they hold one size's figures, not the range's).
  it('asks for the Hit Dice on a range line, ignoring its hp and hpAverage', () => {
    const silt = { hp: '4d8', hpAverage: 18, hitDiceChoices: [{ count: 4 }, { count: 8 }, { count: 12, add: 3 }] };
    expect(hpPlan(silt, 'd8')).toEqual({ kind: 'choose', die: 'd8', choices: [{ count: 4, add: 0 }, { count: 8, add: 0 }, { count: 12, add: 3 }] });
  });

  // Purpose: a picked choice turns the plan into dice (count × die + add), its average worked out, rounded down and marked.
  it('turns a picked choice into dice', () => {
    const silt = { hp: '4d8', hpAverage: 18, hitDiceChoices: [{ count: 4 }, { count: 12, add: 3 }] };
    expect(hpPlan(silt, 'd8', { count: 4, add: 0 })).toEqual({ kind: 'dice', dice: '4d8', average: 18, averageWorkedOut: true });
    expect(hpPlan(silt, 'd8', { count: 12, add: 3 })).toEqual({ kind: 'dice', dice: '12d8+3', average: 57, averageWorkedOut: true });
    expect(hpPlan(silt, 'd6', { count: 3, add: -1 })).toEqual({ kind: 'dice', dice: '3d6-1', average: 9, averageWorkedOut: true });
  });

  // Purpose: a range line with no monster hit die, or no usable choice, has no dice to give, and still ignores its hp.
  it('gives none for a range line with no die or no usable choice', () => {
    expect(hpPlan({ hp: '4d8', hitDiceChoices: [{ count: 4 }] }, null)).toEqual({ kind: 'none' });
    expect(hpPlan({ hp: '4d8', hitDiceChoices: [{ count: 0 }, 'eight'] }, 'd8')).toEqual({ kind: 'none' });
  });

  // Purpose: the choices are read leniently: a bad entry is left out, a repeat kept once, `add` 0 when left out.
  it('reads the Hit Dice choices leniently', () => {
    expect(readHitDiceChoices(undefined)).toBeNull();
    expect(readHitDiceChoices('4, 8')).toEqual([]);
    expect(readHitDiceChoices([{ count: 4 }, { count: 4, add: 0 }, { count: 2.5 }, { count: 6, add: 'two' }, { count: 6, add: -2 }])).toEqual([{ count: 4, add: 0 }, { count: 6, add: -2 }]);
    expect(choiceDice({ count: 8, add: 0 }, 'd8')).toBe('8d8');
  });
});

describe('the monster hit die', () => {
  // Purpose: the setting's die is read from the first rules set that names one readably, in the forms a pack may write.
  it('reads the first readable die of the rules sets', () => {
    expect(monsterHitDieOf([{ monsterHitDie: 'eight' }, { monsterHitDie: '1D10' }, { monsterHitDie: 'd6' }])).toBe('d10');
    expect(monsterHitDieOf([{}])).toBeNull();
    expect(readDie('2d8')).toBeNull();
    expect(readDie('d1')).toBeNull();
  });
});

describe("a stat block's book entry and picture", () => {
  const block = {
    id: 'reed-drake-grown',
    name: 'Reed drake, grown',
    imageId: 'fen-reed-drake',
    hp: '6d8',
    hitDiceChoices: [{ count: 6 }],
    spread: { blocks: [{ lead: 'Armour', text: '5' }, { p: 'It waits where the reeds are thickest.' }, { source: 'p. 14' }] },
  };

  // Purpose: the entry's blocks are read as a class's spread is, its source lines kept apart for the foot, and its picture's id kept.
  it('reads the spread and the picture', () => {
    expect(statBlockBook(block)).toEqual({
      blocks: [{ kind: 'lead', lead: 'Armour', text: '5' }, { kind: 'p', text: 'It waits where the reeds are thickest.' }],
      sources: ['p. 14'],
      imageId: 'fen-reed-drake',
    });
    expect(statBlockBook({ name: 'Mudling' })).toEqual({ blocks: [], sources: [], imageId: null });
  });

  // Purpose: the importer keeps both fields with the block, and a stat block stays the GM's: a player's device never receives one.
  it('keeps them with the block, for the GM alone', () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen', name: 'Fen', version: '0.1.0' }, statBlocks: [block] }));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const entry = read.pack.entries.find((e) => e.kind === 'statBlock')!;
    expect(entry.data.spread).toEqual(block.spread);
    expect(entry.data.imageId).toBe('fen-reed-drake');
    expect(PLAYER_FACING).not.toContain('statBlock');
  });

  // Purpose: the spread and the Hit Dice choices are never drawn as raw rows of the block's details (From the book and
  // "How many Hit Dice?" show them).
  it('leaves the spread and the Hit Dice choices out of the block\'s rows', () => {
    const { lines } = describeEntry({ kind: 'statBlock', packEntryId: block.id, name: block.name, data: block }, () => undefined, { gm: true });
    expect(lines.map((l) => l.label).some((l) => /spread|hit dice choices/i.test(l))).toBe(false);
  });
});
