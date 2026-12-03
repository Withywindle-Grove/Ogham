// A removed entry still in use is kept, marked removed (ticket #316; spec supplement-import, "A removed entry kept,
// marked Off"; sp-16 F4/I3; ⚑ B-1 ruled A). When a pack's new version leaves out an entry that a character, a campaign's
// rule choice or a place made in play still uses, the import function keeps it, marked removed, instead of deleting it
// (hard rule 4); one no one uses goes, as before. Which entries are still used is found here, by the one stored-id
// reader (`entryUses`, #314) and the one rename lookup (`replacedBy`, `idsOfEntry`, #315): the database is told which
// to keep (`meta.keep`), never asked to read characters a second way.
import type { Db } from '../../core/supabase.ts';
import { allRows } from './allRows.ts';
import { entryUses, type UsesCampaign, type UsesCharacter } from './entryUses.ts';
import type { Choices } from './optionGate.ts';
import { replacedBy } from './replaces.ts';
import { idsOfEntry } from './stack.ts';

type Entry = { kind: string; packEntryId: string; data: Record<string, unknown> };

/** What the characters and campaigns using a pack hold, as `entryUses` reads them. */
export interface UsesWorld {
  campaigns: readonly UsesCampaign[];
  characters: readonly UsesCharacter[];
}

/**
 * The entries a save keeps, marked removed: of the pack's stored entries (those already kept included), each the new
 * entries leave out (not by its kind and id, nor as an old id one of them `replaces`: that is a rename) and that is
 * still used by any id it goes by (its own, or an old one its `replaces` lists that no new entry has or claims). Pure.
 */
export function entriesToKeep(stored: readonly Entry[], incoming: readonly Entry[], world: UsesWorld, packId: string): { kind: string; packEntryId: string }[] {
  const kept = new Set(incoming.map((e) => `${e.kind}/${e.packEntryId}`));
  const renamed = replacedBy(incoming);
  // An id the new version answers (its own entry, or a rename) is read there, not on the dropped entry.
  const answered = (key: string) => kept.has(key) || renamed.has(key);
  const dropped = stored.filter((e) => !answered(`${e.kind}/${e.packEntryId}`));
  const keysOf = new Map(dropped.map((e) => [e, idsOfEntry(e).map((id) => `${e.kind}/${id}`).filter((key, i) => i === 0 || !answered(key))]));
  const uses = entryUses([...new Set([...keysOf.values()].flat())], world, packId);
  return dropped.filter((e) => keysOf.get(e)!.some((key) => (uses.get(key) ?? []).length > 0)).map((e) => ({ kind: e.kind, packEntryId: e.packEntryId }));
}

const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/**
 * What the campaigns using a pack hold (the owner's reads: the owner is the GM of each campaign the pack is attached
 * to): their characters' stored ids, field definitions, rule choices and places made in play. Null if any part
 * couldn't be read.
 */
export async function loadUsesWorld(db: Db, packId: string): Promise<UsesWorld | null> {
  // As loadPackUses (library.ts) reads them; read here, since library.ts saves through this file.
  const uses = await db.from('campaign_packs').select('campaign_id, campaigns(name)').eq('pack_id', packId);
  if (uses.error) return null;
  const using = uses.data.map((row) => ({ campaignId: row.campaign_id, campaignName: row.campaigns?.name ?? 'A campaign' }));
  if (using.length === 0) return { campaigns: [], characters: [] };
  const ids = using.map((u) => u.campaignId);
  const [actors, play, lines, fields, links, places] = await Promise.all([
    allRows((from, to) => db.from('actors').select('id, campaign_id, name, classes, race_ref, spell_book, creation, fields').in('campaign_id', ids).order('id').range(from, to)),
    allRows((from, to) => db.from('character_play').select('actor_id, prepared, chosen').in('campaign_id', ids).order('actor_id').range(from, to)),
    allRows((from, to) => db.from('inventory_lines').select('id, actor_id, source_pack_id, source_entry_id').in('campaign_id', ids).order('id').range(from, to)),
    allRows((from, to) => db.from('field_definitions').select('id, campaign_id, key, label, type, from_list').in('campaign_id', ids).order('id').range(from, to)),
    db.from('campaign_packs').select('campaign_id, pack_id, option_choices').in('campaign_id', ids),
    allRows((from, to) => db.from('places').select('id, campaign_id, name, pack_id, pack_entry_id, undone').in('campaign_id', ids).order('id').range(from, to)),
  ]);
  if (!actors || !play || !lines || !fields || links.error || !places) return null;
  const campaigns: UsesCampaign[] = using.map((u) => ({
    id: u.campaignId,
    name: u.campaignName,
    fieldDefinitions: fields.filter((f) => f.campaign_id === u.campaignId).map((f) => ({ key: f.key, label: f.label, type: f.type, from: f.from_list })),
    packs: links.data
      .filter((l) => l.campaign_id === u.campaignId)
      .map((l) => ({ packId: l.pack_id, optionChoices: Object.fromEntries(Object.entries(record(l.option_choices)).map(([k, v]) => [k, String(v)])) as Choices })),
    places: places.filter((p) => p.campaign_id === u.campaignId).map((p) => ({ name: p.name, packId: p.pack_id, packEntryId: p.pack_entry_id, undone: p.undone })),
  }));
  const characters: UsesCharacter[] = actors.map((a) => {
    const row = play.find((p) => p.actor_id === a.id);
    return {
      id: a.id,
      campaignId: a.campaign_id,
      name: a.name,
      classes: a.classes,
      raceRef: a.race_ref,
      spellBook: a.spell_book,
      play: row ? { prepared: row.prepared, chosen: row.chosen } : null,
      creation: a.creation,
      fields: a.fields,
      items: lines.filter((l) => l.actor_id === a.id).map((l) => ({ sourcePackId: l.source_pack_id, sourceEntryId: l.source_entry_id })),
    };
  });
  return { campaigns, characters };
}

/**
 * The entries a save of this pack keeps, marked removed (what `import_pack` takes as `meta.keep`): its stored entries,
 * those already kept included, against the new ones and what the campaigns using it hold. Null if they couldn't be read.
 */
export async function keepOnSave(db: Db, packId: string, incoming: readonly Entry[]): Promise<{ kind: string; pack_entry_id: string }[] | null> {
  const [stored, world] = await Promise.all([
    allRows((from, to) => db.from('library_entries').select('id, kind, pack_entry_id, data').eq('pack_id', packId).order('id').range(from, to)),
    loadUsesWorld(db, packId),
  ]);
  if (!stored || !world) return null;
  const entries = stored.map((row) => ({ kind: row.kind, packEntryId: row.pack_entry_id, data: record(row.data) }));
  return entriesToKeep(entries, incoming, world, packId).map((e) => ({ kind: e.kind, pack_entry_id: e.packEntryId }));
}
