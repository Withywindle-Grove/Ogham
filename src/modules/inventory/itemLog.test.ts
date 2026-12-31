// The inventory module's item lines (M4 on), moved from src/core/events.test.ts with their cases (LW8, #1523) and read
// through the module's registration: adds, uses, a weapon's mode, counts, equipping, moves, a told fact by reader, a
// look edit, and a count's unit. Invented names only (hard rule 2).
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
    ['user-jo', 'Jo'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map([['company-reed', 'The Reed Cutters']]),
  fields: new Map([['field-might', 'Might']]),
  packs: new Map([['link-river', 'River Rules']]),
  items: new Map([['line-lantern', 'Hooded lantern'], ['line-sack', 'Sack']]),
  places: new Map([['place-stash', 'Party stash']]),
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
    targetTable: 'actors',
    targetId: 'actor-wren',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-10-20T18:30:00Z',
    ...extra,
  };
}

describe('inventory lines in the log (M4)', () => {
  const line = (type: string, extra: Partial<LogEvent>) => describeEntry(groupEntries([event(type, { targetTable: 'inventory_lines', targetId: 'line-lantern', ...extra })])[0]!, names, registry);

  // K7: the purchase's line says what was paid, and no longer "Cost noted; purses arrive later." (purses exist; the
  // toast offers Spend).
  it('says what was got, for whom, and how; a purchase notes its cost', () => {
    expect(line('inventory.add', { after: { name: 'Hooded lantern', qty: 1, how_got: 'bought', cost: '10 herons', actor_id: 'actor-wren', location_id: null } })).toBe(
      'Priya bought Hooded lantern for Wren (10 herons).',
    );
    expect(line('inventory.add', { after: { name: 'Rope', qty: 2, how_got: 'found', approval: 'approved', actor_id: null, location_id: 'place-stash' } })).toBe('Priya added Rope ×2 to the Party stash (no cost).');
    expect(line('inventory.add', { after: { name: 'Glow wand', qty: 1, how_got: 'given', notes: 'From the drowned shrine', actor_id: 'actor-wren', location_id: null } })).toBe('Priya gave Wren Glow wand: From the drowned shrine.');
    expect(line('inventory.add', { after: { name: 'Lucky pebble', qty: 1, how_got: 'found', approval: 'pending', actor_id: 'actor-wren', location_id: null } })).toBe('Priya made Lucky pebble for Wren, waiting for the GM.');
  });

  // Purpose: picking magic armour's base reads as a plain line, and when the base took the armour off (bq3-8) the
  // same line says it came off, is carried, and why.
  it('says a base was picked, and when the armour came off with it, why', () => {
    expect(line('inventory.setBaseArmour', { before: { base_armour_id: null }, after: { base_armour_id: 'reed-coat' } })).toBe('Priya picked the base armour for Hooded lantern.');
    expect(line('inventory.setBaseArmour', { before: { base_armour_id: null, equipped: true }, after: { base_armour_id: 'reed-coat', equipped: false } })).toBe(
      "Priya picked the base armour for Hooded lantern. It came off and is carried: the class can't wear that base.",
    );
  });

  // Purpose (Design on #552): use one up says what happened, by the item's kind, never "dropped" for a drink: the last
  // one from the log's copy of the line, a count down from the line as it is now.
  it('says what item.use did: drank the last one, fired one of a stack, used one of an unknown kind', () => {
    expect(line('item.use', { before: { name: 'Moss draught', qty: 1, category: 'potion', item_data: {}, stack: 1 }, after: null })).toBe('Priya drank the last Moss draught.');
    const kinds = { ...names, itemKinds: new Map([['line-lantern', { category: 'ammunition', details: { unitName: 'reed arrow' }, stack: 20 }]]) };
    const said = (extra: Partial<LogEvent>, n = names) => describeEntry(groupEntries([event('item.use', { targetTable: 'inventory_lines', targetId: 'line-lantern', ...extra })])[0]!, n, registry);
    expect(said({ before: { qty: 18 }, after: { qty: 17 } }, kinds)).toBe('Priya fired a reed arrow, 17 left.');
    expect(said({ before: { qty: 3 }, after: { qty: 2 } })).toBe('Priya used Hooded lantern, 2 left.');
    expect(said({ before: { qty: 3 }, after: { qty: 2 } })).not.toContain('dropped');
  });

  // Purpose (Design on #569): a weapon's chosen mode reads "Short bow: silver arrows" by the mode's name in the pack (or
  // "Priya changed how Hooded lantern is used." when the item doesn't list it, never the id; Design, 2026-11-10), and a
  // last use that cleared the mode says so.
  it('says which mode a weapon was set to, and when a last use cleared it', () => {
    const bow = { weapon: { modes: { button: 'quiver', list: [{ id: 'bone', name: 'Bone-tipped arrows' }] } } };
    const kinds = { ...names, itemKinds: new Map([['line-lantern', { category: 'weapon', details: bow, stack: 1 }]]) };
    const chose = (after: Record<string, unknown>) =>
      describeEntry(groupEntries([event('item.setMode', { targetTable: 'inventory_lines', targetId: 'line-lantern', before: { mode_id: null }, after })])[0]!, kinds, registry);
    expect(chose({ mode_id: 'bone' })).toBe('Priya chose Hooded lantern: bone-tipped arrows.');
    // A mode the line's copy doesn't list (one that came from the pack entry only) never shows its id (Design, 2026-11-10).
    expect(chose({ mode_id: 'ember' })).toBe('Priya changed how Hooded lantern is used.');
    const entryOnly = { ...names, itemKinds: new Map([['line-lantern', { category: 'weapon', details: {}, stack: 1 }]]) };
    const fromEntry = describeEntry(groupEntries([event('item.setMode', { targetTable: 'inventory_lines', targetId: 'line-lantern', before: { mode_id: null }, after: { mode_id: 'thrown-far' } })])[0]!, entryOnly, registry);
    expect(fromEntry).toBe('Priya changed how Hooded lantern is used.');
    expect(fromEntry).not.toContain('thrown-far');
    expect(chose({ mode_id: null })).toBe('Priya chose Hooded lantern: nothing.');
    // The Thrown grip the app adds (#1174) is in no pack's list, and still logs by its name.
    expect(chose({ mode_id: 'app-thrown' })).toBe('Priya chose Hooded lantern: thrown.');
    expect(chose({ mode_id: 'app-held' })).toBe('Priya chose Hooded lantern: held.');
    const lastUse = describeEntry(
      groupEntries([
        event('item.use', { id: 'e1', seq: 1, requestId: 'r1', targetTable: 'inventory_lines', targetId: 'line-arrows', before: { name: 'Bone-tipped arrows', qty: 1, category: 'ammunition', item_data: {}, stack: 20 }, after: null }),
        event('item.use', { id: 'e2', seq: 2, requestId: 'r1', targetTable: 'inventory_lines', targetId: 'line-bow', before: { mode_id: 'bone' }, after: { name: 'Reed bow', mode_id: null } }),
      ])[0]!,
      names,
      registry,
    );
    expect(lastUse).toBe('Priya fired the last Bone-tipped arrows. Reed bow: nothing chosen.');
  });

  it('says what was used up, counted, equipped and moved, by the item’s name', () => {
    expect(line('inventory.remove', { before: { name: 'Hooded lantern', qty: 1, actor_id: 'actor-wren', location_id: null }, after: null })).toBe("Priya dropped Hooded lantern from Wren’s pack.");
    expect(line('inventory.remove', { before: { qty: 6 }, after: { qty: 4 } })).toBe('Priya dropped 2 of Hooded lantern (4 left).');
    // Taken back (#2690) reads as it did under inventory.remove.
    expect(line('inventory.takeBack', { before: { qty: 6 }, after: { qty: 4 } })).toBe('Priya dropped 2 of Hooded lantern (4 left).');
    const undone = (type: string) =>
      describeEntry(groupEntries([event('event.undo', { targetTable: 'inventory_lines', targetId: 'line-lantern', revertsEventId: 'went', before: null, after: { name: 'Hooded lantern', qty: 6 } })])[0]!, { ...names, eventTypes: new Map([['went', type]]) }, registry);
    expect(undone('inventory.takeBack')).toContain('undid a drop');
    expect(undone('inventory.takeBack')).toBe(undone('inventory.remove'));
    expect(line('inventory.setQty', { level: 'verbose', before: { qty: 3 }, after: { qty: 2 } })).toBe('Priya set Hooded lantern to 2 (was 3).');
    expect(line('inventory.equip', { before: { equipped: false }, after: { equipped: true } })).toBe('Priya equipped Hooded lantern.');
    expect(line('inventory.pin', { before: { pinned: false }, after: { pinned: true } })).toBe('Priya pinned Hooded lantern to At hand.');
    expect(line('inventory.atHand', { level: 'verbose', before: { at_hand_hidden: false }, after: { at_hand_hidden: true } })).toBe('Priya hid Hooded lantern from At hand.');
    expect(line('inventory.atHand', { level: 'verbose', before: { at_hand_hidden: true }, after: { at_hand_hidden: false } })).toBe('Priya showed Hooded lantern in At hand again.');
    expect(line('inventory.move', { before: { actor_id: 'actor-wren' }, after: { actor_id: 'actor-ash' } })).toBe('Priya moved Hooded lantern to Ash.');
    expect(line('inventory.move', { before: { container_line_id: null }, after: { container_line_id: 'line-sack' } })).toBe('Priya put Hooded lantern in Sack.');
  });

  it('moving part of a stack reads as one line, with the count that moved', () => {
    const request = { requestId: 'request-split' };
    const entries = groupEntries([
      event('inventory.move', { ...request, targetTable: 'inventory_lines', targetId: 'line-torch', before: { qty: 6 }, after: { qty: 4 } }),
      event('inventory.move', { ...request, targetTable: 'inventory_lines', targetId: 'line-new', before: null, after: { name: 'Torch', qty: 2, actor_id: 'actor-wren' } }),
      event('inventory.move', { ...request, targetTable: 'inventory_lines', targetId: 'line-new', before: { actor_id: 'actor-wren' }, after: { actor_id: 'actor-ash' } }),
    ]);
    expect(entries).toHaveLength(1);
    expect(describeEntry(entries[0]!, names, registry)).toBe('Priya moved Torch ×2 to Ash.');
  });
});

