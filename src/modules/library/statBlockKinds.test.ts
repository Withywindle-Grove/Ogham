import { describe, expect, it } from 'vitest';
import { readPackJson } from './packFile.ts';
import { STAT_BLOCK_KINDS, kindNotes } from './supplementParts.ts';

// A stat block's kinds from one closed list (spec setting-format, A-D7, A-D17; ⚑ A-3, ruled 2026-12-01; C-F7, G-135).
// Every name is invented (hard rule 2).

const piper = (kinds: unknown) => {
  const read = readPackJson(JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'fen-rules', name: 'The fen' },
    statBlocks: [{ id: 'drowned-piper', name: 'Drowned piper', fields: { HD: 2 }, kinds }],
  }));
  if (!read.ok) throw new Error(read.message);
  return { data: read.pack.entries[0]?.data ?? {}, warnings: read.pack.warnings };
};

describe('a stat block\'s kinds', () => {
  // Purpose: the list holds exactly the 22 words ruled for ⚑ A-3, each once, and none of them draws a note.
  it('holds the 22 ruled words', () => {
    expect([...STAT_BLOCK_KINDS].sort()).toEqual([
      'animal', 'bird', 'bug', 'construct', 'demi-fey', 'demon', 'dragon', 'elemental', 'enchanted', 'fairy', 'fish',
      'fungus', 'lycanthrope', 'monstrosity', 'mortal', 'ooze', 'person', 'plant', 'reptile', 'shapechanger', 'snake',
      'undead',
    ]);
    expect(kindNotes([...STAT_BLOCK_KINDS])).toEqual([]);
  });

  // Purpose: a block with listed kinds keeps them as written and draws no note (A-D7: read and kept).
  it('keeps a listed kind', () => {
    expect(piper(['undead']).data.kinds).toEqual(['undead']);
    expect(piper(['undead']).warnings).toEqual([]);
    expect(piper(['animal', 'reptile', 'snake']).data.kinds).toEqual(['animal', 'reptile', 'snake']);
  });

  // Purpose: a word a book uses that 07 folds ("ghostly") is read as the listed word, with a note naming both.
  it('reads a fold as the listed word, with a note', () => {
    const read = piper(['ghostly', 'Fey']);
    expect(read.data.kinds).toEqual(['undead', 'fairy']);
    expect(read.warnings).toEqual([
      'statBlocks: "Drowned piper": the kind "ghostly" is read as "undead"; write "undead".',
      'statBlocks: "Drowned piper": the kind "Fey" is read as "fairy"; write "fairy".',
    ]);
  });

  // Purpose: a word off the list is kept as written and noted; a word 07 names as not a kind says why.
  it('notes a word off the list, and a word that is not a kind', () => {
    const read = piper(['glimmering', 'swarm']);
    expect(read.data.kinds).toEqual(['glimmering', 'swarm']);
    expect(read.warnings).toEqual([
      'statBlocks: "Drowned piper": the kind "glimmering" isn\'t on the list of 22 in 07 ("statBlocks").',
      'statBlocks: "Drowned piper": "swarm" isn\'t a kind: it is a trait; put it in tags.',
    ]);
  });

  // Purpose: kinds that are not a list of words are noted; words are kept and anything else is left out.
  it('notes kinds that are not a list of words', () => {
    expect(piper('undead').warnings).toEqual(['statBlocks: "Drowned piper" has kinds that aren\'t a list of words; left out.']);
    expect(piper('undead').data).not.toHaveProperty('kinds');
    const mixed = piper(['undead', 7]);
    expect(mixed.data.kinds).toEqual(['undead']);
    expect(mixed.warnings).toEqual(['statBlocks: "Drowned piper" has a kind that isn\'t a word (7); left out.']);
  });

  // Purpose: a block with no kinds reads as before.
  it('leaves a block with no kinds alone', () => {
    const read = piper(undefined);
    expect(read.data).not.toHaveProperty('kinds');
    expect(read.warnings).toEqual([]);
  });
});
