// The GM's Notes on a place as one page over its five stored headings (scene-build SB6; #1677). Invented words only.
//   A page of any length up to the most comes back exactly as it was typed, whatever is in it.
//   Older notes lose nothing: a pack's run on in order; ones typed under headings keep the heading's word.
import { describe, expect, it } from 'vitest';
import { GM_NOTES_FULL, joinNotes, splitNotes } from './gmNotes.ts';
import { PLACE_TEXT_MAX, type PlaceNotes } from './placePlay.ts';

const none: PlaceNotes = { traps: '', puzzles: '', encounters: '', treasure: '', doors: '' };

describe("the GM's Notes on a place", () => {
  // Purpose: what the GM types is what they read again: short, over one heading's 4000 characters, with a line break or a
  // two-part character right at the seam, blank lines at the end, and a full page.
  it('gives back exactly what was typed, whatever its length', () => {
    const seam = 'a'.repeat(PLACE_TEXT_MAX - 1);
    for (const page of ['', 'The ferryman lied.', 'Two lines.\n\n', `${seam}\n\nafter`, `${seam}🕯🕯 lit`, 'x'.repeat(PLACE_TEXT_MAX), 'b'.repeat(PLACE_TEXT_MAX * 3 + 7), 'c'.repeat(GM_NOTES_FULL)]) {
      expect(joinNotes(splitNotes(page), false)).toBe(page);
      expect(joinNotes(splitNotes(page), true)).toBe(page);
    }
  });

  // Purpose: no heading is given more than the database takes, counted as it counts, and a page past the most is sent
  // whole, for the database to refuse, never cut short in silence.
  it('fills the headings in order, 4000 characters each, and never cuts', () => {
    const parts = splitNotes('🕯'.repeat(PLACE_TEXT_MAX + 1));
    expect([...parts.traps].length).toBe(PLACE_TEXT_MAX);
    expect(parts.puzzles).toBe('🕯');
    expect(splitNotes('d'.repeat(GM_NOTES_FULL + 5)).doors).toHaveLength(PLACE_TEXT_MAX + 5);
  });

  // Purpose: notes written before the one page are all there: a pack's lines in order, and hand-typed ones with the word
  // of the heading they stood under, since "Locked." means nothing alone.
  it('reads older notes whole, a hand-typed one with its heading', () => {
    const old = { ...none, traps: 'A loose stair.', doors: 'Locked.' };
    expect(joinNotes(old, true)).toBe('A loose stair.\nLocked.');
    expect(joinNotes(old, false)).toBe('Traps: A loose stair.\nDoors: Locked.');
    expect(joinNotes({ ...none, doors: 'Locked.' }, false)).toBe('Doors: Locked.');
  });
});
