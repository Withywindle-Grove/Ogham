// What stands at the left of the new Player tab, on the layout page and in its tests (#1835; page 99, 99-P2), put on the
// P1-like character who casts (`?new=player&p1=spells&left=…`):
//   &left=ten   the ten pinned things 99-P2 draws: three spells, two abilities, five items; the spear in hand
//   &left=uses  abilities with 0, 5, 6 and 28 uses left; in hand the spear (hidden from At hand) and a torch held as a
//               weapon, with a shield worn; an ability by itself with no pin; a thing hidden and pinned, with no act; the
//               turning of the undead and a carried item's power, both pinned
//   &left=long  long names on every kind, 999 of a thing
//   &left=popup the things the one pop-up opens on (#1836; 99-P18, 100-P26): in hand the spear with two grips and a
//               quality explained, a bow with two kinds of arrow, a rod with charges; pinned a draught, a wand, a stack;
//               wielding the knife gives a warning
//   &left=popuplong  the same pop-up on long names and words: two long grips, 999 of a draught, a wand with 0 charges
//   &left=drawthings with a table of their own (#1886; 100-P30 to P32): a deck of 18 cards, a bag with a die, a deck not
//               known by its true name
//   &left=drawlong  the same with long names, and 100 rows on d100 in the bag
//   &left=drawfail  as draw, and one card's words can't be read
//   &left=bent  conditions on things (#1878): the spear in hand hits and hurts less, its damage halved with a least of 1;
//               the pinned knife hurts less; the worn coat protects less
//   &left=notes what a rule or the GM says of a thing (PR 2201's PT-16, PT-17): in hand a fork the class may not use, with
//               what it inflicts and a note under each roll; worn and pinned the coat, not allowed either; pinned a ring not
//               identified, with what the character notices, and a lantern to light. Best with &p1=unlit: no light burns
//   &left=noteslong  the same with long names and long words
//   &left=turning  a turning with no numbers by kind and one attempt a turn, its text in every shape (#2536), pinned
//   &left=flask gear that can be used as a weapon (Francis, 30 Dec 2026): a flask of oil in hand and one pinned, a pinned
//               vial that no fire makes work, a torch held
//   &left=rule  the burning lantern with the book's words on it (#2463): a rule in blocks with its page
//   &left=rulelong  the same with a long name, and a table in its words
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

export const LEFT_FLAGS = ['ten', 'uses', 'long', 'popup', 'popuplong', 'draw', 'drawlong', 'drawfail', 'bent', 'notes', 'noteslong', 'turning', 'flask', 'rule', 'rulelong'] as const;
export type LeftFlag = (typeof LEFT_FLAGS)[number];
export const isLeftFlag = (flag: string | null): flag is LeftFlag => LEFT_FLAGS.some((f) => f === flag);

export const LONG_POWER = 'Song that calls the drowned bell-ringers of the Seven Cairns home before the tide';
export const TURNING = 'Send back the restless';
export const ITEM_POWER = 'Heron bell: Call the tide';
export const LONG_THING = 'Stoppered flask of the elder weir-keeper’s bitter black moss draught';
export const LONG_SPEAR = 'Hooked eel-spear of the Seven Drowned Cairns, twice reforged in barrow-bronze';
export const LONG_CARD = 'The Lady of the Lanterns who waits below the seventh weir';
export const LONG_LANTERN = 'Storm lantern of the Seven Drowned Cairns';
export const LONG_WAND = 'Wand of the seven reeds that never bend in any wind';
/** The things of `notes`, and of `noteslong`: the fork in hand, the coat worn, the ring and the lantern pinned. */
export const NOTED = {
  notes: { fork: 'Barbed eel-fork', coat: 'Waxed coat', ring: 'Grey ring', lantern: 'Wicker lantern' },
  noteslong: {
    fork: 'Barbed eel-fork of the Seven Drowned Cairns, its tines filed to needles',
    coat: 'Waxed coat of the last causeway warden, patched with eel-skin and barrow-cloth',
    ring: 'Grey ring from under the third cairn, too cold to be only stone',
    lantern: 'Wicker lantern of the elder weir-keeper, hung with nine small bells',
  },
} as const;
export const NOTICED = 'It is warm to the touch, and it hums near deep water.';
export const FORK_RULE = 'An oath keeps barbs from a warden’s hand.';

