// The list of the places a group has visited, as the app reads the database's answer (#1924).
//   Purpose: each place keeps its place in the answer's own count and the places above it; a map number that an answer
//   from before #2045 still holds (a copy kept on the device, say) is dropped; an answer from before #1924, which has
//   neither count nor places above, reads as the places in their order.
import { expect, it } from 'vitest';
import { readVisitedPlaces } from './exploration.ts';

it('reads the count of the answer, drops an older answer’s map number, and takes the order where there is no count', () => {
  const sent = { group_number: 1, at: 4, place_id: 'gate', place_name: 'The Reed Gate', place_number: '12b', kind: 'location', above: [{ at: 5, name: 'The Grey Fen', kind: 'region' }] };
  expect(readVisitedPlaces([sent])).toEqual([{ group: 1, at: 4, placeId: 'gate', name: 'The Reed Gate', kind: 'location', above: [{ at: 5, name: 'The Grey Fen', kind: 'region' }] }]);
  const older = ['gate', 'hut'].map((id) => ({ group_number: 1, place_id: id, place_name: id }));
  expect(readVisitedPlaces(older)).toEqual(['gate', 'hut'].map((id, index) => ({ group: 1, at: index + 1, placeId: id, name: id, kind: null, above: [] })));
});
