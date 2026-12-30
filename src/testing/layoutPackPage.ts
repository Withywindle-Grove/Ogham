// What the character carries for the new Pack tab, on the layout page and in its tests (#1873; page 100), in place of the
// P1-like character's own things (`?p1=1&packPage=…`):
//   &packPage=1      100-P1's pack: three things worn and in hand, three loose, a backpack, a pouch and an empty sack
//   &packPage=full   100-P6's: the same, with a belt pouch that has no room left
//   &packPage=long  100-P3's: long names, 999 of a thing, a backpack past its limit, a quiver that counts; and in the rules
//                    (Add item, #1883) two long names, one of 999 to a bundle, magic armour whose base is chosen, more types
//   &packPage=slots  100-P1's things in a campaign that counts slots
//   &packPage=none   the same in a campaign that doesn't track the load
//   &packPage=armour the same by armour worn and treasure carried
//   &packPage=marks  what a row can say: two kinds of arrow and the bow that fires one, a thing that waits for the GM, a
//                    thing with a condition, an unknown wand, a tiny thing, a bag with no limit, a mule that is not carried
//   &packPage=over   100-P29: 100-P1's things and an idol too heavy to move with (#1874)
//   &packPage=limit  100-P25: the same idol, gauntlets that raise the limit, and a strength that moves it (#1885)
//   &packPage=limitlong `long` with those two and a second thing that raises the limit, of a long name (#1885)
//   &packPage=bare   nothing at all, and an empty purse (#1885)
//   &packPage=conditions  100-P9's: the setting has four conditions for things; the spear is bent and has a cracked shaft
//   &packPage=conditionslong  the same with long names and words, 999 of a stack, and a setting with fourteen
//   &packPage=worth  100-P1's, and what a thing is worth (#2224): a whistle its player made, a wand that costs coin, a vial
//                    never hidden with a long name, a ring whose truth is told, and one nobody knows (`UNKNOWN_RING`)
//   &packPage=held   100-P1's with long names and a held shield too: more in hand than two hands hold (#1876)
//   &packPage=flask  100-P1's with a flask of oil and a vial, gear that can be thrown as a weapon (Francis, 30 Dec 2026)
// The purse holds 12 gold and 30 silver; `long` 999 of each, `slots` nothing. By weight, each level has a figure for a turn
// and one for a round, and the setting has a rule named "Encumbrance" (#1885).
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';
import { BLESSED_VIAL, OIL_FLASK } from './layoutPlayerLeft.ts';

export const PACK_PAGE_FLAGS = ['1', 'full', 'long', 'slots', 'none', 'armour', 'marks', 'over', 'limit', 'limitlong', 'bare', 'conditions', 'conditionslong', 'held', 'worth', 'flask'] as const;
export type PackPageFlag = (typeof PACK_PAGE_FLAGS)[number];
export const isPackPageFlag = (flag: string | null): flag is PackPageFlag => PACK_PAGE_FLAGS.some((f) => f === flag);

export const LONG_COAT = 'Quilted coat of the marsh wardens, patched at both elbows';
/** The ring nobody knows (#2224): its truth, which the GM alone may read until it is told. */
export const UNKNOWN_RING = {
  id: 'still-pool', name: 'Ring of the still pool', category: 'magic-ring', slot: 'worn', appearsAs: 'Plain silver ring', startsUnidentified: true, weightCoin: 1,
  looks: 'A thin band of tarnished silver, cool to the touch.', description: 'The wearer walks on calm water as on wet sand.', value: { gp: 4173 },
};
export const LONG_VIAL = 'Lantern Warden’s green glass vial of calm air from the far marsh';
export const LONG_BEADS = 'Glass trade beads from the drowned market at the edge of the long fen';

const bag = (capacityCoin: number, capacitySlots: number) => ({ container: { capacityCoin, capacitySlots } });
// What the frames' pop-ups say (100-P5, P8, P26, P27).
const words = (description: string, page: number) => ({ description, source: `p. ${page}` });
const RATIONS = words('Smoked eel, hard bread and a twist of salt, wrapped in waxed cloth. One bundle feeds one person for one day, and keeps for two months if it stays dry.', 44);
const WAND = words('Reeds grow where the wand points, as tall as a door and as thick as a hedge. They stand until the next sunrise.', 58);
const BACKPACK = words('Waxed canvas on a frame of ash, with two straps and a flap that keeps the rain out.', 43);
const FROM_PACK = { source_pack_id: 'pack-p1-fen' };
const fires = (id: string, name: string) => ({ id, name, draws: { itemId: id } });

/**
 * The people the Give sheet offers on the new Pack tab (#1879; 100-P12), only with `&packParty=1|long`: the frame's five
 * friends, a hireling and an animal, in the character's campaign; `long` names one of them at length.
 */
