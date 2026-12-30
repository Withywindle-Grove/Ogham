// Which ways a pack hides, as the GM's readers judge a whole route (#2025; hard rule 5). The scenarios of
// hiddenWays.scenario.ts hold the same rule to the database (`private.way_hidden`). Every example is invented.
import { describe, expect, it } from 'vitest';
import { isHiddenWay, packHidesWay, ROUTE_FIELDS } from './packWays.ts';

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
    // Purpose: a GM's note says nothing of the way itself, and must not take the way from the players. A `null` is no
    // mark: a reader of some fields alone can't tell it from none.
    for (const plain of [way(), way({ hidden: false }), way({ hidden: null }), way({ type: ' Door ' }), way({ type: 7 }), way({ notes: 'Creaks.', gmOnly: ['notes'] }), way({ gmOnly: ['door'] }), way({ gmOnly: 'to' })])
      expect(packHidesWay(plain), JSON.stringify(plain)).toBe(false);
  });

  it('hides a way marked in words of its own, for a reader of some fields alone too', () => {
    // Purpose (#1955): the mark says that the writer meant to hide the way. Read as plain, its door went to players and
    // the GM could not show the way.
    for (const said of [{ type: ' Secret ' }, { type: 'SECRET', hidden: false }, { hidden: 'yes' }, { hidden: 'false' }, { hidden: 1 }, { hidden: 0 }, { hidden: '' }])
      expect([packHidesWay(way(said)), isHiddenWay(way(said))], JSON.stringify(said)).toEqual([true, true]);
  });
});
