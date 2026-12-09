// The log's words for a way's state (EB8, ticket #805; spec encounter-loop-b, "A locked way" and "A way that opens
// after an event"; frames 69-11 D, 69-12 C; finding 3). Invented names only.
import { describe, expect, it } from 'vitest';
import { WAY_LOG_WORDS } from './moveWords.ts';

describe('a way’s state in the toast and the log (EB8)', () => {
  // Purpose: a door got through is "open", never "unlocked" (finding 3), the name made the start of its sentence; a
  // lock with no name still reads plainly.
  it('says the door is open', () => {
    expect(WAY_LOG_WORDS.isOpen('The strongroom door')).toBe('The strongroom door is open.');
    expect(WAY_LOG_WORDS.isOpen('the water gate')).toBe('The water gate is open.');
    expect(WAY_LOG_WORDS.isOpen(null)).toBe('The way is open.');
  });

  // Purpose: the GM's line names where an opened way leads, and its Undo says it was undone; with no name, plainly.
  it('names where an opened way leads, and its Undo', () => {
    expect(WAY_LOG_WORDS.gmOpened('5. The Reed Gate')).toBe('opened the way to 5. The Reed Gate');
    expect(WAY_LOG_WORDS.gmClosed('5. The Reed Gate')).toBe('undid opening the way to 5. The Reed Gate');
    expect(WAY_LOG_WORDS.gmOpened(null)).toBe('opened a way');
  });
});
