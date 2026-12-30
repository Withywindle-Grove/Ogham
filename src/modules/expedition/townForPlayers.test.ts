// What a player's page keeps of a town under a newer small answer (#2247; townForPlayers.ts, sceneForPlayers.ts). The answers
// themselves are held to the database by townRead.scenario.ts. Every name is invented.
import { describe, expect, it } from 'vitest';
import { readSceneForPlayers } from './sceneForPlayers.ts';
import { playersTownOf, townUnder } from './townForPlayers.ts';

const words = (p: string) => ({ blocks: [{ p }] });
const row = (place: string, show: string, p: string) => ({ group_number: 1, place_id: place, place_name: `The ${place}`, show_id: show, words: words(p) });
const visited = (place: string, at: number) => ({ group_number: 1, at, place_id: place, place_name: `The ${place}`, place_number: null, kind: null, above: [] });
const town = (mark: string, more = {}) => ({ mark, here: [{ actor_id: 'wren', place_id: 'mill', rules: [{ place_name: 'The mill', name: 'Mill hush', body: 'Speak low.', button: '' }] }], rows: [row('mill', 's1', 'Flour hangs in the air.')], ...more });
const KNOWN = {
  mark: 'one',
  where: [{ actor_id: 'ash', town_id: 'reedham', town_name: 'Reedham', entry_key: 'place:kiln', place_name: 'The kiln', map_number: '4' }],
  names: [{ town_id: 'reedham', entry_key: 'place:kiln', name: 'The kiln', map_number: '4', in_key: false, listed: true, shop: false, service: false, common: false }],
  rows: [row('kiln', 's2', 'The kiln is cold.')],
};
const WHOLE = { role: 'player', tick: 10, campaign: {}, parts: { town: town('one'), town_known: KNOWN, visited_place_names: [visited('ferry', 1), visited('kiln', 2), visited('mill', 3)], campaign_ways_on: [] } };
/** The page after a small answer, over the whole one: the second read (`moved`) not there yet, or never. */
const under = (parts: object, placeChanged = false, moved: object | null = null) => {
  const sent = (answer: object) => ({ answer: { role: 'player', tick: 11, campaign: {}, ...answer }, at: 1 });
  return readSceneForPlayers.first.over(WHOLE, sent({ parts }), moved && { sent: sent({ parts: moved }) }, placeChanged, 'campaign');
};
const read = (value: ReturnType<typeof under>['value']) => value.bookRows.flatMap((p) => p.rows.map((r) => r.showId));

describe('a town on the page, under a newer small answer', () => {
  // Purpose: the open words of the place where a character is and of the ones it left are all among the Scene's rows.
  it('has the words of both parts', () => {
    const { value, lacks } = under({ town: town('one') });
    expect(read(value)).toEqual(['s1', 's2']);
    expect(value.town.here.get('wren')).toMatchObject({ placeId: 'mill', rules: [{ name: 'Mill hush' }] });
    expect(value.town.where!.get('ash')?.at?.name).toBe('The kiln');
    expect(value.town.names!.get('reedham')?.map((n) => n.name)).toEqual(['The kiln']);
    expect(lacks, 'nothing more is asked').toBe(false);
  });

  // Purpose: what the GM shut is off the page at the first small answer, before the second read and also when that one fails:
  // no word, no name and no place of it stays, not in what the page keeps either; the place where the character is stays.
  it('drops what it kept when the mark is another one, and keeps the place at hand', () => {
    const { value, kept, lacks } = under({ town: town('two') });
    expect(read(value)).toEqual(['s1']);
    expect([value.town.where, value.town.names], 'not read yet').toEqual([null, null]);
    expect(value.town.here.get('wren')?.placeId).toBe('mill');
    expect(value.visited.map((v) => v.placeId), 'the visited places that the town told of go too').toEqual(['ferry']);
    expect(JSON.stringify(kept)).not.toContain('kiln');
    expect(lacks, 'the second read is asked for').toBe(true);
  });

  // Purpose: after a move nobody stands where they left: who is where waits, and the words and the names stay.
  it('waits with who is where after a change of the place, and shows the rest', () => {
    const { value } = under({ town: town('one') }, true);
    expect(value.town.where).toBeNull();
    expect(value.town.names!.size).toBe(1);
    expect(read(value)).toEqual(['s1', 's2']);
  });

  // Purpose: the second read's own lists take the place of those that were dropped.
  it('takes the lists of the second read when they come', () => {
    const { value, lacks } = under({ town: town('two') }, true, { campaign_ways_on: [], visited_place_names: [visited('ferry', 1)], town_known: { ...KNOWN, mark: 'two', where: [], rows: [] } });
    expect(read(value)).toEqual(['s1']);
    expect(value.town.where).toEqual(new Map());
    expect(value.town.names!.size).toBe(1);
    expect(lacks).toBe(false);
  });

  // Purpose: an answer kept on a device from before the town's parts, or one with no town, reads as no town and asks nothing.
  it('reads an answer without a town as none', () => {
    expect(playersTownOf(undefined, undefined)).toEqual({ where: new Map(), names: new Map(), here: new Map(), orders: [], sales: [], services: [], arrivals: [] });
    expect(townUnder({}, {}, true)).toBeNull();
  });
});
