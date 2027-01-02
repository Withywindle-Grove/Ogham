// The type of a magic weapon (supabase/migrations/20270102002430_weapon_type_2812.sql; 07 `weapon.baseWeapon`, mb-1):
// one of its own choices, picked once by its player, after that only by the GM; armour's pick is as it was. Invented
// content.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, setBaseArmour, type CarrierRef, type InventoryLine, type ItemCopy } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const thing = (details: Record<string, unknown>): ItemCopy => ({ libraryEntryId: null, name: 'Quiet blade', category: 'magic-weapon', weightCoin: 60, slots: null, stack: 1, details });
const blade = () => thing({ slot: 'hand', weapon: { magicBonus: 1, baseWeapon: { choose: ['fen-sword', 'reed-cutter'] } } });
async function give(item: ItemCopy, baseArmourId?: string): Promise<InventoryLine> {
  const added = await as(world.gm, addItem, { carrier: wren(), item, qty: 1, howGot: 'given', ...(baseArmourId ? { baseArmourId } : {}) });
  if (!added.ok) throw new Error(added.message);
  return added.value;
}
const pick = (person: Person, line: InventoryLine, from: string | null, to: string) =>
  as(person, setBaseArmour, { line: { id: line.id, carrier: wren(), baseArmourId: from }, baseArmourId: to });
const kept = async (id: string) => must(await world.admin.from('inventory_lines').select('base_armour_id').eq('id', id))[0]!.base_armour_id;

beforeAll(async () => {
  world = await buildWorld();
});
afterAll(async () => {
  await tearDownWorld(world);
});

describe('the type of a magic weapon', () => {
  // Purpose: a pick is saved only when the weapon offers it, and is logged; after it a player can't change it, not even
  // straight in the table, and the GM can.
  it('is one of its own, once for the player, then the GM’s', async () => {
    const line = await give(blade());
    expect((await pick(world.playerA, line, null, 'marsh-bow')).ok).toBe(false);
    expect(await pick(world.playerA, line, null, 'fen-sword')).toMatchObject({ ok: true, value: { baseArmourId: 'fen-sword' } });
    expect(must(await world.admin.from('events').select('type').eq('target_id', line.id).eq('type', 'inventory.setBaseArmour'))).toHaveLength(1);
    const changed = await world.playerA.db.from('inventory_lines').update({ base_armour_id: 'reed-cutter' }).eq('id', line.id).select('id');
    expect(changed.error?.code).toBe('42501');
    expect(await kept(line.id)).toBe('fen-sword');
    expect((await pick(world.gm, line, 'fen-sword', 'reed-cutter')).ok).toBe(true);
    expect(await kept(line.id)).toBe('reed-cutter');
  });

  // Purpose: it can come with the thing as it is added (Add item's "Which base weapon?"), and only as one of its own types.
  it('can be given as the weapon is added', async () => {
    expect((await give(blade(), 'reed-cutter')).baseArmourId).toBe('reed-cutter');
    expect((await as(world.gm, addItem, { carrier: wren(), item: blade(), qty: 1, howGot: 'given', baseArmourId: 'marsh-bow' })).ok).toBe(false);
  });

  // Purpose: a weapon with no open type takes no pick, and a name from some other list on it is no choice.
  it('is refused on a weapon with a type of its own', async () => {
    const plain = await give(thing({ slot: 'hand', weapon: { damage: '1d8', modes: { choose: ['fen-sword'] } } }));
    expect((await pick(world.gm, plain, null, 'fen-sword')).ok).toBe(false);
    expect(await kept(plain.id)).toBeNull();
  });
});
