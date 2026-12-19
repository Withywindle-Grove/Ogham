// What the GM's place page's turn and party tiles read outside a dungeon (LA7, #903; 79-9 B).
import { describe, expect, it } from 'vitest';
import { hereWords, hurtWords, partyTileOf, turnFigure, turnTileOf } from './gmPlaceTiles.ts';

const member = (name: string, hpCurrent: number | null, hpMax: number | null, archived = false) => ({ name, hpCurrent, hpMax, archived });

describe('the party tile', () => {
  // Purpose: the tile counts the group's characters in play and names each one below their most hit points, in order.
  it('counts who is here and names who is hurt, in the group’s order', () => {
    const party = partyTileOf([member('Wenna', 9, 9), member('Pell', 3, 9), member('Orrin', 0, 999), member('Tamsin', 5, 6)])!;
    expect(hereWords(party)).toBe('4 here');
    expect(hurtWords(party)).toBe('Pell at 3 of 9 HP, Orrin at 0 of 999 HP, Tamsin at 5 of 6 HP');
  });

  // Purpose: an archived character is not here, and a character with no hit points kept is counted but never hurt.
  it('leaves an archived character out, and never calls one with no hit points hurt', () => {
    const party = partyTileOf([member('Wenna', 2, 9, true), member('Pell', null, 9), member('Orrin', 4, null)])!;
    expect(hereWords(party)).toBe('2 here');
    expect(hurtWords(party)).toBeNull();
  });

  // Purpose (review of #1280, nit 5): a group with no characters in play has no party tile, never "Party / 0 here".
  it('a group with no characters in play: no tile', () => {
    expect(partyTileOf([])).toBeNull();
    expect(partyTileOf([member('Wenna', 9, 9, true)])).toBeNull();
  });
});

describe('the turn tile', () => {
  // Purpose: the figure is the band's count with a capital first letter, as 79-9 B writes it ("Turn 14").
  it('writes the count with a capital: Turn 14', () => {
    expect(turnFigure('turn 14')).toBe('Turn 14');
  });

  // Purpose (review of #1280, round 2, Important 1): only a mode that goes turn by turn has a turn tile; a day-by-day
  // mode, whose count reads "day 1", has none, and neither has a mode with no count.
  it('a turn-by-turn mode has the tile; a day-by-day mode or no count has none', () => {
    expect(turnTileOf({ name: 'Dungeon', pace: 'turn' }, 'turn 14')).toEqual({ modeName: 'Dungeon', step: 'turn 14' });
    expect(turnTileOf({ name: 'Walking the fen', pace: 'day' }, 'day 1')).toBeNull();
    expect(turnTileOf({ name: 'Dungeon', pace: 'turn' }, null)).toBeNull();
    expect(turnTileOf(null, 'turn 14')).toBeNull();
  });
});
