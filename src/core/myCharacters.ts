// The signed-in player's own characters in one campaign, for their campaign page.
import type { Db } from './supabase.ts';
import { loadAlignments, withAlignment } from './alignments.ts';

export type Approval = 'draft' | 'pending' | 'approved' | 'rejected';

/**
 * A character's bonus hit points as kept on its row (pp-32): the amount, what granted them, the until-rest mark and the
 * end on the clock. Read through `bonusHpNow` (characters/hp.ts), which says none once the clock passes the end.
 */
export interface KeptBonusHp {
  bonus_hp: number | null;
  bonus_hp_source: unknown;
  bonus_hp_until_rest: boolean;
  bonus_hp_ends_at: number | null;
}

/** The four columns of a row read, none when a column is missing. */
export function keptBonusHpOf(row: { bonus_hp?: number | null; bonus_hp_source?: unknown; bonus_hp_until_rest?: boolean | null; bonus_hp_ends_at?: number | null }): KeptBonusHp {
  return { bonus_hp: row.bonus_hp ?? null, bonus_hp_source: row.bonus_hp_source ?? null, bonus_hp_until_rest: row.bonus_hp_until_rest === true, bonus_hp_ends_at: row.bonus_hp_ends_at ?? null };
}

/** One of a character's spell books as its row holds it (public.spell_books, MGT2, #996). */
export interface SpellBookRow {
  id: string;
  name: string;
  state: string | null;
  spells: unknown;
  place: number;
}
/** A spell the character failed to learn, and the level at which it may try again; null: never. */
export interface SpellFailure {
  spell: string;
  againAtLevel: number | null;
}
/** The books and the failed spells a character's row carries, where its reader may read them: the GM and its player. */
export interface BookRows {
  spell_books?: readonly SpellBookRow[] | null;
  spell_failures?: readonly { spell: string; again_at_level: number | null }[] | null;
}
/** Their columns, as a read of `actors` asks for them. */
export const BOOK_PARTS = 'spell_books(id, name, state, spells, place), spell_failures(spell, again_at_level)';

/**
 * A character's books in their order, and its failed spells. No book read (none there, or not this reader's to read):
 * `spellBooks` is left out, and the old list, `spellBook`, says what there is.
 */
export function spellBooksOfRow(row: BookRows): { spellBooks?: readonly SpellBookRow[]; spellFailures: SpellFailure[] } {
  const books = [...(row.spell_books ?? [])].sort((a, b) => a.place - b.place);
  return {
    ...(books.length > 0 ? { spellBooks: books } : {}),
    spellFailures: (row.spell_failures ?? []).map((f) => ({ spell: f.spell, againAtLevel: f.again_at_level })),
  };
}

export interface MyCharacter {
  id: string;
  campaignId: string;
  ownerType: 'user' | 'party' | 'gm';
  ownerUserId: string | null;
  approval: Approval;
  name: string;
  level: number;
  hpCurrent: number | null;
  hpMax: number | null;
  /** Bonus hit points as kept (pp-32); the hit points box shows them as its band (pp-33). */
  bonusHp?: KeptBonusHp;
  backstory: string;
  /** The GM's note when they sent it back. */
  reviewNote: string;
  /** The review sections the GM ticked when sending it back (B18). */
  reviewSections: string[];
  active: boolean;
  /** Removed from the campaign but kept; only the GM can restore it. */
  archived: boolean;
  /** The GM marked it dead (`character.die`, #1828); it stays readable. */
  dead: boolean;
  /** Values for the campaign's character fields, by key. */
  fields: unknown;
  portraitAssetId: string | null;
  companyId: string | null;
  /** From guided creation (M4b): the class (one in R1 screens), the race, how it was made, and fields edited by hand. */
  classRef: string | null;
  raceRef: string | null;
  creation: unknown;
  editedFields: string[];
  /** The spell book's spell ids (m5b-0c, cr-13) and the weapon skills picked, as stored: the creation review reads them. */
  spellBook: unknown;
  /** Its books, each with its state (MGT2, #996; `booksOf` and `spellsAtHand` read them); left out with none read. */
  spellBooks?: readonly SpellBookRow[];
  /** The spells it failed to learn. */
  spellFailures?: readonly SpellFailure[];
  weaponSkills: unknown;
  /** The expertise points spent (G-208, actors.expertise): the Expertise step and the review read them. */
  expertise?: unknown;
  /** The first class's XP (`classes[0].xp`, whole; 0 with none): the level notice reads it (LU9, #831). */
  xp?: number;
}

