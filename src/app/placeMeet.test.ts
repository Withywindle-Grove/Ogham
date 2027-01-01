// Who the party can meet at a place (EN5: docs/specs/encounter-loop.md, "EN5. The place", the piece-kind rule; page 65,
// 65-2). An invented pack: a ferryman (a creature), Old Harl (a person whose place it is) and a mud crab. In plain words:
//   * a person or a creature piece counts, with its count; a treasure, a hazard, a description, a picture and a piece
//     typed with no stat block don't;
//   * the pack's creatures and people at the place count once, even when a piece names them too;
//   * a name no attached pack has counts for nothing;
//   * the card made from the picked pieces has each one's Detail row with its count, and the other side's names.
import { describe, expect, it, vi } from 'vitest';
import { otherSideName } from '../modules/expedition/encounterSequence.ts';
import { composePackPlace } from '../modules/expedition/placeFromPack.ts';
import type { Piece, PieceKind } from '../modules/expedition/placePlay.ts';
import { foesToMeet, meetablesAt, metCardParts } from './placeMeet.ts';
import type { AtHandPlace, AtHandRead } from './placeLinesAtHand.ts';

// The facts reader names one creature or person a piece; a stat line of "two-blocks" stands for a piece whose facts
// name two stat blocks (review of #647, finding 3), so the keys can be checked for it.
vi.mock('../modules/expedition/pieceNames.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../modules/expedition/pieceNames.ts')>();
  return {
    ...real,
    idsInFacts: (gm: Parameters<typeof real.idsInFacts>[0]) =>
      gm.statLine === 'two-blocks' ? [{ kind: 'statBlock' as const, id: 'reed-ferryman' }, { kind: 'statBlock' as const, id: 'mud-crab' }] : real.idsInFacts(gm),
  };
});

const read: AtHandRead = {
  packs: [{ packId: 'pack-reed' }],
  entries: [
    { packId: 'pack-reed', kind: 'statBlock', packEntryId: 'reed-ferryman', name: 'Ferryman', data: { name: 'Ferryman', shortName: 'Ferrymen' } },
    { packId: 'pack-reed', kind: 'statBlock', packEntryId: 'mud-crab', name: 'Mud crab', data: { name: 'Mud crab' } },
    { packId: 'pack-reed', kind: 'npc', packEntryId: 'old-harl', name: 'Old Harl', data: { name: 'Old Harl', role: 'the toll keeper', locationId: 'the-wreck' } },
  ],
};
const place: AtHandPlace = { packId: 'pack-reed', entryId: 'the-wreck', data: {} };

let n = 0;
const piece = (kind: PieceKind, statLine = ''): Piece => ({ id: `piece-${++n}`, kind, text: 'Words', shown: false, shownAt: null, gm: { value: '', trigger: '', statLine }, version: 1 });

describe('who a danger box meets (#1671)', () => {
  // Purpose: a danger box meets each creature it names, with the count the place gives it (a count in dice too); one no
  // attached pack has is left out, so the encounter never holds a nameless creature.
  it('gives each creature with its count, and leaves out one no pack has', () => {
    const [ferryman, crab] = read.entries;
    const met = foesToMeet([
      { statBlockId: 'reed-ferryman', count: '3', entry: ferryman! },
      { statBlockId: 'lost', count: '1', entry: null },
      { statBlockId: 'mud-crab', count: '1d4', entry: crab! },
    ]);
    expect(met.map((m) => [m.name, m.count, m.meet])).toEqual([
      ['Ferryman', '3', { statBlockId: 'reed-ferryman', count: 3 }],
      ['Mud crab', '1d4', { statBlockId: 'mud-crab', count: '1d4' }],
    ]);
  });
});

