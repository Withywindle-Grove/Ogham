// The eyes of a town as the GM's screen reads them, and the players' rows as the app groups them (#2243; townNames.ts). What
// the database sends is held by src/testing/scenarios/townNames.scenario.ts. Every name is invented.
import { describe, expect, it } from 'vitest';
import { readTownNames, townEyeOpen } from './townNames.ts';

const entry = (shown: boolean) => ({ name: 'The Reed Smithy', kind: 'shop', shown, open: true });

describe('the eye of a row', () => {
  // Purpose: the GM's screen shows an eye as the database reads it: a place shut until it is opened, a common shop open.
  it('is shut for a place nobody touched, and open for a common shop or service of the setting', () => {
    expect(townEyeOpen({ town: {} }, { key: 'place:smithy' })).toBe(false);
    expect(townEyeOpen({}, { key: 'service:eel-trader' })).toBe(true);
    expect(townEyeOpen({ town: {} }, { key: 'lodging:the eel' })).toBe(false);
  });

  // Purpose: in a town from before the eyes, nothing that was hidden reads as open.
  it('is shut for a common shop that nobody touched in a town from before the eyes', () => {
    expect(townEyeOpen({ town: {}, commonShut: true }, { key: 'service:eel-trader' })).toBe(false);
    expect(townEyeOpen({ town: { 'service:eel-trader': entry(true) }, commonShut: true }, { key: 'service:eel-trader' })).toBe(true);
  });

  // Purpose: what the GM set wins over the start, and a place the pack renamed keeps its eye.
  it('is as the GM set it, under any key the place has had', () => {
    expect(townEyeOpen({ town: { 'service:eel-trader': entry(false) } }, { key: 'service:eel-trader' })).toBe(false);
    expect(townEyeOpen({ town: { 'place:forge': entry(true) } }, { key: 'place:smithy', oldKeys: ['place:forge'] })).toBe(true);
  });
});

describe('the rows of the names', () => {
  // Purpose: each group's names apart, a number only where there is one, and a group with no row not there at all.
  it('are read by group', () => {
    const row = { group_number: 2, entry_key: 'place:smithy', name: 'The Reed Smithy', map_number: '3', in_key: true, listed: true, shop: true, service: false, common: false };
    const names = readTownNames([row, { ...row, group_number: 1, map_number: null, in_key: false }]);
    expect(names.get(2)).toEqual([{ key: 'place:smithy', name: 'The Reed Smithy', mapNumber: '3', inKey: true, listed: true, shop: true, service: false, common: false }]);
    expect(names.get(1)![0]).toMatchObject({ mapNumber: null, inKey: false });
    expect(names.has(3)).toBe(false);
  });

  // Purpose (#2256): an inn says so only where the row has the key; a row without it has none in the app either.
  it('say which one has lodgings, by a key that no other row has', () => {
    const row = { group_number: 1, entry_key: 'place:inn', name: 'The Eel', listed: true };
    const [inn, other] = readTownNames([{ ...row, lodging: true }, row]).get(1)!;
    expect(inn).toMatchObject({ lodging: true });
    expect('lodging' in other!).toBe(false);
  });
});
