// PF8 of spec pack-format-for-the-scene (#1564; srp-11, pfs-2): the GM notes stop. A place made from a pack can be
// asked to write none of the pack's lines into its notes; not asked, the notes are as before. Read through the import
// (the test seam, pfs-1): the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json is read by
// the importer's own reader, and the place is made from the entry it keeps. Every name is invented.
import { describe, expect, it } from 'vitest';
import { readablePart } from '../library/entryRead.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { composePackPlace, PACK_NOTES_WRITTEN, type PackPlaceEntry } from './placeFromPack.ts';

/** The arrival as the import keeps it, with an encounter check of its own added (PF2 owns the test pack's checks). */
function arrival(): PackPlaceEntry {
  const read = readPackFile('pack-format-for-the-scene.pack.json', fixture);
  if (!read.ok) throw new Error(read.message);
  const entry = read.pack.entries.find((e) => e.kind === 'location' && e.packEntryId === 'sl-arrival')!;
  const data = { ...entry.data, encounterCheck: { every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] } } };
  return { packId: 'pack-format-for-the-scene', packEntryId: entry.packEntryId, name: entry.name, data: readablePart(data) };
}

describe('the GM notes stop (PF8)', () => {
  // Purpose: asked to write no notes, a place from a pack gets empty notes under every heading, though the place holds
  // the GM's notes, a secret, an unshowable creature and hazard, a quote, an encounter check, the hidden mark and a source.
  it('leaves every heading empty when asked to write no notes', () => {
    const made = composePackPlace(arrival(), undefined, { packNotes: false });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.parts.notes).toEqual({ traps: '', puzzles: '', encounters: '', treasure: '', doors: '' });
  });

  // Purpose: asked to write no notes, the place keeps everything else it is made of: its details and its pieces are
  // the same as when the notes are written.
  it('changes only the notes: the details and the pieces stay the same', () => {
    const off = composePackPlace(arrival(), undefined, { packNotes: false });
    const on = composePackPlace(arrival(), undefined, { packNotes: true });
    expect(off.ok && on.ok).toBe(true);
    if (!off.ok || !on.ok) return;
    expect(off.parts.details).toEqual(on.parts.details);
    expect(off.parts.pieces).toEqual(on.parts.pieces);
  });

  // Purpose: not asked, the notes are as today: the pack's lines in the pack's order, so the live Scene does not change
  // until the Scene build turns the default off (pfs-2).
  it('writes the notes as before when not asked, and the default still writes them', () => {
    expect(PACK_NOTES_WRITTEN).toBe(true);
    const made = composePackPlace(arrival());
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.parts.notes.traps.split('\n')).toEqual([
      'Wren lies about the bolt.',
      'Secret: The bolt was drawn from inside.',
      'Creatures: sl-bog-lurker ×2',
      'Hazards: Rotten rafter — Climbed → It snaps',
      'Quote (inscription): Keep the lamp lit for the herons.',
      'Encounter check: every 1 turn, d6 on 1',
      'Hidden until searched.',
      'Source: p. 4',
    ]);
  });
});