describe('the piece-kind rule', () => {
  it('counts a person and a creature piece, with its count, and nothing else', () => {
    const ferry = piece('person', 'reed-ferryman ×3 (asleep)');
    const harl = piece('person', 'NPC: old-harl');
    const found = meetablesAt([piece('description'), piece('treasure', 'mud-crab ×2'), piece('hazard', 'mud-crab'), piece('other', 'wolves ×3'), ferry, harl], null, read);
    expect(found.map((m) => [m.name, m.count])).toEqual([
      ['Ferryman', '3'],
      ['Old Harl', null],
    ]);
    expect(found[0]!.meet).toEqual({ piece: ferry.id, statBlockId: 'reed-ferryman', count: 3 });
    expect(found[1]!.meet).toEqual({ piece: harl.id, npcId: 'old-harl' });
  });

  // Purpose (review of #647, finding 3): a piece whose facts name two stat blocks gives two rows in "Who do they
  // meet?", each with its own key, so the list never has two rows of one key.
  it('keys each row of a piece that names two stat blocks apart', () => {
    const both = piece('person', 'two-blocks');
    const found = meetablesAt([both], null, read);
    expect(found.map((m) => m.name)).toEqual(['Ferryman', 'Mud crab']);
    expect(new Set(found.map((m) => m.key)).size).toBe(2);
    expect(found.map((m) => m.meet.piece)).toEqual([both.id, both.id]);
  });

  it('gives nothing to a place with only a treasure, a hazard or a description', () => {
    expect(meetablesAt([piece('description'), piece('treasure'), piece('hazard')], { ...place, entryId: 'the-jetty' }, read)).toEqual([]);
  });

  it('adds the pack’s creatures and the people whose place it is, once each', () => {
    const data = { contents: [{ statBlockId: 'mud-crab', count: 4 }, { statBlockId: 'reed-ferryman', count: '1d4' }, { statBlockId: 'not-in-any-pack' }] };
    const found = meetablesAt([piece('person', 'NPC: old-harl')], { ...place, data }, read);
    expect(found.map((m) => [m.name, m.count])).toEqual([
      ['Old Harl', null],
      ['Mud crab', '4'],
      ['Ferryman', '1d4'],
    ]);
    expect(found[2]!.meet).toEqual({ statBlockId: 'reed-ferryman', count: '1d4' });
  });

  // Purpose (#2468): a person with a hidden and a shown line is met once, by the line players see.
  it('meets a person of two lines once, by the shown one', () => {
    const [hidden, shown] = [piece('person', 'NPC: old-harl'), { ...piece('person', 'NPC: old-harl'), shown: true }];
    expect(meetablesAt([hidden, shown], place, read).map((m) => m.meet)).toEqual([{ piece: shown.id, npcId: 'old-harl' }]);
  });

  // Purpose (#2672): with no line shown now, a person is met by the one shown before; one shown now still wins.
  it('meets a person of two hidden lines by the one shown before', () => {
    const [first, older] = [piece('person', 'NPC: old-harl'), piece('person', 'NPC: old-harl')];
    const by = (...lines: Piece[]) => meetablesAt(lines, place, read, new Set([older.id])).map((m) => m.meet.piece);
    expect(by(first, older)).toEqual([older.id]);
    expect(by({ ...first, shown: true }, older)).toEqual([first.id]);
    // The box's key names the person, not the line, so a pick stays when the line changes.
    expect(meetablesAt([first, older], place, read)[0]!.key).toBe(meetablesAt([older], place, read)[0]!.key);
  });

  // Purpose (sitting C, C2 "A"): a dice count is met as the book writes it, from a piece's stat line too; a count that
  // is neither a whole number from 1 to 999 nor a short dice count is left off, so encounter.meet never refuses it.
  it('meets a dice count as written, and leaves off a count it cannot keep', () => {
    const lurk = piece('person', 'reed-ferryman ×1d4');
    expect(meetablesAt([lurk], null, read)[0]!.meet).toEqual({ piece: lurk.id, statBlockId: 'reed-ferryman', count: '1d4' });
    const data = { contents: [{ statBlockId: 'mud-crab', count: '0' }, { statBlockId: 'reed-ferryman', count: 'a few' }] };
    expect(meetablesAt([], { ...place, entryId: 'the-jetty', data }, read).map((m) => m.meet)).toEqual([{ statBlockId: 'mud-crab' }, { statBlockId: 'reed-ferryman' }]);
  });

  // Purpose: a multiplied count ("1d4 × 10") is met whole, from the place's entry and from a piece's stat line with its
  // note after it, never cut to "1d4"; one that can roll more than 999, the most a count may be, is left off.
  it('meets a multiplied dice count whole, up to 999', () => {
    const met = (count: string) => meetablesAt([], { ...place, entryId: 'the-jetty', data: { contents: [{ statBlockId: 'mud-crab', count }] } }, read)[0]!.meet.count;
    for (const count of ['1d4 × 10', '1d4×10', '1d4 x 10', '2d6 + 1 × 10', '3d6 + 2', '9d10+9 × 10']) expect(met(count)).toBe(count);
    const fromPiece = (count: string) => meetablesAt([piece('person', `reed-ferryman ×${count} (asleep)`)], null, read)[0]!;
    for (const count of ['1d10 × 100', '9d11+1 × 10', '1d4 × 0', '1d4 × 10 or so', '1d4 ×', '1d4  × 10', '1d4 times 10', '1d4 + 1d6', '3 × 10', '1d4 per character']) {
      expect(met(count)).toBeUndefined();
      // The box reads it as the entry does: the words whole, and never the "1d4" or the "3" they start with.
      expect([fromPiece(count).count, fromPiece(count).meet.count]).toEqual([count, undefined]);
    }
    for (const line of ['reed-ferryman ×1d4 × 10', 'reed-ferryman ×1d4 × 10 (asleep)']) {
      const found = meetablesAt([piece('person', line)], null, read)[0]!;
      expect([found.count, found.meet.count]).toEqual(['1d4 × 10', '1d4 × 10']);
    }
    expect(meetablesAt([piece('person', 'reed-ferryman ×3 (asleep)')], null, read)[0]!.count).toBe('3');
  });
});

