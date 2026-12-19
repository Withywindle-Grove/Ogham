// The words of the GM's place page in a dungeon (DT6, #952; frame 82-1). In plain words:
//   * "From the book" reads the place's read-aloud words, and nothing where the place has none;
//   * Start encounter names a room's one creature, and stays plain where there are several.
// (The encounter check tile and its words went in pp93-1, gpp-2: the check is in Rules.)
import { describe, expect, it } from 'vitest';
import { meetWords, readAloudOf } from './dungeonPage.ts';

describe('the place page in a dungeon', () => {
  it('reads the read-aloud words, trimmed, and nothing where the place has none', () => {
    expect(readAloudOf({ playerView: { text: '  Water drips from the vault.  ' } })).toBe('Water drips from the vault.');
    expect(readAloudOf({ playerView: { text: '   ' } })).toBeNull();
    expect(readAloudOf({ playerView: {} })).toBeNull();
    expect(readAloudOf({})).toBeNull();
    expect(readAloudOf(null)).toBeNull();
  });

  it('names a room’s one creature on Start encounter, with its count', () => {
    expect(meetWords([{ name: 'Bog lurker', count: null }])).toBe('Start encounter: Bog lurker');
    expect(meetWords([{ name: 'Bog lurker', count: '3' }])).toBe('Start encounter: Bog lurker ×3');
    expect(meetWords([{ name: 'Bog lurker', count: '2d4' }])).toBe('Start encounter: Bog lurker, 2d4');
    expect(meetWords([{ name: 'Bog lurker', count: null }, { name: 'Mud crab', count: null }])).toBe('Start encounter');
  });
});
