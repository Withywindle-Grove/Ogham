// The traps of a place's book text, by the row each names (scene-build SB24; #1697). Invented traps.
import { describe, expect, it } from 'vitest';
import { trapKindWords, trapRowsOf } from './trapRows.ts';

describe('the traps of a place', () => {
  // Purpose (97-G70, 97-G71): a hazard that names a row is that row's trap, with its kind and the chance it springs; one
  // that names none is words only, and gives no trap.
  it('are the hazards that name a row, each with its kind and its chance', () => {
    const traps = trapRowsOf({
      hazards: [
        { name: 'Loose planks', row: 'planks', kind: 'room', chance: { die: 'd6', on: [1, 2] } },
        { name: 'Bad air', kind: 'room', chance: { die: 'd6', on: [1] } },
        { name: 'Iron box', row: 'box', kind: 'treasure' },
      ],
    });
    expect([...traps.values()]).toEqual([
      { rowId: 'planks', name: 'Loose planks', kind: 'room', springs: { faces: '1–2', die: 'd6' } },
      { rowId: 'box', name: 'Iron box', kind: 'treasure', springs: null },
    ]);
  });

  // Purpose: nothing a pack writes stops the page: a kind the app doesn't know is none, a chance on no face is none, and
  // of two hazards that name one row the first is the trap.
  it('take what a pack writes, and the first of two for one row', () => {
    const traps = trapRowsOf({ hazards: [{ name: 'The sill', row: 'sill', kind: 'odd', chance: { die: 'd6', on: [] } }, { name: 'Another', row: 'sill' }, 'words', { name: 'A number', row: 7 }] });
    expect([...traps.values()]).toEqual([{ rowId: 'sill', name: 'The sill', kind: null, springs: null }]);
    expect(trapRowsOf({}).size).toBe(0);
  });

  // Purpose (trp-1; reading 2): the kind is said as a word, and a trap the pack doesn't mark is "Trap".
  it('say their kind as a word', () => {
    expect([trapKindWords('room'), trapKindWords('treasure'), trapKindWords(null)]).toEqual(['Room trap', 'Treasure trap', 'Trap']);
  });
});
