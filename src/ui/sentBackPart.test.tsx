// A section of the sent-back review that is for reading only (#2644; page 124, clw-9). Invented names only.
import { describe, expect, it } from 'vitest';
import { sentBackPart } from './SentBackReview.tsx';

describe('a section to read only', () => {
  // Purpose: the armour class and the spells have no Change on the player's review, and their lead words are quiet.
  it('has no Change, and quiet lead words', () => {
    const section = { id: 'spells', title: 'First spells', readOnly: true, lines: [{ lead: 'Picked', text: 'Lamp of reeds' }] };
    const part = sentBackPart(section, () => {});
    expect(part).not.toHaveProperty('onChange');
    expect(part.lines).toEqual([{ text: 'Lamp of reeds', lead: { text: 'Picked:', quiet: true } }]);
  });

  // Purpose: every other section keeps its Change.
  it('leaves Change on the others', () => {
    expect(sentBackPart({ id: 'hp', title: 'Hit points', lines: [{ text: 'HP 3' }] }, () => {})).toHaveProperty('onChange');
  });
});