describe('a creature’s own hit points at a place (#2010)', () => {
  const lurkers: AtHandRead = {
    packs: [{ packId: 'pack-reed' }],
    entries: [
      { packId: 'pack-reed', kind: 'statBlock', packEntryId: 'bar-lurker', name: 'Bar lurker', data: { name: 'Bar lurker', hp: '2d8', hpAverage: 9 } },
      { packId: 'pack-reed', kind: 'statBlock', packEntryId: 'mud-crab', name: 'Mud crab', data: { name: 'Mud crab' } },
    ],
  };
  const at = (contents: unknown[]): AtHandPlace => ({ packId: 'pack-reed', entryId: 'the-wreck', data: { contents } });
  const hitPoints = (pieces: Parameters<typeof metCardParts>[0], from = lurkers) => metCardParts(pieces, from).details.map((d) => d.shown.line.find((f) => f.label === 'Hit points')?.value);
  const lurker = (more: Record<string, unknown>) => ({ statBlockId: 'bar-lurker', ...more });

  // Purpose (chp-1, chp-2): two lines of one creature are one box in Location, with the sum and each creature's number,
  // and the encounter made from it keeps both.
  it('makes one box of two lines, and keeps each creature’s number', () => {
    const found = meetablesAt([], at([lurker({ count: 1, hp: 9 }), { statBlockId: 'mud-crab', count: 4 }, lurker({ count: 2, hp: 4 })]), lurkers);
    expect(found.map((m) => [m.name, m.count, m.meet])).toEqual([
      ['Bar lurker', '3', { statBlockId: 'bar-lurker', count: 3, hp: [9, 4, 4] }],
      ['Mud crab', '4', { statBlockId: 'mud-crab', count: 4 }],
    ]);
    expect(hitPoints(found.map((m) => m.meet))).toEqual(['9, 4, 4', undefined]);
  });

  // Purpose: a pack's creature with an appearance is a piece of the place (the way every built pack writes it): the box
  // is made from the lines all the same, and stands where the first of its pieces does.
  it('makes the same box of the lines when they are pieces of the place', () => {
    const first = { ...piece('person', 'bar-lurker ×1'), text: 'One at the ford.' };
    const crab = piece('person', 'mud-crab ×4');
    const second = { ...piece('person', 'bar-lurker ×2 (asleep)'), text: 'Two in the reeds.' };
    const data = at([lurker({ count: 1, hp: 9, appearance: 'One at the ford.' }), lurker({ count: 2, hp: 4, note: 'asleep', appearance: 'Two in the reeds.' })]);
    const found = meetablesAt([first, crab, second], data, lurkers);
    expect(found.map((m) => m.meet)).toEqual([
      { piece: first.id, statBlockId: 'bar-lurker', count: 3, hp: [9, 4, 4] },
      { piece: crab.id, statBlockId: 'mud-crab', count: 4 },
    ]);
  });

  // Purpose (chp-4): a line whose count is dice is a box of its own beside the summed one; each box has its own key, so
  // the GM can pick one or both.
  it('gives a line whose count is dice a box and a key of its own', () => {
    const found = meetablesAt([], at([lurker({ count: 1, hp: 9 }), lurker({ count: '1d4', hp: 6 }), lurker({ count: 2, hp: 4 })]), lurkers);
    expect(found.map((m) => [m.count, m.meet.hp])).toEqual([['3', [9, 4, 4]], ['1d4', [6]]]);
    expect(new Set(found.map((m) => m.key)).size).toBe(2);
    const foes = found.map((m) => ({ statBlockId: 'bar-lurker', count: m.count!, entry: lurkers.entries[0]! }));
    expect(new Set(foesToMeet(foes).map((m) => m.key)).size).toBe(2);
  });

  // Purpose (chp-3): a line with no number reads as the stat block's own hit points, once, as the block writes them; a
  // block that has none leaves the numbers alone.
  it('says the stat block’s own hit points once for a line with none', () => {
    const [met] = meetablesAt([], at([lurker({ count: 1, hp: 9 }), lurker({ count: 2 })]), lurkers);
    expect(hitPoints([met!.meet])).toEqual(['9, 2d8 (9)']);
    expect(hitPoints([{ statBlockId: 'mud-crab', count: 2, hp: [5, null] }])).toEqual(['5']);
  });

  // Purpose (chp-6): lines with no number at all show the stat block's hit points as before, and nothing is kept.
  it('shows lines with no number as before', () => {
    const [met] = meetablesAt([], at([lurker({ count: 1 }), lurker({ count: 2 })]), lurkers);
    expect(met!.meet).toEqual({ statBlockId: 'bar-lurker', count: 3 });
    expect(hitPoints([met!.meet])).toEqual(['2d8 (9)']);
  });

  // Purpose: a sum over 999 is more than an encounter keeps: the box says the sum, and the encounter has no count.
  it('leaves a sum over 999 off the encounter', () => {
    const [met] = meetablesAt([], at([lurker({ count: 999 }), lurker({ count: 1 })]), lurkers);
    expect([met!.count, met!.meet]).toEqual(['1000', { statBlockId: 'bar-lurker' }]);
  });

  // Purpose: 999 is the most an encounter keeps; a count of 0, or one of more digits than any count, adds to no sum: its
  // line stands apart and the encounter has no count for it.
  it('keeps a sum of 999, and leaves a count that is none out of a sum', () => {
    const [most] = meetablesAt([], at([lurker({ count: 998 }), lurker({ count: 1 })]), lurkers);
    expect(most!.meet).toEqual({ statBlockId: 'bar-lurker', count: 999 });
    for (const count of [0, '9'.repeat(23)]) {
      const found = meetablesAt([], at([lurker({ count: 2 }), lurker({ count, hp: 4 })]), lurkers);
      expect(found.map((m) => m.meet)).toEqual([{ statBlockId: 'bar-lurker', count: 2 }, { statBlockId: 'bar-lurker', hp: [4] }]);
    }
  });

  // Purpose: what the GM changed on a piece wins over the pack's line it was made from: a new count is met as typed, the
  // creature is offered once, and the line's own number goes with the count it was for, as on the place's card.
  it('reads a piece the GM changed as the GM wrote it', () => {
    const changed = { ...piece('person', 'bar-lurker ×6'), text: 'One at the ford.' };
    const found = meetablesAt([changed], at([lurker({ count: 1, hp: 9, appearance: 'One at the ford.' })]), lurkers);
    expect(found.map((m) => m.meet)).toEqual([{ piece: changed.id, statBlockId: 'bar-lurker', count: 6 }]);
  });

  // Purpose: hit points stored with an encounter that the app can't read (an older or a broken row) are not shown: the
  // stat block's own stand.
  it('reads past stored hit points that are no list of numbers', () => {
    for (const hp of ['9', [], [-1, 'x'], {}]) expect(hitPoints([{ statBlockId: 'bar-lurker', count: 2, hp } as never])).toEqual(['2d8 (9)']);
  });
});

