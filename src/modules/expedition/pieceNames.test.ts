// The pack's ids in a piece's GM-only facts (plan dec-scene-quickfix Q7; F20 c, F21 b), which a person's sheet and who can
// be met at a place read. Invented names only.
import { describe, expect, it } from 'vitest';
import { composePackPlace } from './placeFromPack.ts';
import { countInLine, idsInFacts, isNamedKind, noteInLine, shownLineFirst, type GmFacts } from './pieceNames.ts';

const facts = (value = '', statLine = '', trigger = ''): GmFacts => ({ value, trigger, statLine });

describe('the ids a piece names', () => {
  // Purpose: each of the composer's three shapes gives its id with its kind, and words a GM typed give none.
  it('reads an item, a character and a creature, and nothing from typed words', () => {
    expect(idsInFacts(facts('40 gp, Item: silver-arrows'))).toEqual([{ kind: 'item', id: 'silver-arrows' }]);
    expect(idsInFacts(facts('', 'NPC: mf-npc-oswy'))).toEqual([{ kind: 'npc', id: 'mf-npc-oswy' }]);
    expect(idsInFacts(facts('', 'bog-lurker ×6 (asleep)'))).toEqual([{ kind: 'statBlock', id: 'bog-lurker' }]);
    expect(idsInFacts(facts('40 gp', 'Hits hard, flees at half'))).toEqual([]);
    expect(idsInFacts(facts('', 'a creature ×2'))).toEqual([]);
  });

  // Purpose: what the composer stores for a pack's place is read back: a person, a thing beside its value, a creature.
  it('reads what the composer stored', () => {
    const made = composePackPlace({
      packId: 'pack-reed',
      packEntryId: 'the-jetty',
      name: 'The jetty',
      data: {
        playerView: { people: [{ description: 'A ferryman mends a net.', npcId: 'mf-npc-oswy' }] },
        treasure: [{ text: 'A quiver under the planks.', itemId: 'silver-arrows', value: { gp: 40 } }],
        contents: [{ statBlockId: 'bog-lurker', count: 6, note: 'asleep', appearance: 'Six humps in the mud.' }],
      },
    });
    if (!made.ok) throw new Error(made.message);
    const stored = made.parts.pieces.map((p) => ({ value: p.gm_value, trigger: p.gm_trigger, statLine: p.gm_stat_line }));
    expect(stored.map(idsInFacts)).toEqual([[{ kind: 'npc', id: 'mf-npc-oswy' }], [{ kind: 'item', id: 'silver-arrows' }], [{ kind: 'statBlock', id: 'bog-lurker' }]]);
    expect(stored.map((s) => countInLine(s.statLine))).toEqual([null, null, '6']);
  });

  // Purpose: a creature's count is read whole, its note left out, for a named creature and for one with no id.
  it('reads how many a stat line says', () => {
    expect(countInLine('bog-lurker ×6 (asleep in the reeds)')).toBe('6');
    expect(countInLine('bog-lurker ×1d4 × 10')).toBe('1d4 × 10');
    expect(countInLine('a creature ×999')).toBe('999');
    expect(countInLine('bog-lurker')).toBeNull();
  });

  // Purpose (#2693): a creature's note is read whole, brackets of its own included, with a count, with dice and with none.
  it('reads the note a stat line ends with', () => {
    expect(noteInLine('bog-lurker ×6 (asleep in the reeds)')).toBe('asleep in the reeds');
    expect(noteInLine('bog-lurker ×1d4 × 10 (at dusk (or later))')).toBe('at dusk (or later)');
    expect(noteInLine('bog-lurker (asleep)')).toBe('asleep');
    expect(noteInLine('a creature ×2 (in the hold)')).toBe('in the hold');
    expect(noteInLine('bog-lurker ×6')).toBeNull();
    expect(noteInLine('Hits hard, flees (at half)')).toBeNull();
  });

  // Purpose (#2468): of one person's lines a shown one is taken before a hidden one, wherever it stands; the first of two
  // alike; the one there is; null with none.
  it('takes a line players see first, else the first', () => {
    const line = (id: string, shown: boolean) => ({ id, shown });
    const taken = (...lines: { id: string; shown: boolean }[]) => shownLineFirst(lines)?.id ?? null;
    expect(taken(line('new', false), line('seen', true))).toBe('seen');
    expect(taken(line('seen', true), line('new', false))).toBe('seen');
    expect(taken(line('a', false), line('b', false))).toBe('a');
    expect(taken(line('new', false), line('a', true), line('b', true))).toBe('a');
    expect(taken(line('only', false))).toBe('only');
    expect(taken()).toBeNull();
  });

  // Purpose (#2672): a line shown now, else one shown before, else the first.
  it('takes a line shown before when none is shown now', () => {
    const line = (id: string, shown = false) => ({ id, shown });
    expect(shownLineFirst([line('new'), line('old')], new Set(['old']))?.id).toBe('old');
    expect(shownLineFirst([line('old'), line('now', true)], new Set(['old']))?.id).toBe('now');
    expect(shownLineFirst([line('new'), line('old')], new Set())?.id).toBe('new');
  });

  // Purpose: only a creature, a character and a thing are named.
  it('names a creature, a character and a thing, and no other kind', () => {
    expect(['statBlock', 'npc', 'item', 'location', 'table', ''].filter(isNamedKind)).toEqual(['statBlock', 'npc', 'item']);
  });
});
