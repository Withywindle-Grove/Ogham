// Which made places an Update refreshes, and which keep the GM's words (spec update-at-scale, D2, ticket #381; ⚑ D-1
// ruled A at sitting B). Invented places only. What it checks, in plain words:
//   * a place made from a pack whose words still equal what the old entry composes takes the new entry's words; one the
//     GM edited keeps his words; one edited and then put back counts as not edited; one whose book words did not change
//     is unchanged;
//   * a piece not yet shown takes the new words and stays unshown; a GM-only fact lands in the GM-only part, as
//     composePackPlace splits it; a piece already shown keeps its words, and the place counts as kept (D-1 A);
//   * across an Update: a removed entry's place is left as it is, a renamed one is found through the old-id map, a place
//     made by hand is never a candidate; the count of places refreshed and the kept ones by name;
//   * a place renamed by an earlier Update keeps following its entry (#382), and a file's own key order is not new words;
//   * a place an older import made, with the pack's lines in its notes, still follows its pack, its notes with it (#1693).
import { describe, expect, it } from 'vitest';
import type { PackEntry } from '../library/packFile.ts';
import { composePackPlace, type PackPlaceEntry } from './placeFromPack.ts';
import { placeRefresh, placesRefreshed, type StoredPackPlace, type StoredPackPiece } from './placeRefresh.ts';

/** The invented mill as one version of its pack wrote it. */
const mill = (description: string, extra: Record<string, unknown> = {}): PackPlaceEntry => ({
  packId: 'pack-fen',
  packEntryId: 'sunken-mill',
  name: 'The Sunken Mill',
  data: {
    id: 'sunken-mill',
    name: 'The Sunken Mill',
    playerView: { name: 'A drowned mill', text: description, exits: [{ text: 'A sluice gate (west)', to: 'fen-lock' }] },
    gm: { notes: 'Wren the miller hides in the loft.' },
    hazards: [{ name: 'Wheel', appearance: 'The wheel creaks above the water', trigger: 'Touched', effect: 'It turns' }],
    ...extra,
  },
});

const OLD = mill('Black water laps at a rotted millwheel.');
const NEW = mill('Black water laps at a broken millwheel; reeds choke the race.');

/** The place the campaign holds, made from an entry exactly as composePackPlace made it (every piece unshown); `packNotes`: by an import from before the notes stopped. */
function madeFrom(entry: PackPlaceEntry, id = 'place-1', packNotes = false): StoredPackPlace {
  const composed = composePackPlace(entry, undefined, { packNotes });
  if (!composed.ok) throw new Error(composed.message);
  const { details, notes, pieces } = composed.parts;
  return {
    id,
    name: entry.name,
    playersName: details.players_name,
    notes: { ...notes },
    pack: { packId: entry.packId, entryId: entry.packEntryId },
    pieces: pieces.map((p, at) => ({
      id: `${id}-piece-${at}`,
      kind: p.kind,
      text: p.body,
      ...(p.lead ? { lead: p.lead } : {}),
      gm: { value: p.gm_value, trigger: p.gm_trigger, statLine: p.gm_stat_line },
      shown: false,
    })),
  };
}

const withPiece = (place: StoredPackPlace, at: number, change: Partial<StoredPackPiece>): StoredPackPlace => ({
  ...place,
  pieces: place.pieces.map((p, i) => (i === at ? { ...p, ...change } : p)),
});

