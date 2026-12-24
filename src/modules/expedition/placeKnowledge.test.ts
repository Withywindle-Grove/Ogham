// The players' place card's data and words (plan dec-9-the-players-scene, P4; p4s-1, p4s-2, p4s-4, rp-7, p2p-24).
// Pure parts only; the database's own rule is tested in supabase/tests/p4-players-place-card.test.ts. Invented words.
import { describe, expect, it } from 'vitest';
import type { TimeUnits } from './clock.ts';
import { bookFormat, readPlaceCards, readSharedKnowledge, sharedStep, shareOf, type KnowledgeShare } from './placeKnowledge.ts';

const units = { turn: 600, round: 10, hour: 3600, day: 86400 } as unknown as TimeUnits;
const turns = { startedAt: 3600, step: { value: 1, unit: 'turn' }, units };

describe('what the GM shared, and when', () => {
  // Purpose: a share made during the expedition names the turn it was made in, counted as the strip counts it; one made
  // before the expedition began, or with no step known, names none.
  it('names the turn within the expedition, and none outside it', () => {
    expect(sharedStep(3600 + 600 * 8, turns)).toMatch(/^turn \d+$/);
    expect(sharedStep(100, turns)).toBeNull();
    expect(sharedStep(5000, null)).toBeNull();
  });

  // Purpose: a share counts only while shared, for its own place and section, and for the whole campaign, whichever group
  // it was made with (Francis, 2026-12-23): a share taken back, or another section's, is not this one's; and where two
  // groups each have a row, one still shared keeps the section open, though the other was taken back later.
  it('finds a share only while it is shared, for its own place and section, of any group', () => {
    const shares: KnowledgeShare[] = [
      { group: 1, packId: 'p', entryId: 'the-jetty', sectionAt: 0, shared: true, sharedClock: 10 },
      { group: 1, packId: 'p', entryId: 'the-jetty', sectionAt: 1, shared: false, sharedClock: 10 },
      { group: 1, packId: 'p', entryId: 'the-jetty', sectionAt: 2, shared: false, sharedClock: 30 },
      { group: 2, packId: 'p', entryId: 'the-jetty', sectionAt: 2, shared: true, sharedClock: 20 },
    ];
    const at = (sectionAt: number, entryId = 'the-jetty') => ({ packId: 'p', entryId, sectionAt });
    expect(shareOf(shares, at(0))?.sharedClock).toBe(10);
    expect(shareOf(shares, at(1))).toBeNull();
    expect(shareOf(shares, at(2))?.group).toBe(2);
    expect(shareOf(shares, at(3))).toBeNull();
    expect(shareOf(shares, at(0, 'the-wreck'))).toBeNull();
  });

  // Purpose: a share made before an Update renamed the place counts under the id it had; with one under each id, the
  // newest decides, so a section taken back reads as not shared, as players read it (#465, hard rule 5).
  it('finds a share under an id the place had before, the newest deciding', () => {
    const row = (entryId: string, shared: boolean): KnowledgeShare => ({ group: 1, packId: 'p', entryId, sectionAt: 0, shared, sharedClock: 10 });
    const at = { packId: 'p', entryId: 'the-pier', oldIds: ['the-jetty'], sectionAt: 0 };
    expect(shareOf([row('the-jetty', true)], at)?.entryId).toBe('the-jetty');
    expect(shareOf([row('the-jetty', true)], { ...at, oldIds: [] })).toBeNull();
    expect(shareOf([row('the-pier', false), row('the-jetty', true)], at)).toBeNull();
    expect(shareOf([row('the-jetty', true), row('the-pier', false)], at)?.entryId).toBe('the-jetty');
  });
});

