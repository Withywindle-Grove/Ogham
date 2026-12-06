// The players' place card's data and words (plan dec-9-the-players-scene, P4; p4s-1, p4s-2, p4s-4, rp-7, p2p-24).
// Pure parts only; the database's own rule is tested in supabase/tests/p4-players-place-card.test.ts. Invented words.
import { describe, expect, it } from 'vitest';
import type { TimeUnits } from './clock.ts';
import { readPlaceFacts } from './placeFacts.ts';
import { bookFormat, knowledgeParts, knowledgeSections, notSharedLine, numbered, readPlaceCards, readSharedKnowledge, rulesByPlace, sharedCount, sharedLine, sharedStep, sharedWithLine, shareOf, type KnowledgeShare } from './placeKnowledge.ts';

const units = { turn: 600, round: 10, hour: 3600, day: 86400 } as unknown as TimeUnits;
const turns = { startedAt: 3600, step: { value: 1, unit: 'turn' }, units };

describe('the "Shared, turn N." words', () => {
  // Purpose: a section shared during the expedition says the turn it was shared in, counted as the strip counts it; one
  // shared before the expedition began, or with no step known, says "Shared." alone.
  it('names the turn within the expedition, and nothing more outside it', () => {
    const step = sharedStep(3600 + 600 * 8, turns);
    expect(step).toMatch(/^turn \d+$/);
    expect(sharedLine(3600 + 600 * 8, turns)).toBe(`Shared, ${step}.`);
    expect(sharedLine(100, turns)).toBe('Shared.');
    expect(sharedLine(5000, null)).toBe('Shared.');
  });

  // Purpose (sf-13, sf-21; KN1): the GM's line says "the party" (or the group's name when the party is split) and how
  // far a share reaches, the whole Area, before a share and after it; with no Area to name it says no reach; and the
  // sheet's foot counts the shared sections, "1 of 3 sections shared.", one section in the singular.
  it("gives the GM's lines and the foot's count", () => {
    const step = sharedStep(3600 + 600 * 8, turns);
    expect(sharedWithLine(3600 + 600 * 8, turns, null, 'The Drowned Harbour')).toBe(`Shared with the party: all of The Drowned Harbour, ${step}.`);
    expect(sharedWithLine(100, null, null, 'The Drowned Harbour')).toBe('Shared with the party: all of The Drowned Harbour.');
    expect(sharedWithLine(100, null, 'Group 2', 'The Drowned Harbour')).toBe('Shared with Group 2: all of The Drowned Harbour.');
    expect(sharedWithLine(100, null)).toBe('Shared with the party.');
    expect(sharedWithLine(3600 + 600 * 8, turns)).toBe(`Shared with the party, ${step}.`);
    expect(notSharedLine('The Drowned Harbour')).toBe('Not shared. A share reaches the party at every place in The Drowned Harbour.');
    expect(notSharedLine('The Drowned Harbour', 'Group 2')).toBe('Not shared. A share reaches Group 2 at every place in The Drowned Harbour.');
    expect(notSharedLine(null)).toBeNull();
    expect(sharedCount(1, 3)).toBe('1 of 3 sections shared.');
    expect(sharedCount(0, 1)).toBe('0 of 1 section shared.');
  });

  // Purpose: a share counts only while shared, for its own group, place and section: a share taken back, another
  // group's, or another section's is not this one's.
  it('finds a share only while it is shared, for its own group, place and section', () => {
    const shares: KnowledgeShare[] = [
      { group: 1, packId: 'p', entryId: 'the-jetty', sectionAt: 0, shared: true, sharedClock: 10 },
      { group: 1, packId: 'p', entryId: 'the-jetty', sectionAt: 1, shared: false, sharedClock: 10 },
      { group: 2, packId: 'p', entryId: 'the-jetty', sectionAt: 2, shared: true, sharedClock: 10 },
    ];
    const at = (group: number, sectionAt: number) => ({ group, packId: 'p', entryId: 'the-jetty', sectionAt });
    expect(shareOf(shares, at(1, 0))?.sharedClock).toBe(10);
    expect(shareOf(shares, at(1, 1))).toBeNull();
    expect(shareOf(shares, at(1, 2))).toBeNull();
    expect(shareOf(shares, at(2, 2))).not.toBeNull();
  });

  // Purpose: a share made before an Update renamed the place counts under the id it had; with one under each id, the
  // newest decides, so a section taken back reads as not shared, as players read it (#465, hard rule 5).
  it('finds a share under an id the place had before, the newest deciding', () => {
    const row = (entryId: string, shared: boolean): KnowledgeShare => ({ group: 1, packId: 'p', entryId, sectionAt: 0, shared, sharedClock: 10 });
    const at = { group: 1, packId: 'p', entryId: 'the-pier', oldIds: ['the-jetty'], sectionAt: 0 };
    expect(shareOf([row('the-jetty', true)], at)?.entryId).toBe('the-jetty');
    expect(shareOf([row('the-jetty', true)], { ...at, oldIds: [] })).toBeNull();
    expect(shareOf([row('the-pier', false), row('the-jetty', true)], at)).toBeNull();
    expect(shareOf([row('the-jetty', true), row('the-pier', false)], at)?.entryId).toBe('the-jetty');
  });
});

