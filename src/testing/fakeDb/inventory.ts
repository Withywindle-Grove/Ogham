// The stand-in's copy of how a line is made from a pack entry (spec docs/specs/shared-scenarios.md, SC-F; arch3-1's split
// of fakeDb.ts, one file per module). Caught by src/testing/scenarios/itemFace.scenario.ts: the stand-in copied the entry
// whole and left the line identified, where the real rule makes a line that starts unidentified its face at its making
// (K22a; MG-4 ⚑ 1, #1034). The copies, the trigger private.copy_item_details and what it calls, checked by the
// function-lineage check (#1546):
// mirrors: private.copy_item_details from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
// mirrors: private.item_face_data from 20261226020620_fix_2047_face_parts.sql
// mirrors: private.face_keys from 20261226020620_fix_2047_face_parts.sql
// mirrors: private.late_parts from 20261226020620_fix_2047_face_parts.sql
// mirrors: private.face_category from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
// mirrors: private.is_magic from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
// mirrors: private.visible_part from 20261202150000_af_375_starts_unidentified.sql
// mirrors: private.starts_unidentified from 20261122100000_k22_unidentified_face.sql
// mirrors: private.is_masked from 20261202150000_af_375_starts_unidentified.sql
// mirrors: private.face_name from 20261122100000_k22_unidentified_face.sql
// mirrors: private.charges_hidden_for from 20261226000000_fix_1994_rules_set_option_off.sql
// mirrors: private.category_singular from 20261226000000_fix_1994_rules_set_option_off.sql
import { factFields, hiddenLabels, isMagicItem } from '../../modules/inventory/hiddenFacts.ts';
import { faceCategory } from '../../modules/inventory/playerFace.ts';
import type { PackEntry } from '../../modules/library/packFile.ts';
import { entryOptionSpec, specParts } from '../../modules/library/optionGate.ts';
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

/** private.face_keys (…_fix_2047_face_parts.sql): the parts of an item its face may hold. */
const FACE_KEYS: readonly string[] = [
  ...['id', 'category', 'weightCoin', 'slots', 'stack', 'bundle', 'container', 'fixedWeightCoin', 'weightEmpty', 'weightFull', 'unencumbering', 'treasure', 'animal', 'vehicle'],
  ...['looks', 'material', 'slot', 'hands', 'wornKind', 'weapon', 'armour', 'armourType', 'baseId', 'weaponTags', 'tags', 'qualities'],
  ...['usableBy', 'shareable', 'availability', 'forSale', 'lightTypeId', 'fuelItemId', 'fuel', 'consumed', 'food'],
  ...['fields', 'charges', 'truthPiece'],
];

/** private.late_parts (…_fix_2047_face_parts.sql): the readable parts that come once nothing of the item is hidden. */
export const lateParts = (data: Row): Row =>
  without(visiblePart(data), [...FACE_KEYS, 'name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs', 'noticed', 'unitName', 'pluralName', 'replaces', 'value', 'recharge']);

/** private.item_face_data: what a line that starts unidentified carries of its item, nothing of its truth. */
function itemFaceData(whole: Row): Row {
  const face = Object.fromEntries(Object.entries(visiblePart(whole)).filter(([key]) => FACE_KEYS.includes(key)));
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

/** The campaign's packs' copies of an option, each with its pack's stored choices. */
const optionCopies = (tables: Pick<ItemCopyTables, 'campaign_packs' | 'library_entries'>, campaign: unknown, option: string) =>
  tables.campaign_packs
    .filter((cp) => cp.campaign_id === campaign)
    .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'option' && e.pack_entry_id === option).map((e) => ({ data: isObject(e.data) ? e.data : {}, stored: isObject(cp.option_choices) ? cp.option_choices : {} })));

/**
 * private.option_spec_on: whether one of a spec's choices is made in the campaign; null when the database can't tell
 * (another pack's option, an add-on, an id two packs have, a choice the option doesn't list), and, as
 * private.option_spec_stray, when no pack holds the option while one still stores a choice for it.
 */
function optionOn(tables: Pick<ItemCopyTables, 'campaign_packs' | 'library_entries'>, campaign: unknown, spec: string): boolean | null {
  let unsure = false;
  for (const part of specParts(spec)) {
    const copies = optionCopies(tables, campaign, part.option);
    const unlisted = copies.some(({ data, stored }) => typeof stored[part.option] === 'string' && !(Array.isArray(data.choices) && data.choices.some((c) => isObject(c) && c.id === stored[part.option])));
    const stray = copies.length === 0 && tables.campaign_packs.some((cp) => cp.campaign_id === campaign && isObject(cp.option_choices) && part.option in cp.option_choices);
    if (part.pack || copies.length > 1 || unlisted || stray || copies.some(({ data }) => 'requires' in data || 'extends' in data || 'part' in data)) unsure = true;
    else if (copies[0] && (copies[0].stored[part.option] ?? copies[0].data.default) === (part.choice || 'on')) return true;
  }
  return unsure ? null : false;
}

