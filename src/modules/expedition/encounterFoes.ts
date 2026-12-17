// The foes on a waiting encounter's card (MT-2, #578; docs/specs/monsters-at-the-table.md, "D. Storage and commands";
// supabase/migrations/20261216230000_mt2_578_foes_storage.sql). No screen reads them yet (MT-3 to MT-7).
//   * The GM's picked kind is stored with the waiting encounter, for the row it was picked for: a row changed after the
//     pick hides it (pickedKindOf), and nothing is erased.
//   * Each foe is its own row: its kind (stat block id, pack, name as added), its number within the kind (carrying on
//     from the highest on the card, an undone foe's included), its maximum and current hit points (whole numbers, 0
//     allowed; no maximum: "Set max"), its eye (`shown`, shut when added; mdc-22) and `undone`. The GM's alone.
//   * The players read the shown foes through public.foes_for_players: name, number and the state word, worked out on
//     the server by the same rule as foeStateWord (mdc-15), never hit points (hard rule 5).
//   * Four commands, the GM's: encounter.pickKind, encounter.addFoes, encounter.foeHp, encounter.showFoe. Each Undo is
//     a reversing event; an add's Undo marks its foes undone (hard rule 4).
import { defineCommand, failed, fromError, isGm, ok, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { toWaitingEncounter, type WaitingEncounter } from './encounterPlay.ts';

/** The four words a shown foe can carry (mdc-15). */
export type FoeStateWord = 'Unhurt' | 'Hurt' | 'Badly hurt' | 'Down';
const WORDS: readonly FoeStateWord[] = ['Unhurt', 'Hurt', 'Badly hurt', 'Down'];

/**
 * A foe's state word, from its current and maximum hit points (mdc-15): no maximum (or no current), no word; 0, Down;
 * at or past the maximum, Unhurt; more than half, Hurt; half or less, Badly hurt. The database's
 * private.foe_state_word is the same rule; foeWordCases.ts pins both.
 */
export function foeStateWord(hp: number | null, hpMax: number | null): FoeStateWord | null {
  if (hpMax === null || hp === null) return null;
  if (hp <= 0) return 'Down';
  if (hp >= hpMax) return 'Unhurt';
  return hp * 2 > hpMax ? 'Hurt' : 'Badly hurt';
}

/** One foe on a card, as the GM reads it. */
export interface EncounterFoe {
  id: string;
  campaignId: string;
  encounterId: string;
  statBlockId: string;
  packId: string | null;
  /** The kind's name as added ("Mudling"). */
  kindName: string;
  /** Its number within the kind on the card (Mudling 2). */
  number: number;
  /** Null: no maximum ("Set max"). */
  hpMax: number | null;
  /** Null until a maximum is set or the Damage pad sets them. */
  hp: number | null;
  shown: boolean;
  undone: boolean;
  version: number;
}

/** One shown foe, as a player reads it (public.foes_for_players): never its hit points. */
export interface ShownFoe {
  id: string;
  statBlockId: string;
  kindName: string;
  number: number;
  word: FoeStateWord | null;
}

const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function toEncounterFoe(row: Record<string, unknown>): EncounterFoe {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    encounterId: String(row.encounter_id),
    statBlockId: String(row.stat_block_id ?? ''),
    packId: str(row.pack_id),
    kindName: String(row.kind_name ?? ''),
    number: whole(row.number) ?? 1,
    hpMax: whole(row.hp_max),
    hp: whole(row.hp),
    shown: row.shown === true,
    undone: row.undone === true,
    version: whole(row.version) ?? 1,
  };
}

export function toShownFoe(row: Record<string, unknown>): ShownFoe {
  return {
    id: String(row.id),
    statBlockId: String(row.stat_block_id ?? ''),
    kindName: String(row.kind_name ?? ''),
    number: whole(row.number) ?? 1,
    word: WORDS.includes(row.word as FoeStateWord) ? (row.word as FoeStateWord) : null,
  };
}

/**
 * The numbers the next `count` foes of a kind get on a card: carrying on from the highest of that kind there, an
 * undone foe's included; a gap is never filled. The database numbers them the same way (add_encounter_foes).
 */
export function nextFoeNumbers(foes: readonly Pick<EncounterFoe, 'statBlockId' | 'number'>[], statBlockId: string, count: number): number[] {
  const highest = foes.filter((f) => f.statBlockId === statBlockId).reduce((most, f) => Math.max(most, f.number), 0);
  return Array.from({ length: Math.max(0, count) }, (_, i) => highest + i + 1);
}

/** The name a pick keeps for the row it was picked for: the table's id and the row's range ("bog-things#3"). */
export const rowKeyOf = (tableId: string, roll: string): string => `${tableId}#${roll}`;

/**
 * The card's picked kind, while the row it was picked for is still the card's row (the hit's table and range); null
 * before a pick, before a row is picked, or once another row is picked (the old pick stays stored, hidden).
 */
export function pickedKindOf(encounter: WaitingEncounter, row: { tableId: string | null; roll: string | null }): { statBlockId: string; packId: string | null } | null {
  const kind = encounter.kind;
  if (!kind || !row.tableId || !row.roll) return null;
  return kind.row === rowKeyOf(row.tableId, row.roll) ? { statBlockId: kind.statBlockId, packId: kind.packId } : null;
}

