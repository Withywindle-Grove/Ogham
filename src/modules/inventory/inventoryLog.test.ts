// The inventory module's item and purse lines (LW8, #1523; spec log-words-rest, "LW6 to LW11"): one check for each
// sentence of those cases that no test read before the move, written as each read at the ticket's base (core's
// describeEntry), so the move is proved word for word. Read through the module's registration, as the app reads them.
// Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerInventory } from './index.ts';

const registry = createRegistry();
registerInventory(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map([
    ['line-lantern', 'Hooded lantern'],
    ['line-sack', 'Sack'],
    ['line-torch', 'Reed torch'],
  ]),
  places: new Map([['place-stash', 'Party stash']]),
  stashIds: new Set(['place-stash']),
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
    targetId: 'line-lantern',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-12-21T18:30:00Z',
    ...extra,
  };
}
const read = (events: LogEvent[], reader: LogNames = names) => describeEntry(groupEntries(events)[0]!, reader, registry);
const line = (type: string, extra: Partial<LogEvent>, reader: LogNames = names) => read([event(type, extra)], reader);

describe('item lines no test read before the move', () => {
  // Purpose: a thing that joined a same-name stack reads as any add, its count the stack's rise, how it was got read
  // from the line's reason (a gift with the GM's note), and as found when the reason carries none.
  it('an add that joined a stack: given with a note, and found with no reason', () => {
    const torches = { ...names, itemPlaces: new Map([['line-torch', { actor_id: 'actor-wren', location_id: null, container_line_id: null }]]) };
    const joined = { targetId: 'line-torch', before: { qty: 2 }, after: { qty: 5 } };
    expect(line('inventory.add', { ...joined, reason: '{"join":{"howGot":"given","note":"From the eel weirs"}}' }, torches)).toBe('Priya gave Wren Reed torch ×3: From the eel weirs.');
    expect(line('inventory.add', joined, torches)).toBe('Priya added Reed torch ×3 to Wren (no cost).');
  });

  // Purpose: taking a thing off reads "took off", and unpinning reads "unpinned … from At hand".
  it('took off, and unpinned', () => {
    expect(line('inventory.equip', { before: { equipped: true }, after: { equipped: false } })).toBe('Priya took off Hooded lantern.');
    expect(line('inventory.pin', { before: { pinned: true }, after: { pinned: false } })).toBe('Priya unpinned Hooded lantern from At hand.');
  });

  // Purpose: a rule that couldn't be checked and names no hook reads "a rule".
  it('a rule skipped with no hook named', () => {
    expect(line('rule.skipped', { after: {} })).toBe('A rule couldn’t be checked: a rule.');
  });

  // Purpose: the charges' lines with nothing to read: hidden charges set, a set with no count, a use with no count
  // left, a recharge with no roll, and a count shown that the line doesn't carry.
  it('charges: hidden, no count, no roll', () => {
    const secret = event('inventory.setCharges', { targetTable: 'inventory_line_secrets', targetId: 'line-lantern', requestId: 'request-hidden', before: null, after: { charges_total: 7, last_roll: '2d4 → 7' } });
    const lineEvent = event('inventory.setCharges', { requestId: 'request-hidden', before: { charges_hidden: false }, after: { charges_hidden: true } });
    expect(read([lineEvent, secret])).toBe('Priya set the hidden charges of Hooded lantern to 7: 2d4 → 7.');
    expect(line('inventory.setCharges', { before: { charges_hidden: false }, after: { charges_hidden: true } })).toBe('Priya set the charges of Hooded lantern.');
    expect(line('inventory.useCharge', { before: { spent: false }, after: { spent: false } })).toBe('Priya used a charge of Hooded lantern.');
    expect(line('inventory.recharge', { before: { charges_left: 0 }, after: { charges_left: 3 } })).toBe('Priya recharged Hooded lantern.');
    expect(line('inventory.revealCharges', { before: { charges_shown: false }, after: { charges_shown: true } })).toBe('Priya showed how many charges Hooded lantern has left (?).');
  });

  // Purpose: a gift outside the party that names no one reads "someone outside the party".
  it('a gift to no one named', () => {
    expect(line('inventory.giveAway', { before: { name: 'Hooded lantern', qty: 1 }, after: null })).toBe('Priya gave Hooded lantern to someone outside the party.');
  });

  // Purpose: the GM's look edit of a thing in the Party stash reads "the party’s".
  it('a look edit in the Party stash', () => {
    const inStash = { ...names, me: 'user-priya', itemPlaces: new Map([['line-lantern', { actor_id: null, location_id: 'place-stash', container_line_id: null }]]) };
    expect(line('inventory.editLook', { before: { name: 'Hooded lantern', appears_as: 'Hooded lantern' }, after: { appears_as: 'Old lamp', name: 'Old lamp' } }, inStash)).toBe(
      'You changed what players see of the party’s Hooded lantern.',
    );
  });

  // Purpose: a whole line taken out of a container, and a count that joined a stack in a container or out of one.
  it('moves out of a container, and joins in and out of one', () => {
    expect(line('inventory.move', { before: { container_line_id: 'line-sack' }, after: { container_line_id: null } })).toBe('Priya took Hooded lantern out of Sack.');
    const places = (into: string | null, from: string | null): LogNames => ({
      ...names,
      itemPlaces: new Map([
        ['line-torch', { actor_id: 'actor-wren', location_id: null, container_line_id: into }],
        ['line-loose', { actor_id: 'actor-wren', location_id: null, container_line_id: from }],
      ]),
    });
    const join = (reader: LogNames) =>
      read(
        [
          event('inventory.move', { requestId: 'request-join', targetId: 'line-loose', before: { qty: 5 }, after: { qty: 3 } }),
          event('inventory.move', { requestId: 'request-join', targetId: 'line-torch', before: { qty: 1 }, after: { qty: 3 } }),
        ],
        reader,
      );
    expect(join(places('line-sack', null))).toBe('Priya put Reed torch ×2 in Sack.');
    expect(join(places(null, 'line-sack'))).toBe('Priya took Reed torch ×2 out of Sack.');
  });

  // Purpose: emptying a container: dropping what was in it, and into a carrier, counting one item or more.
  it('emptied: dropped, and into a carrier', () => {
    const dropped = event('inventory.empty', { before: { container_line_id: 'line-sack', name: 'Hooded lantern' }, after: null });
    expect(read([dropped])).toBe('Priya emptied Sack and dropped what was in it (1 item).');
    const into = (id: string, targetId: string) => event('inventory.empty', { requestId: 'request-empty', id, targetId, before: { container_line_id: 'line-sack', actor_id: 'actor-wren' }, after: { container_line_id: null, actor_id: 'actor-ash' } });
    expect(read([into('event-into-1', 'line-lantern'), into('event-into-2', 'line-torch')])).toBe('Priya emptied Sack into Ash (2 items).');
  });

  // Purpose: the Carrying treasure switch off, and back to following the pack.
  it('Carrying treasure off, and back to following the pack', () => {
    const treasure = (now: unknown) => line('inventory.carryingTreasure', { targetTable: 'actors', targetId: 'actor-wren', before: { carrying_treasure: true }, after: { carrying_treasure: now } });
    expect(treasure(false)).toBe('Priya switched Carrying treasure off for Wren.');
    expect(treasure(null)).toBe('Priya switched Carrying treasure back to following the pack for Wren.');
  });
});