describe('placeRefresh: one place against the old and the new entry', () => {
  it('an untouched place whose book description changed takes the new words', () => {
    const result = placeRefresh(madeFrom(OLD), OLD, NEW);
    expect(result.outcome).toBe('refresh');
    if (result.outcome !== 'refresh') return;
    expect(result.pieces[0]).toMatchObject({ id: 'place-1-piece-0', piece: { kind: 'description', body: 'Black water laps at a broken millwheel; reeds choke the race.' } });
    expect(result.keptShown).toBe(0);
    expect(result.name).toBe('The Sunken Mill');
  });

  it('a place whose note the GM edited keeps his words', () => {
    const place = madeFrom(OLD);
    const edited = { ...place, notes: { ...place.notes, traps: `${place.notes.traps}\nThe loft floor is rotten.` } };
    expect(placeRefresh(edited, OLD, NEW)).toEqual({ outcome: 'kept-edited' });
  });

  it('a place edited and then put back counts as not edited, and refreshes', () => {
    const place = madeFrom(OLD);
    const putBack = { ...place, notes: { ...place.notes } };
    expect(placeRefresh(putBack, OLD, NEW).outcome).toBe('refresh');
  });

  it('a place whose book words did not change is unchanged, edited or not', () => {
    const same = mill('Black water laps at a rotted millwheel.', { source: '' });
    expect(placeRefresh(madeFrom(OLD), OLD, same)).toEqual({ outcome: 'unchanged' });
    expect(placeRefresh({ ...madeFrom(OLD), name: 'Wren’s hideout' }, OLD, same)).toEqual({ outcome: 'unchanged' });
  });

  it('a renamed place, a changed players’ name or an edited piece each count as an edit', () => {
    expect(placeRefresh({ ...madeFrom(OLD), name: 'Wren’s hideout' }, OLD, NEW).outcome).toBe('kept-edited');
    expect(placeRefresh({ ...madeFrom(OLD), playersName: 'The old mill' }, OLD, NEW).outcome).toBe('kept-edited');
    expect(placeRefresh(withPiece(madeFrom(OLD), 0, { text: 'Black water.' }), OLD, NEW).outcome).toBe('kept-edited');
    expect(placeRefresh(withPiece(madeFrom(OLD), 2, { gm: { value: 'Wheel', trigger: 'Kicked', statLine: '' } }), OLD, NEW).outcome).toBe('kept-edited');
  });

  it('whether a piece is shown is not an edit', () => {
    const shownUnchanged = withPiece(madeFrom(OLD), 1, { shown: true });
    expect(placeRefresh(shownUnchanged, OLD, NEW).outcome).toBe('refresh');
  });

  it('a piece not yet shown keeps no shown state of its own, and a GM-only fact lands in the GM-only part', () => {
    const next = mill('Black water laps at a rotted millwheel.', { hazards: [{ name: 'Wheel', appearance: 'The wheel groans above the water', trigger: 'Pushed', effect: 'It spins free' }] });
    const result = placeRefresh(madeFrom(OLD), OLD, next);
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    const hazard = result.pieces.find((p) => p.piece.kind === 'hazard')!;
    expect(hazard).toEqual({ id: 'place-1-piece-2', shown: false, piece: { kind: 'hazard', body: 'The wheel groans above the water', gm_value: 'Wheel', gm_trigger: 'Pushed → It spins free', gm_stat_line: '' } });
    expect(result.pieces.map((p) => p.piece.body).join(' ')).not.toContain('Pushed');
  });

  it('a piece already shown keeps its words while the rest refresh, and the place counts as kept (D-1 A)', () => {
    const seen = withPiece(madeFrom(OLD), 0, { shown: true });
    const result = placeRefresh(seen, OLD, NEW);
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    expect(result.keptShown).toBe(1);
    expect(result.pieces[0]).toEqual({ id: 'place-1-piece-0', shown: true, piece: { kind: 'description', body: 'Black water laps at a rotted millwheel.', gm_value: '', gm_trigger: '', gm_stat_line: '' } });
  });

  it('a piece the new words add is new and unshown; a shown piece the new words drop is kept', () => {
    const more = mill('Black water laps at a rotted millwheel.', { clues: [{ text: 'Flour on the stairs, fresh.' }] });
    const grown = placeRefresh(madeFrom(OLD), OLD, more);
    if (grown.outcome !== 'refresh') throw new Error(grown.outcome);
    // Pieces pair up by kind, the first exit with the first exit: a clue put in before the hazard leaves the hazard its own.
    expect(grown.pieces.map((p) => [p.id, p.piece.kind])).toEqual([
      ['place-1-piece-0', 'description'],
      ['place-1-piece-1', 'exit'],
      [null, 'clue'],
      ['place-1-piece-2', 'hazard'],
    ]);
    expect(grown.pieces[2]).toEqual({ id: null, shown: false, piece: { kind: 'clue', body: 'Flour on the stairs, fresh.', gm_value: '', gm_trigger: '', gm_stat_line: '' } });

    const fewer = mill('Black water laps at a rotted millwheel.', { hazards: [] });
    const seen = withPiece(madeFrom(OLD), 2, { shown: true });
    const shrunk = placeRefresh(seen, OLD, fewer);
    if (shrunk.outcome !== 'refresh') throw new Error(shrunk.outcome);
    expect(shrunk.pieces.map((p) => p.id)).toEqual(['place-1-piece-0', 'place-1-piece-1', 'place-1-piece-2']);
    expect(shrunk.keptShown).toBe(1);
  });

  // Purpose (#1693): the lines an older import put in the notes are not the GM's edit, so his place takes the new words,
  // and those lines become the new version's, never emptied; the next Update then knows them again.
  it('a place whose notes an older import wrote still refreshes, its notes with it, one Update after another', () => {
    const next = mill('Black water laps at a broken millwheel.', { gm: { notes: 'Wren the miller hides in the cellar.' } });
    const result = placeRefresh(madeFrom(OLD, 'place-1', true), OLD, next);
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    expect(result.notes.traps).toBe('Wren the miller hides in the cellar.');
    expect(placeRefresh({ ...madeFrom(next), notes: result.notes }, next, NEW).outcome).toBe('refresh');
  });

  // Purpose (#1693): new book lines that only the old notes held are new words for such a place, and none for one
  // made since the notes stopped.
  it('a change of the book’s GM lines alone reaches only the notes an older import wrote', () => {
    const next = mill('Black water laps at a rotted millwheel.', { gm: { notes: 'Wren the miller has fled.' } });
    expect(placeRefresh(madeFrom(OLD, 'place-1', true), OLD, next).outcome).toBe('refresh');
    expect(placeRefresh(madeFrom(OLD), OLD, next)).toEqual({ outcome: 'unchanged' });
  });

  // Purpose (#1693): the GM's own line beside an older import's is an edit, as it was.
  it('a line of the GM’s own under an older import’s keeps his place', () => {
    const place = madeFrom(OLD, 'place-1', true);
    expect(placeRefresh({ ...place, notes: { ...place.notes, traps: `${place.notes.traps}\nThe loft floor is rotten.` } }, OLD, NEW)).toEqual({ outcome: 'kept-edited' });
  });

  it('new words the composer cannot take leave a place whose notes an older import wrote as the GM has it', () => {
    const tooLong = mill('Black water.', { gm: { notes: 'x'.repeat(4000 * 5 + 1) } });
    expect(placeRefresh(madeFrom(OLD, 'place-1', true), OLD, tooLong)).toEqual({ outcome: 'kept-edited' });
  });
});

