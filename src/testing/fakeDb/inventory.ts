// The stand-in's copy of how a line is made from a pack entry (spec docs/specs/shared-scenarios.md, SC-F; arch3-1's split
// of fakeDb.ts, one file per module). Caught by src/testing/scenarios/itemFace.scenario.ts: the stand-in copied the entry
// whole and left the line identified, where the real rule makes a line that starts unidentified its face at its making
// (K22a; MG-4 ⚑ 1, #1034). The copies, the trigger private.copy_item_details and what it calls, checked by the
// function-lineage check (#1546):
// mirrors: private.copy_item_details from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
// mirrors: private.item_face_data from 20261226000420_fix_1995_face_charges.sql
// mirrors: private.face_category from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
// mirrors: private.is_magic from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
// mirrors: private.visible_part from 20261202150000_af_375_starts_unidentified.sql
// mirrors: private.starts_unidentified from 20261122100000_k22_unidentified_face.sql
// mirrors: private.is_masked from 20261202150000_af_375_starts_unidentified.sql
// mirrors: private.face_name from 20261122100000_k22_unidentified_face.sql
// mirrors: private.category_singular from 20261226000000_fix_1994_rules_set_option_off.sql
import { readChargeRules } from '../../modules/inventory/charges.ts';
import { factFields, hiddenLabels, isMagicItem } from '../../modules/inventory/hiddenFacts.ts';
import { faceCategory } from '../../modules/inventory/playerFace.ts';
import type { PackEntry } from '../../modules/library/packFile.ts';
import { rulesSetsInForce } from '../../modules/library/options.ts';
import { oneHiddenLabels } from './library.ts';

type Row = Record<string, unknown>;

/** The stand-in's tables the copy reads. */
export interface ItemCopyTables {
  library_entries: Row[];
  library_entry_secrets: Row[];
  campaign_packs: Row[];
}

export const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
/** SQL's btrim with no characters: spaces only. */
const btrim = (text: string) => text.replace(/^ +| +$/g, '');
const without = (row: Row, keys: readonly string[]): Row => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

/** private.visible_part: the entry with its gmOnly keys, gmOnly itself and startsUnidentified taken off. */
function visiblePart(data: Row): Row {
  if (!Array.isArray(data.gmOnly)) return without(data, ['startsUnidentified']);
  const out = without(data, [...(data.gmOnly as unknown[]).filter((k): k is string => typeof k === 'string'), 'gmOnly', 'startsUnidentified']);
  const labels = oneHiddenLabels(data);
  if (labels.length > 0) out.fields = without(data.fields as Row, labels);
  return out;
}

/** private.item_face_data: what a line that starts unidentified carries of its item, nothing of its truth. */
function itemFaceData(whole: Row): Row {
  const face = without(visiblePart(whole), ['name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs', 'noticed', 'unitName', 'pluralName', 'replaces', 'value']);
  for (const block of ['weapon', 'armour']) if (isObject(face[block])) face[block] = without(face[block] as Row, ['magicBonus', 'bonusVs']);
  if (isObject(face.fields)) face.fields = without(face.fields, [...hiddenLabels(whole), ...factFields(whole).map((f) => f.label)]);
  if (isObject(face.charges)) face.charges = {};
  if (typeof face.category === 'string' && isMagicItem(whole, face.category)) face.category = faceCategory(face.category);
  return face;
}

/** The item categories of the campaign's rules sets, the highest priority pack first. */
function campaignCategories(tables: ItemCopyTables, campaign: unknown): Row[] {
  return tables.campaign_packs
    .filter((cp) => cp.campaign_id === campaign)
    .sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0))
    .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'rulesSet'))
    .flatMap((r) => (isObject(r.data) && Array.isArray(r.data.itemCategories) ? (r.data.itemCategories as unknown[]).filter(isObject) : []));
}

/** The campaign's rules sets no option switches off (#1994), the highest priority pack first: each with its pack and row. */
export function setsInForce(tables: Pick<ItemCopyTables, 'campaign_packs' | 'library_entries'>, campaign: unknown): { packId: unknown; packEntryId: string; data: Row }[] {
  const packs = tables.campaign_packs
    .filter((cp) => cp.campaign_id === campaign)
    .sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0))
    .map((cp) => ({
      packId: cp.pack_id,
      choices: (cp.option_choices ?? {}) as Record<string, string>,
      entries: tables.library_entries
        .filter((e) => e.pack_id === cp.pack_id)
        .map((e) => ({ kind: e.kind, packEntryId: String(e.pack_entry_id), name: String(e.name ?? ''), data: isObject(e.data) ? e.data : {} }) as PackEntry),
    }));
  return rulesSetsInForce(packs).map(({ pack, entry }) => ({ packId: pack.packId, packEntryId: entry.packEntryId, data: entry.data }));
}