export function addPackParty(world: FakeWorld, character: string, flag: string): void {
  const campaign = String(world.tables.actors.find((a) => a.id === character)!.campaign_id);
  const long = flag === 'long' ? 'Marisol Thistlewick-Fenhallow of the Lower Saltmarsh' : 'Corwin';
  for (const [name, kind] of [['Ash', 'pc'], ['Wren', 'pc'], [long, 'pc'], ['Dell', 'pc'], ['Fen', 'pc'], ['Tam', 'hireling'], ['Mutt', 'animal']] as const) {
    const id = world.addCharacter(campaign, name, {});
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { kind });
  }
}

const ROUNDS: Record<string, string> = { '120 paces': '120 paces (40 paces)', '80 paces': '80 paces (27 paces)', '40 paces': '40 paces (13 paces)' };
const ENCUMBRANCE = {
  id: 'fen-load', title: 'Encumbrance', rulesFor: 'gear',
  entries: [{ heading: 'What it weighs', source: 'Fen rules p. 21', text: 'All that a walker carries counts, coin and all. The heavier the load, the slower the step.' }],
};

/** The setting's rules as Load's pop-up reads them (#1885); `moved`: the strength's rows, and a strength of 16. */
function setLoadRules(world: FakeWorld, actor: Record<string, unknown>, moved: boolean): void {
  const entry = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-rules')!;
  const data = entry.data as { encumbrance: { coin: { tiers: { movement: string }[] } }; gmReference?: unknown[] };
  const { coin } = data.encumbrance;
  const tiers = coin.tiers.map((t) => ({ ...t, movement: ROUNDS[t.movement] ?? t.movement }));
  const scoreLimit = { ability: 'MUS', table: [{ min: 0, add: -100 }, { min: 9, add: 0 }, { min: 16, add: 50 }] };
  entry.data = { ...data, encumbrance: { ...data.encumbrance, coin: { ...coin, tiers }, ...(moved ? { scoreLimit } : {}) }, gmReference: [...(data.gmReference ?? []), ENCUMBRANCE] };
  if (moved) actor.fields = { ...(actor.fields as Record<string, unknown>), MUS: 16 };
}

/** The setting's conditions for things (100-P10). */
const CONDITIONS: Record<string, unknown>[] = [
  { id: 'bent', name: 'Bent', notes: '−1 to hit until a smith straightens it.', effects: { attack: -1 }, source: 'p. 45' },
  { id: 'broken', name: 'Broken', notes: 'It does not work. A smith repairs it in a week.', stopsWorking: true, endsWith: 'Mended', source: 'p. 45' },
  { id: 'damp', name: 'Damp', notes: 'A powder weapon misfires more often until it is dried.', endsWith: 'Dried', source: 'p. 46' },
  { id: 'rusted', name: 'Rusted', notes: '−1 to damage until it is cleaned with oil.', effects: { damage: -1 }, endsWith: 'Cleaned', next: 'broken', source: 'p. 46' },
];
export const LONG_CONDITION = 'Waterlogged through and through by the black marsh';
const LONG_RULE = 'It weighs twice as much until it has hung a whole day over a fire. A cord slips, a strap stretches, and every knot in it must be tied again before it holds. '.repeat(3).trim();

