// Who the party can meet at a place (EN5: docs/specs/encounter-loop.md, "EN5. The place", the piece-kind rule; page 65,
// 65-2). An invented pack: a ferryman (a creature), Old Harl (a person whose place it is) and a mud crab. In plain words:
//   * a person or a creature piece counts, with its count; a treasure, a hazard, a description, a picture and a piece
//     typed with no stat block don't;
//   * the pack's creatures and people at the place count once, even when a piece names them too;
//   * a name no attached pack has counts for nothing;
//   * the card made from the picked pieces has each one's Detail row with its count, and the other side's names.
import { describe, expect, it, vi } from 'vitest';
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
