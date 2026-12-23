// Which ways a pack hides, as the GM's readers judge a whole route (#2025; hard rule 5). The scenarios of
// hiddenWays.scenario.ts hold the same rule to the database (`private.way_hidden`). Every example is invented.
import { describe, expect, it } from 'vitest';
import { packHidesWay, plainlyOpen, ROUTE_FIELDS } from './packWays.ts';

const way = (extra: Record<string, unknown> = {}) => ({ from: 'gt-hall', to: 'gt-store', type: 'door', ...extra });

describe('whether the pack hides a way', () => {
  it('hides a way by its type, by its mark, and by each field of the map that is kept for the GM', () => {
    // Purpose: a field kept for the GM is one players read otherwise or not at all, so the way is no open one, also when
    // the kept `hidden` says no.
    expect(packHidesWay(way({ type: 'secret' }))).toBe(true);
    expect(packHidesWay(way({ hidden: true }))).toBe(true);
    for (const field of ROUTE_FIELDS) expect(packHidesWay({ ...way({ [field]: false }), gmOnly: [field] }), field).toBe(true);
  });

  it('leaves a plain way open, also with a note kept for the GM or a kept field that the way does not have', () => {
    // Purpose: a GM's note says nothing of the way itself, and must not take the way from the players.
    for (const plain of [way(), way({ hidden: false }), way({ notes: 'Creaks.', gmOnly: ['notes'] }), way({ gmOnly: ['door'] }), way({ gmOnly: 'to' })]) {
      expect(packHidesWay(plain), JSON.stringify(plain)).toBe(false);
      expect(plainlyOpen(plain), JSON.stringify(plain)).toBe(true);
    }
  });

  it('calls a way with a mark that is no yes or no neither hidden nor open', () => {
    // Purpose: the database sends players no such way, and refuses to show it: the GM must not read it as open.
    for (const hidden of ['yes', null, 1]) expect([packHidesWay(way({ hidden })), plainlyOpen(way({ hidden }))], String(hidden)).toEqual([false, false]);
    expect(plainlyOpen(way({ type: 'secret' }))).toBe(false);
  });
});