const CARDS = ['The Heron', 'The Ferryman', 'The Lantern', 'The Empty Boat', 'The Eel Queen', 'The Toll', 'The Weir', 'The Drowned Bell', 'The Reed Crown', 'The Ninth Oar', 'The Fog', 'The Two Sisters', 'The Broken Lock', 'The Salt Gate', 'The Guest', 'The Low Moon', 'The Net', 'The Last Candle'];
const RANKS = ['King', 'Queen', 'Jack', 'Ten', 'Nine', 'Eight', 'Seven', 'Six', 'Five'];
const FERRYMAN = 'A boat waits for you at the nearest water. It carries you and all who hold your hand to any shore that you have seen, one time only. The ferryman then asks you for the thing that you like best.';

const ability = (name: string, count: number) => ({ name, note: 'Hold the lantern high and speak the name.', uses: { count, per: 'day' } });
const trait = (key: string) => ({ kind: 'trait', key });
const spell = (key: string) => ({ kind: 'spell', key });
const torch = { category: 'light', item_data: { lightTypeId: 'reed-torch', slot: 'hand', weapon: { damage: '1d4' } } };
const SPLASH = { slot: 'hand', hands: 1, weaponTags: ['Missile'], weapon: { damage: '1d8', qualities: ['Missile', 'Splash'], range: { unit: 'feet', bands: [{ name: 'Short', upTo: 10, toHit: 1 }, { name: 'Medium', upTo: 30, toHit: 0 }, { name: 'Long', upTo: 50, toHit: -1 }] } } };
/** The oil the storm lantern burns, as a pack writes it: gear, with a `weapon` block for a throw. */
export const OIL_FLASK = { category: 'light', source_pack_id: 'pack-p1-lantern', source_entry_id: 'lamp-oil', item_data: { ...SPLASH, description: 'It feeds a lantern through a long watch. Lit and thrown, it burns where it lands.', source: 'p. 42' } };
export const BLESSED_VIAL = { category: 'holy', source_pack_id: 'pack-p1-fen', item_data: { ...SPLASH, description: 'It burns the restless dead and nothing else.', source: 'p. 42' } };
const wand = { category: 'wand', item_data: { charges: { initial: '2d4' } } };

const THING_CONDITIONS = {
  bent: { name: 'Bent', effects: { attack: -1, damage: -1 } },
  waterlogged: { name: 'Waterlogged', effects: { halfDamage: true, minDamage: 1 } },
  torn: { name: 'Torn', effects: { ac: -1 } },
  scuffed: { name: 'Scuffed' },
} as const;
export type ThingConditionId = keyof typeof THING_CONDITIONS;

/** Puts conditions for things in the character's setting rules, as a pack writes them; "Scuffed" changes no figure (#1878). */
export function addThingConditions(world: FakeWorld): void {
  for (const [id, data] of Object.entries(THING_CONDITIONS)) {
    world.tables.library_entries.push({ id: `entry-left-${id}`, pack_id: 'pack-p1-fen', kind: 'condition', pack_entry_id: id, name: data.name, data: { id, ...data, appliesTo: 'item' } });
  }
}