const COLUMNS =
  `id, campaign_id, owner_type, owner_user_id, approval, status, name, level, hp_current, hp_max, backstory, review_note, review_sections, fields, portrait_asset_id, company_id, created_at, classes, race_ref, creation, edited_fields, spell_book, weapon_skills, expertise, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at, ${BOOK_PARTS}` as const;

/** Oldest first. Null if they couldn't be loaded. */
export async function loadMyCharacters(db: Db, campaignId: string, userId: string): Promise<MyCharacter[] | null> {
  const [actors, member] = await Promise.all([
    db.from('actors').select(COLUMNS).eq('campaign_id', campaignId).eq('kind', 'pc').eq('owner_user_id', userId),
    db.from('members').select('active_actor_id').eq('campaign_id', campaignId).eq('user_id', userId).maybeSingle(),
  ]);
  if (actors.error || member.error) return null;
  const alignments = await loadAlignments(db, actors.data.map((a) => a.id));
  return myCharactersOf(actors.data, member.data?.active_actor_id ?? null, alignments);
}

/**
 * The characters as `loadMyCharacters` gives them, from its rows (or the campaign store's parts, perf P3d, #738): oldest
 * first, the active one marked, each alignment put back. Pure.
 */
export function myCharactersOf(rows: readonly MyCharacterRow[], activeId: string | null, alignments: ReadonlyMap<string, string>): MyCharacter[] {
  return [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((row) => toMyCharacter(row, row.id === activeId, alignments.get(row.id)));
}

/**
 * One character as its player's own screen reads it, whoever reads it: the GM's view as the player (tfg-1, page 32)
 * hosts the Player screen with it. Null if it couldn't be read or isn't there.
 */
export async function loadCharacter(db: Db, characterId: string): Promise<MyCharacter | null> {
  const actor = await db.from('actors').select(COLUMNS).eq('id', characterId).maybeSingle();
  if (actor.error || !actor.data) return null;
  const row = actor.data;
  const [member, alignments] = await Promise.all([
    row.owner_user_id ? loadActiveCharacterId(db, row.campaign_id, row.owner_user_id) : Promise.resolve(null),
    loadAlignments(db, [row.id]),
  ]);
  return toMyCharacter(row, member === row.id, alignments.get(row.id));
}

export type MyCharacterRow = {
  id: string; created_at: string; campaign_id: string; owner_type: string; owner_user_id: string | null; approval: string; status: string; name: string; level: number;
  hp_current: number | null; hp_max: number | null; backstory: string; review_note: string; review_sections: string[] | null; fields: unknown;
  portrait_asset_id: string | null; company_id: string | null; classes: unknown; race_ref: string | null; creation: unknown; edited_fields: string[] | null;
  spell_book: unknown; weapon_skills: unknown; expertise: unknown;
  bonus_hp?: number | null; bonus_hp_source?: unknown; bonus_hp_until_rest?: boolean | null; bonus_hp_ends_at?: number | null;
} & BookRows;

/** The first class's XP as a whole number; 0 with no class or none kept. */
function firstClassXp(classes: unknown): number {
  const xp = Array.isArray(classes) ? (classes[0] as { xp?: unknown } | undefined)?.xp : undefined;
  return typeof xp === 'number' && Number.isFinite(xp) ? Math.floor(xp) : 0;
}

function toMyCharacter(row: MyCharacterRow, active: boolean, alignment: Parameters<typeof withAlignment>[1]): MyCharacter {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    ownerType: row.owner_type as MyCharacter['ownerType'],
    ownerUserId: row.owner_user_id,
    approval: row.approval as Approval,
    name: row.name,
    level: row.level,
    hpCurrent: row.hp_current,
    hpMax: row.hp_max,
    backstory: row.backstory,
    reviewNote: row.review_note,
    reviewSections: row.review_sections ?? [],
    active,
    archived: row.status === 'archived',
    dead: row.status === 'dead',
    fields: withAlignment(row.fields, alignment),
    portraitAssetId: row.portrait_asset_id,
    companyId: row.company_id,
    classRef: Array.isArray(row.classes) && typeof (row.classes[0] as { classRef?: unknown } | undefined)?.classRef === 'string' ? ((row.classes[0] as { classRef: string }).classRef) : null,
    raceRef: row.race_ref,
    creation: row.creation,
    editedFields: row.edited_fields ?? [],
    spellBook: row.spell_book ?? [],
    ...spellBooksOfRow(row),
    weaponSkills: row.weapon_skills ?? [],
    expertise: row.expertise ?? {},
    bonusHp: keptBonusHpOf(row),
    xp: firstClassXp(row.classes),
  };
}

