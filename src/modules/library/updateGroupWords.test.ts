// The grouped Update preview's words (spec update-at-scale D4, ticket #384; frames 58-4 and 58-5 of december/58,
// approved 2026-12-02). What it checks, in plain words:
//   * a kind's row reads "Spells" over "1 removed, 14 new, 40 reworded", the counts in that fixed order with 0 left out,
//     and 9,999 with its comma; the pop-up's title is "Items, 812 reworded"; a find that matches nothing reads
//     "No item matches “quill”." (sdq-3);
//   * a rename reads "was Lamp-bearer. Wren uses it.", with two or more users named in a list;
//   * the places' words: "14 take the book’s new words", "1 takes…", "In The Marsh Road and Winter at Reedholm" (more
//     than three campaigns counted), "2 keep your words", a kept place's line with the parts players saw, and a
//     campaign another GM runs;
//   * the changelog's dates read "28 November" from the file's 2026-11-28, a line with no date its version, and the
//     fold's words say how many more and their dates.
import { describe, expect, it } from 'vitest';
import {
  changelogDateWords,
  findKindWords,
  keptLineWords,
  keptCountWords,
  kindCountWords,
  kindTitleWords,
  moreNotesWords,
  noKindMatchWords,
  otherGmWords,
  refreshedCountWords,
  refreshedWhereWords,
  renamedLineWords,
} from './updateGroupWords.ts';

describe('a kind’s line', () => {
  it('names the kind and its counts in a fixed order, 0 left out, large counts with a comma', () => {
    expect(kindTitleWords(['optional rule', 'optional rules'])).toBe('Optional rules');
    expect(kindTitleWords(['XP table', 'XP tables'])).toBe('XP tables');
    expect(findKindWords(['item', 'items'])).toBe('Find an item');
    expect(findKindWords(['spell', 'spells'])).toBe('Find a spell');
    expect(noKindMatchWords(['item', 'items'], ' quill ')).toBe('No item matches “quill”.');
    expect(kindCountWords({ renamed: 0, removed: 1, new: 14, reworded: 40 })).toBe('1 removed, 14 new, 40 reworded');
    expect(kindCountWords({ renamed: 3, removed: 0, new: 0, reworded: 0 })).toBe('3 renamed');
    expect(kindCountWords({ renamed: 0, removed: 0, new: 0, reworded: 9999 })).toBe('9,999 reworded');
  });
});

describe('a rename', () => {
  it('says the old name and who uses it', () => {
    expect(renamedLineWords('Lamp-bearer', 'Lantern Warden', [])).toBe('was Lamp-bearer');
    expect(renamedLineWords('Lamp-bearer', 'Lantern Warden', ['Wren'])).toBe('was Lamp-bearer. Wren uses it.');
    expect(renamedLineWords('Lamp-bearer', 'Lantern Warden', ['Wren', 'Pell', 'Ash'])).toBe('was Lamp-bearer. Wren, Pell and Ash use it.');
    expect(renamedLineWords('Lantern Warden', 'Lantern Warden', ['Wren'])).toBe('Wren uses it.');
  });
});

describe('the places’ words', () => {
  it('counts the refreshed places and says where', () => {
    expect(refreshedCountWords(14)).toBe('14 take the book’s new words');
    expect(refreshedCountWords(1)).toBe('1 takes the book’s new words');
    expect(refreshedWhereWords(['The Marsh Road', 'Winter at Reedholm'])).toBe('In The Marsh Road and Winter at Reedholm');
    expect(refreshedWhereWords(['The Marsh Road'])).toBe('In The Marsh Road');
    expect(refreshedWhereWords(['A', 'B', 'C', 'D'])).toBe('In 4 campaigns');
  });

  it('counts and words the kept places, and a campaign another GM runs', () => {
    expect(keptCountWords(2)).toBe('2 keep your words');
    expect(keptCountWords(1)).toBe('1 keeps your words');
    expect(keptLineWords('The Marsh Road', 0)).toBe('The Marsh Road. Book’s words changed.');
    expect(keptLineWords('Winter at Reedholm', 2)).toBe('Winter at Reedholm. Book’s words changed. 2 parts players saw kept.');
    expect(keptLineWords('Winter at Reedholm', 1)).toBe('Winter at Reedholm. Book’s words changed. 1 part players saw kept.');
    expect(otherGmWords('Reed Hollow', 'Ada')).toBe('Reed Hollow is run by Ada: its places stay as they are.');
    expect(otherGmWords('Reed Hollow', null)).toBe('Reed Hollow is run by another GM: its places stay as they are.');
  });
});

describe('the changelog’s words', () => {
  it('reads the date as day and month, or the version when there is none', () => {
    expect(changelogDateWords({ version: '3', date: '2026-11-28', text: '' })).toBe('28 November');
    expect(changelogDateWords({ version: '3', date: '2026-11-02', text: '' })).toBe('2 November');
    expect(changelogDateWords({ version: '3.1', date: '', text: '' })).toBe('Version 3.1');
  });

  it('says how many more and their dates on the fold', () => {
    const at = (date: string) => ({ version: '1', date, text: '' });
    expect(moreNotesWords([at('2026-11-10'), at('2026-11-06'), at('2026-11-04'), at('2026-11-02')])).toEqual({ label: '4 more', note: '2 to 10 November' });
    expect(moreNotesWords([at('2026-11-02'), at('2026-10-30')])).toEqual({ label: '2 more', note: '30 October to 2 November' });
    expect(moreNotesWords([at('2026-11-02')])).toEqual({ label: '1 more', note: '2 November' });
    expect(moreNotesWords([at(''), at('')])).toEqual({ label: '2 more' });
  });
});