/** private.set_hides_charges: what one rules set says of hiding charges, its optional rules read; null when nothing. */
function setHidesCharges(data: Row, on: (spec: string) => boolean | null): boolean | null {
  const at = (value: unknown, path: readonly string[]): unknown => path.reduce<unknown>((v, key) => (isObject(v) ? v[key] : undefined), value);
  const nested = (value: unknown): boolean => isObject(value) && ('byOption' in value || Object.values(value).some(nested));
  const steps = ['magicItems', 'charges', 'hidden'];
  const base = at(data, steps);
  const words: { base: boolean; counts: boolean | null; word: unknown; unread: boolean }[] =
    base === undefined ? [] : [{ base: true, counts: true, word: isObject(base) ? ('byOption' in base ? base.default : undefined) : base, unread: false }];
  for (const depth of [0, 1, 2, 3]) {
    const byOption = at(data, [...steps.slice(0, depth), 'byOption']);
    for (const [spec, value] of Object.entries(isObject(byOption) ? byOption : {})) {
      const path = steps.slice(depth);
      const word = at(value, path);
      const unread =
        (word !== undefined && typeof word !== 'boolean') ||
        nested(at(value, path.slice(0, 1))) ||
        path.some((_, i) => {
          const above = at(value, path.slice(0, i));
          return above !== undefined && !isObject(above);
        });
      if (word === undefined && !unread) continue;
      words.push({ base: false, counts: specParts(spec).some((part) => part.choice === '') ? null : on(spec), word, unread });
    }
  }
  const unsure = words.some((w) => w.counts === null || (w.counts && w.unread)) || words.filter((w) => w.counts && !w.base).length > 1;
  if (unsure) return words.some((w) => w.counts !== false && (w.unread || w.word === true));
  const said = words.filter((w) => w.counts && typeof w.word === 'boolean');
  return ((said.find((w) => !w.base) ?? said[0])?.word as boolean | undefined) ?? null;
}

/**
 * Of private.charges_hidden_for: whether the campaign's setting hides charges from their holder (homebrew's word first,
 * then the highest priority pack's); in doubt they are hidden (…_fix_1994_rules_set_option_off.sql).
 */
export function chargesHiddenIn(tables: ItemCopyTables & { packs: Row[]; campaign_pack_secrets?: Row[] }, campaign: unknown): boolean {
  const on = (spec: string) => optionOn(tables, campaign, spec);
  const homebrew = new Set(tables.packs.filter((p) => p.kind === 'homebrew').map((p) => p.id));
  const entries = tables.campaign_packs
    .filter((cp) => cp.campaign_id === campaign)
    .map((cp) => ({ packId: cp.pack_id, rank: [homebrew.has(cp.pack_id) ? 1 : 0, Number(cp.priority ?? 0)] as const }))
    .flatMap((pack) => tables.library_entries.filter((e) => e.pack_id === pack.packId && !e.removed).map((e) => ({ ...pack, e })))
    .map(({ e, ...pack }) => ({ ...pack, id: e.pack_entry_id, kind: e.kind, data: { ...(isObject(e.data) ? e.data : {}), ...((tables.library_entry_secrets.find((s) => s.id === e.id)?.data as Row | undefined) ?? {}) } as Row }));
  const above = (a: readonly [number, number], b: readonly [number, number]) => a[0] - b[0] || a[1] - b[1];
  const chosen = (tables.campaign_pack_secrets ?? []).some((s) => s.campaign_id === campaign && Object.keys((s.overrides as Row | undefined) ?? {}).some((key) => key.startsWith('rulesSet:')));
  const sets = entries
    .filter((e) => e.kind === 'rulesSet')
    .map((e) => ({ ...e, counts: entryOptionSpec(e.data) ? on(entryOptionSpec(e.data)) : true, hides: setHidesCharges(e.data, on) }))
    .filter((set) => set.counts !== false)
    .map((set) => ({ ...set, sure: set.counts === true && !('part' in set.data) && !chosen }));
  const patches = entries.filter((e) => e.kind === 'patch' && isObject(e.data.match) && e.data.match.kind === 'rulesSet' && on(String(e.data.byOption ?? '')) !== false).map((e) => e.data);
  const hidesByPatch = (path: string, value: unknown): boolean => {
    const steps = path.split('.').map((step) => step.trim());
    const field = ['magicItems', 'charges', 'hidden'];
    if (value === false && steps.join('.') === field.join('.')) return false;
    return (
      (steps[0] === 'byOption' && (steps.length < 3 || steps.includes('magicItems'))) ||
      (steps[0] === 'magicItems' && (steps.includes('byOption') || steps.includes('default'))) ||
      field.slice(0, steps.length).every((step, i) => steps[i] === step)
    );
  };
  if (patches.some((p) => isObject(p.change) && Object.entries(p.change).some(([path, value]) => hidesByPatch(path, value)))) return true;
  if (patches.some((p) => 'option' in p && p.option === null) && sets.some((set) => set.hides)) return true;
  // A higher pack's own copy of a set stands in place of this one.
  const winners = sets.filter((set) => !sets.some((up) => up.sure && up.id === set.id && up.packId !== set.packId && above(up.rank, set.rank) > 0));
  const saying = winners.filter((set) => set.hides || (set.sure && set.hides !== null)).sort((a, b) => above(b.rank, a.rank) || Number(b.hides) - Number(a.hides));
  return saying[0]?.hides ?? false;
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