/** The item categories of those sets: what a category's word is read from. */
const categoriesInForce = (tables: ItemCopyTables, campaign: unknown): Row[] =>
  setsInForce(tables, campaign).flatMap(({ data }) => (Array.isArray(data.itemCategories) ? (data.itemCategories as unknown[]).filter(isObject) : []));

/** Of private.charges_hidden_for: whether the campaign's setting hides charges from their holder (homebrew's word first, then the highest priority pack's). */
export function chargesHiddenIn(tables: Pick<ItemCopyTables, 'campaign_packs' | 'library_entries'> & { packs: Row[] }, campaign: unknown): boolean {
  const homebrew = new Set(tables.packs.filter((p) => p.kind === 'homebrew').map((p) => p.id));
  const sets = setsInForce(tables, campaign);
  const first = [...sets.filter((s) => homebrew.has(s.packId)), ...sets.filter((s) => !homebrew.has(s.packId))];
  // readChargeRules takes the last word given.
  return readChargeRules(first.reverse().map((s) => s.data)).hidden;
}

/** private.starts_unidentified (private.is_masked over private.unidentified_categories). */
function startsUnidentified(whole: Row, categories: Row[]): boolean {
  if (whole.cursed === true) return true;
  if ([whole.weapon, whole.armour].some((b) => isObject(b) && typeof b.magicBonus === 'number' && b.magicBonus < 0)) return true;
  if (typeof whole.startsUnidentified === 'boolean') return whole.startsUnidentified;
  const category = typeof whole.category === 'string' ? whole.category : '';
  return categories.some((c) => c.unidentified === true && typeof c.id === 'string' && c.id === category);
}

/** private.face_name with private.category_singular: the look, else the category's word, else the category tidied, else "Item". */
function faceName(appears: string, category: string, categories: Row[]): string {
  if (btrim(appears)) return btrim(appears).slice(0, 200);
  const said = (c: Row, key: string) => (typeof c[key] === 'string' ? (c[key] as string).trim() : '');
  const named = categories.find((c) => c.id === category && (said(c, 'singular') || said(c, 'name')));
  if (named) return (said(named, 'singular') || said(named, 'name')).slice(0, 200);
  const tidy = category.replace(/[-_]/g, ' ').trim();
  return (tidy ? `${tidy.charAt(0).toUpperCase()}${tidy.slice(1)}` : 'Item').slice(0, 200);
}

/**
 * A new line as the database stores it: an item from the setting rules is copied from its entry (as its face when it
 * starts unidentified); a one-off keeps what it was given. Null where the database refuses it: not an item, or from
 * setting rules the campaign doesn't use.
 */
export function copyItemDetails(line: Row, tables: ItemCopyTables): Row | null {
  if (!line.library_entry_id) return line;
  const entry = tables.library_entries.find((e) => e.id === line.library_entry_id);
  if (!entry) return line;
  const used = tables.campaign_packs.some((cp) => cp.campaign_id === line.campaign_id && cp.pack_id === entry.pack_id);
  if (entry.kind !== 'item' || !used) return null;
  const data = (entry.data ?? {}) as Row;
  const whole: Row = { ...data, ...((tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined) ?? {}) };
  const number = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);
  const copied: Row = {
    ...line,
    item_data: data,
    name: entry.name,
    category: typeof data.category === 'string' ? data.category.slice(0, 60) : '',
    weight_coin: number(data.weightCoin),
    slots: number(data.slots),
    stack: number(data.stack) || 1,
    source_pack_id: entry.pack_id,
    source_entry_id: entry.pack_entry_id,
    // A bundle arrives as its units.
    ...(number(data.bundle) && Number(data.bundle) > 1 ? { per_units: data.bundle, name: typeof data.unitName === 'string' && data.unitName.trim() ? data.unitName.trim() : entry.name } : {}),
    revealed_fields: [],
  };
  const categories = campaignCategories(tables, line.campaign_id);
  // K22a: an item that starts unidentified arrives as its face; nothing of its truth is on the line.
  if (!startsUnidentified(whole, categories)) return { ...copied, identified: true, appears_as: '', noticed: '' };
  const appears = btrim(typeof whole.appearsAs === 'string' ? whole.appearsAs : '').slice(0, 200);
  // MG-4 ⚑ 1 (#1034): "That it's magic" is hidden, so the line carries the face's category, then the face's word as its name.
  const category = isMagicItem(whole, copied.category as string) ? faceCategory(copied.category as string) : (copied.category as string);
  const face = itemFaceData(whole);
  return {
    ...copied,
    // private.hide_face_charges (…_fix_1995_face_charges.sql): the count of a line that starts unidentified is the GM's.
    ...(isObject(face.charges) && (line.charges_left ?? null) === null ? { charges_hidden: true } : {}),
    identified: false,
    appears_as: appears,
    noticed: btrim(typeof whole.noticed === 'string' ? whole.noticed : '').slice(0, 2000),
    item_data: face,
    category,
    name: faceName(appears, category, categoriesInForce(tables, line.campaign_id)),
  };
}
