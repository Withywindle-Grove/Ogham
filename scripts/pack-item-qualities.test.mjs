// Tests for the pack checker's item qualities (FX2-8, #749; fx2-7, B18, B22; scripts/pack-item-qualities.mjs): an
// item's quality no rules set's itemQualities names, noted once a quality, and an itemQualities that is malformed.
// Notes only. Every name is made up.
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { itemQualityNotes } from './pack-item-qualities.mjs';

const words = [
  { name: 'Missile', text: 'Thrown or shot.' },
  { name: 'blunt', text: 'Strikes without an edge.' },
];
const sling = { id: 'reed-sling', name: 'Reed sling', category: 'weapon', weapon: { damage: '1d4', qualities: ['Missile (40/80/160)', 'Blunt'] }, weaponTags: ['Missile', 'BLUNT'] };
const club = { id: 'reed-club', name: 'Reed club', category: 'weapon', weapon: { damage: '1d4' }, weaponTags: ['Blunt', 'Hooked'] };
const hook = { id: 'eel-hook', name: 'Eel hook', category: 'weapon', qualities: ['Hooked', 'Barbed'] };

describe('item qualities and their words', () => {
  // Purpose: a pack whose every item quality has words in a rules set (matched without regard to case, and by the first word before figures) passes with no note.
  it('passes when every quality is named, in any case or by its first word', () => {
    expect(itemQualityNotes({ rulesSets: [{ id: 'fen-rules', itemQualities: words }], items: [sling] })).toEqual([]);
  });

  // Purpose: the checker notes, among the Format notes, each quality no itemQualities names, once a quality, with the items that carry it.
  it('notes an unnamed quality once, naming the items that carry it', () => {
    const pack = { rulesSets: [{ id: 'fen-rules', itemQualities: words }], items: [sling, club, hook] };
    const notes = [
      'Item quality "Hooked" (on "reed-club" and 1 more) has no words in any rules set\'s itemQualities; the item\'s pop-up shows its name alone.',
      'Item quality "Barbed" (on "eel-hook") has no words in any rules set\'s itemQualities; the item\'s pop-up shows its name alone.',
    ];
    expect(itemQualityNotes(pack)).toEqual(notes);
    expect(formatNotes(pack)).toEqual(expect.arrayContaining(notes));
  });

  // Purpose: the checker notes an itemQualities that is not a list, and an entry of it that is not a name and words.
  it('notes an itemQualities that is malformed', () => {
    expect(itemQualityNotes({ rulesSets: [{ id: 'fen-rules', itemQualities: { Blunt: 'Strikes.' } }] })).toEqual(['rulesSets: "fen-rules" itemQualities should be a list of { "name", "text" }; the app reads none of it.']);
    expect(itemQualityNotes({ rulesSets: [{ id: 'fen-rules', itemQualities: [{ name: 'Blunt' }, 'Missile', { name: 'Hooked', text: 'Catches.' }] }] })).toEqual([
      'rulesSets: "fen-rules" itemQualities[0] should be { "name", "text" }, each in words; the app reads none of that entry.',
      'rulesSets: "fen-rules" itemQualities[1] should be { "name", "text" }, each in words; the app reads none of that entry.',
    ]);
  });
});
