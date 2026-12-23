// The words of the GM's place page in a dungeon (DT6, #952; frame 82-1). In plain words:
//   * "From the book" reads the place's read-aloud words, and nothing where the place has none.
// (The encounter check tile and its words went in pp93-1, gpp-2: the check is in Rules.)
import { describe, expect, it } from 'vitest';
import { readAloudOf } from './dungeonPage.ts';

describe('the place page in a dungeon', () => {
  it('reads the read-aloud words, trimmed, and nothing where the place has none', () => {
    expect(readAloudOf({ playerView: { text: '  Water drips from the vault.  ' } })).toBe('Water drips from the vault.');
    expect(readAloudOf({ playerView: { text: '   ' } })).toBeNull();
    expect(readAloudOf({ playerView: {} })).toBeNull();
    expect(readAloudOf({})).toBeNull();
    expect(readAloudOf(null)).toBeNull();
  });
});