describe('two groups of one creature at a place (#2096)', () => {
  const at = (contents: unknown[]): AtHandPlace => ({ ...place, entryId: 'the-jetty', data: { contents } });
  const crabs = (more: Record<string, unknown>) => ({ statBlockId: 'mud-crab', ...more });

  // Purpose (Francis, 24 Dec 2026, "A"): Location has a box for each group the pack marks, each with its own number and
  // key, so the GM can meet one or both.
  it('lists each marked group on its own', () => {
    const found = meetablesAt([], at([crabs({ id: 'by-day', count: 2, hp: 5 }), crabs({ id: 'by-night', count: 3 })]), read);
    expect(found.map((m) => m.meet)).toEqual([
      { statBlockId: 'mud-crab', count: 2, hp: [5, 5] },
      { statBlockId: 'mud-crab', count: 3 },
    ]);
    expect(new Set(found.map((m) => m.key)).size).toBe(2);
  });

  // Purpose (108-3, #2693): where two groups would read the same, each has its line's note, so the GM knows which is which.
  // The note is for the GM's list alone: nothing of what an encounter is given holds it.
  it('gives each of two alike groups its note, and the encounter none', () => {
    const found = meetablesAt([], at([crabs({ id: 'by-day', count: 2, note: 'by day' }), crabs({ id: 'by-night', count: 2, note: 'at night' })]), read);
    expect(found.map((m) => [m.name, m.count, m.note])).toEqual([['Mud crab', '2', 'by day'], ['Mud crab', '2', 'at night']]);
    expect(JSON.stringify(found.map((m) => [m.meet, m.other]))).not.toMatch(/by day|at night/);
  });

  // Purpose (ssc-8, #2693): a row that no other reads like has no note, whatever its line says, a group of another count
  // included; nor has a group whose line has none, while its twin's stands; nor have lines met as one, whose notes speak of
  // a part of them.
  it('gives no note to a row that reads like no other, to a line with none, and to lines met as one', () => {
    const notes = (...contents: unknown[]) => meetablesAt([], at(contents), read).map((m) => m.note);
    expect(notes(crabs({ id: 'by-day', count: 2, note: 'by day' }), crabs({ id: 'by-night', count: 3, note: 'at night' }))).toEqual([undefined, undefined]);
    expect(notes(crabs({ id: 'by-day', count: 2, note: 'by day' }), { statBlockId: 'reed-ferryman', count: 1, note: 'asleep' })).toEqual([undefined, undefined]);
    expect(notes(crabs({ id: 'by-day', count: 2 }), crabs({ id: 'by-night', count: 2, note: 'at night' }))).toEqual([undefined, 'at night']);
    expect(notes(crabs({ count: 1, note: 'on the bar' }), crabs({ id: 'by-night', count: 2, note: 'at night' }), crabs({ count: 1 }))).toEqual([undefined, 'at night']);
  });

  // Purpose (#2693): where the groups are pieces and the GM changed one's stat line, its note is the GM's, not the pack's.
  it('takes the note from the piece where the GM changed it', () => {
    const made = (statLine: string, text: string) => ({ ...piece('person', statLine), text });
    const contents = [crabs({ id: 'by-day', count: 2, note: 'by day', appearance: 'Claws.' }), crabs({ id: 'by-night', count: 2, note: 'at night', appearance: 'Eyes.' })];
    const notes = (night: string) => meetablesAt([made('mud-crab ×2 (by day)', 'Claws.'), made(night, 'Eyes.')], at(contents), read).map((m) => [m.count, m.note]);
    expect(notes('mud-crab ×2 (at night)')).toEqual([['2', 'by day'], ['2', 'at night']]);
    expect(notes('mud-crab ×2 (at dusk (or later))')).toEqual([['2', 'by day'], ['2', 'at dusk (or later)']]);
    expect(notes('mud-crab ×2')).toEqual([['2', 'by day'], ['2', undefined]]);
  });

  // Purpose: with an appearance on each line the groups are pieces of the place, and Location still lists both, in the
  // pieces' order, each with its own line's number: two groups may have the same words and the same count.
  it('lists each marked group when they are pieces of the place', () => {
    const LOOK = 'Claws in the mud.';
    const made = (statLine: string) => ({ ...piece('person', statLine), text: LOOK });
    const [night, day] = [made('mud-crab ×3'), made('mud-crab ×2')];
    const contents = [crabs({ id: 'by-day', count: 2, hp: 5, appearance: LOOK }), crabs({ id: 'by-night', count: 3, hp: 6, appearance: LOOK })];
    expect(meetablesAt([night, day], at(contents), read).map((m) => m.meet)).toEqual([
      { piece: night.id, statBlockId: 'mud-crab', count: 3, hp: [6, 6, 6] },
      { piece: day.id, statBlockId: 'mud-crab', count: 2, hp: [5, 5] },
    ]);
    const twins = [made('mud-crab ×2'), made('mud-crab ×2')];
    const same = [crabs({ id: 'by-day', count: 2, hp: 5, appearance: LOOK }), crabs({ id: 'by-night', count: 2, hp: 6, appearance: LOOK })];
    expect(meetablesAt(twins, at(same), read).map((m) => [m.meet.piece, m.meet.hp])).toEqual([
      [twins[0]!.id, [5, 5]],
      [twins[1]!.id, [6, 6]],
    ]);
  });

  // Purpose: a look too long for one piece makes two, and its group is still listed once.
  it('lists a group with a long look once', () => {
    const long = `${'Claws in the mud. '.repeat(260)}They wait.`;
    const contents = [crabs({ id: 'by-day', count: 2, appearance: long }), crabs({ id: 'by-night', count: 3, appearance: long })];
    const parts = composePackPlace({ packId: 'pack-reed', packEntryId: 'the-jetty', name: 'The jetty', data: { contents } as never });
    if (!parts.ok) throw new Error(parts.message);
    const pieces = parts.parts.pieces.map((p) => ({ ...piece('person', p.gm_stat_line), text: p.body }));
    expect(pieces.length).toBeGreaterThan(2);
    expect(meetablesAt(pieces, at(contents), read).map((m) => m.count)).toEqual(['2', '3']);
  });

  // Purpose: a group whose piece the GM changed is that group still: its new number wins, and the other group stays.
  it('keeps the groups apart when the GM changes a piece', () => {
    const contents = [crabs({ id: 'by-day', count: 2, appearance: 'By day.' }), crabs({ id: 'by-night', count: 3, appearance: 'By night.' })];
    const counted = { ...piece('person', 'mud-crab ×7'), text: 'By day.' };
    const worded = { ...piece('person', 'mud-crab ×3'), text: 'By night, asleep.' };
    expect(meetablesAt([counted, worded], at(contents), read).map((m) => m.meet)).toEqual([
      { piece: counted.id, statBlockId: 'mud-crab', count: 7 },
      { piece: worded.id, statBlockId: 'mud-crab', count: 3 },
    ]);
  });

  // Purpose: a group whose piece the GM rewrote whole, its words and its number, is listed once, as the GM wrote it.
  it('lists a group once when the GM rewrote its piece', () => {
    const contents = [crabs({ id: 'by-day', count: 2, hp: 5, appearance: 'By day.' }), crabs({ id: 'by-night', count: 3, hp: 6, appearance: 'By night.' })];
    const day = { ...piece('person', 'mud-crab ×2'), text: 'By day.' };
    const night = { ...piece('person', 'mud-crab ×4'), text: 'Four remain.' };
    expect(meetablesAt([night, day], at(contents), read).map((m) => m.meet)).toEqual([
      { piece: night.id, statBlockId: 'mud-crab', count: 4 },
      { piece: day.id, statBlockId: 'mud-crab', count: 2, hp: [5, 5] },
    ]);
  });

  // Purpose: a look of two pieces, the words of one changed: the group is still listed once.
  it('lists a group with a long look once when the GM changes a part', () => {
    const long = `${'Claws in the mud. '.repeat(260)}They wait.`;
    const contents = [crabs({ id: 'by-day', count: 2, appearance: long }), crabs({ id: 'by-night', count: 3, appearance: 'By night.' })];
    const parts = composePackPlace({ packId: 'pack-reed', packEntryId: 'the-jetty', name: 'The jetty', data: { contents } as never });
    if (!parts.ok) throw new Error(parts.message);
    const pieces = parts.parts.pieces.map((p, i) => ({ ...piece('person', p.gm_stat_line), text: i === 1 ? 'They sleep.' : p.body }));
    expect(pieces).toHaveLength(3);
    expect(meetablesAt(pieces, at(contents), read).map((m) => m.count)).toEqual(['2', '3']);
  });

  // Purpose: a piece still as it was made takes its own line before a changed one with the same words can, whatever their
  // order: the day's number stays with the day's piece.
  it('gives a line to the piece still as it was made first', () => {
    const LOOK = 'Claws in the mud.';
    const contents = [crabs({ id: 'by-day', count: 2, hp: 5, appearance: LOOK }), crabs({ id: 'by-night', count: 3, hp: 6, appearance: LOOK })];
    const night = { ...piece('person', 'mud-crab ×7'), text: LOOK };
    const day = { ...piece('person', 'mud-crab ×2'), text: LOOK };
    expect(meetablesAt([night, day], at(contents), read).map((m) => m.meet)).toEqual([
      { piece: night.id, statBlockId: 'mud-crab', count: 7 },
      { piece: day.id, statBlockId: 'mud-crab', count: 2, hp: [5, 5] },
    ]);
  });

  // Purpose: a note with a link's marks reads on the piece as its words; the line is that piece's still, with its number.
  it('keeps the hit points of a line whose note has a link', () => {
    const contents = [crabs({ count: 2, hp: 5, note: 'under [[place:pier|the pier]]', appearance: 'By day.' })];
    const parts = composePackPlace({ packId: 'pack-reed', packEntryId: 'the-jetty', name: 'The jetty', data: { contents } as never });
    if (!parts.ok) throw new Error(parts.message);
    const [made] = parts.parts.pieces;
    expect(made!.gm_stat_line).toBe('mud-crab ×2 (under the pier)');
    // Its words changed, so only the stat line tells which line it was made from.
    const worded = { ...piece('person', made!.gm_stat_line), text: 'By day, asleep.' };
    expect(meetablesAt([worded], at(contents), read).map((m) => m.meet.hp)).toEqual([[5, 5]]);
  });

  // Purpose: marked lines never join, and the unmarked ones beside them still do.
  it('joins the lines with no mark beside a marked one', () => {
    expect(meetablesAt([], at([crabs({ count: 1 }), crabs({ id: 'by-night', count: 5 }), crabs({ count: 2 })]), read).map((m) => m.count)).toEqual(['3', '5']);
  });

  // Purpose: two groups of one creature are one kind to the other side ("Mud crab", never "The others"), each with its
  // own box on the card.
  it('names two groups of one creature as the one kind', () => {
    const { details, others } = metCardParts([{ statBlockId: 'mud-crab', count: 2 }, { statBlockId: 'mud-crab', count: 3 }], read);
    expect(details.map((d) => d.count)).toEqual(['2', '3']);
    expect(otherSideName(others)).toBe('Mud crab');
  });
});

