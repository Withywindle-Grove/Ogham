// One-off items (M4b step 1d; docs/05), without the campaign setting "One-off items need approval", which went with #1825
// (ptb-26; supabase/migrations/20261229000060_plt10_1825_players_add_coin_and_items.sql). TEST project only; invented
// content.
//   Purpose:
//   1. A player's one-off counts at once, also in a campaign that still stores the old setting as on.
//   2. One that waited before the change is still the GM's to approve and edit; a player can do neither.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, approveItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const oneOff = (name: string) =>
  as(world.playerA, addItem, { carrier: wren(), item: { libraryEntryId: null, name, category: 'gear', weightCoin: 15, slots: null, stack: 1 }, qty: 1, howGot: 'found' });

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('one-off items', () => {
  it('count at once, whatever the campaign still stores of the old setting', async () => {
    const made = await oneOff('Mossy idol');
    expect(made.ok && made.value.approval).toBe('approved');
    const [row] = must(await world.admin.from('campaigns').select('settings').eq('id', world.campaignId));
    must(await world.admin.from('campaigns').update({ settings: { ...(row!.settings as object), oneOffApproval: true } }).eq('id', world.campaignId).select('id'));
    const again = await oneOff('Bent nail');
    expect(again.ok && again.value.approval).toBe('approved');
  });

  it('the GM can edit one that waited while approving it; a player can neither approve nor edit it', async () => {
    const waiting = { campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Odd pebble', category: 'gear', qty: 1, how_got: 'found', approval: 'pending' };
    const line = { id: must(await world.admin.from('inventory_lines').insert(waiting).select('id').single()).id as string, carrier: wren() };
    expect((await as(world.playerA, approveItem, { line, edits: { name: 'Gem', weightCoin: 0, slots: null } })).ok).toBe(false);
    const approved = await as(world.gm, approveItem, { line, edits: { name: 'Odd pebble of the fen', weightCoin: 2, slots: null } });
    expect(approved.ok && approved.value).toMatchObject({ name: 'Odd pebble of the fen', weightCoin: 2, approval: 'approved' });
  });
});
