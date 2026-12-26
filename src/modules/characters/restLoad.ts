// The rest prompt's read (dec-8 piece D): the characters who went, with what the setting needs to work out their
// slots and powers, and their spells and spent uses (character_play). The app's NightRest.tsx works out the rest.
import type { Db } from '../../core/supabase.ts';
import { toCharacterRef, type CharacterRef } from './commands.ts';
import { readStanding, type PatronStanding } from './patronStanding.ts';
import { readPlay, type CharacterPlay } from './playState.ts';
import { booksOf, type SpellBookVolume } from './spellBook.ts';

/** One character as read for the rest prompt. */
export interface RestActor {
  ref: CharacterRef;
  name: string;
  level: number;
  classRef: string | null;
  raceRef: string | null;
  fields: unknown;
  creation: unknown;
  play: CharacterPlay;
  /** The lines they carry, for their items' powers (RC-10, #988). */
  items: HeldItem[];
  /** Their patron's standing (MP-1; no row: favoured), whose penalty cuts the spells the rest makes ready (MP-2). */
  standing: PatronStanding;
  /** Their spell books, whose lost ones' spells the rest does not bring back (#2204). */
  spellBooks: SpellBookVolume[];
}

/** The characters in the order given (those no longer readable left out); null if unreadable. */
export async function loadRestActors(db: Db, ids: readonly string[]): Promise<RestActor[] | null> {
  if (ids.length === 0) return [];
  const [actors, plays, held, standings] = await Promise.all([
    db.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status, name, level, classes, race_ref, fields, creation, spell_books(id, name, state, spells, place)').in('id', [...ids]),
    db.from('character_play').select('actor_id, prepared, uses_spent, ac_override, form_id, chosen, spells_cast, rested_once').in('actor_id', [...ids]),
    loadHeldItems(db, ids),
    db.from('patron_standings').select('actor_id, favoured, since, rolls, spells_a_day, other, why, atone').in('actor_id', [...ids]),
  ]);
  if (actors.error || plays.error || held === null || standings.error) return null;
  const standingRows = (standings.data ?? []) as Record<string, unknown>[];
  const rows = (actors.data ?? []) as Record<string, unknown>[];
  const playRows = (plays.data ?? []) as Record<string, unknown>[];
  return ids.flatMap((id) => {
    const r = rows.find((row) => row.id === id);
    if (!r) return [];
    const first = Array.isArray(r.classes) ? (r.classes[0] as { classRef?: unknown } | undefined) : undefined;
    return [
      {
        ref: toCharacterRef(r as Parameters<typeof toCharacterRef>[0]),
        name: String(r.name ?? ''),
        level: typeof r.level === 'number' ? r.level : 1,
        classRef: typeof first?.classRef === 'string' ? first.classRef : null,
        raceRef: typeof r.race_ref === 'string' ? r.race_ref : null,
        fields: r.fields,
        creation: r.creation,
        play: readPlay(playRows.find((p) => p.actor_id === id) ?? null),
        items: held.get(id) ?? [],
        standing: readStanding(standingRows.find((s) => s.actor_id === id) ?? null),
        spellBooks: booksOf(r.spell_books),
      },
    ];
  });
}

/** A carried line as an item's powers are read from it (`itemPowersOf`; RC-10, #988): its name and its details. */
export interface HeldItem {
  name: string;
  details: Record<string, unknown>;
}

/**
 * The lines each character carries, as their powers are read (RC-10, #988), by character id; a character with none is
 * absent. A player's one-off still waiting for the GM counts for nothing, so it gives no power. Null if unreadable.
 */
export async function loadHeldItems(db: Db, ids: readonly string[]): Promise<Map<string, HeldItem[]> | null> {
  const held = new Map<string, HeldItem[]>();
  if (ids.length === 0) return held;
  const { data, error } = await db.from('inventory_lines').select('actor_id, name, item_data, approval').in('actor_id', [...ids]);
  if (error) return null;
  for (const row of (data ?? []) as { actor_id: string | null; name: string | null; item_data: unknown; approval: string | null }[]) {
    if (!row.actor_id || row.approval === 'pending') continue;
    const details = row.item_data && typeof row.item_data === 'object' && !Array.isArray(row.item_data) ? (row.item_data as Record<string, unknown>) : {};
    held.set(row.actor_id, [...(held.get(row.actor_id) ?? []), { name: String(row.name ?? ''), details }]);
  }
  return held;
}

/** What one character carries, read once (review fixes B on PR 1009): the pack items' ids, for `requires.item`, and the
 * lines as their powers are read. */
export interface CarriedLines {
  /** The pack items carried, by the pack's item id (for `requires.item`). */
  ids: Set<string>;
  /** The lines as their powers are read (as `loadHeldItems` reads them): a one-off still waiting for the GM is left out. */
  held: HeldItem[];
}

/** One read of a character's lines that gives both answers; null if unreadable (cs-22). */
export async function loadCarriedLines(db: Db, actorId: string): Promise<CarriedLines | null> {
  const { data, error } = await db.from('inventory_lines').select('source_entry_id, name, item_data, approval').eq('actor_id', actorId);
  if (error) return null;
  const ids = new Set<string>();
  const held: HeldItem[] = [];
  for (const row of (data ?? []) as { source_entry_id: string | null; name: string | null; item_data: unknown; approval: string | null }[]) {
    if (typeof row.source_entry_id === 'string') ids.add(row.source_entry_id);
    if (row.approval === 'pending') continue;
    const details = row.item_data && typeof row.item_data === 'object' && !Array.isArray(row.item_data) ? (row.item_data as Record<string, unknown>) : {};
    held.push({ name: String(row.name ?? ''), details });
  }
  return { ids, held };
}