describe("a Location's Knowledge with its Area's (sf-13, sf-21; KN1)", () => {
  const AREA = { entryId: 'drowned-harbour', name: 'The Drowned Harbour', data: { type: 'area', parentId: 'saltwick', facts: [{ lead: 'Tides', text: 'Two a day.' }], gm: { sections: [{ heading: 'How the harbour silted', text: 'In a single winter.' }, { heading: 'The wreck’s cargo', text: 'Salt and a chest.' }] } } };
  const WRECK = { entryId: 'the-wreck', name: '2. The Wreck', data: { type: 'location', parentId: 'drowned-harbour', gm: { sections: [{ heading: 'Who strips her', text: 'Three ferrymen.' }] } } };
  const REGION = { entryId: 'saltwick', name: 'Saltwick Island', data: { type: 'region', gm: { sections: [{ heading: 'The island', text: 'Not here.' }] } } };
  const own = readPlaceFacts(WRECK.data);

  // Purpose: at a Location the Area's sections come after the place's own, each named by the entry a share names, the
  // Area's counted from 0 in the Area's own list; the Region's are never added; a share reaches the whole Area.
  it("puts the Area's sections under the place's own, and names the Area as the share's reach", () => {
    const parts = knowledgeParts(own, [WRECK, AREA, REGION]);
    expect(parts.area?.name).toBe('The Drowned Harbour');
    expect(parts.reach).toBe('The Drowned Harbour');
    expect(knowledgeSections(parts).map((s) => [s.from, s.section.heading, s.section.at])).toEqual([
      ['own', 'Who strips her', 0],
      ['area', 'How the harbour silted', 0],
      ['area', 'The wreck’s cargo', 1],
    ]);
  });

  // Purpose: a Location with nothing of its own still has its Area's part (the sheet says "Nothing written for this
  // place alone."); one whose Area has nothing keeps an Area part with no knowledge (the sheet's "neither" line).
  it("keeps the Area's part when the place has nothing, and when the Area has nothing", () => {
    const bare = knowledgeParts(readPlaceFacts({}), [{ ...WRECK, data: { type: 'location', parentId: 'drowned-harbour' } }, AREA]);
    expect(knowledgeSections(bare).map((s) => s.from)).toEqual(['area', 'area']);
    const quiet = knowledgeParts(own, [WRECK, { ...AREA, data: { type: 'area' } }]);
    expect(quiet.area?.facts.sections).toEqual([]);
    expect(knowledgeSections(quiet).map((s) => s.from)).toEqual(['own']);
  });

  // Purpose: an Area's own sheet, a place whose parent is not an Area, and a chain not read yet carry no Area part;
  // an Area's own share reaches the Area itself, and a chain not read yet names no reach.
  it('adds no Area part to an Area, to a place in no Area, or before the chain is read', () => {
    const area = knowledgeParts(readPlaceFacts(AREA.data), [AREA, REGION]);
    expect(area.area).toBeNull();
    expect(area.reach).toBe('The Drowned Harbour');
    expect(knowledgeParts(own, [{ ...WRECK, data: { ...WRECK.data, parentId: 'saltwick' } }, REGION]).area).toBeNull();
    const unread = knowledgeParts(own, []);
    expect(unread.area).toBeNull();
    expect(unread.reach).toBeNull();
    expect(knowledgeSections(unread).map((s) => s.from)).toEqual(['own']);
  });
});

