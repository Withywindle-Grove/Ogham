// What the Party Stash holds for its pop-up on the new Pack tab, on the layout page and in its tests (#1881; page 100,
// 100-P16 to P19): `?new=pack&p1=1&packPage=1&packStash=…`
//   &packStash=1      100-P16's stash: coin, four loose things (two of them stacks) and a chest with two things in it
//   &packStash=long   long names, 999 of a thing, coin of 999 and more, a chest past its limit, an unknown wand,
//                     a dented ewer
//   &packStash=empty  nothing at all
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

export const STASH_FLAGS = ['1', 'long', 'empty'] as const;
export type StashFlag = (typeof STASH_FLAGS)[number];
export const isStashFlag = (flag: string | null): flag is StashFlag => STASH_FLAGS.some((f) => f === flag);

export const LONG_BEADS = 'Glass trade beads from the drowned market at the edge of the long fen';

export function addStash(world: FakeWorld, character: string, flag: StashFlag): void {
  const campaign = String(world.tables.actors.find((a) => a.id === character)!.campaign_id);
  const stash = `location-stash-${campaign}`;
  const some = world.tables.inventory_lines[0]!;
  world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.location_id !== stash);
  world.tables.purses = world.tables.purses.filter((p) => p.location_id !== stash);
  const coins = { 1: { gp: 40, sp: 12 }, long: { gp: 12_480, sp: 999 }, empty: {} }[flag];
  world.tables.purses.push({ id: 'purse-pack-stash', campaign_id: campaign, actor_id: null, location_id: stash, coins, version: 1 });
  if (flag === 'empty') return;
  const line = (id: string, name: string, weight: number, more: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({
      ...some, id: `line-stash-${id}`, campaign_id: campaign, actor_id: null, location_id: stash, name, category: 'gear', weight_coin: weight, slots: 1, qty: 1, stack: 1, item_data: {}, equipped: false, pinned: false,
      container_line_id: null, library_entry_id: null, source_pack_id: null, source_entry_id: null, charges_left: null, approval: 'approved', version: 1, ...more,
    });
  const inChest = { container_line_id: 'line-stash-chest' };
  line('ewer', 'Silver ewer', 30, { category: 'treasure', source_pack_id: 'pack-p1-fen', item_data: { treasure: true, description: 'A tall ewer with a heron for a handle. The heron’s left eye is a chip of green glass.', source: 'p. 71' }, conditions: flag === 'long' ? [{ custom: true, id: 'condition-dented', name: 'Dented', words: 'It leaks at the seam.' }] : [] });
  line('beads', flag === 'long' ? LONG_BEADS : 'Marsh-glass beads', 1, { qty: flag === 'long' ? 999 : 12, stack: 1 });
  line('rope', 'Coil of rope', 27);
  line('flasks', 'Storm flasks', 10, { category: 'oil', qty: 4 });
  line('chest', flag === 'long' ? 'Iron-bound reed chest of the Lower Saltmarsh wardens' : 'Reed chest', 50, { item_data: { container: { capacityCoin: 500, capacitySlots: 8, weightEmpty: 50 } } });
  line('oil', 'Lamp oil', 10, { qty: 6, item_data: { lightTypeId: 'storm-lantern' }, ...inChest });
  line('sailcloth', 'Bolt of sailcloth', flag === 'long' ? 999 : 60, inChest);
  if (flag === 'long') line('stick', 'Pale stick', 2, { category: 'wand', identified: false });
}
