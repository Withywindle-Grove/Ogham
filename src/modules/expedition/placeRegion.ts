// The region of a place made from a pack's location (⚑ 7; #1963): the rules set's region whose encounter table the
// location's own encounter check names. Read once, when the place is made (placeFromPack.ts); the place keeps it. Pure.
import { isAllowedKey } from '../library/campaignAllowed.ts';
import { resolveRules } from '../library/options.ts';
import type { CampaignSetting } from '../library/settingInPlay.ts';

/** A region's table as the campaign's packs name it. */
interface RegionalTable {
  /** The highest rules set's naming, which a `tableRef` is matched with, and the pack whose table it is (#1963). */
  tableId: string;
  packId: string;
  /** What the other rules sets name for the region. */
  others: Naming[];
}

interface Naming {
  tableId: string;
  packId: string;
}

interface RegionEntry {
  kind: string;
  data: Record<string, unknown>;
  packId?: string;
  packEntryId?: string;
  /** A table: the other packs that hold one with its id. */
  alsoIn?: readonly string[];
  /** A rules set another pack's copy beats in the stack: it adds no region, but still tells which table is its pack's. */
  beaten?: boolean;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
/** A `tableRef`'s table, without its pack: "reed-setting:marsh-beasts" is "marsh-beasts". */
const bareId = (ref: string): string => ref.slice(ref.indexOf(':') + 1);
const tableIdOf = (value: unknown): string => (isObject(value) ? text(value.tableId) : text(value));

/**
 * The region whose encounter tables this location's own encounter check names (⚑ 7): the key in the rules set's
 * `wildEncounters.regionalTables` whose table is the check's `tableRef` (with or without the pack's prefix), or its
 * `tableId`, a table of the place's own pack (`packId`; #1963): another pack's table with the same id is not it. The
 * highest rules set's naming is read first, then the others'. '' when the location names no table, or no region has it.
 */
export function regionOfPlace(data: Record<string, unknown>, regionalTables: Record<string, unknown> | undefined, packId = ''): string {
  const check = isObject(data.encounterCheck) ? data.encounterCheck : null;
  const ref = text(check?.tableRef);
  const own = text(check?.tableId);
  const regions = Object.entries(regionalTables ?? {});
  if (ref) {
    const bare = bareId(ref);
    return regions.find(([, value]) => tableIdOf(value) === ref || tableIdOf(value) === bare)?.[0] ?? '';
  }
  if (!own) return '';
  const isIts = (naming: unknown): boolean => isObject(naming) && naming.packId === packId && naming.tableId === own;
  const others = (value: unknown): unknown[] => (isObject(value) && Array.isArray(value.others) ? value.others : []);
  return (regions.find(([, value]) => isIts(value)) ?? regions.find(([, value]) => others(value).some(isIts)))?.[0] ?? '';
}

/**
 * The tables this place's own encounter check names beside its region's (`alsoTableRefs`; #2434): a place that lies in
 * two regions. Each by its table's id, without the pack's prefix, as `regionOfPlace` reads a `tableRef`; the first
 * region stays the place's. Read from the pack's place when a check runs, never stored.
 */
export function alsoTablesOf(data: Record<string, unknown> | undefined): string[] {
  const check = isObject(data?.encounterCheck) ? data.encounterCheck : null;
  const refs = Array.isArray(check?.alsoTableRefs) ? check.alsoTableRefs.map(text).filter(Boolean) : [];
  return [...new Set(refs.map(bareId))];
}

/** A hex's encounter tables, as a check's situation names them: its region's ('' when the rules sets name none), and the other regions' beside it. */
export interface HexTables {
  region: string;
  alsoRegionTables: string[];
  /** Its terrain, which brings its own table and the chance; null when the hex names none. */
  terrainId: string | null;
}

/** The tables of a hex, and the terrain its odds come from, from its entry in the pack (#2805). */
export function hexTablesOf(hex: { packId: string; data: Record<string, unknown> }, regionalTables: Record<string, unknown> | undefined): HexTables {
  return { region: regionOfPlace(hex.data, regionalTables, hex.packId), alsoRegionTables: alsoTablesOf(hex.data), terrainId: text(hex.data.terrain) || null };
}

/**
 * The regional tables the campaign's rules sets name, lowest rules set first, merged (a later one's region wins the
 * same key), each with the pack of its table (#1963): the rules set's own pack when it holds the table, else the pack
 * whose copy the stack keeps (a homebrew rules set may name the setting's table).
 */
export function regionalTablesOf(entries: readonly RegionEntry[]): Record<string, RegionalTable> {
  const tables = new Map(entries.filter((e) => e.kind === 'table').map((e) => [e.packEntryId, e]));
  const packOf = (tableId: string, rulesPack: string): string => {
    const table = tables.get(tableId);
    return !table?.packId || table.alsoIn?.includes(rulesPack) ? rulesPack : table.packId;
  };
  const regionsOf = (entry: RegionEntry): [string, Naming][] => {
    const wild = isObject(entry.data.wildEncounters) ? entry.data.wildEncounters : null;
    return Object.entries(isObject(wild?.regionalTables) ? wild.regionalTables : {}).map(([region, value]) => {
      const tableId = tableIdOf(value);
      return [region, { tableId, packId: entry.packId ? packOf(tableId, entry.packId) : '' }];
    });
  };
  const rulesSets = entries.filter((e) => e.kind === 'rulesSet');
  const merged = new Map<string, RegionalTable>();
  for (const [region, naming] of rulesSets.filter((e) => !e.beaten).flatMap(regionsOf)) {
    const lower = merged.get(region);
    merged.set(region, { ...naming, others: lower ? [...lower.others, { tableId: lower.tableId, packId: lower.packId }] : [] });
  }
  for (const [region, naming] of rulesSets.filter((e) => e.beaten).flatMap(regionsOf)) merged.get(region)?.others.push(naming);
  return Object.fromEntries(merged);
}

/**
 * The regional tables from the campaign's setting: its rules sets as the options make them, each with its pack, and
 * the ones another pack's copy of the same id beats (a homebrew copy of the setting's), read by the same options; not
 * one its pack's newest version removed, or one the campaign doesn't allow.
 */
export function regionalTablesOfRulesSets(setting: Pick<CampaignSetting, 'rulesSetsByPack' | 'all' | 'ownEntries' | 'choices'> | null | undefined): Record<string, unknown> {
  if (!setting) return {};
  const winners = new Set(setting.all.filter((e) => e.kind === 'rulesSet').map((e) => `${e.packId} ${e.packEntryId}`));
  const beaten = (setting.ownEntries ?? []).filter(
    (e) => e.kind === 'rulesSet' && !e.removed && !(e.optionOff && isAllowedKey(e.optionOff)) && !winners.has(`${e.packId} ${e.packEntryId}`),
  );
  return regionalTablesOf([
    ...(setting.rulesSetsByPack ?? []).map((s) => ({ kind: 'rulesSet', packId: s.packId, data: s.rules })),
    ...beaten.map((e) => ({ kind: 'rulesSet', packId: e.packId, data: resolveRules(e.data, setting.choices), beaten: true })),
    ...setting.all.filter((e) => e.kind === 'table'),
  ]);
}
