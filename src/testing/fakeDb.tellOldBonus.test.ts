// The stand-in database tells the bonus of an old copy as the database does (#2208;
// supabase/migrations/20261230000100_fix_2208_old_bonus.sql). The real rule is proved on the database
// (supabase/tests/fix-2208-old-bonus.test.ts). Invented names only: Wren carries a Reed shield not yet known for what it is.
//   1. A figure that is the setting's with the bonus in it becomes the plain one beside the told bonus.
//   2. Any other figure stays.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand } from '../core/commands.ts';
import { tellItem } from '../modules/inventory/inventory.ts';
import { createFakeDb } from './fakeDb.ts';

/** The shield's armour block once its bonus is told, from what its copy held. */
async function toldArmour(acBonus: number) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', {});
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '2', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-shield', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'shield-07', name: 'Reed shield', data: { id: 'shield-07', name: 'Reed shield', category: 'gear', startsUnidentified: true, armour: { acBonus: 1, magicBonus: 1 } } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.inventory_lines.push({
    id: 'line-shield', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: 'entry-shield', name: 'Shield', category: 'gear', weight_coin: 10, slots: null, stack: 1, qty: 1,
    container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: { armour: { acBonus } }, source_pack_id: 'pack-fen', source_entry_id: 'shield-07',
    charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved',
    per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z', revealed_fields: [], identified: false,
  });
  world.signInAs(gm);
  const line = { id: 'line-shield', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: null, archived: false } };
  const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, { line, fact: 'bonus' });
  expect(done.ok).toBe(true);
  return (world.tables.inventory_lines.find((l) => l.id === 'line-shield')!.item_data as { armour: unknown }).armour;
}

describe('the stand-in counts a told bonus once on an old copy (#2208)', () => {
  it('a figure with the bonus in it becomes the plain one', async () => {
    expect(await toldArmour(2)).toEqual({ acBonus: 1, magicBonus: 1 });
  });
  it('any other figure stays', async () => {
    expect(await toldArmour(4)).toEqual({ acBonus: 4, magicBonus: 1 });
  });
});