describe("every place inside an Area has the Area's Knowledge (fxl-3; FX4)", () => {
  const MILL = { entryId: 'sunken-mill', name: 'The Sunken Mill', data: { type: 'area', parentId: 'fenland', gm: { sections: [{ heading: 'Who drowned the mill', text: 'The miller’s debt.' }] } } };
  const FENLAND = { entryId: 'fenland', name: 'The Fenland', data: { type: 'region', gm: { sections: [{ heading: 'The fen', text: 'Not here.' }] } } };
  const place = (entryId: string, name: string, type: string, parentId: string) => ({ entryId, name, data: { type, parentId, gm: { sections: [{ heading: `About ${name}`, text: 'Dust.' }] } } });
  const LOWER = place('lower-floor', 'The Lower Floor', 'floor', 'sunken-mill');
  const LOFT = place('grain-loft', '7. The Grain Loft', 'room', 'lower-floor');
  const partsOf = (chain: { entryId: string; name: string; data: Record<string, unknown> }[]) => knowledgeParts(readPlaceFacts(chain[0]!.data), chain);

  // Purpose: a room standing directly in its Area gets the Area's part under its own, as a Location does.
  it('gives a room directly in an Area its Area', () => {
    const room = partsOf([place('sluice', '1. The Sluice', 'room', 'sunken-mill'), MILL, FENLAND]);
    expect(room.area?.name).toBe('The Sunken Mill');
    expect(knowledgeSections(room).map((s) => [s.from, s.section.heading])).toEqual([
      ['own', 'About 1. The Sluice'],
      ['area', 'Who drowned the mill'],
    ]);
  });

  // Purpose: a room on a floor in an Area gets the Area's part two levels down, and the reach its own section names
  // stays as built: its parent, the floor (SB-8, ruled A; G-294).
  it('gives a room on a floor its Area two levels down, its own reach staying the floor', () => {
    const loft = partsOf([LOFT, LOWER, MILL, FENLAND]);
    expect(loft.area?.entryId).toBe('sunken-mill');
    expect(loft.area?.name).toBe('The Sunken Mill');
    expect(loft.reach).toBe('The Lower Floor');
    expect(knowledgeSections(loft).map((s) => s.from)).toEqual(['own', 'area']);
  });

  // Purpose: the type does not matter: a floor, a building and a Location get the Area's part, and so does a place
  // with a type the app does not know, three levels down.
  it('gives a floor, a building, a Location and a place of any type their Area', () => {
    expect(partsOf([LOWER, MILL, FENLAND]).area?.name).toBe('The Sunken Mill');
    expect(partsOf([place('mill-house', 'The Mill House', 'building', 'sunken-mill'), MILL]).area?.name).toBe('The Sunken Mill');
    expect(partsOf([place('wheel', '2. The Wheel', 'location', 'sunken-mill'), MILL]).area?.name).toBe('The Sunken Mill');
    const cupboard = place('cupboard', 'A Cupboard', 'nook', 'grain-loft');
    expect(partsOf([cupboard, LOFT, LOWER, MILL, FENLAND]).area?.name).toBe('The Sunken Mill');
  });

  // Purpose: an Area's own sheet and a Region's have no second part, even with an Area above them; a place with no
  // Area above it has none, and a Region is never the part added.
  it("adds no part to an Area, to a Region, or to a place with no Area above it", () => {
    expect(partsOf([MILL, FENLAND]).area).toBeNull();
    expect(partsOf([{ ...MILL, entryId: 'inner-yard', name: 'The Inner Yard', data: { ...MILL.data, parentId: 'sunken-mill' } }, MILL]).area).toBeNull();
    expect(partsOf([FENLAND]).area).toBeNull();
    expect(partsOf([{ ...FENLAND, entryId: 'reed-isle', data: { ...FENLAND.data, parentId: 'sunken-mill' } }, MILL]).area).toBeNull();
    const hut = place('hut', 'The Hut', 'room', 'reed-floor');
    expect(partsOf([hut, place('reed-floor', 'The Reed Floor', 'floor', 'fenland'), FENLAND]).area).toBeNull();
  });

  // Purpose: with two Areas above, the nearest is the one used.
  it('uses the nearest of two Areas', () => {
    const inner = { ...MILL, entryId: 'wheel-yard', name: 'The Wheel Yard', data: { ...MILL.data, parentId: 'sunken-mill' } };
    expect(partsOf([place('race', '3. The Race', 'room', 'wheel-yard'), inner, MILL, FENLAND]).area?.name).toBe('The Wheel Yard');
  });
});

