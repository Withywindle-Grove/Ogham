// K28 (docs/plans/dec-6-the-whole-pack-tab.md; brief docs/plans/briefs/dec-6-k28-log-lines-cloud-brief.md): the log
// lines for Take from the party stash, in pu-7's voice: characters' names, never players'; the GM is "Your GM". The
// find's lines moved to the expedition module with their cases (src/modules/expedition/findLog.test.ts; LW7, #1522).
// The take's line is the inventory module's now (LW8, #1523), read through the app's registry; this file moves beside
// it when a test file can be removed (LW12). Invented names, coins and places only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const registry = createAppRegistry();

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
    ['user-tess', 'Tess'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-moss', 'Moss'],
  ]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map([['line-lantern', 'Hooded lantern']]),
  places: new Map([
    ['place-stash', 'Party stash'],
    ['place-mill', 'Old mill'],
  ]),
  stashIds: new Set(['place-stash']),
  // The places and hoards this reader was shown (a player reads only those; the GM reads all).
  placeNames: new Map([['place-weirs', 'the Eel Weirs']]),
  hoards: new Map([['hoard-chest', 'the drowned chest']]),
  itemKinds: new Map([['line-torches', { category: 'light', details: { unitName: 'torch', pluralName: 'torches' }, stack: 1, qty: 6 }]]),
  purses: new Map([
    ['purse-wren', { actorId: 'actor-wren' }],
    ['purse-stash', { actorId: null }],
  ]),
  coinAmount: (key, n) => `${n} ${key === 'heron' ? 'herons' : key}`,
  gms: new Set(['user-priya']),
};

let seq = 0;
function event(type: string, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'inventory_lines',
    targetId: `line-${seq}`,
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: 'request-1',
    createdAt: '2026-11-14T18:30:00Z',
    ...extra,
  };
}
const say = (events: LogEvent[], reader: LogNames = names) => describeEntry(groupEntries(events)[0]!, reader, registry);

describe('Take from the party stash (K28, pk-3)', () => {
  // Purpose: taking a whole thing from the stash reads "<Name> took <thing> from the party stash.", the character's
  // name, never the player's.
  it('reads "<Name> took <thing> from the party stash."', () => {
    const take = event('inventory.move', { actorUserId: 'user-sam', targetId: 'line-lantern', before: { actor_id: null, location_id: 'place-stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    expect(say([take])).toBe('Wren took Hooded lantern from the party stash.');
  });

  // Purpose: part of a stack reads with its count in the item's own words: "Wren took 2 torches from the party stash."
  it('reads a stack’s count', () => {
    const split = { actorUserId: 'user-sam', requestId: 'request-split' };
    const events = [
      event('inventory.move', { ...split, targetId: 'line-torch', before: { qty: 6 }, after: { qty: 4 } }),
      event('inventory.move', { ...split, targetId: 'line-new', before: null, after: { name: 'Torch', qty: 2, actor_id: null, location_id: 'place-stash', item_data: { unitName: 'torch', pluralName: 'torches' } } }),
      event('inventory.move', { ...split, targetId: 'line-new', before: { actor_id: null, location_id: 'place-stash' }, after: { actor_id: 'actor-wren', location_id: null } }),
    ];
    expect(say(events)).toBe('Wren took 2 torches from the party stash.');
    const plain = events.map((e) => (e.after?.item_data ? { ...e, after: { ...e.after, item_data: {} } } : e));
    expect(say(plain)).toBe('Wren took Torch ×2 from the party stash.');
  });

  // Purpose: other moves read as before: into the stash, between characters, into a container.
  it('leaves every other move as it was', () => {
    expect(say([event('inventory.move', { targetId: 'line-lantern', before: { actor_id: 'actor-wren', location_id: null }, after: { actor_id: null, location_id: 'place-stash' } })])).toBe('Priya moved Hooded lantern to the Party stash.');
    expect(say([event('inventory.move', { targetId: 'line-lantern', before: { actor_id: 'actor-wren' }, after: { actor_id: 'actor-moss' } })])).toBe('Priya moved Hooded lantern to Moss.');
  });

  // Purpose (review rv-3, Important 1): a move out of another place (not the party stash) onto a character is never
  // read as a take from the stash: it reads as today's move line.
  it('never calls a move from another place a take from the stash', () => {
    const fromMill = event('inventory.move', { actorUserId: 'user-sam', targetId: 'line-lantern', before: { actor_id: null, location_id: 'place-mill' }, after: { actor_id: 'actor-wren', location_id: null } });
    expect(say([fromMill])).toBe('You moved Hooded lantern to Wren.');
    // Without the stash's kind in the names, nothing is called a take.
    const fromStash = event('inventory.move', { actorUserId: 'user-sam', targetId: 'line-lantern', before: { actor_id: null, location_id: 'place-stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    expect(say([fromStash], { ...names, stashIds: undefined })).toBe('You moved Hooded lantern to Wren.');
  });

  // Purpose (review rv-3, Important 2; the lead, 2026-11-14): a whole stack taken at once names its count like a part
  // of one, "Wren took 6 torches from the party stash.", never "torch"; without a count to read, the item's name.
  it('names a whole stack’s count', () => {
    const whole = (targetId: string) => event('inventory.move', { actorUserId: 'user-sam', targetId, before: { actor_id: null, location_id: 'place-stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    expect(say([whole('line-torches')], { ...names, items: new Map([['line-torches', 'Torch']]) })).toBe('Wren took 6 torches from the party stash.');
    expect(say([whole('line-lantern')])).toBe('Wren took Hooded lantern from the party stash.');
  });

  // Purpose (sitting C of loop 4, ⚑ 12): the GM reading her own take from the party stash reads "You took …"; a
  // player reads "Your GM took …" for the same take.
  it('reads the GM’s own take as "You took …" on her own log', () => {
    const gmTake = event('inventory.move', { actorUserId: 'user-priya', targetId: 'line-lantern', before: { actor_id: null, location_id: 'place-stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    expect(say([gmTake], { ...names, me: 'user-priya' })).toBe('You took Hooded lantern from the party stash.');
    expect(say([gmTake])).toBe('Your GM took Hooded lantern from the party stash.');
  });

  // Purpose (the lead, 2026-11-14): the GM's own take reads "Your GM took <thing> from the party stash.", never the
  // GM's own name and never "gave".
  it('reads the GM’s take as "Your GM took …"', () => {
    const gmTake = event('inventory.move', { actorUserId: 'user-priya', targetId: 'line-lantern', before: { actor_id: null, location_id: 'place-stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    expect(say([gmTake])).toBe('Your GM took Hooded lantern from the party stash.');
  });
});