/** The foes on one card, undone ones included (numbering reads them), by kind and number. Null if unreadable; a player reads none. */
export async function loadEncounterFoes(db: Db, encounterId: string): Promise<EncounterFoe[] | null> {
  const { data, error } = await db.from('encounter_foes').select('*').eq('encounter_id', encounterId).order('stat_block_id').order('number');
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map(toEncounterFoe);
}

/** The campaign's shown foes, as a player reads them: name, number and word. Null if unreadable. */
export async function loadShownFoes(db: Db, campaignId: string): Promise<ShownFoe[] | null> {
  const { data, error } = await db.rpc('foes_for_players', { campaign: campaignId });
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map(toShownFoe);
}

// Commands ---------------------------------------------------------------------------------------------------------

type CampaignTarget = { campaignId: string };
const gmOnly = (user: CurrentUser, target: CampaignTarget) => isGm(user, target.campaignId);

/** The words for hit points that aren't a whole number from 0 to 100000 (the database says the same). */
export const FOE_HP_REFUSED = 'Hit points are a whole number, 0 or more.';
const isFoeHp = (value: number | null) => value === null || (Number.isInteger(value) && value >= 0 && value <= 100000);

async function oneRow<T>(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, read: (row: Record<string, unknown>) => T): Promise<CommandResult<T>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(read(row)) : fromError({ code: '42501', message: '' });
}

const onFoe = (foe: EncounterFoe): ChangeTarget => ({ table: 'encounter_foes', id: foe.id });

/**
 * Pick one of a row's kinds (statBlockOneOf) for the row now picked on the card (m63-2). The GM's; Undo puts the old
 * pick back. `row` is rowKeyOf of the card's table and range.
 */
export const pickEncounterKind = defineCommand({
  name: 'encounter.pickKind',
  log: 'verbose',
  wrote: (input) => ({ table: 'waiting_encounters', id: input.encounter.id }),
  target: (input: { campaignId: string; encounter: WaitingEncounter; statBlockId: string; packId: string | null; row: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) =>
    oneRow(
      db.rpc('pick_encounter_kind', {
        encounter: input.encounter.id,
        stat_block: input.statBlockId,
        row_key: input.row,
        pack: input.packId ?? undefined,
        seen_version: input.encounter.version,
      }),
      toWaitingEncounter,
    ),
});

/**
 * Add foes of one kind to a card (F, m63-4): one maximum a foe (null: "Set max"), each foe's current hit points starting
 * at its maximum, its eye shut. Numbering carries on on the card. The GM's; Undo marks the foes it added undone.
 */
export const addEncounterFoes = defineCommand({
  name: 'encounter.addFoes',
  log: 'verbose',
  // The first foe it added holds its events (the add's Undo marks every foe of the request undone).
  wrote: (_input, foes: EncounterFoe[]) => (foes[0] ? onFoe(foes[0]) : null),
  target: (input: { campaignId: string; encounterId: string; statBlockId: string; packId: string | null; kindName: string; maxima: readonly (number | null)[] }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<EncounterFoe[]>> => {
    if (input.maxima.length === 0) return failed('Add at least one.');
    if (!input.maxima.every(isFoeHp)) return failed(FOE_HP_REFUSED);
    const { data, error } = await db.rpc('add_encounter_foes', {
      encounter: input.encounterId,
      stat_block: input.statBlockId,
      kind_name: input.kindName,
      maxima: [...input.maxima],
      pack: input.packId ?? undefined,
    });
    if (error) return fromError(error);
    const rows = (Array.isArray(data) ? data : [data]).filter(isRecord);
    return rows.length > 0 ? ok(rows.map(toEncounterFoe)) : fromError({ code: '42501', message: '' });
  },
});

/** A foe's current hit points (the Damage pad) or its maximum ("Set max"). The GM's; Undo puts the old value back. */
export const setFoeHp = defineCommand({
  name: 'encounter.foeHp',
  log: 'verbose',
  wrote: (_input, foe: EncounterFoe) => onFoe(foe),
  target: (input: { campaignId: string; foe: EncounterFoe; part: 'current' | 'max'; value: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input) => {
    if (!isFoeHp(input.value)) return failed<EncounterFoe>(FOE_HP_REFUSED);
    return oneRow(db.rpc('set_foe_hp', { foe: input.foe.id, part: input.part, value: input.value, seen_version: input.foe.version }), toEncounterFoe);
  },
});

/** A foe's eye (mdc-22): open shows the players its name, number and word; shut hides it. The GM's; Undo flips it back. */
export const showFoe = defineCommand({
  name: 'encounter.showFoe',
  log: 'verbose',
  wrote: (_input, foe: EncounterFoe) => onFoe(foe),
  target: (input: { campaignId: string; foe: EncounterFoe; shown: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => oneRow(db.rpc('show_foe', { foe: input.foe.id, shown: input.shown }), toEncounterFoe),
});

export const ENCOUNTER_FOE_COMMANDS = [pickEncounterKind, addEncounterFoes, setFoeHp, showFoe] as const;
