// What the campaigns using a pack still name of its entries by id in their own rows (#1985's follow-up), beside what
// their characters hold (`entryUses`): an Update that leaves such an entry out keeps it, marked removed, so nothing in
// play loses its rules (hard rule 4). Read only as a pack is saved (`keepOnSave`).
import type { Db } from '../../core/supabase.ts';
import { pickedListOf } from '../characters/spellListPick.ts';
import { weaponSkillsOf } from '../characters/weaponSkills.ts';
import { allRows } from './allRows.ts';

/** The rows whose `at` is the highest of their group: what stands now, not what stood before it. */
function newest<T>(rows: readonly T[], group: (row: T) => string, at: (row: T) => number | string): T[] {
  const top = new Map<string, number | string>();
  for (const row of rows) if (!top.has(group(row)) || at(row) > top.get(group(row))!) top.set(group(row), at(row));
  return rows.filter((row) => at(row) === top.get(group(row)));
}

/**
 * The entries these campaigns name, as "<kind>/<id>": the items they know, a shop's newest stock, what the GM set at a town's shop, a character's light
 * not burnt out and a group's newest camp (each light's type and fuel, its spell), the armour a line is made on, the tables of reminders and pins, this pack's
 * mentors, and the spell list and weapon skills picked at creation. Only a mentor stores its pack: the rest are bare
 * ids and count whatever the pack. Null if any part couldn't be read.
 */
export async function namedByCampaigns(db: Db, campaignIds: readonly string[], packId: string): Promise<ReadonlySet<string> | null> {
  if (campaignIds.length === 0) return new Set();
  const ids = [...campaignIds];
  const [known, stock, shops, lights, camps, bases, reminders, pins, mentors, actors] = await Promise.all([
    allRows((from, to) => db.from('known_items').select('campaign_id, item_id').in('campaign_id', ids).order('campaign_id').order('item_id').range(from, to)),
    allRows((from, to) => db.from('shop_stock').select('id, campaign_id, service_id, item_id, day').in('campaign_id', ids).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('town_shop_marks').select('id, item, value').in('campaign_id', ids).gt('item', '').eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('character_lights').select('id, type_id, fuel_item, spell_id').in('campaign_id', ids).is('out_at', null).order('id').range(from, to)),
    allRows((from, to) => db.from('camps').select('id, campaign_id, group_number, fire_type_id, fuel_item, created_at').in('campaign_id', ids).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('inventory_lines').select('id, base_armour_id').in('campaign_id', ids).gt('base_armour_id', '').order('id').range(from, to)),
    allRows((from, to) => db.from('reminders').select('id, table_id').in('campaign_id', ids).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('table_pins').select('id, table_id').in('campaign_id', ids).eq('undone', false).is('unpinned_at', null).order('id').range(from, to)),
    allRows((from, to) => db.from('mentors').select('id, entry_id').in('campaign_id', ids).eq('pack_id', packId).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('actors').select('id, creation, weapon_skills').in('campaign_id', ids).order('id').range(from, to)),
  ]);
  if (!known || !stock || !shops || !lights || !camps || !bases || !reminders || !pins || !mentors || !actors) return null;
  const stocked = newest(stock, (s) => `${s.campaign_id}/${s.service_id}`, (s) => s.day);
  const fires = newest(camps, (c) => `${c.campaign_id}/${c.group_number}`, (c) => c.created_at);
  const named: [string, (string | null)[]][] = [
    ['item', [...known, ...stocked].map((row) => row.item_id)],
    ['item', [...lights, ...fires].map((row) => row.fuel_item)],
    // A null value: the GM cleared it, so it names nothing.
    ['item', shops.map((mark) => (mark.value === null ? null : mark.item))],
    ['item', bases.map((line) => line.base_armour_id)],
    ['item', actors.flatMap((a) => weaponSkillsOf(a.weapon_skills).flatMap((skill) => (skill.other ? [] : [skill.itemId])))],
    ['spell', lights.map((l) => l.spell_id)],
    ['lightType', [...lights.map((l) => l.type_id), ...fires.map((c) => c.fire_type_id)]],
    ['table', [...reminders, ...pins].map((row) => row.table_id)],
    ['npc', mentors.map((m) => m.entry_id)],
    ['spellList', actors.map((a) => pickedListOf(a.creation))],
  ];
  return new Set(named.flatMap(([kind, entryIds]) => entryIds.flatMap((id) => (id ? [`${kind}/${id}`] : []))));
}