describe('a told fact, by reader (K22b; K22h picture 6, K22c picture 4)', () => {
  // The GM is Priya; Sam reads as a player. Wren holds the Bronze ring (line-ring); the Hooded lantern is in the stash.
  const withRing = (me: string): LogNames => ({
    ...names,
    me,
    gms: new Set(['user-priya']),
    items: new Map([...names.items, ['line-ring', 'Bronze ring']]),
    itemPlaces: new Map([
      ['line-ring', { actor_id: 'actor-wren', location_id: null, container_line_id: null }],
      ['line-lantern', { actor_id: null, location_id: 'place-stash', container_line_id: null }],
    ]),
  });
  const gm = withRing('user-priya');
  const sam = withRing('user-sam');
  const ring = { targetTable: 'inventory_lines', targetId: 'line-ring' };
  const FACE = { slot: 'worn' };
  const tell = (before: Record<string, unknown>, after: Record<string, unknown>) => event('inventory.tell', { ...ring, before, after });
  const read = (who: LogNames, e: LogEvent) => describeEntry(groupEntries([e])[0]!, who, registry);

  // Purpose: a tell reads "You told Wren …" to the GM and "Wren learned …" to the players, naming the fact (k22-7);
  // "That it's magic" told with it (pick 6) is not said twice.
  it('the curse and the bonus: "You told Wren …" for the GM, "Wren learned …" for the players', () => {
    const cursed = tell({ revealed_fields: [], item_data: FACE }, { revealed_fields: ['magic', 'cursed'], item_data: { ...FACE, cursed: true } });
    expect(read(gm, cursed)).toBe('You told Wren the Bronze ring is cursed.');
    expect(read(sam, cursed)).toBe('Wren learned the Bronze ring is cursed.');
    const bonus = tell(
      { revealed_fields: ['magic', 'cursed'], item_data: { ...FACE, cursed: true } },
      { revealed_fields: ['magic', 'cursed', 'bonus'], item_data: { ...FACE, cursed: true, bonus: '+1 to saves' } },
    );
    expect(read(gm, bonus)).toBe('You told Wren the Bronze ring gives +1 to saves.');
    expect(read(sam, bonus)).toBe('Wren learned the Bronze ring gives +1 to saves.');
    const magic = tell({ revealed_fields: [], item_data: FACE }, { revealed_fields: ['magic'], item_data: FACE });
    expect(read(sam, magic)).toBe('Wren learned the Bronze ring is magic.');
  });

  // Purpose: an item's ability with uses told (RC-10, #988) reads as a told power does, by its name, and its Undo names
  // "a power of" the item, never the raw fact id.
  it('an ability: "has a power: …", and its Undo "a power of …"', () => {
    const geese = { name: 'Call the geese', note: 'Three geese come', uses: { count: 1, per: 'day' } };
    const told = tell({ revealed_fields: ['magic'], item_data: FACE }, { revealed_fields: ['magic', 'ability:0'], item_data: { ...FACE, abilities: [geese] } });
    expect(read(gm, told)).toBe('You told Wren the Bronze ring has a power: Call the geese.');
    expect(read(sam, told)).toBe('Wren learned the Bronze ring has a power: Call the geese.');
    const undone = event('event.undo', { ...ring, revertsEventId: 'event-told', before: { revealed_fields: ['magic', 'ability:0'], item_data: { ...FACE, abilities: [geese] } }, after: { revealed_fields: ['magic'], item_data: FACE } });
    expect(read(gm, undone)).toBe('You undid a reveal: a power of the Bronze ring is hidden again.');
  });

  // Purpose: the true name's line: the GM "showed the players", every player "learned the … true name".
  it('the true name', () => {
    const named = tell({ revealed_fields: ['magic', 'cursed'], name: 'Bronze ring', identified: false }, { revealed_fields: ['magic', 'cursed', 'name'], name: 'Ring of the Drowned Bell', identified: true });
    expect(read(gm, named)).toBe('You showed the players the Bronze ring’s true name: Ring of the Drowned Bell.');
    expect(read(sam, named)).toBe('Wren learned the Bronze ring’s true name: Ring of the Drowned Bell.');
  });

  // Purpose: "Tell them everything" is one line: the GM's "everything about", the players' what it is, all at once.
  it('everything at once', () => {
    const all = tell(
      { revealed_fields: [], name: 'Bronze ring', identified: false, item_data: FACE },
      { revealed_fields: ['magic', 'name', 'bonus', 'cursed'], name: 'Ring of the Drowned Bell', identified: true, item_data: { ...FACE, cursed: true, bonus: '+1 to saves' } },
    );
    expect(read(gm, all)).toBe('You told Wren everything about the Ring of the Drowned Bell.');
    expect(read(sam, all)).toBe('Wren learned what the Bronze ring is: the Ring of the Drowned Bell, magic and cursed, +1 to saves.');
  });

  // Purpose: an item in the Party stash has no holder: the lines say "the party" (K22f picture 3).
  it('in the Party stash: "the party"', () => {
    const charges = event('inventory.tell', {
      targetTable: 'inventory_lines',
      targetId: 'line-lantern',
      before: { revealed_fields: [], charges_hidden: true, charges_left: null },
      after: { revealed_fields: ['charges'], charges_hidden: false, charges_left: 999 },
    });
    expect(read(gm, charges)).toBe('You told the party the Hooded lantern has 999 charges left.');
    expect(read(sam, charges)).toBe('The party learned the Hooded lantern has 999 charges left.');
  });

  // Purpose: the look edit is the GM's line alone (pick 3): "You changed what players see of Wren’s Bronze ring."
  it('a look edit', () => {
    const edit = event('inventory.editLook', { ...ring, before: { appears_as: 'Bronze ring', noticed: '' }, after: { appears_as: 'Green ring', noticed: 'Cold.', name: 'Green ring' } });
    expect(read(gm, { ...edit, before: { ...edit.before, name: 'Bronze ring' } })).toBe('You changed what players see of Wren’s Bronze ring.');
  });
});

