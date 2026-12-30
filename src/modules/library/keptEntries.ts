// A removed entry still in use is kept, marked removed (ticket #316; spec supplement-import, "A removed entry kept,
// marked Off"; sp-16 F4/I3; ⚑ B-1 ruled A). When a pack's new version leaves out an entry that a character, a campaign's
// rule choice or a place made in play still uses, the import function keeps it, marked removed, instead of deleting it
// (hard rule 4); one no one uses goes, as before. Which entries are still used is found here, by the one stored-id
// reader (`entryUses`, #314) and the one rename lookup (`replacedBy`, `idsOfEntry`, #315): the database is told which
// to keep (`meta.keep`), never asked to read characters a second way.
import { isGm, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { allRows } from './allRows.ts';
import { readEntries, rowsOf } from './entryRead.ts';
import { entryUses, type UsesCampaign, type UsesCharacter } from './entryUses.ts';
import { namedByCampaigns } from './namedByCampaigns.ts';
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
 * still used by any id it goes by (its own, or an old one its `replaces` lists that no new entry has or claims). A class
 * kept so keeps the XP table and the spell lists it names too, where the new entries leave them out (#1985): without
 * them its character hears of no new level, and the list is gone for good. `alsoNamed`: the entries the campaigns' own
 * rows name (`namedByCampaigns`), in use as much. Pure.
 */
export function entriesToKeep(stored: readonly Entry[], incoming: readonly Entry[], world: UsesWorld, packId: string, alsoNamed: ReadonlySet<string> = new Set()): { kind: string; packEntryId: string }[] {
  const kept = new Set(incoming.map((e) => `${e.kind}/${e.packEntryId}`));
  const renamed = replacedBy(incoming);
  // An id the new version answers (its own entry, or a rename) is read there, not on the dropped entry.
  const answered = (key: string) => kept.has(key) || renamed.has(key);
  const dropped = stored.filter((e) => !answered(`${e.kind}/${e.packEntryId}`));
  const keysOf = new Map(dropped.map((e) => [e, idsOfEntry(e).map((id) => `${e.kind}/${id}`).filter((key, i) => i === 0 || !answered(key))]));
  const uses = entryUses([...new Set([...keysOf.values()].flat())], world, packId);
  const inUse = new Set(dropped.filter((e) => keysOf.get(e)!.some((key) => alsoNamed.has(key) || (uses.get(key) ?? []).length > 0)));
  const named = new Set([...inUse].filter((e) => e.kind === 'class').flatMap((e) => namedByClass(e.data)));
  return dropped.filter((e) => inUse.has(e) || keysOf.get(e)!.some((key) => named.has(key))).map((e) => ({ kind: e.kind, packEntryId: e.packEntryId }));
}

/** The XP table and the spell lists a class names, as "<kind>/<id>": one list or several to pick from, and its known spells' list. */
function namedByClass(klass: Record<string, unknown>): string[] {
  const casting = record(klass.spellcasting);
  const lists = [...(Array.isArray(casting.listId) ? casting.listId : [casting.listId]), record(casting.known).listId];
  const keys = [['xpTable', klass.xpTableId], ...lists.map((id) => ['spellList', id])] as const;
  return keys.flatMap(([kind, id]) => (typeof id === 'string' && id.trim() ? [`${kind as string}/${id.trim()}`] : []));
}

const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/**
 * What the campaigns using a pack hold (the owner's reads: the owner is the GM of each campaign the pack is attached
 * to): their characters' stored ids, field definitions, rule choices, places made in play, the items no character
 * carries and the conditions still on someone (a secret one's from the GM's own row: #1233). Null if any part
 * couldn't be read.
 */
export async function loadUsesWorld(db: Db, packId: string): Promise<UsesWorld | null> {
  // As loadPackUses (library.ts) reads them; read here, since library.ts saves through this file.
  const uses = await db.from('campaign_packs').select('campaign_id, campaigns(name)').eq('pack_id', packId);
  if (uses.error) return null;
  const using = uses.data.map((row) => ({ campaignId: row.campaign_id, campaignName: row.campaigns?.name ?? 'A campaign' }));
  if (using.length === 0) return { campaigns: [], characters: [] };
  const ids = using.map((u) => u.campaignId);
  const [actors, play, lines, fields, links, places, statuses, truths] = await Promise.all([
    allRows((from, to) => db.from('actors').select('id, campaign_id, name, classes, race_ref, spell_book, creation, fields').in('campaign_id', ids).order('id').range(from, to)),
    allRows((from, to) => db.from('character_play').select('actor_id, prepared, chosen').in('campaign_id', ids).order('actor_id').range(from, to)),
    allRows((from, to) => db.from('inventory_lines').select('id, campaign_id, actor_id, source_pack_id, source_entry_id').in('campaign_id', ids).order('id').range(from, to)),
    allRows((from, to) => db.from('field_definitions').select('id, campaign_id, key, label, type, from_list').in('campaign_id', ids).order('id').range(from, to)),
    db.from('campaign_packs').select('campaign_id, pack_id, option_choices').in('campaign_id', ids),
    allRows((from, to) => db.from('places').select('id, campaign_id, name, pack_id, pack_entry_id, undone').in('campaign_id', ids).order('id').range(from, to)),
    allRows((from, to) => db.from('character_statuses').select('id, campaign_id, condition_id').in('campaign_id', ids).is('ended_at', null).eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('status_hidden_parts').select('id, condition_id').in('campaign_id', ids).order('id').range(from, to)),
  ]);
  if (!actors || !play || !lines || !fields || links.error || !places || !statuses || !truths) return null;
  // A status from a secret condition names none where players read it; the GM's own row of it does (#1233).
  const secretly = new Map(truths.map((t) => [t.id, t.condition_id]));
  const campaigns: UsesCampaign[] = using.map((u) => ({
    id: u.campaignId,
    name: u.campaignName,
    fieldDefinitions: fields.filter((f) => f.campaign_id === u.campaignId).map((f) => ({ key: f.key, label: f.label, type: f.type, from: f.from_list })),
    packs: links.data
      .filter((l) => l.campaign_id === u.campaignId)
      .map((l) => ({ packId: l.pack_id, optionChoices: Object.fromEntries(Object.entries(record(l.option_choices)).map(([k, v]) => [k, String(v)])) as Choices })),
    places: places.filter((p) => p.campaign_id === u.campaignId).map((p) => ({ name: p.name, packId: p.pack_id, packEntryId: p.pack_entry_id, undone: p.undone })),
    stash: lines.filter((l) => l.campaign_id === u.campaignId && !l.actor_id).map((l) => ({ sourcePackId: l.source_pack_id, sourceEntryId: l.source_entry_id })),
    conditions: statuses.filter((s) => s.campaign_id === u.campaignId).flatMap((s) => s.condition_id ?? secretly.get(s.id) ?? []),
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
 * those already kept included, against the new ones and what the campaigns using it hold. A campaign that this person is not the GM of shows only
 * part of what it holds, and no error: then every entry left out is kept (#2035). Null if they couldn't be read.
 */
export async function keepOnSave(db: Db, user: CurrentUser, packId: string, incoming: readonly Entry[]): Promise<{ kind: string; pack_entry_id: string }[] | null> {
  const [stored, world] = await Promise.all([
    readEntries(db, { packIds: [packId], order: 'id', hidden: true }).then(rowsOf),
    loadUsesWorld(db, packId),
  ]);
  if (!stored || !world) return null;
  const ids = world.campaigns.map((c) => c.id);
  const named = ids.every((id) => isGm(user, id)) ? await namedByCampaigns(db, ids, packId) : new Set(stored.map((row) => `${row.kind}/${row.packEntryId}`));
  if (!named) return null;
  // A reminder names its table by the library row's id (the Scene's final review, N3).
  const held = new Set([...named, ...stored.filter((row) => named.has(`table/${row.id}`)).map((row) => `table/${row.packEntryId}`)]);
  const entries = stored.map((row) => ({ kind: row.kind, packEntryId: row.packEntryId, data: row.data }));
  return entriesToKeep(entries, incoming, world, packId, held).map((e) => ({ kind: e.kind, pack_entry_id: e.packEntryId }));
}