describe("a player's card, read", () => {
  // Purpose: the read's rows become one card a group: the place's name, with no map number even where an older answer
  // still sends one (#2045), the trail top first, the Area's
  // heading only where the read sends it, the other known places in the read's order; a group with no 'here' row has
  // no card, so a stray row can't make one.
  it('builds one card a group from the rows', () => {
    const cards = readPlaceCards([
      { group_number: 1, kind: 'known', at: 2, place_id: 'q3', key: '3', name: 'The Breakwater' },
      { group_number: 1, kind: 'here', at: 0, place_id: 'q1', key: '1', name: 'The Jetty' },
      { group_number: 1, kind: 'trail', at: 2, name: 'The Drowned Harbour' },
      { group_number: 1, kind: 'trail', at: 1, name: 'Saltwick Island' },
      { group_number: 1, kind: 'area', at: 0, name: 'The Drowned Harbour' },
      { group_number: 1, kind: 'known', at: 1, place_id: 'q2', key: '2', name: 'The Wreck' },
      { group_number: 2, kind: 'trail', at: 1, name: 'Saltwick Island' },
    ]);
    expect([...cards.keys()]).toEqual([1]);
    const card = cards.get(1)!;
    expect(card.here).toEqual({ placeId: 'q1', name: 'The Jetty' });
    expect(card.trail).toEqual(['Saltwick Island', 'The Drowned Harbour']);
    expect(card.area).toBe('The Drowned Harbour');
    expect(card.known.map((k) => k.name)).toEqual(['The Wreck', 'The Breakwater']);
  });

  // Purpose (ppf-4): each known Location keeps the first piece the read sends for it, its second line; a row with none
  // keeps an empty line, never a stand-in.
  it("keeps each known Location's first shown piece", () => {
    const card = readPlaceCards([
      { group_number: 1, kind: 'here', at: 0, place_id: 'q1', key: '1', name: 'The Jetty' },
      { group_number: 1, kind: 'known', at: 1, place_id: 'q2', key: '2', name: 'The Wreck', line: 'A cog on her side on the bar.' },
      { group_number: 1, kind: 'known', at: 2, place_id: 'q3', key: '3', name: 'The Breakwater', line: null },
    ]).get(1)!;
    expect(card.known.map((k) => k.line)).toEqual(['A cog on her side on the bar.', '']);
  });

  // Purpose: with no Area shown the card has no heading (no stand-in).
  it('keeps no heading for an Area never shown', () => {
    const card = readPlaceCards([{ group_number: 1, kind: 'here', at: 0, place_id: 'q1', key: '', name: 'Along the piles' }]).get(1)!;
    expect(card.area).toBeNull();
    expect(card.trail).toEqual([]);
    expect(card.here.name).toBe('Along the piles');
  });

  // Purpose: a shared section is read by the place facts' own reader: plain words as paragraphs' words, blocks as
  // blocks; its heading and clock kept.
  it('reads a shared section as the place facts read one', () => {
    const [plain, blocks] = readSharedKnowledge([
      { group_number: 1, share_id: 's1', place_name: 'The Jetty', heading: 'What everyone knows', body: 'The harbour silted in a winter.', shared_clock: 9 },
      { group_number: 1, share_id: 's2', place_name: 'The Jetty', heading: 'The cargo', body: { blocks: [{ list: ['Marsh salt'] }] }, shared_clock: 12 },
    ]);
    expect(plain).toMatchObject({ id: 's1', placeName: 'The Jetty', sharedClock: 9, section: { heading: 'What everyone knows', text: 'The harbour silted in a winter.', blocks: null } });
    expect(blocks!.section.blocks).toEqual([{ kind: 'list', items: ['Marsh salt'] }]);
  });
});

describe("a known place's pieces in the book's format (p4s-4, p2p-24)", () => {
  // Purpose: the description comes first, then the others in the order first shown, each piece once however many visits
  // showed it.
  it('puts the description first and keeps each piece once', () => {
    const pieces = [
      { id: 'b', kind: 'clue', text: 'Fresh rope.', lead: 'Mooring ring' },
      { id: 'a', kind: 'description', text: 'Black piles.', lead: '' },
      { id: 'b', kind: 'clue', text: 'Fresh rope.', lead: 'Mooring ring' },
      { id: 'c', kind: 'hazard', text: 'Iron rungs.', lead: 'Ladder' },
    ];
    expect(bookFormat(pieces).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});
