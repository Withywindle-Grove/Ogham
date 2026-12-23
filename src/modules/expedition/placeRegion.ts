// The region of a place made from a pack's location (⚑ 7; #1963): the rules set's region whose encounter table the
// location's own encounter check names. Read once, when the place is made (placeFromPack.ts); the place keeps it. Pure.
import type { CampaignSetting } from '../library/settingInPlay.ts';

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The region whose encounter tables this location's own encounter check names (⚑ 7): the key in the rules set's
 * `wildEncounters.regionalTables` whose table is the check's `tableRef` (with or without the pack's prefix). '' when
 * the location names no table, or no region has it.
 */
export function regionOfPlace(data: Record<string, unknown>, regionalTables: Record<string, unknown> | undefined): string {
  const check = isObject(data.encounterCheck) ? data.encounterCheck : null;
  const ref = text(check?.tableRef);
  if (!ref || !regionalTables) return '';
  const bare = ref.includes(':') ? ref.slice(ref.indexOf(':') + 1) : ref;
  const tableOf = (value: unknown) => (isObject(value) ? text(value.tableId) : text(value));
  const found = Object.entries(regionalTables).find(([, value]) => tableOf(value) === ref || tableOf(value) === bare);
  return found ? found[0] : '';
}

/** The regional tables the campaign's rules sets name, merged (a later rules set's region wins the same key). */
export function regionalTablesOf(entries: readonly { kind: string; data: Record<string, unknown> }[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const entry of entries) {
    if (entry.kind !== 'rulesSet') continue;
    const wild = isObject(entry.data.wildEncounters) ? entry.data.wildEncounters : null;
    if (isObject(wild?.regionalTables)) Object.assign(merged, wild.regionalTables);
  }
  return merged;
}

/** The regional tables from the campaign's setting: its rules sets as the options make them, each with its pack. */
export function regionalTablesOfRulesSets(setting: Pick<CampaignSetting, 'rulesSetsByPack' | 'all'> | null | undefined): Record<string, unknown> {
  return regionalTablesOf((setting?.rulesSetsByPack ?? []).map((s) => ({ kind: 'rulesSet', data: s.rules })));
}
