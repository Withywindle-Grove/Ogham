// The Player tab on the campaign store (perf P4, #728; docs/specs/performance-store.md, The read functions and Moving
// the screens): public.player_tab_for_players read once for what only the Player tab reads (its character's sheet, the
// campaign's fields and companies, the sheet changes, the Carrying treasure switches), each part's rows turned into
// what the screen parts use by the same pure readers their own reads use (one copy each), once per answer.
//
// What the Scene's read already sends (the play row, the lines, the stashes, the characters by name, the lights) is
// not read again: the tab takes it from the Scene's slice (public.scene_for_players, perf P3b), which every tab of a
// player's own screen keeps. Outside the store (pa-9, ⚑ 14): the setting rules, the campaign's settings column, the
// portrait's file and the log.
//
// On the store: a player's own Player tab. Not on it in this loop (⚑ 17): the GM's own character and his view as a
// player (the answer has no part when someone is named).
import { sheetCharacterOf, type SheetCharacter } from '../core/characterSheet.ts';
import { companiesOf, type Company } from '../core/companies.ts';
import type { Db } from '../core/supabase.ts';
import { treasureSwitchesOf, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { fieldDefinitionsOf, type FieldDefinition } from '../modules/characters/fields.ts';
import { readPlayerTabRows } from '../modules/characters/playerTabRead.ts';
import { sheetChangesOf, type SheetChange } from '../modules/characters/sheetChanges.ts';

/** The Player tab's own parts as the store holds them: each as its own read gives it (named for that read). */
export interface PlayerTab {
  /** The reader's role in the campaign as the database read it. */
  role: string;
  /** loadCharacterSheet, for each of the reader's own characters (a character not here reads as not found). */
  sheets: Map<string, SheetCharacter>;
  /** loadFieldDefinitions. */
  fields: FieldDefinition[];
  /** loadCompanies. */
  companies: Company[];
  /** loadSheetChanges for one character (its own, newest first). */
  changes: (actorId: string) => SheetChange[];
  /** loadTreasureSwitches. */
  treasure: Map<string, TreasureSwitch>;
}

type Rows = Record<string, unknown>[];

/** The answer of public.player_tab_for_players turned into the tab's parts, or null when it has none (someone named). Pure. */
export function playerTabOf(answer: { role?: unknown; parts?: unknown }): PlayerTab | null {
  const parts = (answer.parts && typeof answer.parts === 'object' ? answer.parts : {}) as Record<string, unknown>;
  if (!Array.isArray(parts.sheets)) return null;
  const rows = (name: string): Rows => (Array.isArray(parts[name]) ? (parts[name] as Rows) : []);
  const alignments = new Map(rows('alignments').map((row) => [String(row.actor_id), String(row.alignment)]));
  const changes = new Map<string, SheetChange[]>();
  for (const change of sheetChangesOf(rows('sheet_changes'))) changes.set(change.actorId, [...(changes.get(change.actorId) ?? []), change]);
  return {
    role: String(answer.role ?? ''),
    sheets: new Map(rows('sheets').map((row) => [String(row.id), sheetCharacterOf(row as unknown as Parameters<typeof sheetCharacterOf>[0], alignments.get(String(row.id)))])),
    fields: fieldDefinitionsOf(rows('field_definitions') as unknown as Parameters<typeof fieldDefinitionsOf>[0]),
    companies: companiesOf(rows('companies') as { id: string; name: string }[]),
    changes: (actorId) => changes.get(actorId) ?? [],
    treasure: treasureSwitchesOf(rows('treasure_switches') as { id: string; carrying_treasure: boolean | null }[]),
  };
}

/**
 * The store's read function for the Player tab (a StoreReader of src/core/campaignStore.ts): as the reader, nobody
 * named. Its refusal (⚑ 6) is 'refused'; an error, or an answer with no part, is no answer (null).
 */
export async function readPlayerTabForPlayers(db: Db, campaignId: string): Promise<{ value: PlayerTab; tick: number; kept: unknown } | 'refused' | null> {
  const read = await readPlayerTabRows(db, campaignId);
  if (read === null || read === 'refused') return read;
  const value = playerTabOf(read.value);
  // The device copy keeps the rows as sent (DC2, #886): the value holds a function, which IndexedDB can't keep.
  return value ? { value, tick: read.tick, kept: read.value } : null;
}
/** The Player tab again from the device copy's rows (DC2, #886). */
readPlayerTabForPlayers.fromKept = (kept: unknown): PlayerTab | null => (kept && typeof kept === 'object' ? playerTabOf(kept as { role?: unknown; parts?: unknown }) : null);
