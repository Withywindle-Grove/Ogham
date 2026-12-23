// The list of the places a group has visited, as the app reads the database's answer (#1924).
//   Purpose: each place keeps its number in the answer and the places above it; an answer from before #1924 (a copy kept
//   on the device, say), which has neither, reads as the places in their order, never with a number that is no number.
import { expect, it } from 'vitest';
import { readVisitedPlaces } from './exploration.ts';

it('reads the numbers of the answer, and the order in their place when an older answer has none', () => {
  const sent = { group_number: 1, at: 4, place_id: 'gate', place_name: 'The Reed Gate', place_number: '12b', kind: 'location', above: [{ at: 5, name: 'The Grey Fen', kind: 'region' }] };
  expect(readVisitedPlaces([sent])).toEqual([{ group: 1, at: 4, placeId: 'gate', name: 'The Reed Gate', number: '12b', kind: 'location', above: [{ at: 5, name: 'The Grey Fen', kind: 'region' }] }]);
  const older = ['gate', 'hut'].map((id) => ({ group_number: 1, place_id: id, place_name: id }));
  expect(readVisitedPlaces(older)).toEqual(['gate', 'hut'].map((id, index) => ({ group: 1, at: index + 1, placeId: id, name: id, number: null, kind: null, above: [] })));
});