// G-233 (piece C of docs/specs/dec5-gaps.md; dg-6): the log says a count in the unit the reader's copy of the line names
// ("used a portion of Rum bottle"), and "charge" where it names none.
describe('a count’s unit in the log', () => {
  const rum = { targetTable: 'inventory_lines', targetId: 'line-rum' };
  const withRum = (details: Record<string, unknown>): LogNames => ({
    ...names,
    items: new Map([...names.items, ['line-rum', 'Rum bottle']]),
    itemKinds: new Map([['line-rum', { category: 'gear', details, stack: 1 }]]),
  });
  const portions = withRum({ charges: { initial: 3, unit: 'portion' } });
  const plain = withRum({ charges: { initial: 3 } });
  const read = (who: LogNames, ...e: LogEvent[]) => describeEntry(groupEntries(e)[0]!, who, registry);

  // Purpose: Use a charge's line names the unit, with "an" before a vowel, and "a charge" with no unit.
  it('used a portion, an ounce, a charge', () => {
    const used = event('inventory.useCharge', { ...rum, before: { charges_left: 3 }, after: { charges_left: 2 } });
    expect(read(portions, used)).toBe('Priya used a portion of Rum bottle (2 left).');
    expect(read(withRum({ charges: { initial: 4, unit: 'ounce' } }), used)).toBe('Priya used an ounce of Rum bottle (2 left).');
    expect(read(plain, used)).toBe('Priya used a charge of Rum bottle (2 left).');
  });

  // Purpose: setting the count, and showing it, name the unit's plural.
  it('set the portions, showed how many portions', () => {
    expect(read(portions, event('inventory.setCharges', { ...rum, before: { charges_left: null }, after: { charges_left: 3, last_roll: '' } }))).toBe('Priya set the portions of Rum bottle to 3.');
    expect(read(portions, event('inventory.revealCharges', { ...rum, before: { charges_left: null }, after: { charges_left: 2 } }))).toBe('Priya showed how many portions Rum bottle has left (2).');
    expect(read(plain, event('inventory.setCharges', { ...rum, before: { charges_left: null }, after: { charges_left: 3, last_roll: '' } }))).toBe('Priya set the charges of Rum bottle to 3.');
  });

  // Purpose: a tell of the count says it in the unit the line's copy names after the tell.
  it('a tell: "has 2 portions left"', () => {
    const told = event('inventory.tell', {
      ...rum,
      before: { revealed_fields: [], charges_hidden: true, charges_left: null, item_data: { charges: { initial: 3, unit: 'portion' } } },
      after: { revealed_fields: ['charges'], charges_hidden: false, charges_left: 2, item_data: { charges: { initial: 3, unit: 'portion' } } },
    });
    expect(read({ ...portions, itemPlaces: new Map([['line-rum', { actor_id: 'actor-wren', location_id: null, container_line_id: null }]]) }, told)).toBe('Wren learned the Rum bottle has 2 portions left.');
  });
});
