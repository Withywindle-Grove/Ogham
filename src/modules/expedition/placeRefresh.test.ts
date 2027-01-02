// Which made places an Update refreshes, and which keep the GM's words (spec update-at-scale, D2, ticket #381; ⚑ D-1
// ruled A at sitting B). Invented places only. What it checks, in plain words:
//   * a place made from a pack whose words still equal what the old entry composes takes the new entry's words; one the
//     GM edited keeps his words; one edited and then put back counts as not edited; one whose book words did not change
//     is unchanged;
//   * a piece not yet shown takes the new words and stays unshown; a GM-only fact lands in the GM-only part, as
//     composePackPlace splits it; a piece already shown keeps its words, and the place counts as kept (D-1 A);
//   * stored pieces pair with the new ones by their words: one added before shown ones is stored unshown, none is stored
//     twice, and a new order, a reworded one and two with the same words keep their rows (#2351);
//   * a shown piece's words, the book's old ones or the GM's, never stop a later Update from reaching the rest of the
//     place; a piece the place never got is stored, one the GM removed stays off, a repeat of a shown one goes (#2423);
//   * across an Update: a removed entry's place is left as it is, a renamed one is found through the old-id map, a place
//     made by hand is never a candidate; the count of places refreshed and the kept ones by name;
//   * a place renamed by an earlier Update keeps following its entry (#382), and a file's own key order is not new words;
//   * a place an older import made, with the pack's lines in its notes, still follows its pack (#1693), and the Update
//     empties those notes; notes with a word of the GM's stay whole (#2363).
import { describe, expect, it } from 'vitest';
import type { PackEntry } from '../library/packFile.ts';
import { composePackPlace, type PackPlaceEntry } from './placeFromPack.ts';
import { shownLineFirst } from './pieceNames.ts';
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
    // Pieces pair up by their words within a kind, never by place in the list: a clue put in before the hazard leaves the hazard its own row.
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

  /** The mill with these clues, and the refresh of a made one from `was` to `now`, the clues at `shown` seen by players: each clue's row, shown state and words, in order. */
  const withClues = (clues: string[]) => mill('Black water laps at a rotted millwheel.', { clues: clues.map((text) => ({ text })) });
  const cluesAfter = (was: string[], now: string[], shown: number[]) => {
    const made = madeFrom(withClues(was));
    const first = made.pieces.findIndex((p) => p.kind === 'clue');
    const place = shown.reduce((p, at) => withPiece(p, first + at, { shown: true }), made);
    const result = placeRefresh(place, withClues(was), withClues(now));
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    const clues = result.pieces.filter((p) => p.piece.kind === 'clue');
    return { keptShown: result.keptShown, clues: clues.map((p) => [p.id === null ? 'new' : Number(p.id.split('-').at(-1)) - first, p.shown, p.piece.body]) };
  };
  const FLOUR = 'Flour on the stairs, fresh.';
  const ROPE = 'A wet rope hangs from the hoist.';
  const BOOT = 'One small boot stands by the door.';
  const BELL = 'The mill bell has lost its clapper.';

  // Purpose: a line the new version puts before lines players have seen is stored, unshown, and no line is stored twice;
  // each shown line stays on its own row, so nothing counts as kept.
  it('a line added before shown lines of its kind is stored unshown, and none is doubled', () => {
    expect(cluesAfter([FLOUR, ROPE, BOOT], [BELL, FLOUR, ROPE, BOOT], [0, 1, 2])).toEqual({
      keptShown: 0,
      clues: [
        ['new', false, BELL],
        [0, true, FLOUR],
        [1, true, ROPE],
        [2, true, BOOT],
      ],
    });
  });

  // Purpose: lines the new version puts in another order keep their rows, so the one players saw is still the only shown one.
  it('lines in a new order keep their rows and their shown state', () => {
    expect(cluesAfter([FLOUR, ROPE, BOOT], [BOOT, FLOUR, ROPE], [0])).toEqual({
      keptShown: 0,
      clues: [
        [2, false, BOOT],
        [0, true, FLOUR],
        [1, false, ROPE],
      ],
    });
  });

  // Purpose: a shown line the new version rewords keeps its words, and a line added before it in the same version is
  // stored all the same, not taken for the shown line's new words.
  it('a shown line reworded beside an added one keeps its words, and the added one is stored', () => {
    expect(cluesAfter([FLOUR, ROPE], [BELL, 'Flour on the stairs, two days old.', ROPE], [0])).toEqual({
      keptShown: 1,
      clues: [
        ['new', false, BELL],
        [0, true, FLOUR],
        [1, false, ROPE],
      ],
    });
  });

  // Purpose: when nothing tells which new line is a shown line's new words, every new line is stored: a line too many is
  // seen by the GM, a lost one is not. A shown line alone of its kind still stands for the one new line there is.
  it('a shown line like none of the new ones is kept beside them, unless one stands against one', () => {
    expect(cluesAfter([FLOUR], [BELL, BOOT], [0])).toEqual({
      keptShown: 1,
      clues: [
        ['new', false, BELL],
        ['new', false, BOOT],
        [0, true, FLOUR],
      ],
    });
    expect(cluesAfter([FLOUR], [BELL], [0])).toEqual({ keptShown: 1, clues: [[0, true, FLOUR]] });
  });

  // Purpose: as many new lines as old ones is no proof that each is an old one reworded: with a shown and an unshown line
  // left against two new ones, both new lines are stored.
  it('two new lines against a shown and an unshown one, none alike, are both stored', () => {
    expect(cluesAfter([FLOUR, ROPE], [BELL, BOOT], [0])).toEqual({
      keptShown: 1,
      clues: [
        [1, false, BELL],
        ['new', false, BOOT],
        [0, true, FLOUR],
      ],
    });
  });

  // Purpose: when two new lines are both like a shown one, the closer one is its new words, whichever comes first.
  it('the most alike of two new lines is the shown line reworded', () => {
    expect(cluesAfter([FLOUR], ['Flour on the stairs, old and grey.', 'Flour on the stairs, still fresh.'], [0])).toEqual({
      keptShown: 1,
      clues: [
        ['new', false, 'Flour on the stairs, old and grey.'],
        [0, true, FLOUR],
      ],
    });
  });

  // Purpose: the set words of a GM's fact ("Leads to …") do not make two exits alike, so a new exit is not taken for a
  // shown one's new words and lost.
  it('a new exit is not taken for a shown one because both lead somewhere', () => {
    const withExits = (exits: [string, string][]) => mill('', { playerView: { name: 'A drowned mill', exits: exits.map(([text, to]) => ({ text, to })) }, hazards: [] });
    const result = placeRefresh(withPiece(madeFrom(withExits([['A hatch', 'cellar']])), 0, { shown: true }), withExits([['A hatch', 'cellar']]), withExits([['A ladder', 'loft'], ['A jetty', 'fen']]));
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    expect(result.pieces.map((p) => [p.id, p.shown, p.piece.body])).toEqual([
      [null, false, 'A ladder'],
      [null, false, 'A jetty'],
      ['place-1-piece-0', true, 'A hatch'],
    ]);
  });

  // Purpose: an unshown line like none of the new ones gives its row to the first new line left, whatever its words were.
  it('an unshown line like none of the new ones takes new words on its row', () => {
    expect(cluesAfter([FLOUR, ROPE], [BELL, BOOT, ROPE], [1])).toEqual({
      keptShown: 0,
      clues: [
        [0, false, BELL],
        ['new', false, BOOT],
        [1, true, ROPE],
      ],
    });
  });

  // Purpose: two lines with the same words stay two rows, one shown and one not; when the new version has one of them
  // left, the shown row is the one that stays.
  it('two lines with the same words stay two, and the shown one outlasts the other', () => {
    const two = cluesAfter([FLOUR, FLOUR], [BELL, FLOUR, FLOUR], [1]);
    expect(two.keptShown).toBe(0);
    expect(two.clues).toHaveLength(3);
    expect(two.clues[0]).toEqual(['new', false, BELL]);
    expect(two.clues.slice(1)).toEqual(expect.arrayContaining([[0, false, FLOUR], [1, true, FLOUR]]));
    expect(cluesAfter([FLOUR, FLOUR], [FLOUR], [1])).toEqual({ keptShown: 0, clues: [[1, true, FLOUR]] });
  });

  // Purpose: a line the GM wrote in the place is an edit, so the place keeps every word it has, as before.
  it('a place with a line the GM wrote keeps the GM’s words', () => {
    const place = madeFrom(withClues([FLOUR]));
    const own: StoredPackPiece = { id: 'own', kind: 'clue', text: 'Wren owes the ferryman money.', gm: { value: '', trigger: '', statLine: '' }, shown: false };
    expect(placeRefresh({ ...place, pieces: [...place.pieces, own] }, withClues([FLOUR]), withClues([BELL, FLOUR]))).toEqual({ outcome: 'kept-edited' });
  });

  // Purpose: two unshown lines with the same words, one more than the book has, may be the GM's own, so the place is kept.
  it('a place with a doubled line, neither shown, is kept as it is', () => {
    const made = madeFrom(withClues([FLOUR, ROPE, ROPE]));
    expect(placeRefresh(made, withClues([BELL, FLOUR, ROPE]), withClues([BELL, FLOUR, ROPE, BOOT]))).toEqual({ outcome: 'kept-edited' });
  });

  /** The stored clue pieces: [id, text, shown]. */
  type Clue = [string, string, boolean];
  const clue = ([id, text, shown]: Clue): StoredPackPiece => ({ id, kind: 'clue', text, gm: { value: '', trigger: '', statLine: '' }, shown });
  /** The mill holding these clues beside its other pieces, `removed` ones taken off, through an Update from `was` to `now`: its clues after, or the outcome. */
  const millAfter = (stored: Clue[], was: string[], now: string[], removed: Clue[] = [], change: Partial<StoredPackPlace> = {}) => {
    const made = madeFrom(withClues([]));
    const place = { ...made, pieces: [...made.pieces, ...stored.map(clue)], removed: removed.map(clue), ...change };
    const result = placeRefresh(place, withClues(was), withClues(now));
    return result.outcome === 'refresh' ? result.pieces.filter((p) => p.piece.kind === 'clue').map((p) => [p.id, p.piece.body, p.shown]) : result.outcome;
  };
  const OLD_FLOUR = 'Flour on the stairs, two days old.';

  // Purpose (#2423): a shown line that kept its old words through one Update does not stop the next one: its new line is
  // stored unshown, an unshown line takes its new words, and the shown line keeps its row, its words and its shown state.
  it('after an Update that reworded a shown line, the next one still reaches the place', () => {
    const v1 = withClues([FLOUR, ROPE]);
    const v2 = withClues([OLD_FLOUR, ROPE]);
    const v3 = { ...withClues([OLD_FLOUR, 'A dry rope hangs from the hoist.', BELL]), name: 'The Drowned Mill' };
    const made = madeFrom(v1);
    const first = placeRefresh(withPiece(made, made.pieces.findIndex((p) => p.text === FLOUR), { shown: true }), v1, v2);
    if (first.outcome !== 'refresh') throw new Error(first.outcome);
    // As the database stores that refresh.
    const stored: StoredPackPlace = {
      ...made,
      pieces: first.pieces.map(({ id, shown, piece }, at) => ({ id: id ?? `new-${at}`, kind: piece.kind, text: piece.body, gm: { value: piece.gm_value, trigger: piece.gm_trigger, statLine: piece.gm_stat_line }, shown })),
    };
    const row = (text: string) => made.pieces.find((p) => p.text === text)!.id;
    const second = placeRefresh(stored, v2, v3);
    if (second.outcome !== 'refresh') throw new Error(second.outcome);
    expect(second.name).toBe('The Drowned Mill');
    expect(second.keptShown).toBe(1);
    expect(second.pieces.filter((p) => p.piece.kind === 'clue').map((p) => [p.id, p.piece.body, p.shown])).toEqual([
      [row(FLOUR), FLOUR, true],
      [row(ROPE), 'A dry rope hangs from the hoist.', false],
      [null, BELL, false],
    ]);
  });

  // Purpose (#2423, Francis 28 Dec 2026): a shown line the GM reworded, its kind too, keeps the GM's words, and the rest
  // of the place follows its pack.
  it('a shown line the GM reworded keeps the GM’s words while the rest follows', () => {
    expect(millAfter([['a', 'Flour on the stairs, and blood.', true], ['b', ROPE, false]], [FLOUR, ROPE], [FLOUR, ROPE, BELL])).toEqual([
      ['a', 'Flour on the stairs, and blood.', true],
      ['b', ROPE, false],
      [null, BELL, false],
    ]);
    const made = withPiece(madeFrom(withClues([FLOUR, ROPE])), 2, { kind: 'other', shown: true });
    const result = placeRefresh(made, withClues([FLOUR, ROPE]), withClues([FLOUR, ROPE, BELL]));
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    expect(result.pieces.filter((p) => p.piece.body === FLOUR)).toEqual([{ id: 'place-1-piece-2', shown: true, piece: expect.objectContaining({ kind: 'other', body: FLOUR }) }]);
  });

  // Purpose (#2468): a person has a line shown to the group now and the book's new line, hidden and first. The line the
  // sheet edits is the shown one, so after the GM's edit the next Update still reaches the place's other lines; the same
  // edit on the hidden line would keep the whole place.
  it('after the GM edits the line of a person that players see, the next Update still reaches the place', () => {
    const farmers = 'Two farmers by the well.';
    const named = 'Osk and Hild, who keep the well.';
    const osk = (description: string) => ({ npcId: 'osk', description });
    // The new version adds a second person too: a shown line alone against one new line would stand for it (above).
    const wren = { npcId: 'wren', description: 'A miller asleep in the loft.' };
    const version = (people: object[], clues: string[]) =>
      mill('', { playerView: { name: 'A drowned mill', text: 'Black water.', people }, clues: clues.map((text) => ({ text })) });
    const [v1, v2, v3] = [version([osk(farmers)], [FLOUR]), version([osk(named), wren], [FLOUR]), version([osk(named), wren], [FLOUR, BELL])];
    const made = madeFrom(v1);
    const first = placeRefresh(withPiece(made, made.pieces.findIndex((p) => p.text === farmers), { shown: true }), v1, v2);
    if (first.outcome !== 'refresh') throw new Error(first.outcome);
    // As the database stores that refresh.
    const stored: StoredPackPlace = {
      ...made,
      pieces: first.pieces.map(({ id, shown, piece }, at) => ({ id: id ?? `new-${at}`, kind: piece.kind, text: piece.body, gm: { value: piece.gm_value, trigger: piece.gm_trigger, statLine: piece.gm_stat_line }, shown })),
    };
    const lines = stored.pieces.filter((p) => p.gm.statLine === 'NPC: osk');
    expect(lines.map((p) => [p.text, p.shown])).toEqual([[named, false], [farmers, true]]);
    const editedAt = (id: string) => placeRefresh(withPiece(stored, stored.pieces.findIndex((p) => p.id === id), { text: 'Two tired farmers by the well.' }), v2, v3);
    const second = editedAt(shownLineFirst(lines)!.id);
    if (second.outcome !== 'refresh') throw new Error(second.outcome);
    expect(second.pieces.filter((p) => p.piece.kind === 'clue').map((p) => p.piece.body)).toEqual([FLOUR, BELL]);
    expect(second.pieces.filter((p) => p.shown).map((p) => p.piece.body)).toEqual(['Two tired farmers by the well.']);
    expect(editedAt(lines[0]!.id)).toEqual({ outcome: 'kept-edited' });
  });

  // Purpose (#2423): a shown line rewritten in full by an earlier version still stands for that line, so its new words are
  // not stored beside it when the next version adds another line.
  it('a shown line kept through a full rewrite is not given its new words as a second line', () => {
    expect(millAfter([['a', FLOUR, true]], [BOOT], [BOOT, BELL])).toEqual([
      ['a', FLOUR, true],
      [null, BELL, false],
    ]);
  });

  // Purpose (#2423, review): a line the GM removed that the book does not have is no reason to store that rewrite beside
  // the shown line.
  it('a removed line the book does not have changes nothing for a shown one', () => {
    expect(millAfter([['a', FLOUR, true]], [BOOT], [BOOT, BELL], [['r', ROPE, false]])).toEqual([
      ['a', FLOUR, true],
      [null, BELL, false],
    ]);
  });

  // Purpose (#2423, review): a reworded book line as alike to a shown line the book dropped as to its own hidden one goes
  // to its own, so its new words are stored.
  it('of two lines as alike, the one the book has takes the new words', () => {
    expect(millAfter([['a', 'A wet rope hangs from the beam.', true], ['b', ROPE, false]], [ROPE], ['A wet rope hangs from the wall.', BELL])).toEqual([
      ['b', 'A wet rope hangs from the wall.', false],
      [null, BELL, false],
      ['a', 'A wet rope hangs from the beam.', true],
    ]);
  });

  // Purpose (#2423): a shown line the book dropped in an earlier version is not taken for the old words of a new line of
  // its kind, which would lose that line.
  it('a shown line the book dropped before does not swallow a new one', () => {
    expect(millAfter([['a', FLOUR, true]], [], [BELL])).toEqual([
      [null, BELL, false],
      ['a', FLOUR, true],
    ]);
  });

  // Purpose (#2423): when the book goes back to the words players saw, the shown line has them, and no copy is stored.
  it('a shown line whose words the book takes back is that line again', () => {
    expect(millAfter([['a', FLOUR, true]], [BOOT], [FLOUR, BELL])).toEqual([
      ['a', FLOUR, true],
      [null, BELL, false],
    ]);
  });

  // Purpose (#2423): a line the old version has and the place never got is no edit, and the refresh stores it, unshown.
  it('a place that never got one of its lines gets it with the next Update', () => {
    expect(millAfter([['a', FLOUR, true]], [BELL, FLOUR], [BELL, FLOUR, ROPE])).toEqual([
      [null, BELL, false],
      ['a', FLOUR, true],
      [null, ROPE, false],
    ]);
  });

  // Purpose (#2423): a line the GM took off stays off, in the same words or lightly reworded, while the rest follows; one
  // stored again in the same words keeps its row.
  it('a line the GM removed does not come back', () => {
    expect(millAfter([['a', FLOUR, false]], [FLOUR], [FLOUR, BELL], [['gone', FLOUR, false]])).toEqual([
      ['a', FLOUR, false],
      [null, BELL, false],
    ]);
    expect(millAfter([['b', ROPE, false]], [FLOUR, ROPE], [FLOUR, ROPE, BELL], [['a', FLOUR, false]])).toEqual([
      ['b', ROPE, false],
      [null, BELL, false],
    ]);
    expect(millAfter([['b', ROPE, false]], [FLOUR, ROPE], [OLD_FLOUR, ROPE], [['a', FLOUR, false]])).toEqual([['b', ROPE, false]]);
  });

  // Purpose (#2423): a line the GM removed is held back only while the old version has it: one the new version adds is new.
  it('a removed line the old version does not have is stored when the new one adds it', () => {
    expect(millAfter([['b', ROPE, false]], [ROPE], [ROPE, BELL], [['a', BELL, false]])).toEqual([
      ['b', ROPE, false],
      [null, BELL, false],
    ]);
  });

  // Purpose (#2423): an unshown repeat of a shown line, one more than the book has, is no edit, and the refresh leaves it
  // out; two the book does have both stay.
  it('an unshown repeat of a shown line is no edit and is taken off', () => {
    expect(millAfter([['a', FLOUR, true], ['b', FLOUR, false]], [FLOUR], [FLOUR, BELL])).toEqual([
      ['a', FLOUR, true],
      [null, BELL, false],
    ]);
    expect(millAfter([['a', FLOUR, true], ['b', FLOUR, false]], [FLOUR, FLOUR], [FLOUR, FLOUR, BELL])).toEqual([
      ['a', FLOUR, true],
      ['b', FLOUR, false],
      [null, BELL, false],
    ]);
  });

  // Purpose (#2423): beside a shown line that kept its old words, each of the GM's own edits still keeps the whole place.
  it('a place the GM edited keeps the GM’s words, whatever its shown lines kept', () => {
    const seen: Clue = ['a', FLOUR, true];
    const was = [OLD_FLOUR, ROPE];
    const now = [OLD_FLOUR, ROPE, BELL];
    expect(millAfter([seen, ['b', ROPE, false]], was, now)).not.toBe('kept-edited');
    expect(millAfter([seen, ['b', 'A cut rope hangs from the hoist.', false]], was, now)).toBe('kept-edited');
    expect(millAfter([seen, ['b', ROPE, false], ['c', 'Wren owes the ferryman money.', false]], was, now)).toBe('kept-edited');
    const own = { ...clue(['c', 'Wren owes the ferryman money.', true]), byGm: true };
    expect(millAfter([], was, now, [], { pieces: [...madeFrom(withClues([])).pieces, clue(seen), clue(['b', ROPE, false]), own] })).toBe('kept-edited');
    expect(millAfter([seen, ['b', ROPE, false]], was, now, [], { name: 'Wren’s hideout' })).toBe('kept-edited');
    expect(millAfter([seen, ['b', ROPE, false]], was, now, [], { playersName: 'The old mill' })).toBe('kept-edited');
    expect(millAfter([seen, ['b', ROPE, false]], was, now, [], { notes: { ...madeFrom(OLD).notes, traps: 'The loft floor is rotten.' } })).toBe('kept-edited');
  });

  // Purpose (#2423, #2363): an import's notes one version behind the pack are nobody's edit while nobody has written them
  // since the place was made, and the Update empties them; once written, they are the GM's and stay.
  it('an import’s notes behind the pack are emptied only while nobody has written them', () => {
    const behind = { ...madeFrom(OLD), notes: { ...madeFrom(OLD).notes, traps: 'Wren the miller hides in the barn.' } };
    for (const next of [NEW, OLD]) {
      const result = placeRefresh({ ...behind, notesAsMade: true }, OLD, next);
      if (result.outcome !== 'refresh') throw new Error(result.outcome);
      expect(Object.values(result.notes).join('')).toBe('');
    }
    expect(placeRefresh({ ...behind, notesAsMade: false }, OLD, NEW)).toEqual({ outcome: 'kept-edited' });
    expect(placeRefresh({ ...behind, notesAsMade: false }, OLD, OLD)).toEqual({ outcome: 'unchanged' });
  });

  // Purpose (#2363 with #2423): an older import's notes and a shown line that kept its old words, together: new book words
  // reach the rest of the place and the notes go; with no new book words only the notes go, and no line is stored or lost.
  it('empties an older import’s notes beside a shown line that kept its old words', () => {
    const made = madeFrom(withClues([]), 'place-1', true);
    const place = { ...made, pieces: [...made.pieces, clue(['a', FLOUR, true])] };
    const was = withClues([OLD_FLOUR, ROPE]);
    const reached = placeRefresh(place, was, withClues([OLD_FLOUR, ROPE, BELL]));
    if (reached.outcome !== 'refresh') throw new Error(reached.outcome);
    expect(reached).toMatchObject({ keptShown: 1, keptEdited: false });
    expect(Object.values(reached.notes).join('')).toBe('');
    expect(reached.pieces.filter((p) => p.piece.kind === 'clue').map((p) => [p.id, p.piece.body, p.shown])).toEqual([
      ['a', FLOUR, true],
      [null, ROPE, false],
      [null, BELL, false],
    ]);
    const notesOnly = placeRefresh(place, was, was);
    if (notesOnly.outcome !== 'refresh') throw new Error(notesOnly.outcome);
    expect(notesOnly).toMatchObject({ keptShown: 0, keptEdited: false });
    expect(Object.values(notesOnly.notes).join('')).toBe('');
    expect(notesOnly.pieces.map((p) => [p.id, p.piece.body, p.shown])).toEqual(place.pieces.map((p) => [p.id, p.text, p.shown]));
  });

  // Purpose (#1693, #2363): the lines an older import put in the notes are not the GM's edit, so his place takes the new
  // words, and its notes are left empty; the next Update still finds it unedited.
  it('a place whose notes an older import wrote refreshes with empty notes, one Update after another', () => {
    const next = mill('Black water laps at a broken millwheel.', { gm: { notes: 'Wren the miller hides in the cellar.' } });
    const result = placeRefresh(madeFrom(OLD, 'place-1', true), OLD, next);
    if (result.outcome !== 'refresh') throw new Error(result.outcome);
    expect(result.notes).toEqual(madeFrom(next).notes);
    expect(Object.values(result.notes).join('')).toBe('');
    expect(placeRefresh({ ...madeFrom(next), notes: result.notes }, next, NEW).outcome).toBe('refresh');
  });

  // Purpose (#2363): those notes go though the book's words did not change, or only its GM's lines did; a place made
  // since the notes stopped has nothing to change, and nor has one with a word of the GM's in those lines.
  it('empties the notes an older import wrote though no other word of the place changed', () => {
    const same = mill('Black water laps at a rotted millwheel.', { source: '' });
    const lines = mill('Black water laps at a rotted millwheel.', { gm: { notes: 'Wren the miller has fled.' } });
    const old = withPiece(madeFrom(OLD, 'place-1', true), 0, { shown: true });
    for (const next of [same, lines]) {
      const result = placeRefresh(old, OLD, next);
      if (result.outcome !== 'refresh') throw new Error(result.outcome);
      expect(Object.values(result.notes).join('')).toBe('');
      expect(result.pieces.map((p) => [p.id, p.shown])).toEqual(old.pieces.map((p) => [p.id, p.shown]));
      expect(result).toMatchObject({ keptShown: 0, keptEdited: false });
      expect(placeRefresh(madeFrom(OLD), OLD, next)).toEqual({ outcome: 'unchanged' });
      expect(placeRefresh({ ...old, notes: { ...old.notes, traps: `${old.notes.traps} Not now.` } }, OLD, next)).toEqual({ outcome: 'unchanged' });
    }
  });

  // Purpose (#2363): in a place the GM edited elsewhere, only the old import's notes go: every word of his stays, and the
  // place counts as kept when the book has new words for it.
  it('empties an older import’s notes in a place the GM edited, and keeps his words', () => {
    const his = withPiece({ ...madeFrom(OLD, 'place-1', true), name: 'Wren’s hideout' }, 0, { text: 'Black water.', shown: true });
    for (const [next, keptEdited] of [[NEW, true], [OLD, false]] as const) {
      const result = placeRefresh(his, OLD, next);
      if (result.outcome !== 'refresh') throw new Error(result.outcome);
      expect(result).toMatchObject({ name: 'Wren’s hideout', keptEdited });
      expect(Object.values(result.notes).join('')).toBe('');
      expect(result.pieces.map((p) => [p.id, p.shown, p.piece.body])).toEqual(his.pieces.map((p) => [p.id, p.shown, p.text]));
    }
  });

  // Purpose (#1693): the GM's own line beside an older import's is an edit, as it was.
  it('a line of the GM’s own under an older import’s keeps his place', () => {
    const place = madeFrom(OLD, 'place-1', true);
    expect(placeRefresh({ ...place, notes: { ...place.notes, traps: `${place.notes.traps}\nThe loft floor is rotten.` } }, OLD, NEW)).toEqual({ outcome: 'kept-edited' });
  });

  // Purpose (#2363): new GM's lines too long for the notes no longer hold a place back, since none are written there.
  it('new lines too long for the notes do not keep a place whose notes an older import wrote', () => {
    const tooLong = mill('Black water.', { gm: { notes: 'x'.repeat(4000 * 5 + 1) } });
    expect(placeRefresh(madeFrom(OLD, 'place-1', true), OLD, tooLong).outcome).toBe('refresh');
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

  // Purpose (#2363): the card counts a place whose only change is its old notes, and names one whose GM edited it as kept.
  it('counts a place whose only change is the notes an older import wrote', () => {
    const summary = placesRefreshed([madeFrom(OLD, 'place-1', true)], [asPackEntry(OLD)], [asPackEntry(OLD)]);
    expect([summary.refreshed, summary.kept, summary.refreshes.map((r) => r.placeId)]).toEqual([1, [], ['place-1']]);
    const his = { ...madeFrom(OLD, 'place-2', true), name: 'Wren’s hideout' };
    const kept = placesRefreshed([his], [asPackEntry(OLD)], [asPackEntry(NEW)]);
    expect([kept.refreshed, kept.kept.map((k) => k.placeId), kept.refreshes.map((r) => r.placeId)]).toEqual([0, ['place-2'], ['place-2']]);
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