describe("a player's card, read", () => {
  // Purpose: the read's rows become one card a group: the place's number and name, the trail top first, the Area's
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
    expect(numbered(card.here)).toBe('1. The Jetty');
    expect(card.trail).toEqual(['Saltwick Island', 'The Drowned Harbour']);
    expect(card.area).toBe('The Drowned Harbour');
    expect(card.known.map(numbered)).toEqual(['2. The Wreck', '3. The Breakwater']);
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

  // Purpose: with no Area shown the card has no heading (no stand-in), and a place with no number reads its name alone.
  it('keeps no heading for an Area never shown, and a name with no number as it is', () => {
    const card = readPlaceCards([{ group_number: 1, kind: 'here', at: 0, place_id: 'q1', key: '', name: 'Along the piles' }]).get(1)!;
    expect(card.area).toBeNull();
    expect(card.trail).toEqual([]);
    expect(numbered(card.here)).toBe('Along the piles');
  });

  // Purpose: a shared section is read by the Knowledge sheet's own reader: plain words as paragraphs' words, blocks as
  // blocks; its heading and clock kept.
  it('reads a shared section as the Knowledge sheet reads one', () => {
    const [plain, blocks] = readSharedKnowledge([
      { group_number: 1, share_id: 's1', place_name: 'The Jetty', heading: 'What everyone knows', body: 'The harbour silted in a winter.', shared_clock: 9 },
      { group_number: 1, share_id: 's2', place_name: 'The Jetty', heading: 'The cargo', body: { blocks: [{ list: ['Marsh salt'] }] }, shared_clock: 12 },
    ]);
    expect(plain).toMatchObject({ id: 's1', placeName: 'The Jetty', sharedClock: 9, section: { heading: 'What everyone knows', text: 'The harbour silted in a winter.', blocks: null } });
    expect(blocks!.section.blocks).toEqual([{ kind: 'list', items: ['Marsh salt'] }]);
  });
});

describe('the Rules list (rp-7)', () => {
  const rule = (placeName: string, name: string) => ({ placeName, name });
  // Purpose: the rules stand under each place's name, the place the party is at first whatever the read's order.
  // (The Rules row's line, "3 here, 1 of Saltwick Island", went with the row: "Rules" is a button since sf-10.)
  it('puts the place the party is at first', () => {
    const two = [rule('Saltwick Island', 'Weather on the island'), rule('The Jetty', 'A'), rule('The Jetty', 'B'), rule('The Jetty', 'C')];
    expect(rulesByPlace(two, 'The Jetty').map(([place, list]) => [place, list.length])).toEqual([
      ['The Jetty', 3],
      ['Saltwick Island', 1],
    ]);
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
