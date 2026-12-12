// The GM's side of the caller's ask, pure (sl-1; SC1; #911; 81-3 C). Invented places and people. The tests, purpose first:
//   - The ask's way, named by the players' route row id, is found as the GM's row and way button; a way not on from
//     here, a way not open yet, or an unknown route finds none.
//   - The card names the place as the GM's list does, and the players' read of it when the GM's read lacks it.
//   - The card's words are 81-3 C's: the caller's first name, the place, the way in the line, its time.
import { describe, expect, it } from 'vitest';
import type { Route } from '../library/routes.ts';
import { askedPlaceOf, askedWayOf, CALLER_ASK_WORDS, firstNameOf } from './callerAsk.ts';
import type { FarEnd, WayFromHere } from './moveOnWays.ts';

const route = (id: string, from: string, to: string, ways: Route['ways']): Route => ({ id, from, to, hidden: false, oneWay: false, ways });
const ROW: Route['ways'] = [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }];
const CLIMB: Route['ways'] = [
  { by: 'climb', name: 'Climbing', value: 2, unit: 'turn' },
  { by: 'walk', name: 'Walking', value: 3, unit: 'turn' },
];
const ways: WayFromHere[] = [
  { route: route('jetty-islet', 'jetty', 'islet', ROW), farEnd: 'islet', barrier: null },
  { route: route('jetty-loft', 'jetty', 'loft', CLIMB), farEnd: 'loft', barrier: null },
  { route: route('jetty-gate', 'jetty', 'gate', ROW), farEnd: 'gate', barrier: null, closed: true },
];
const routeRows = new Map([
  ['row-islet', 'jetty-islet'],
  ['row-loft', 'jetty-loft'],
  ['row-gate', 'jetty-gate'],
]);
const read = { ways, routeRows };

describe('the way an ask names', () => {
  it('turns the players’ key into the GM’s row and way button', () => {
    expect(askedWayOf(read, { way: 'row-loft|walk', by: 'walk' })).toEqual({ destinationId: 'loft', key: 'jetty-loft|walk' });
    expect(askedWayOf(read, { way: 'row-islet|row', by: 'row' })).toEqual({ destinationId: 'islet', key: 'jetty-islet|row' });
  });

  it('finds none for a route it doesn’t know, a way the route lacks, or a way not open yet', () => {
    expect(askedWayOf(read, { way: 'row-elsewhere|row', by: 'row' })).toBeNull();
    expect(askedWayOf(read, { way: 'row-loft|swim', by: 'swim' })).toBeNull();
    expect(askedWayOf(read, { way: 'row-gate|row', by: 'row' })).toBeNull();
  });
});

describe('the card’s words', () => {
  const farEnds = new Map<string, FarEnd>([['loft', { entryId: 'loft', name: "The Miller's Loft", number: '4', placeId: null, shown: false, area: null }]]);

  it('names the place as the GM’s list does, else as the players read it', () => {
    expect(askedPlaceOf({ farEnds }, { destinationId: 'loft', key: 'jetty-loft|climb' }, { place: '4. Unexplored' })).toBe("4. The Miller's Loft");
    expect(askedPlaceOf({ farEnds }, null, { place: '4. Unexplored' })).toBe('4. Unexplored');
    expect(askedPlaceOf(null, null, { place: '4. Unexplored' })).toBe('4. Unexplored');
  });

  it('reads as 81-3 C: the caller’s first name, the place, the way and its time', () => {
    expect(CALLER_ASK_WORDS.title('Wenna Rook')).toBe('Wenna, the caller: move on');
    expect(CALLER_ASK_WORDS.line("4. The Miller's Loft", 'Climbing', '2 turns')).toBe("To 4. The Miller's Loft, climbing, 2 turns.");
    expect(CALLER_ASK_WORDS.line('2. The Islet', '', '1 turn')).toBe('To 2. The Islet, 1 turn.');
    expect(CALLER_ASK_WORDS.toast('Wenna Rook')).toBe('Wenna asks to move on');
    expect(firstNameOf('Bartholomew-Ignatius Quillfeather-Ravensworth')).toBe('Bartholomew-Ignatius');
    expect(firstNameOf('Wren')).toBe('Wren');
  });
});