export function addPackPage(world: FakeWorld, character: string, flag: PackPageFlag): void {
  const actor = world.tables.actors.find((a) => a.id === character)!;
  const lantern = world.tables.inventory_lines.find((l) => l.id === 'line-p1-lantern')!;
  const long = flag === 'long' || flag === 'limitlong';
  const limit = flag === 'limit' || flag === 'limitlong';
  setLoadRules(world, actor, limit);
  const marks = flag === 'marks';
  const held = flag === 'held';
  world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.actor_id !== character);
  const line = (id: string, name: string, weight: number | null, more: Record<string, unknown> = {}, bagId: string | null = null) =>
    world.tables.inventory_lines.push({
      ...lantern, id: `line-pack-${id}`, name, category: 'gear', weight_coin: weight, slots: weight ? 1 : null, qty: 1, stack: 1, item_data: {}, equipped: false, pinned: false,
      container_line_id: bagId && `line-pack-${bagId}`, source_pack_id: null, source_entry_id: null, charges_left: null, ...more,
    });
  world.tables.purses = world.tables.purses.filter((p) => p.actor_id !== character);
  const coins = long ? { gp: 999, sp: 999 } : flag === 'slots' || flag === 'bare' ? {} : { gp: 12, sp: 30 };
  world.tables.purses.push({ id: 'purse-pack', campaign_id: actor.campaign_id, actor_id: character, location_id: null, coins, version: 1 });
  if (flag === 'bare') return;
  const worn = { category: 'armour', equipped: true, item_data: { slot: 'armour', armour: { type: 'light' } } };
  const spear = { category: 'weapon', equipped: true };
  const herons = { category: 'gem', item_data: { treasure: true } };

  line('coat', long ? LONG_COAT : 'Quilted coat', long ? 400 : 100, worn);
  if (long) line('spear', 'Long-hafted reed spear of the outer marsh', 60, { ...spear, pinned: true, item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d8' } } });
  else line('spear', held ? 'Long-hafted reed spear of the outer marsh' : 'Reed spear', 28, { ...spear, item_data: { slot: 'hand', weapon: { damage: '1d6' } } });
  // The lit lantern keeps its line, so the light that burns is this one.
  if (!long) world.tables.inventory_lines.push({ ...lantern, name: held ? 'Storm lantern of the seven drowned cairns' : 'Storm lantern', weight_coin: 20, slots: 1, equipped: true, pinned: false, container_line_id: null, item_data: { lightTypeId: 'storm-lantern', slot: 'hand' } });
  if (held) line('shield', 'Reed shield', 50, { category: 'armour', equipped: true, item_data: { slot: 'shield' } });

  line('knife', 'Eel knife', 8, { ...FROM_PACK, category: 'weapon', pinned: true, item_data: { slot: 'hand', source: 'p. 41', weapon: { damage: '1d4', qualities: ['Melee'] } } });
  line('pearls', 'River pearls', null, { ...herons, qty: 6, stack: 20 });
  line('wand', 'Wand of reeds', 4, { ...FROM_PACK, category: 'wand', pinned: true, item_data: { ...WAND, slot: 'hand', charges: { initial: '2d4' } }, charges_left: 3 });
  if (long || flag === 'armour') line('stone', 'The Lady of the Lanterns’ drowned stone', 120, herons);
  if (flag === 'over' || flag === 'limit') line('idol', 'Bronze idol of the eel mother', 1250, herons);
  if (limit) line('gauntlets', 'Gauntlets of the heron', 10, { category: 'armour', equipped: true, item_data: { slot: 'worn', carryBonus: 200 } });
  if (flag === 'limitlong') line('belt', 'Broad belt of the drowned ferrymen, three times mended', 12, { equipped: true, item_data: { slot: 'worn', carryBonus: 999 } });
  if (long) line('rushlights', 'Rushlights', null, { category: 'light', qty: 999, stack: 999, item_data: { lightTypeId: 'reed-torch' } });

  line('backpack', 'Backpack', 20, { ...FROM_PACK, item_data: { ...BACKPACK, ...bag(380, 8) } });
  line('rope', 'Coil of rope', 27, {}, 'backpack');
  line('rations', 'Dry rations', 5, { ...FROM_PACK, category: 'food', qty: 3, stack: 1, item_data: RATIONS }, 'backpack');
  line('draught', 'Moss draught', 3, { category: 'draught', qty: 2, stack: 1, pinned: true }, 'backpack');
  line('waterskin', 'Waterskin', 10, {}, 'backpack');
  if (flag === 'flask') {
    line('oil', 'Oil flask', 10, OIL_FLASK, 'backpack');
    line('vial', 'Blessed water (vial)', 10, BLESSED_VIAL, 'backpack');
  }
  if (long) line('pole', 'Iron-shod boat pole in three parts', 372, {}, 'backpack');
  line('pouch', 'Belt pouch', null, { item_data: bag(45, 1) });
  line('chalk', 'Chalk', null, marks ? { item_data: { unencumbering: true } } : {}, 'pouch');
  line('tinderbox', 'Tinderbox', null, {}, 'pouch');
  if (flag === 'full') line('weights', 'Lead weights', 5, { qty: 9, stack: 20 }, 'pouch');
  if (long || marks) {
    line('quiver', 'Quiver', null, { item_data: { container: { capacityCount: 24, holds: ['ammunition'] } } });
    line('arrows', 'Reed arrows', 1, { category: 'ammunition', qty: 18, stack: 20, source_entry_id: 'reed-arrows' }, 'quiver');
  }
  line('sack', 'Sack', 5, { item_data: marks ? { container: {} } : bag(220, 4) });

  if (long) {
    const listed = (id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-p1-fen', kind: 'item', pack_entry_id: id, name, data: { id, name, forSale: true, ...data } });
    listed('trade-beads', LONG_BEADS, { category: 'gear', bundle: 999, weightCoin: 1 });
    listed('drowned-stone', 'The Lady of the Lanterns’ drowned stone', { category: 'gem', treasure: true });
    listed('eelscale', 'Eelscale mail of the second warden', { category: 'magic-armour', slot: 'armour', weightCoin: 100, armour: { acBonus: 1, baseArmour: { choose: ['waxed-coat', 'bog-iron-coat'] } } });
    for (const [category, name] of [['animal', 'Fen mule'], ['draught', 'Moss draught'], ['vehicle', 'Reed punt'], ['wand', 'Wand of reeds'], ['clothing', 'Heron-feather cloak']] as const) listed(`listed-${category}`, name, { category });
  }
  if (marks) {
    line('bow', 'Heron bow', 30, { category: 'weapon', item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d6', modes: { button: 'quiver', list: [fires('reed-arrows', 'Reed arrows'), fires('bone-arrows', 'Bone arrows')] } } } });
    line('bone', 'Bone arrows', 1, { category: 'ammunition', qty: 4, stack: 20, source_entry_id: 'bone-arrows' }, 'quiver');
    line('charm', 'Eel-bone charm', 6, { approval: 'pending' });
    line('kettle', 'Copper kettle', 15, { conditions: [{ custom: true, id: 'condition-dented', name: 'Dented', words: 'It leaks at the seam.' }] });
    line('stick', 'Pale stick', 2, { category: 'wand', identified: false });
    line('mule', 'Fen mule', null, { category: 'animal', item_data: { animal: { name: 'Fen mule' } } });
  }

  if (flag === 'worth') {
    line('whistle', 'Bone whistle', 1, { item_data: { description: 'Carved from a heron’s wing bone.', madeValue: { gp: 2 } } });
    const wand = world.tables.inventory_lines.find((l) => l.id === 'line-pack-wand')!;
    wand.item_data = { ...(wand.item_data as Record<string, unknown>), value: { gp: 40 } };
    line('vial', LONG_VIAL, 1, { category: 'magic-misc', qty: 999, stack: 999, item_data: { description: 'Unstopped, it holds a breath of calm air for a short while.', value: { gp: 9999, sp: 999 } } });
    line('heron-ring', 'Ring of the quiet heron', 1, {
      category: 'magic-ring', appears_as: 'Tin ring', revealed_fields: ['magic', 'name'],
      item_data: { slot: 'worn', ...words('Birds take no fright at the one who wears it.', 61), value: { gp: 40 } },
    });
    const { id, name, category, appearsAs, looks, weightCoin } = UNKNOWN_RING;
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-p1-fen', kind: 'item', pack_entry_id: id, name, data: { ...UNKNOWN_RING } });
    // As the database stores it untold: its face, with the face's category (`private.item_face_data`).
    const face = category.replace('magic-', '');
    line(id, appearsAs, weightCoin, { ...FROM_PACK, library_entry_id: `entry-${id}`, source_entry_id: id, category: face, identified: false, appears_as: appearsAs, revealed_fields: [], version: 1, item_data: { id, category: face, slot: 'worn', weightCoin, looks } });
  }

  if (flag === 'conditions' || flag === 'conditionslong') {
    const many = flag === 'conditionslong';
    const more = !many ? [] : [
      { id: 'waterlogged', name: LONG_CONDITION, notes: LONG_RULE, endsWith: 'Dried out over a slow fire', stopsWorking: true, source: 'p. 46' },
      ...Array.from({ length: 9 }, (_, n) => ({ id: `worn-${n + 1}`, name: `Worn, ${n + 1} of 9`, notes: 'The edge is dull.' })),
    ];
    const seed = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen')!;
    for (const data of [...CONDITIONS, ...more]) {
      world.tables.library_entries.push({ ...seed, id: `condition-${String(data.id)}`, kind: 'condition', pack_entry_id: data.id, name: data.name, data: { ...data, appliesTo: 'item' } });
    }
    const the = (id: string) => world.tables.inventory_lines.find((l) => l.id === `line-pack-${id}`)!;
    the('spear').conditions = [
      many ? { id: 'waterlogged', name: LONG_CONDITION } : { id: 'bent', name: 'Bent' },
      { custom: true, id: 'condition-shaft', name: 'Cracked shaft', words: many ? 'Split near the head after the fall at the weir, bound with eel-skin, and sure to go at the next hard blow. '.repeat(2).trim() : 'Split near the head after the fall at the weir.' },
    ];
    if (many) Object.assign(the('rations'), { qty: 999 });
  }

  if (flag === 'slots' || flag === 'none' || flag === 'armour') {
    const campaign = world.tables.campaigns.find((c) => c.id === actor.campaign_id)!;
    campaign.settings = { ...(campaign.settings as Record<string, unknown>), encumbrance: { mode: flag === 'slots' ? 'slot' : flag } };
  }
}