describe('a creature met only by chance (#2446)', () => {
  const at = (contents: unknown[]): AtHandPlace => ({ ...place, entryId: 'the-jetty', data: { contents } });
  const crabs = (more: Record<string, unknown>) => ({ statBlockId: 'mud-crab', ...more });
  const made = (statLine: string, text: string) => ({ ...piece('person', statLine), text });
  const LOOK = 'Claws in the mud.';
  const met = (contents: unknown[], pieces: Piece[] = []) => meetablesAt(pieces, at(contents), read).map((m) => m.meet);

  // Purpose (Francis, 28 Dec 2026, "Approve all"): Location says who is there now, so a marked creature is not in it; with
  // every line marked the place reads as one with no creatures. Only `true` is the mark.
  it('is not in Location, and only true marks it', () => {
    expect(met([crabs({ count: '4d6', ifMet: true })])).toEqual([]);
    expect(met([crabs({ count: '4d6', ifMet: true }), { statBlockId: 'reed-ferryman' }])).toEqual([{ statBlockId: 'reed-ferryman' }]);
    for (const ifMet of [false, 'true', 1, null]) expect(met([crabs({ count: 2, ifMet })]), String(ifMet)).toEqual([{ statBlockId: 'mud-crab', count: 2 }]);
  });

  // Purpose: the same creature may be there now and also come by chance: Location has the one that is there, with its own
  // number and hit points, whichever line comes first.
  it('leaves the same creature’s other line with its own number', () => {
    const [now, chance] = [crabs({ count: 2, hp: 5 }), crabs({ count: 3, hp: 9, ifMet: true })];
    for (const lines of [[now, chance], [chance, now]]) expect(met(lines)).toEqual([{ statBlockId: 'mud-crab', count: 2, hp: [5, 5] }]);
  });

  // Purpose: the piece the app made from a marked line does not bring the creature back, as it was made or with its number
  // changed by the GM; nor does a required pack's creature, whose piece names nobody.
  it('is not brought back by the piece made from its line', () => {
    const line = crabs({ count: '4d6', appearance: LOOK, ifMet: true });
    for (const old of [made('mud-crab ×4d6', LOOK), made('mud-crab ×13', LOOK)]) expect(met([line], [old]), old.gm.statLine).toEqual([]);
    expect(met([{ statBlockRef: 'reed-road:mud-crab', count: 2, appearance: LOOK, ifMet: true }], [made('a creature ×2', LOOK)])).toEqual([]);
    const now = made('mud-crab ×2', LOOK);
    expect(met([line, crabs({ count: 2, appearance: LOOK })], [made('mud-crab ×4d6', LOOK), now])).toEqual([{ piece: now.id, statBlockId: 'mud-crab', count: 2 }]);
  });

  // Purpose: a creature the GM put there is there, beside the old piece of the marked line or without it, a marked group's
  // too, and with the line's own number: a piece with other words than the line's is never taken for the line's.
  it('leaves a creature that the GM typed', () => {
    const typed = made('mud-crab ×3', 'Three came ashore.');
    const row = [{ piece: typed.id, statBlockId: 'mud-crab', count: 3 }];
    for (const count of ['4d6', 3]) {
      for (const group of [{}, { id: 'by-night' }]) {
        const line = crabs({ count, appearance: LOOK, ifMet: true, ...group });
        expect(met([line], [typed]), JSON.stringify(line)).toEqual(row);
        expect(met([line], [made(`mud-crab ×${count}`, LOOK), typed]), JSON.stringify(line)).toEqual(row);
      }
    }
  });
});

