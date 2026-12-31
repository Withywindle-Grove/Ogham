import { describe, expect, it } from 'vitest';
import { brokenLinkNotes, ruleTextNotes } from './pack-rule-text.mjs';

const pack = (words) => ({ items: [{ id: 'fen-lantern', name: 'Fen lantern', description: words }] });

describe('the pack checker on a link that is typed wrongly', () => {
  // Purpose: the maker of a pack is told where a link is broken, so it is mended before an import.
  it.each([
    ['one bracket short', 'Look [[npc:old-tom|a man] here'],
    ['never closed', 'Look [[npc:old-tom and on.'],
    ['with a bracket too early', '[[npc:fen:]old-tom|a man]]'],
  ])('warns of a link %s', (_, words) => {
    const notes = brokenLinkNotes(pack(words));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^items\[0\]\.description: .*isn't a whole link/);
    expect(ruleTextNotes(pack(words))).toEqual(expect.arrayContaining(notes));
  });

  // Purpose: a well written link and a style mark give no such warning.
  it('says nothing of whole links and marks', () => {
    expect(brokenLinkNotes(pack('[[npc:old-tom|a man]], [[item:key]] and [[mark:b|bold]]'))).toEqual([]);
  });
});
