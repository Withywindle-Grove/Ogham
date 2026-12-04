// Compare (spec update-at-scale D4, ticket #384; frame 58-6 of december/58, approved 2026-12-02; ⚑ D-2 ruled A): a
// place the GM edited, beside the book's new words. Invented places only. What it checks, in plain words:
//   * the book's words that differ from the GM's are marked changed, in runs, spaces between two changed words
//     included; words they share are not; an empty side marks the whole other side;
//   * only the parts that differ are given, in a fixed order (the name, what players call it, what the players see,
//     the notes, what only the GM sees), each with the GM's words and the book's;
//   * the notes are one part, as one text (a pack place's notes run across the note columns as one text); nothing
//     differs, nothing to compare.
import { describe, expect, it } from 'vitest';
import { composePackPlace, type PackPlaceEntry } from './placeFromPack.ts';
import { comparePlace, wordChanges } from './placeCompare.ts';
import type { StoredPackPlace } from './placeRefresh.ts';

const mill = (description: string, notes = 'Old Tam keeps it.'): PackPlaceEntry => ({
  packId: 'pack-fen',
  packEntryId: 'sunken-mill',
  name: 'The Sunken Mill',
  data: { id: 'sunken-mill', name: 'The Sunken Mill', playerView: { text: description }, gm: { notes } },
});

function madeFrom(entry: PackPlaceEntry): StoredPackPlace {
  const composed = composePackPlace(entry);
  if (!composed.ok) throw new Error(composed.message);
  const { details, notes, pieces } = composed.parts;
  return {
    id: 'place-1',
    name: entry.name,
    playersName: details.players_name,
    notes: { ...notes },
    pack: { packId: entry.packId, entryId: entry.packEntryId },
    pieces: pieces.map((p, at) => ({ id: `piece-${at}`, kind: p.kind, text: p.body, gm: { value: p.gm_value, trigger: p.gm_trigger, statLine: p.gm_stat_line }, shown: false })),
  };
}

describe('wordChanges: the book’s words, the changed ones marked', () => {
  it('marks the words the book added or changed, in one run each, and not the words both share', () => {
    expect(wordChanges('A tall mill, its wheel still.', 'A tall mill on stilts. Its wheel turns.')).toEqual([
      { text: 'A tall ', changed: false },
      { text: 'mill on stilts. Its', changed: true },
      { text: ' wheel ', changed: false },
      { text: 'turns.', changed: true },
    ]);
  });

  it('marks nothing when the words are the same, and everything when the GM’s side is empty', () => {
    expect(wordChanges('Reeds choke the race.', 'Reeds choke the race.')).toEqual([{ text: 'Reeds choke the race.', changed: false }]);
    expect(wordChanges('', 'Reeds choke the race.')).toEqual([{ text: 'Reeds choke the race.', changed: true }]);
    expect(wordChanges('Reeds.', '')).toEqual([]);
  });

  it('keeps a line break where the book has one', () => {
    expect(wordChanges('One.\nTwo.', 'One.\nTwo and three.')).toEqual([
      { text: 'One.\n', changed: false },
      { text: 'Two and three.', changed: true },
    ]);
  });
});

describe('comparePlace: the parts that differ, the GM’s words beside the book’s', () => {
  it('gives only what the players see when only the description changed', () => {
    const parts = comparePlace({ ...madeFrom(mill('A tall mill.')), pieces: madeFrom(mill('A tall mill, its wheel still.')).pieces }, mill('A tall mill on stilts.'));
    expect(parts.map((p) => p.label)).toEqual(['What the players see']);
    expect(parts[0]!.mine).toBe('A tall mill, its wheel still.');
    expect(parts[0]!.book.map((w) => w.text).join('')).toBe('A tall mill on stilts.');
  });

  it('gives the name and the notes, in order, the notes as one text', () => {
    const edited = { ...madeFrom(mill('A tall mill.')), name: 'Tam’s mill', notes: { ...madeFrom(mill('A tall mill.')).notes, puzzles: 'Old Tam owes the party a favour.' } };
    const parts = comparePlace(edited, mill('A tall mill.', 'Old Tam keeps it and the cellar.'));
    expect(parts.map((p) => p.label)).toEqual(['Name', 'Your notes']);
    expect(parts[0]).toMatchObject({ mine: 'Tam’s mill', book: [{ text: 'The Sunken Mill', changed: true }] });
    expect(parts[1]!.mine).toBe('Old Tam keeps it.\nOld Tam owes the party a favour.');
    expect(parts[1]!.book.map((w) => w.text).join('')).toContain('Old Tam keeps it and the cellar.');
  });

  it('gives nothing when nothing differs', () => {
    expect(comparePlace(madeFrom(mill('A tall mill.')), mill('A tall mill.'))).toEqual([]);
  });

  it('gives what only the GM sees when a piece’s GM-only fact changed', () => {
    const exit = (to: string): PackPlaceEntry => ({ ...mill('A tall mill.'), data: { ...mill('A tall mill.').data, playerView: { text: 'A tall mill.', exits: [{ text: 'A sluice gate', to }] } } });
    const parts = comparePlace(madeFrom(exit('fen-lock')), exit('reed-weir'));
    expect(parts.map((p) => p.label)).toEqual(['What only you see']);
    expect(parts[0]!.mine).toBe('Leads to fen-lock');
  });
});