export function addLeft(world: FakeWorld, character: string, flag: LeftFlag): void {
  const actor = world.tables.actors.find((a) => a.id === character)!;
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
  const play = world.tables.character_play.find((p) => p.actor_id === character)!;
  const like = world.tables.inventory_lines.find((l) => l.id === 'line-p1-knife')!;
  const abilities = (...more: ReturnType<typeof ability>[]) => {
    const data = warden.data as { abilities?: unknown[] };
    data.abilities = [...(data.abilities ?? []), ...more];
  };
  const line = (id: string, name: string, extra: Record<string, unknown>) =>
    world.tables.inventory_lines.push({
      ...like, id: `line-left-${id}`, name, category: 'gear', weight_coin: 1, qty: 1, stack: 1, pinned: true, at_hand_hidden: false, equipped: false,
      item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, campaign_id: actor.campaign_id, ...extra,
    });

  if (flag === 'ten') {
    abilities(ability('Heron thoughts', 8));
    play.pins = [spell('marsh-light'), spell('hush'), spell('reed-whisper'), trait('Steady flame'), trait('Heron thoughts')];
    play.uses_spent = { 'Heron thoughts': 2 };
    line('wand', 'Wand of reeds', { ...wand, charges_left: 3 });
    line('draught', 'Moss draught', { category: 'draught', qty: 2, stack: 5 });
    line('torch', 'Reed torch', torch);
    line('oil', 'Heron oil', { category: 'oil', qty: 1, stack: 5, source_pack_id: 'pack-p1-lantern' });
  }
  if (flag === 'uses') {
    abilities(ability('Beacon call', 5), ability('Eel grip', 5), ability('Fen whisper', 6), ability('Tide count', 28), ability('Unpinned hum', 3));
    (warden.data as { abilities: unknown[] }).abilities.push({ name: TURNING, note: 'Hold up the lantern and roll; your GM says what turns.', fromLevel: 1, icon: 'shambling-zombie', uses: { count: 2, per: 'day' }, turningTableId: 'fen-sending', turning: { outcomes: ['sent back', 'unmade'] } });
    world.tables.library_entries.push({
      id: 'entry-left-sending', pack_id: 'pack-p1-fen', kind: 'table', pack_entry_id: 'fen-sending', name: 'Sending back the restless',
      data: { id: 'fen-sending', name: 'Sending back the restless', gmOnly: false, kind: 'matrix', description: 'Roll d20 and reach the number.', columns: ['1 HD', '2 HD', '3 HD'], rows: [{ level: '1-2', results: ['7', '10', '13'] }, { level: '3+', results: ['S', '5', '9'] }] },
    });
    line('bell', 'Heron bell', { pinned: false, item_data: { abilities: [ability('Call the tide', 2)] } });
    play.pins = ['Beacon call', 'Eel grip', 'Fen whisper', 'Tide count', TURNING, ITEM_POWER].map(trait);
    play.uses_spent = { 'Beacon call': 5 };
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!, { at_hand_hidden: true });
    like.pinned = false;
    line('held', 'Reed torch', { ...torch, equipped: true, pinned: false });
    line('shield', 'Reed shield', { category: 'armour', equipped: true, pinned: false, item_data: { slot: 'shield', armour: { acBonus: 1 } } });
    line('charm', 'Heron charm', { at_hand_hidden: true });
  }
  if (flag === 'turning') {
    const note = {
      blocks: [
        { p: 'Ring the ferry bell three times and hold the lantern low over the water.' },
        { lead: 'The bell:', text: 'Without a bell, an iron pot will do, but the ferryman wants his toll twice.' },
        { list: ['8 or lower: The bell cracks.', '9–17: They stand on the bank until the oil runs dry, and the frogs fall silent with them.', '18 or higher: The ferryman takes them all.'] },
        { lead: 'The toll', text: 'Every bell costs a silver coin, dropped in the reeds. A warden who keeps it back hears the oars behind the boat for a month, and so does everyone who sleeps under the same roof.' },
        { lead: 'After dark on the long water:', text: 'Nobody rings alone.' },
      ],
    };
    (warden.data as { abilities: unknown[] }).abilities.push({ name: TURNING, note, source: 'p. 19', turningTableId: 'fen-calling', turning: { outcomes: ['stand', 'cross over'], uses: { count: 1, per: 'turn' } } });
    world.tables.library_entries.push({
      id: 'entry-left-calling', pack_id: 'pack-p1-fen', kind: 'table', pack_entry_id: 'fen-calling', name: 'The ferry bell',
      data: { id: 'fen-calling', name: 'The ferry bell', gmOnly: false, die: '3d8', rows: [{ min: 3, max: 17, result: 'Stand' }, { min: 18, max: 24, result: 'Cross over' }] },
    });
    play.pins = [spell('marsh-light'), trait(TURNING), trait('Steady flame')];
  }
  if (flag === 'flask') {
    line('oil', 'Oil flask', { ...OIL_FLASK });
    line('oil-held', 'Oil flask', { ...OIL_FLASK, pinned: false, equipped: true });
    line('vial', 'Blessed water (vial)', BLESSED_VIAL);
    line('held', 'Reed torch', { ...torch, equipped: true, pinned: false });
  }
  if (flag === 'long') {
    abilities(ability(LONG_POWER, 999));
    play.pins = [spell('lady-lanterns'), trait(LONG_POWER)];
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!, { name: LONG_SPEAR });
    line('draught', LONG_THING, { category: 'draught', qty: 999, stack: 999 });
    line('wand', LONG_WAND, { ...wand, charges_left: 999 });
  }
  if (flag === 'drawfail') {
    const ask = world.db.rpc.bind(world.db) as (...args: unknown[]) => unknown;
    const failing = (name: string, args?: { row_at?: number }, ...more: unknown[]) =>
      name === 'item_table' && args?.row_at !== undefined ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : ask(name, args, ...more);
    Object.assign(world.db, { rpc: failing });
  }
  if (flag === 'draw' || flag === 'drawlong' || flag === 'drawfail') {
    const long = flag === 'drawlong';
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-left-${id}`, pack_id: 'pack-p1-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
    const drawn = (id: string, name: string, table: Record<string, unknown>, words: string, more: Record<string, unknown> = {}) => {
      entry('table', `${id}-rows`, `${name}: rows`, { uses: ['treasure.itemUse'], source: 'p. 61', ...table });
      entry('item', id, name, { category: 'gear', refs: { tableId: `${id}-rows` }, description: words, source: 'p. 61' });
      line(id, name, { source_pack_id: 'pack-p1-fen', source_entry_id: id, item_data: { description: words, source: 'p. 61' }, ...more });
    };
    const cards = CARDS.map((name, i) => ({ key: `${long && i === 1 ? LONG_CARD : name} (${RANKS[i % 9]} of ${i < 9 ? 'cups' : 'oars'})`, result: i === 1 ? FERRYMAN : `${name} does what it says at once.` }));
    drawn('deck', long ? 'Deck of the drowned court that sits below the Seven Cairns' : 'Deck of the drowned court', { rows: cards }, 'Eighteen cards of oiled eelskin in a tin box. The faces move when nobody looks at them.');
    const row = (n: number) => ({ min: n, max: n, cells: [n === 1 ? LONG_CARD : `Reed knot ${n}`, `It holds for ${n} turns.`] });
    const bag = long
      ? { die: 'd100', columns: ['Pulled', 'What it does'], rows: Array.from({ length: 100 }, (_, i) => row(i + 1)) }
      : { die: 'd4', columns: ['Pulled', 'Weight'], rows: [{ min: 1, max: 2, cells: ['A wet boot (left)', 'Light'] }, { min: 3, max: 4, cells: ['A live eel', 'Heavy'] }] };
    drawn('bag', 'Bog bag', bag, 'Something in it moves.');
    drawn('veiled', 'Deck of drowned moons', { rows: cards }, 'Damp cards.', { name: 'Damp cards', identified: false });
  }
  if (flag === 'bent') {
    addThingConditions(world);
    const marked = (id: string, ...ids: ThingConditionId[]) =>
      Object.assign(world.tables.inventory_lines.find((l) => l.id === id)!, { conditions: ids.map((c) => ({ id: c, name: THING_CONDITIONS[c].name })) });
    marked('line-p1-spear', 'bent', 'waterlogged');
    marked('line-p1-knife', 'bent');
    marked('line-p1-coat', 'torn');
  }
  if (flag === 'popup' || flag === 'popuplong') {
    const long = flag === 'popuplong';
    const rules = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.kind === 'rulesSet')!.data as { itemQualities?: unknown[] };
    rules.itemQualities = [...(rules.itemQualities ?? []), { name: 'Brace', text: 'Set the butt in the mud against a charge, and the hit does double damage.' }];
    const spear = world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!;
    const grips = long
      ? [{ id: 'one', name: 'One hand, the shield arm free' }, { id: 'two', name: 'Two hands, braced on the causeway', damage: '1d8' }]
      : [{ id: 'one', name: 'One hand' }, { id: 'two', name: 'Two hands', damage: '1d8' }];
    // The pack's own spear is the line's words and figures too, so both change.
    const spearData = { ...(spear.item_data as object), weapon: { damage: '1d6', qualities: ['Melee', 'Brace', 'Long'], modes: { button: 'grip', list: grips } }, weaponTags: ['Melee'] };
    Object.assign(spear, { ...(long ? { name: LONG_SPEAR } : {}), item_data: spearData });
    world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-item-reed-spear')!.data = spearData;
    line('bow', 'Heron bow', { category: 'weapon', weight_coin: 30, equipped: true, pinned: false, item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d6', qualities: ['Missile'], modes: { button: 'quiver', list: [{ id: 'reed', name: 'Reed arrows', draws: { itemId: 'reed-arrows' } }, { id: 'bone', name: 'Bone arrows', draws: { itemId: 'bone-arrows' } }] } } } });
    line('reed-arrows', 'Reed arrows', { category: 'ammunition', qty: long ? 999 : 18, stack: 999, pinned: false, source_entry_id: 'reed-arrows' });
    line('bone-arrows', 'Bone arrows', { category: 'ammunition', qty: 3, stack: 20, pinned: false, source_entry_id: 'bone-arrows' });
    line('rod', 'Ember rod', { category: 'weapon', equipped: true, pinned: false, charges_left: 4, item_data: { slot: 'hand', weapon: { damage: '1d4', qualities: ['Melee'] }, charges: { initial: '2d4' }, description: 'The tip glows while a charge is in it.' } });
    line('draught', long ? LONG_THING : 'Moss draught', {
      category: 'draught', qty: long ? 999 : 2, stack: 999, source_pack_id: 'pack-p1-fen',
      item_data: { description: 'Bitter and green. The drinker breathes under water for a turn.', source: 'p. 41', ...(long ? { notes: 'It keeps for one winter in a stoppered flask, and for two if the flask is sunk under the ice of the weir and never opened by moonlight.' } : {}) },
    });
    line('wand', long ? LONG_WAND : 'Wand of reeds', { category: 'wand', charges_left: long ? 0 : 3, source_pack_id: 'pack-p1-fen', item_data: { ...wand.item_data, description: 'Point it, and reeds grow thick about one creature.', fields: { Range: '60 paces' }, source: 'p. 44' } });
    // Wielding the knife too gives the warning's card over its pop-up.
    world.tables.library_entries.push({ id: 'entry-left-crowded', pack_id: 'pack-p1-fen', kind: 'hook', pack_entry_id: 'warn-crowded', name: 'warn-crowded', data: { id: 'warn-crowded', name: 'warn-crowded', kind: 'warn', when: 'equip', test: 'item.id == "eel-knife" and equipped.hand != null', message: 'The hands are full.', offer: 'swap' } });
    line('spikes', 'Bog spikes', { qty: 12, stack: 20 });
  }
  if (flag === 'rule' || flag === 'rulelong') {
    const long = flag === 'rulelong';
    const type = world.tables.library_entries.find((e) => e.kind === 'lightType' && e.pack_entry_id === 'storm-lantern')!;
    if (long) {
      type.name = LONG_LANTERN;
      world.tables.inventory_lines.find((l) => l.id === 'line-p1-lantern')!.name = LONG_LANTERN;
    }
    type.data = {
      ...(type.data as object),
      notes: 'It lights 30 ft.',
      rule: {
        text: {
          blocks: [
            { lead: 'Light', text: 'A storm lantern casts light in a circle of 30 ft. Past it is dim light for 10 ft more, in which shapes can be seen but no words read.' },
            { lead: 'Oil', text: 'One flask of [[item:lamp-oil|lamp oil]] burns for 6 turns. A flask can be poured in while the lantern burns.' },
            { lead: 'Shutter', text: 'The bearer can close the shutter. A closed lantern gives no light, and its oil [[mark:b|still burns]].' },
            { list: ['In strong wind a storm lantern stays lit.', 'Under water it goes out.', 'Dropped, it goes out on a 1 or 2 on 1d6.'] },
            ...(long ? [{ table: { title: 'What the wind does', columns: ['Wind', 'The flame'], rows: [['Breeze', 'Stays lit'], ['Gale over the drowned causeway', 'Stays lit with the shutter closed, else it goes out on a 1 on 1d6'], ['Storm', 'Goes out']] } }] : []),
          ],
        },
        source: 'p. 41',
      },
    };
  }
  if (flag === 'notes' || flag === 'noteslong') {
    const long = flag === 'noteslong';
    const name = NOTED[flag];
    const foes = long ? 'the drowned bell-ringers of the Seven Cairns and all who answer them' : 'bog lurkers';
    Object.assign(warden.data as object, { weaponsAllowed: { mode: 'list', ids: ['reed-spear', 'eel-knife'], note: FORK_RULE }, armourAllowed: { types: ['heavy'], note: 'Wax will not stand near a keeper’s flame.' } });
    line('fork', name.fork, { category: 'weapon', equipped: true, pinned: false, item_data: { slot: 'hand', description: 'Three barbed tines on an ash pole.', weapon: { damage: '1d6', qualities: ['Melee'], bonusVs: [{ against: foes, bonus: 3 }, { against: foes, damage: 4 }] }, applies: { conditionId: 'reed-cut' } } });
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-coat')!, { name: name.coat, pinned: true });
    line('ring', name.ring, { category: 'ring', identified: false, appears_as: name.ring, noticed: long ? `${NOTICED} The hum stops when a bell rings, and starts again an hour after the last stroke has died away.` : NOTICED });
    line('lantern', name.lantern, { category: 'light', item_data: { lightTypeId: 'storm-lantern' } });
  }
}