describe('a required pack’s creature at a place (#2126)', () => {
  const block = (packId: string, id: string, name: string, more: Record<string, unknown> = {}) => ({ packId, kind: 'statBlock', packEntryId: id, name, data: { name, ...more } });
  // An adventure, and the setting it requires, by its `meta.id`; each has a creature with the id "bank-heron".
  const both: AtHandRead = {
    packs: [{ packId: 'pack-reed', refId: 'reed-road' }, { packId: 'pack-fen', refId: 'fen-rules' }],
    entries: [
      block('pack-reed', 'mud-crab', 'Mud crab'),
      block('pack-reed', 'bank-heron', 'Bank heron', { hp: '1' }),
      block('pack-fen', 'bog-lurker', 'Bog lurker', { hp: '2d8' }),
      block('pack-fen', 'weir-hound', 'Weir hound'),
      block('pack-fen', 'bank-heron', 'Giant heron', { hp: '4d8' }),
    ],
  };
  const at = (contents: unknown[]): AtHandPlace => ({ packId: 'pack-reed', entryId: 'the-weir', data: { contents } });
  const fen = (id: string, more: Record<string, unknown> = {}) => ({ statBlockRef: `fen-rules:${id}`, ...more });
  /** The place's pieces, as the pack makes them. */
  const piecesOf = (contents: unknown[]): Piece[] => {
    const made = composePackPlace({ packId: 'pack-reed', packEntryId: 'the-weir', name: 'The weir', data: { contents } as never });
    if (!made.ok) throw new Error(made.message);
    return made.parts.pieces.map((p) => ({ ...piece(p.kind as PieceKind, p.gm_stat_line), text: p.body }));
  };
  const meets = (contents: unknown[], pieces: Piece[] = [], from = both) => meetablesAt(pieces, at(contents), from).map((m) => m.meet);

  // Purpose: Location lists the creature by its name, with its count and hit points, two lines of it as one; the encounter
  // keeps its bare id, as a danger box sends it.
  it('lists it with its count, two lines as one', () => {
    const found = meetablesAt([], at([fen('bog-lurker', { count: '2', hp: 9 }), { statBlockId: 'mud-crab', count: 4 }, fen('bog-lurker', { count: 1 })]), both);
    expect(found.map((m) => [m.name, m.count, m.meet])).toEqual([
      ['Bog lurker', '3', { statBlockId: 'bog-lurker', count: 3, hp: [9, 9, null] }],
      ['Mud crab', '4', { statBlockId: 'mud-crab', count: 4 }],
    ]);
  });

  // Purpose: no row for a line of a pack that is not attached, even where another pack has that id.
  it('gives no row for a pack that is not attached', () => {
    const contents = [{ statBlockRef: 'hill-rules:bog-lurker', count: 2, appearance: 'Shapes in the reeds.' }];
    expect(meets(contents)).toEqual([]);
    expect(meets(contents, piecesOf(contents))).toEqual([]);
  });

  // Purpose: with an appearance the line is a piece too, which says only "a creature": one row, in the pieces' order.
  it('lists a line with an appearance once', () => {
    const contents = [fen('bog-lurker', { count: 2, hp: 9, note: 'asleep', appearance: 'Shapes in the reeds.' }), { statBlockId: 'mud-crab', count: 4, appearance: 'Claws.' }];
    const [lurkers, crabs] = piecesOf(contents);
    expect(lurkers!.gm.statLine).toBe('a creature ×2 (asleep)');
    expect(meets(contents, [crabs!, lurkers!])).toEqual([
      { piece: crabs!.id, statBlockId: 'mud-crab', count: 4 },
      { piece: lurkers!.id, statBlockId: 'bog-lurker', count: 2, hp: [9, 9] },
    ]);
  });

  // Purpose: what the GM changes on that piece wins, as for the adventure's own creature: a new count (the line's hit points
  // go with the old one), new words, or the creature's id typed in place of "a creature"; the creature is listed once.
  it('reads a piece the GM changed as the GM wrote it', () => {
    const contents = [fen('bog-lurker', { count: 2, hp: 9, appearance: 'Shapes in the reeds.' })];
    const [made] = piecesOf(contents);
    const changed = (statLine: string, words = made!.text): Piece => ({ ...made!, text: words, gm: { ...made!.gm, statLine } });
    expect(meets(contents, [changed('a creature ×1d4 × 10 (asleep)')])).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: '1d4 × 10' }]);
    expect(meets(contents, [changed('a creature ×2', 'They sleep.')])).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: 2, hp: [9, 9] }]);
    expect(meets(contents, [changed('bog-lurker ×5')])).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: 5 }]);
    expect(meets(contents, [changed('bog-lurker ×5', 'Five of them.')])).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: 5 }]);
  });

  // Purpose: two required creatures with the same count are told apart by their pieces' words, for no piece names either.
  it('gives each of two creatures its own piece', () => {
    const contents = [fen('bog-lurker', { count: 2, appearance: 'Grey shapes.' }), fen('weir-hound', { count: 2, appearance: 'Wet dogs.' })];
    const [lurkers, hounds] = piecesOf(contents);
    expect(meets(contents, [hounds!, lurkers!])).toEqual([
      { piece: hounds!.id, statBlockId: 'weir-hound', count: 2 },
      { piece: lurkers!.id, statBlockId: 'bog-lurker', count: 2 },
    ]);
  });

  // Purpose (#2096): groups the pack marks apart stay apart, with and without pieces, and one the GM rewrote is listed once.
  it('lists each marked group on its own', () => {
    const contents = [fen('bog-lurker', { id: 'by-day', count: 2, appearance: 'By day.' }), fen('bog-lurker', { id: 'by-night', count: 3, appearance: 'By night.' })];
    const [day, night] = piecesOf(contents);
    expect(meets(contents).map((m) => m.count)).toEqual([2, 3]);
    expect(meets(contents, [day!, night!]).map((m) => [m.piece, m.count])).toEqual([[day!.id, 2], [night!.id, 3]]);
    const rewritten = { ...night!, text: 'Four remain.', gm: { ...night!.gm, statLine: 'bog-lurker ×4' } };
    expect(meets(contents, [day!, rewritten]).map((m) => [m.piece, m.count])).toEqual([[day!.id, 2], [night!.id, 4]]);
  });

  // Purpose: a piece the GM rewrote whole, but for "a creature", is that line's while no other such line waits: its count
  // wins. With two that wait nobody can say which it is, so the lines stand as the pack has them.
  it('gives a rewritten piece to the one line that waits', () => {
    const one = [fen('bog-lurker', { count: 2, hp: 9, appearance: 'Grey shapes.' })];
    const two = [...one, fen('weir-hound', { count: 3, appearance: 'Wet dogs.' })];
    const [made, hounds] = piecesOf(two);
    const rewritten = { ...made!, text: 'Five of them.', gm: { ...made!.gm, statLine: 'a creature ×5' } };
    expect(meets(one, [rewritten])).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: 5 }]);
    expect(meets(two, [rewritten, hounds!]).map((m) => [m.statBlockId, m.count])).toEqual([['bog-lurker', 5], ['weir-hound', 3]]);
    expect(meets(two, [rewritten]).map((m) => [m.statBlockId, m.count])).toEqual([['bog-lurker', 2], ['weir-hound', 3]]);
  });

  // Purpose: a line that gives both fields is the required pack's creature (07, ZS-T9), its piece too, though that piece says
  // the other id; with that pack not attached it gives no row.
  it('reads the required pack’s creature where a line gives both fields', () => {
    const contents = [{ ...fen('bog-lurker', { count: 2, appearance: 'Grey shapes.' }), statBlockId: 'mud-crab' }];
    const [made] = piecesOf(contents);
    expect(made!.gm.statLine).toBe('mud-crab ×2');
    expect(meets(contents, [made!])).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: 2 }]);
    expect(meets([{ ...contents[0], statBlockRef: 'hill-rules:bog-lurker' }], [made!])).toEqual([]);
  });

  // Purpose: the adventure and its setting each have a "bank-heron". Location lists both, and each opens its own stat block
  // from the encounter as it is kept. The setting's keeps its pack in both stack orders, so its id is never read as the
  // adventure's.
  it('opens each pack’s own stat block where two share an id', () => {
    const contents = [{ statBlockId: 'bank-heron', count: 1 }, fen('bank-heron', { count: 2 })];
    const found = meetablesAt([], at(contents), both);
    expect(found.map((m) => m.name)).toEqual(['Bank heron', 'Giant heron']);
    const { details, others } = metCardParts(found.map((m) => m.meet), both);
    expect(details.map((d) => [d.name, d.shown.line.find((f) => f.label === 'Hit points')?.value])).toEqual([['Bank heron', '1'], ['Giant heron', '4d8']]);
    expect(otherSideName(others)).toBe('The others');
    for (const packs of [both.packs, [...both.packs].reverse()]) expect(meets(contents, [], { ...both, packs }).map((m) => m.statBlockId)).toEqual(['bank-heron', 'fen-rules:bank-heron']);
  });

  // Purpose: the GM's homebrew copy of a creature stands above the pack's (05, Stacking). The encounter keeps the bare id, for
  // the adventure's own creature and for a required pack's, so the card opens the GM's copy.
  it('opens the GM’s homebrew copy of a creature', () => {
    const from: AtHandRead = {
      packs: [{ packId: 'pack-own', refId: 'our-own' }, ...both.packs],
      entries: [...both.entries, block('pack-own', 'mud-crab', 'Our crab'), block('pack-own', 'bog-lurker', 'Our lurker')],
    };
    const kept = meets([{ statBlockId: 'mud-crab', count: 1 }, fen('bog-lurker', { count: 1 })], [], from);
    expect(kept.map((m) => m.statBlockId)).toEqual(['mud-crab', 'bog-lurker']);
    expect(metCardParts(kept, from).details.map((d) => d.name)).toEqual(['Our crab', 'Our lurker']);
    // The GM types the id on the line's piece, or on a piece of their own: the creature is listed once.
    const contents = [fen('bog-lurker', { count: 2, appearance: 'Grey shapes.' })];
    const [made] = piecesOf(contents);
    const typed = { ...made!, gm: { ...made!.gm, statLine: 'bog-lurker ×5' } };
    for (const changed of [typed, { ...typed, text: 'Five of them.' }]) expect(meets(contents, [changed], from)).toEqual([{ piece: made!.id, statBlockId: 'bog-lurker', count: 5 }]);
  });
});

describe('the card made at a place', () => {
  it('has each picked piece’s Detail row with its count, and its names for the other side', () => {
    const { details, others } = metCardParts([{ statBlockId: 'mud-crab', count: 4 }, { statBlockId: 'reed-ferryman', count: '1d4' }, { npcId: 'old-harl', piece: 'piece-x' }, { statBlockId: 'gone' }], read);
    expect(details.map((d) => [d.name, d.count])).toEqual([
      ['Mud crab', '4'],
      ['Ferryman', '1d4'],
      ['Old Harl', null],
    ]);
    expect(details[2]!.kind).toBe('the toll keeper');
    expect(others.map((o) => `${o.kind}:${o.id}`)).toEqual(['statBlock:mud-crab', 'statBlock:reed-ferryman', 'npc:old-harl']);
  });
});
