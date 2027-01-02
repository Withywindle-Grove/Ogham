// The stand-in's copy of how a player is sent a patch on a category of items: with the ids of the items it may be read
// for (#461). The rule itself is the app's (patchByItem, which the printed sheet uses too); what is told is read more
// plainly here: an item is told once the campaign holds an identified line of it (the database asks if anything is still hidden on the line).
// mirrors: private.patches_by_item from 20270102002130_patches_1788_left_over.sql
import { categoriesOf, patchByItem, type PatchedItem } from '../../modules/library/playersEntries.ts';
import { startsUnidentified, unidentifiedCategories } from './inventory.ts';

type Row = Record<string, unknown>;

/** For one campaign: a patch's data as its players are sent it, null where they are not, undefined for any other entry. */
export function patchesByItem(
  tables: Record<string, Row[]> & Parameters<typeof unidentifiedCategories>[0],
  campaign: unknown,
  itemOpen: (id: unknown) => boolean,
): (entry: Row) => Row | null | undefined {
  let items: PatchedItem[] | null = null;
  const read = (): PatchedItem[] => {
    const unidentified = unidentifiedCategories(tables, campaign);
    const packs = new Set((tables.campaign_packs ?? []).filter((cp) => cp.campaign_id === campaign).map((cp) => cp.pack_id));
    const told = (e: Row) =>
      (tables.inventory_lines ?? []).some((l) => l.campaign_id === campaign && l.source_pack_id === e.pack_id && l.source_entry_id === e.pack_entry_id && l.identified !== false);
    return (tables.library_entries ?? [])
      .filter((e) => e.kind === 'item' && packs.has(e.pack_id))
      .map((e) => {
        const whole = { ...((e.data ?? {}) as Row), ...((tables.library_entry_secrets?.find((s) => s.id === e.id)?.data ?? {}) as Row) };
        return { id: String(e.pack_entry_id), categories: categoriesOf(whole), shown: categoriesOf((e.data ?? {}) as Row), readable: itemOpen(e.pack_entry_id), masked: startsUnidentified(whole, unidentified) && !told(e) };
      });
  };
  return (entry) => (entry.kind === 'patch' ? patchByItem(entry.data, (items ??= read())) : undefined);
}