/** The id of the player's active character in the campaign; null with none, or if it couldn't be read. */
export async function loadActiveCharacterId(db: Db, campaignId: string, userId: string): Promise<string | null> {
  const member = await db.from('members').select('active_actor_id').eq('campaign_id', campaignId).eq('user_id', userId).maybeSingle();
  return member.error ? null : (member.data?.active_actor_id ?? null);
}

/**
 * Who sent this character back, and when (22-G5's author line): the GM's chosen name (null when they never chose one,
 * so the front of an email is never shown, nm-1) and the time of the newest send-back line in the log that was not
 * undone. Null with none, or if the log couldn't be read.
 */
export async function loadSentBackBy(db: Db, characterId: string): Promise<SentBackBy | null> {
  return (await sentBackLine(db, characterId))?.by ?? null;
}

export interface SentBackBy {
  name: string | null;
  at: string;
}

/** The character's columns that were written since it was sent back: as they were then, and as they are now. */
export interface SentBackChanges {
  was: Record<string, unknown>;
  now: Record<string, unknown>;
}

/**
 * Who sent this character back (`loadSentBackBy`), with what changed on it since, from the log: so a change made before
 * the player left, or on another device, is known (#672, sb-6). Null as there. Changes that can't be read count as none.
 */
export async function loadSentBack(db: Db, characterId: string): Promise<{ by: SentBackBy; changes: SentBackChanges } | null> {
  const line = await sentBackLine(db, characterId);
  if (!line) return null;
  const { data } = await db.from('events').select('before, after').eq('target_table', 'actors').eq('target_id', characterId).gt('seq', line.seq).order('seq', { ascending: true });
  const changes: SentBackChanges = { was: {}, now: {} };
  for (const { before, after } of (data ?? []) as { before: Record<string, unknown> | null; after: Record<string, unknown> | null }[]) {
    // The first line that holds a column says what it was.
    changes.was = { ...before, ...changes.was };
    changes.now = { ...changes.now, ...after };
  }
  return { by: line.by, changes };
}

async function sentBackLine(db: Db, characterId: string): Promise<{ by: SentBackBy; seq: number } | null> {
  const { data, error } = await db
    .from('events')
    .select('id, actor_user_id, after, created_at, seq, reverts_event_id')
    .eq('type', 'character.review')
    .eq('target_table', 'actors')
    .eq('target_id', characterId)
    .order('seq', { ascending: false });
  if (error || !data) return null;
  const rows = data as { id: string; seq: number; actor_user_id: string | null; after: Record<string, unknown> | null; created_at: string; reverts_event_id: string | null }[];
  const reverted = rows.length > 0 ? await db.from('events').select('reverts_event_id').in('reverts_event_id', rows.map((r) => r.id)) : null;
  const undone = new Set(((reverted?.data ?? []) as { reverts_event_id: string }[]).map((e) => e.reverts_event_id));
  const line = rows.find((r) => !r.reverts_event_id && !undone.has(r.id) && r.after?.approval === 'rejected');
  if (!line) return null;
  if (!line.actor_user_id) return { by: { name: null, at: line.created_at }, seq: line.seq };
  const profile = await db.from('profiles').select('display_name, named_at').eq('id', line.actor_user_id).maybeSingle();
  const named = !profile.error && profile.data && profile.data.named_at !== null ? profile.data.display_name.trim() : '';
  return { by: { name: named || null, at: line.created_at }, seq: line.seq };
}

/** Reads a typed HP max: blank means "not yet" (undefined); otherwise a whole number of at least 1, or null if it isn't one. */
export function parseHpMax(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 ? value : null;
}
