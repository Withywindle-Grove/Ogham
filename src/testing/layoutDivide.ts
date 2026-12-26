// The Party Stash and those who share it, for the new Divide on the layout page (#1882; page 100, 100-P20, Q20):
//   ?new=divide&coin=1&divided=six    100-P20's stash: six things, six who share, coin that does not go round; fenDies() on the window
//   &divided=two     two who share, and coin that goes round whole
//   &divided=eight   eight who share (two with one first letter, one Down) and one dead, long names, ×999, a thing with a
//                    condition, an unknown wand, coin past a thousand
//   &divided=things  things and no coin
//   &divided=coin    coin, and nothing else
//   &divided=empty   nothing at all
// On the window with each: purseUnread(), after which no purse can be read.
// Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

export const DIVIDED_FLAGS = ['six', 'two', 'eight', 'things', 'coin', 'empty'] as const;
export type DividedFlag = (typeof DIVIDED_FLAGS)[number];
export const isDividedFlag = (flag: string | null): flag is DividedFlag => DIVIDED_FLAGS.some((f) => f === flag);

/** `wren`: the character who looks. Ash is in the party already. */
export function addDivided(world: FakeWorld, campaign: string, owner: string, wren: string, flag: DividedFlag): void {
  const stash = `location-stash-${campaign}`;
  const actor = (id: string) => world.tables.actors.find((a) => a.id === id)!;
  const joins = (...names: string[]) => names.map((name) => world.addCharacter(campaign, name, { ownerId: owner }));
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-river-rules')!.data as Record<string, unknown>, { death: { at: 0 } });
  if (flag === 'eight') {
    actor(wren).name = 'Wren of the Lantern Wardens, Keeper of Fenmor';
    const [down, dead] = joins('Dell', 'Brannoch', 'Corwin', 'Fen', 'Marisol Thistlewick-Fenhallow of the Lower Saltmarsh', 'Sedge', 'Willow');
    Object.assign(actor(down!), { hp_current: 0, hp_max: 6 });
    actor(dead!).status = 'dead';
  } else if (flag !== 'two') {
    const fen = joins('Brannoch', 'Corwin', 'Dell', 'Fen').at(-1)!;
    // Fen dies while the pop-up is open.
    Object.assign(window, { fenDies: () => void (actor(fen).status = 'dead') });
  }

  const some = world.tables.inventory_lines[0]!;
  world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.location_id !== stash);
  let made = 0;
  const line = (name: string, category: string, qty = 1, more: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({
      ...some, id: `line-divided-${++made}`, campaign_id: campaign, actor_id: null, location_id: stash, name, category, qty, stack: qty, weight_coin: 10, item_data: {}, equipped: false, pinned: false,
      container_line_id: null, library_entry_id: null, source_pack_id: null, source_entry_id: null, charges_left: null, approval: 'approved', ...more,
    });
  if (flag === 'eight') {
    line('Glass trade beads from the drowned market at the edge of the long fen', 'gear', 999);
    line('Copper kettle', 'gear', 1, { conditions: [{ custom: true, id: 'condition-dented', name: 'Dented', words: 'It leaks at the seam.' }] });
    line('Pale stick', 'wand', 1, { identified: false });
  }
  if (flag !== 'coin' && flag !== 'empty') {
    line('Silver ewer', 'treasure', 1, { item_data: { treasure: true } });
    line('Marsh-glass beads', 'gear', 12);
    line('Coil of rope', 'gear');
    if (flag !== 'two') {
      line('Storm flasks', 'oil', 4);
      line('Lamp oil', 'gear', 6, { item_data: { lightTypeId: 'storm-lantern' } });
      line('Bolt of sailcloth', 'gear');
    }
  }

  Object.assign(window, { purseUnread: () => world.failTable('purses', 'The river took the line') });

  const coins = { six: { heron: 40, bit: 12 }, two: { heron: 40, bit: 12 }, eight: { crown: 12_480, heron: 999, bit: 1_204 }, things: {}, coin: { heron: 3 }, empty: {} }[flag];
  world.tables.purses = world.tables.purses.filter((p) => p.location_id !== stash);
  world.tables.purses.push({ id: 'purse-stash', campaign_id: campaign, actor_id: null, location_id: stash, coins, version: 1 });
}