describe('a told fact no test read before the move', () => {
  const ring = { targetTable: 'inventory_lines', targetId: 'line-ring' };
  const withRing = (place: Record<string, unknown> | null): LogNames => ({
    ...names,
    items: new Map([...names.items, ['line-ring', 'Bronze ring']]),
    ...(place ? { itemPlaces: new Map([['line-ring', { actor_id: null, location_id: null, container_line_id: null, ...place }]]) } : {}),
  });
  const sam = withRing({ actor_id: 'actor-wren' });
  const tell = (fact: string, details: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    event('inventory.tell', { ...ring, before: { revealed_fields: ['magic'], item_data: {} }, after: { revealed_fields: ['magic', fact], item_data: details, ...extra } });

  // Purpose: a bonus with no words of its own reads its magic bonus, a bonus against a foe, or "has a bonus".
  it('a bonus: magic, against a foe, and none to name', () => {
    expect(read([tell('bonus', { weapon: { magicBonus: 2 } })], sam)).toBe('Wren learned the Bronze ring has a bonus of +2.');
    expect(read([tell('bonus', { armour: { bonusVs: [{ against: 'bog lurkers', damage: -1 }] } })], sam)).toBe('Wren learned the Bronze ring has a bonus of −1 against bog lurkers.');
    expect(read([tell('bonus', {})], sam)).toBe('Wren learned the Bronze ring has a bonus.');
  });

  // Purpose: a power whose name can't be read, a count not told, a field with its value and without, and a fact the
  // app has no words for.
  it('a power unnamed, charges with no count, a field, and an unknown fact', () => {
    expect(read([tell('power:0', {})], sam)).toBe('Wren learned the Bronze ring has a power.');
    expect(read([tell('charges', {})], sam)).toBe('Wren learned the Bronze ring’s charges.');
    expect(read([tell('fields.Maker’s mark', { fields: { 'Maker’s mark': 'a heron' } })], sam)).toBe('Wren learned the Bronze ring’s Maker’s mark: a heron.');
    expect(read([tell('fields.Maker’s mark', {})], sam)).toBe('Wren learned the Bronze ring’s Maker’s mark.');
    expect(read([tell('weight', {})], sam)).toBe('Wren learned the Bronze ring.');
  });

  // Purpose: a holder the reader's names don't carry reads "someone".
  it('a holder not known', () => {
    expect(read([tell('cursed', { cursed: true })], withRing(null))).toBe('someone learned the Bronze ring is cursed.');
  });
});

describe('purse lines no test read before the move', () => {
  const purses: LogNames = {
    ...names,
    purses: new Map([['purse-wren', { actorId: 'actor-wren' }]]),
    coinAmount: (key, n) => `${n} ${key === 'heron' ? 'herons' : key}`,
  };
  const coin = (type: string, was: number, now: number, extra: Partial<LogEvent> = {}) =>
    event(type, { targetTable: 'purses', targetId: 'purse-unseen', before: { coins: { heron: was } }, after: { coins: { heron: now } }, ...extra });

  // Purpose: a purse the reader can't read is "someone" in every purse line, and a line that moved no coin reads "some coin".
  it('a purse not known reads "someone"', () => {
    expect(read([coin('purse.spend', 5, 3)], purses)).toBe('Someone spent 2 herons');
    expect(read([coin('purse.add', 0, 4)], purses)).toBe('Your GM gave someone 4 herons');
    expect(read([coin('purse.remove', 4, 1)], purses)).toBe('Your GM took 3 herons from someone');
    expect(read([coin('purse.give', 4, 1, { actorUserId: 'user-sam' })], purses)).toBe('Someone gave someone 3 herons');
    expect(read([coin('purse.take', 0, 4, { actorUserId: 'user-sam' })], purses)).toBe('Someone took 4 herons from someone');
    expect(read([coin('purse.spend', 5, 5)], purses)).toBe('Someone spent some coin');
  });
});
