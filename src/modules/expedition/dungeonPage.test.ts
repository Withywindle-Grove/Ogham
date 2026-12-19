// The words of the GM's place page in a dungeon (DT6, #952; frame 82-1). In plain words:
//   * "From the book" reads the place's read-aloud words, and nothing where the place has none;
//   * the encounter check tile says how often, and under it only the chance as "x in y" (so the die's glyph can stand
//     before it; #1133 B, G6), no next turn;
//   * a place's own "none" reads "None here"; a check raised on each move reads its chance too;
//   * Start encounter names a room's one creature, and stays plain where there are several.
import { describe, expect, it } from 'vitest';
import { checkTileWords, meetWords, readAloudOf } from './dungeonPage.ts';

describe('the place page in a dungeon', () => {
  it('reads the read-aloud words, trimmed, and nothing where the place has none', () => {
    expect(readAloudOf({ playerView: { text: '  Water drips from the vault.  ' } })).toBe('Water drips from the vault.');
    expect(readAloudOf({ playerView: { text: '   ' } })).toBeNull();
    expect(readAloudOf({ playerView: {} })).toBeNull();
    expect(readAloudOf({})).toBeNull();
    expect(readAloudOf(null)).toBeNull();
  });

  it('says how often and only the chance, "x in y", on the tile', () => {
    expect(checkTileWords({ every: { value: 2, unit: 'turn' }, chance: { die: 'd8', on: [1] } })).toEqual({ figure: 'Every 2 turns', line: '1 in 8' });
    expect(checkTileWords({ every: null, chance: { die: 'd6', on: [1, 2] } })).toEqual({ figure: 'Every turn', line: '2 in 6' });
    // A die the app can't count keeps the pack's faces and die.
    expect(checkTileWords({ every: null, chance: { die: '2d6', on: [2] } })).toEqual({ figure: 'Every turn', line: '2 on 2d6' });
    expect(checkTileWords({ every: { value: 2, unit: 'turn' }, chance: null, byTerrain: true })).toEqual({ figure: 'Every 2 turns', line: 'by terrain' });
    expect(checkTileWords({ every: { value: 2, unit: 'turn' }, chance: null })).toEqual({ figure: 'Every 2 turns', line: null });
  });

  it('reads a place’s own "none" as None here, and a check raised on each move by its chance', () => {
    expect(checkTileWords({ every: null, chance: null, none: true })).toEqual({ figure: 'None here', line: null });
    expect(checkTileWords({ every: null, chance: { die: 'd6', on: [1] }, eachMove: true })).toEqual({ figure: 'On every move', line: '1 in 6' });
    expect(checkTileWords(null)).toBeNull();
  });

  it('names a room’s one creature on Start encounter, with its count', () => {
    expect(meetWords([{ name: 'Bog lurker', count: null }])).toBe('Start encounter: Bog lurker');
    expect(meetWords([{ name: 'Bog lurker', count: '3' }])).toBe('Start encounter: Bog lurker ×3');
    expect(meetWords([{ name: 'Bog lurker', count: '2d4' }])).toBe('Start encounter: Bog lurker, 2d4');
    expect(meetWords([{ name: 'Bog lurker', count: null }, { name: 'Mud crab', count: null }])).toBe('Start encounter');
  });
});