const asPackEntry = (entry: PackPlaceEntry, id = entry.packEntryId, data: Record<string, unknown> = entry.data): PackEntry => ({ kind: 'location', packEntryId: id, name: entry.name, data }) as PackEntry;

describe('placesRefreshed: the places an Update reaches, for the preview', () => {
  const lock = (text: string): PackPlaceEntry => ({ packId: 'pack-fen', packEntryId: 'fen-lock', name: 'The Fen Lock', data: { id: 'fen-lock', name: 'The Fen Lock', playerView: { text } } });

  it('counts the places refreshed and names each kept one; a place made by hand is in neither', () => {
    const edited = { ...madeFrom(OLD, 'place-2'), name: 'Wren’s hideout' };
    const seen = withPiece(madeFrom(OLD, 'place-3'), 0, { shown: true });
    const byHand: StoredPackPlace = { id: 'place-4', name: 'The Sunken Mill', playersName: '', notes: madeFrom(OLD).notes, pack: null, pieces: [] };
    const summary = placesRefreshed([madeFrom(OLD), edited, seen, byHand, madeFrom(lock('A stone lock.'), 'place-5')], [asPackEntry(OLD), asPackEntry(lock('A stone lock.'))], [asPackEntry(NEW), asPackEntry(lock('A stone lock.'))]);
    expect(summary.refreshed).toBe(1);
    expect(summary.kept).toEqual([
      { placeId: 'place-2', name: 'Wren’s hideout', shownKept: 0, entry: NEW },
      { placeId: 'place-3', name: 'The Sunken Mill', shownKept: 1, entry: NEW },
    ]);
    expect(summary.refreshes.map((r) => r.placeId)).toEqual(['place-1', 'place-3']);
  });

  it('a place whose entry the new version removes is left as it is', () => {
    expect(placesRefreshed([madeFrom(OLD)], [asPackEntry(OLD)], [])).toEqual({ refreshed: 0, kept: [], refreshes: [] });
  });

  it('a place whose entry was renamed through replaces is matched by the old-id map and refreshed', () => {
    const renamed = asPackEntry(NEW, 'drowned-mill', { ...NEW.data, id: 'drowned-mill', replaces: ['sunken-mill'] });
    const summary = placesRefreshed([madeFrom(OLD)], [asPackEntry(OLD)], [renamed]);
    expect(summary.refreshed).toBe(1);
    expect(summary.refreshes[0]!.refresh.pieces[0]!.piece.body).toBe('Black water laps at a broken millwheel; reeds choke the race.');
  });

  it('a place whose entry an earlier Update renamed keeps its old id, and still refreshes', () => {
    const renamed = (entry: PackPlaceEntry) => asPackEntry(entry, 'drowned-mill', { ...entry.data, id: 'drowned-mill', replaces: ['sunken-mill'] });
    expect(placesRefreshed([madeFrom(OLD)], [renamed(OLD)], [renamed(NEW)]).refreshed).toBe(1);
  });

  it("a treasure's value in the file's key order is not new words: the database gives the keys back in its own", () => {
    const boxed = (value: Record<string, number>) => mill('Black water laps at a rotted millwheel.', { treasure: [{ text: 'A tin box', value }] });
    const stored = boxed({ cp: 7, silver: 40 });
    expect(placesRefreshed([madeFrom(stored)], [asPackEntry(stored)], [asPackEntry(boxed({ silver: 40, cp: 7 }))])).toEqual({ refreshed: 0, kept: [], refreshes: [] });
  });

  it('a part the entry hides is not in the place, so hiding it again is not new words', () => {
    const hiding = (source: string) => asPackEntry(OLD, 'sunken-mill', { ...OLD.data, source, gmOnly: ['source'] });
    expect(placesRefreshed([madeFrom(OLD)], [asPackEntry(OLD)], [hiding('Page 9')])).toEqual({ refreshed: 0, kept: [], refreshes: [] });
  });

  it('a place whose old entry the library no longer holds is left as it is', () => {
    expect(placesRefreshed([madeFrom(OLD)], [], [asPackEntry(NEW)])).toEqual({ refreshed: 0, kept: [], refreshes: [] });
  });
});
