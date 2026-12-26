// What the character carries for the new Pack tab, on the layout page and in its tests (#1873; page 100), in place of the
// P1-like character's own things (`?new=pack&p1=1&packPage=…`):
//   &packPage=1      100-P1's pack: three things worn and in hand, three loose, a backpack, a pouch and an empty sack
//   &packPage=full   100-P6's: the same, with a belt pouch that has no room left
//   &packPage=long   100-P3's: long names, 999 of a thing, a backpack past its limit, a quiver that counts
//   &packPage=slots  100-P1's things in a campaign that counts slots
//   &packPage=none   the same in a campaign that doesn't track the load
//   &packPage=armour the same by armour worn and treasure carried
//   &packPage=marks  what a row can say: two kinds of arrow and the bow that fires one, a thing that waits for the GM, a
//                    thing with a condition, an unknown wand, a tiny thing, a bag with no limit, a mule that is not carried
//   &packPage=over   100-P29: 100-P1's things and an idol too heavy to move with (#1874)
// The purse holds 12 gold and 30 silver; `long` 999 of each, `slots` nothing.
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

export const PACK_PAGE_FLAGS = ['1', 'full', 'long', 'slots', 'none', 'armour', 'marks', 'over'] as const;
export type PackPageFlag = (typeof PACK_PAGE_FLAGS)[number];
export const isPackPageFlag = (flag: string | null): flag is PackPageFlag => PACK_PAGE_FLAGS.some((f) => f === flag);

export const LONG_COAT = 'Quilted coat of the marsh wardens, patched at both elbows';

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

export function addPackPage(world: FakeWorld, character: string, flag: PackPageFlag): void {
  const actor = world.tables.actors.find((a) => a.id === character)!;
  const lantern = world.tables.inventory_lines.find((l) => l.id === 'line-p1-lantern')!;
  const long = flag === 'long';
  const marks = flag === 'marks';
  world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.actor_id !== character);
  const line = (id: string, name: string, weight: number | null, more: Record<string, unknown> = {}, bagId: string | null = null) =>
    world.tables.inventory_lines.push({
      ...lantern, id: `line-pack-${id}`, name, category: 'gear', weight_coin: weight, slots: weight ? 1 : null, qty: 1, stack: 1, item_data: {}, equipped: false, pinned: false,
      container_line_id: bagId && `line-pack-${bagId}`, source_pack_id: null, source_entry_id: null, charges_left: null, ...more,
    });
  world.tables.purses = world.tables.purses.filter((p) => p.actor_id !== character);
  const coins = long ? { gp: 999, sp: 999 } : flag === 'slots' ? {} : { gp: 12, sp: 30 };
  world.tables.purses.push({ id: 'purse-pack', campaign_id: actor.campaign_id, actor_id: character, location_id: null, coins, version: 1 });
  const worn = { category: 'armour', equipped: true, item_data: { slot: 'armour', armour: { type: 'light' } } };
  const spear = { category: 'weapon', equipped: true };
  const herons = { category: 'gem', item_data: { treasure: true } };

  line('coat', long ? LONG_COAT : 'Quilted coat', long ? 400 : 100, worn);
  if (long) line('spear', 'Long-hafted reed spear of the outer marsh', 60, { ...spear, pinned: true, item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d8' } } });
  else line('spear', 'Reed spear', 28, { ...spear, item_data: { slot: 'hand', weapon: { damage: '1d6' } } });
  // The lit lantern keeps its line, so the light that burns is this one.
  if (!long) world.tables.inventory_lines.push({ ...lantern, name: 'Storm lantern', weight_coin: 20, slots: 1, equipped: true, pinned: false, container_line_id: null, item_data: { lightTypeId: 'storm-lantern', slot: 'hand' } });

  line('knife', 'Eel knife', 8, { ...FROM_PACK, category: 'weapon', pinned: true, item_data: { slot: 'hand', source: 'p. 41', weapon: { damage: '1d4', qualities: ['Melee'] } } });
  line('pearls', 'River pearls', null, { ...herons, qty: 6, stack: 20 });
  line('wand', 'Wand of reeds', 4, { ...FROM_PACK, category: 'wand', pinned: true, item_data: { ...WAND, slot: 'hand', charges: { initial: '2d4' } }, charges_left: 3 });
  if (long || flag === 'armour') line('stone', 'The Lady of the Lanterns’ drowned stone', 120, herons);
  if (flag === 'over') line('idol', 'Bronze idol of the eel mother', 1250, herons);
  if (long) line('rushlights', 'Rushlights', null, { category: 'light', qty: 999, stack: 999, item_data: { lightTypeId: 'reed-torch' } });

  line('backpack', 'Backpack', 20, { ...FROM_PACK, item_data: { ...BACKPACK, ...bag(380, 8) } });
  line('rope', 'Coil of rope', 27, {}, 'backpack');
  line('rations', 'Dry rations', 5, { ...FROM_PACK, category: 'food', qty: 3, stack: 1, item_data: RATIONS }, 'backpack');
  line('draught', 'Moss draught', 3, { category: 'draught', qty: 2, stack: 1, pinned: true }, 'backpack');
  line('waterskin', 'Waterskin', 10, {}, 'backpack');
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

  if (marks) {
    line('bow', 'Heron bow', 30, { category: 'weapon', item_data: { slot: 'hand', hands: 2, weapon: { damage: '1d6', modes: { button: 'quiver', list: [fires('reed-arrows', 'Reed arrows'), fires('bone-arrows', 'Bone arrows')] } } } });
    line('bone', 'Bone arrows', 1, { category: 'ammunition', qty: 4, stack: 20, source_entry_id: 'bone-arrows' }, 'quiver');
    line('charm', 'Eel-bone charm', 6, { approval: 'pending' });
    line('kettle', 'Copper kettle', 15, { conditions: [{ custom: true, id: 'condition-dented', name: 'Dented', words: 'It leaks at the seam.' }] });
    line('stick', 'Pale stick', 2, { category: 'wand', identified: false });
    line('mule', 'Fen mule', null, { category: 'animal', item_data: { animal: { name: 'Fen mule' } } });
  }

  if (flag === 'slots' || flag === 'none' || flag === 'armour') {
    const campaign = world.tables.campaigns.find((c) => c.id === actor.campaign_id)!;
    campaign.settings = { ...(campaign.settings as Record<string, unknown>), encumbrance: { mode: flag === 'slots' ? 'slot' : flag } };
  }
}
