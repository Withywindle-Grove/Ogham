// Statuses and rest as the campaign keeps them (M5 step 9; docs/04 "Status"; docs/05 "Status symbols", "Rest"; docs/07
// conditions; ruled 2026-10-25, 2026-10-29 D27, 2026-10-30 DG5, WA3 and the answers after #170;
// supabase/migrations/…_m5_statuses.sql). A status sits on a character or a hireling: from the setting's conditions,
// typed by hand, or the pack's rest condition (Push on). It may stack ("×2"), step through ordered levels, and carry a
// timer on the campaign clock, stored in seconds and shown in its own unit. A secret timer is the GM's: its end lives
// in a table only the GM reads, so a player's device never gets it and shows the symbol without the fill. The GM or
// the character's owner adds and removes statuses (03); only the GM keeps a timer secret. Rest this turn (or Rest
// today) is the character's choice for the step under way; the GM's Next turn (Next day) applies it, and resting
// ends the rest condition Push on marked. The database ends timers and applies rests with the clock's move.
// statusTimer.ts beside this is the pure timer maths.
import { defineCommand, fromError, isGm, isMember, ok, requestIdOf, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { isForThings } from '../inventory/thingConditions.ts';
import { inUnit, toSeconds, unitName, type Amount, type TimeUnits } from './clock.ts';
import type { Mode } from './modes.ts';
import { wayOfMethod, type WayOfExploring } from './wayOfExploring.ts';
import { durationFigures, readDuration, type DurationFigure } from './effects.ts';
import { DAWN_UNIT, UNTIL_DAWN } from './nightLength.ts';
import { STATUS_TONES } from './statusLook.ts';
import { showTimer, type StatusTimer, type TimerShown } from './statusTimer.ts';
import { addStatusSentence, chooseRestSentence, removeStatusSentence, statusPartSentence, statusTimeSentence, stepStatusSentence } from './clockLog.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const numOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const textOrNull = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** One of a status's ordered levels (07: `levels: [{ id, name, effects }]`, in order). */
export interface StatusLevel {
  id: string;
  name: string;
}

export type StatusSource = 'condition' | 'typed' | 'rest';

/** A status on a character, as stored. */
export interface CharacterStatus {
  id: string;
  campaignId: string;
  actorId: string;
  name: string;
  conditionId: string | null;
  icon: string | null;
  stacks: number;
  stacking: boolean;
  levels: StatusLevel[] | null;
  /** The level it's at, from 0 (null without levels). */
  level: number | null;
  source: StatusSource;
  note: string | null;
  /** On the campaign clock (seconds). */
  startedAt: number;
  /** When its timer ends (null: no timer, or a secret one this device doesn't hold). */
  endsAt: number | null;
  totalSeconds: number | null;
  unit: string | null;
  secret: boolean;
  /** M5b g6 (B6): it ends when a rest is applied to its character ("Until rest"). */
  untilRest?: boolean;
  /** pp-26: the character whose effect it is (pp-17's count), or null. */
  casterId?: string | null;
  /** pp-26: the figures its length was worked out from (pp-16's sheet line); null without, or for a secret length. */
  lengthFigures?: LengthFigures | null;
  /** pp-26: the status whose adding ended this one (pp-17), or null. */
  endedFor?: string | null;
  /**
   * KG-2 (kpg-5): the ring's colour of a status from a secret condition, which players can't look up; null for every
   * other status (its condition gives the colour).
   */
  tone?: string | null;
  endedAt: number | null;
  version: number;
}

/** A secret timer (the GM's only). */
export interface StatusSecret {
  id: string;
  endsAt: number;
  totalSeconds: number;
  unit: string | null;
  /** pp-26: a secret length's figures, kept here so a player's device never gets them. */
  lengthFigures?: LengthFigures | null;
}

/** pp-26: the figures a status's length was worked out from (+ Status's ask, pp-16): the levels and the roll. */
export interface LengthFigures {
  level?: number;
  spellLevel?: number;
  roll?: number;
}

const FIGURE_KEYS = ['level', 'spellLevel', 'roll'] as const;

/** A stored figures object, read leniently: whole numbers from 1 to 9999 under the known keys; null with none. */
export function readLengthFigures(value: unknown): LengthFigures | null {
  if (!isRecord(value)) return null;
  const figures: LengthFigures = {};
  for (const key of FIGURE_KEYS) {
    const n = value[key];
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 9999) figures[key] = n;
  }
  return Object.keys(figures).length > 0 ? figures : null;
}

function levelsOf(value: unknown): StatusLevel[] | null {
  if (!Array.isArray(value)) return null;
  const levels = value.flatMap((l) => (isRecord(l) && textOrNull(l.name) ? [{ id: textOrNull(l.id) ?? String(l.name), name: String(l.name).trim() }] : []));
  return levels.length > 0 ? levels : null;
}

const isHiddenLevel = (value: unknown) => isRecord(value) && Object.keys(value).length === 0;

/**
 * A status row's levels (KG-2, #968): a level whose name is kept from players is stored as `{}`. It keeps its place,
 * with no name (`name: ''`), so the count and the level the status is at stay right; `shownName` never shows it. A
 * row with no hidden level reads as before.
 */
function rowLevelsOf(value: unknown): StatusLevel[] | null {
  if (!Array.isArray(value) || !value.some(isHiddenLevel)) return levelsOf(value);
  const levels = value.flatMap((l, i) => (isHiddenLevel(l) ? [{ id: `hidden-${i}`, name: '' }] : (levelsOf([l]) ?? [])));
  return levels.length > 0 ? levels : null;
}

/**
 * KG-4 (P-3): a status from a secret condition that still hides a part from players: the row holds no condition id
 * while any part is hidden (#968). On such a status a secret timer is the pack's secret length, which shows players
 * no time words at all. One put on by a rest (Push on) shows it by its tone, which no other such row holds; with no
 * tone in the pack the row can't tell, and the database alone refuses its player's Remove (#1273).
 */
export const fromSecretCondition = (status: Pick<CharacterStatus, 'source' | 'conditionId' | 'tone'>): boolean =>
  status.conditionId === null && (status.source === 'condition' || (status.source === 'rest' && (status.tone ?? null) !== null));

export function toCharacterStatus(row: Record<string, unknown>): CharacterStatus {
  const source = row.source === 'condition' || row.source === 'rest' ? row.source : 'typed';
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    actorId: String(row.actor_id),
    name: typeof row.name === 'string' ? row.name : '',
    conditionId: textOrNull(row.condition_id),
    icon: textOrNull(row.icon),
    stacks: numOrNull(row.stacks) ?? 1,
    stacking: row.stacking === true,
    levels: rowLevelsOf(row.levels),
    level: numOrNull(row.level),
    source,
    note: textOrNull(row.note),
    startedAt: numOrNull(row.started_at) ?? 0,
    endsAt: numOrNull(row.ends_at),
    totalSeconds: numOrNull(row.total_seconds),
    unit: textOrNull(row.unit),
    secret: row.secret === true,
    untilRest: row.until_rest === true,
    casterId: textOrNull(row.caster_id),
    lengthFigures: readLengthFigures(row.length_figures),
    endedFor: textOrNull(row.ended_for),
    tone: textOrNull(row.tone),
    endedAt: numOrNull(row.ended_at),
    version: numOrNull(row.version) ?? 1,
  };
}

export function toStatusSecret(row: Record<string, unknown>): StatusSecret {
  return {
    id: String(row.id),
    endsAt: numOrNull(row.ends_at) ?? 0,
    totalSeconds: numOrNull(row.total_seconds) ?? 1,
    unit: textOrNull(row.unit),
    lengthFigures: readLengthFigures(row.length_figures),
  };
}

/** The statuses on now (not ended, not undone) that this person can see in the campaign, oldest first. Null on error. */
export async function loadStatuses(db: Db, campaignId: string): Promise<CharacterStatus[] | null> {
  const { data, error } = await db
    .from('character_statuses')
    .select('*')
    .eq('campaign_id', campaignId)
    .is('ended_at', null)
    .eq('undone', false)
    .order('created_at', { ascending: true });
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map(toCharacterStatus);
}

/**
 * pp-16 (64-C3): of these statuses, those the clock ended (`end_reason` "timer", not undone) and those still on in the
 * database; pp-17: and those a capped effect put on in their place ended ("Which ward ends?": `ended_for` set, not
 * undone). A status removed, stepped off, rested off or undone is in none. Null on error.
 */
export async function loadClockEnds(db: Db, ids: readonly string[]): Promise<{ ended: Set<string>; on: Set<string>; replaced: Set<string> } | null> {
  const { data, error } = await db.from('character_statuses').select('id, ended_at, end_reason, ended_for, undone').in('id', [...ids]);
  if (error) return null;
  const rows = (data ?? []) as Record<string, unknown>[];
  const idsWhere = (keep: (r: Record<string, unknown>) => boolean) => new Set(rows.filter((r) => r.undone !== true && keep(r)).map((r) => String(r.id)));
  return {
    ended: idsWhere((r) => r.ended_at !== null && r.end_reason === 'timer'),
    on: idsWhere((r) => r.ended_at === null),
    replaced: idsWhere((r) => r.ended_at !== null && r.end_reason === 'removed' && typeof r.ended_for === 'string'),
  };
}

/**
 * pp-16 (64-C3, 64-C6; ⚑ B-6): the toast when statuses end on their own, with no Undo. One: "Reed-pollen sneeze ended
 * for Bram."; several in one move of the clock: "3 statuses ended: Reed-pollen sneeze, Mire-sleep and Lamp-dazzle.".
 */
export function statusesEndedWords(names: readonly string[], characterName: string): string {
  if (names.length === 1) return `${names[0]} ended for ${characterName.trim() || 'someone'}.`;
  return `${names.length} statuses ended: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`;
}

/** pp-17: the names of every character and hireling this reader sees in the campaign, by id ("on whom"). Null on error. */
export async function loadActorNames(db: Db, campaignId: string): Promise<Map<string, string> | null> {
  const { data, error } = await db.from('actors').select('id, name').eq('campaign_id', campaignId);
  if (error) return null;
  return new Map(((data ?? []) as Record<string, unknown>[]).map((r) => [String(r.id), String(r.name ?? '')]));
}

/**
 * KG-2 (P-5, P-6): a part of a status from a secret condition that the GM can show or hide: its name, what it does
 * (`notes`), how long it lasts (`duration`), or one level's name (`level:<its place from 0>`).
 */
export type StatusPart = 'name' | 'notes' | 'duration' | `level:${number}`;

/** A part a pack may keep secret on a condition (07 `gmOnly`, P-1). */
export type SecretPart = 'name' | 'notes' | 'duration' | 'levels';

/**
 * KG-2: the truth of a status put on from a secret condition (supabase/migrations/…_kg2_968_secret_statuses.sql), the
 * GM's only: the status row holds only what players may read.
 */
export interface StatusTruth {
  id: string;
  conditionId: string;
  name: string;
  note: string | null;
  levels: StatusLevel[] | null;
  /** The name players see while the name is hidden. */
  playersName: string;
  /** The parts the pack keeps secret (gmOnly). */
  parts: SecretPart[];
  /** The parts shown since. */
  shown: StatusPart[];
}

const SECRET_PARTS: readonly SecretPart[] = ['name', 'notes', 'duration', 'levels'];
const isStatusPart = (value: unknown): value is StatusPart => typeof value === 'string' && (['name', 'notes', 'duration'].includes(value) || /^level:\d{1,2}$/.test(value));

export function toStatusTruth(row: Record<string, unknown>): StatusTruth {
  const list = (value: unknown) => (Array.isArray(value) ? value : []);
  return {
    id: String(row.id),
    conditionId: String(row.condition_id ?? ''),
    name: typeof row.name === 'string' ? row.name : '',
    note: textOrNull(row.note),
    levels: levelsOf(row.levels),
    playersName: typeof row.players_name === 'string' ? row.players_name : '',
    parts: list(row.parts).filter((p): p is SecretPart => (SECRET_PARTS as readonly unknown[]).includes(p)),
    shown: list(row.shown).filter(isStatusPart),
  };
}

/** The truths of the campaign's statuses from secret conditions, by status id: the GM's only (a player gets none). Null on error. */
export async function loadStatusTruths(db: Db, campaignId: string): Promise<Map<string, StatusTruth> | null> {
  const { data, error } = await db.from('status_hidden_parts').select('*').eq('campaign_id', campaignId);
  if (error) return null;
  return new Map(((data ?? []) as Record<string, unknown>[]).map((r) => [String(r.id), toStatusTruth(r)]));
}

/** The campaign's secret timers, by status id: the GM's only (a player's device gets none). Null on error. */
export async function loadStatusSecrets(db: Db, campaignId: string): Promise<Map<string, StatusSecret> | null> {
  const { data, error } = await db.from('status_secrets').select('*').eq('campaign_id', campaignId);
  if (error) return null;
  return new Map(((data ?? []) as Record<string, unknown>[]).map((r) => [String(r.id), toStatusSecret(r)]));
}

// Conditions from the setting rules (07 conditions) ----------------------------------------------------------------

/** A condition a status can come from. */
export interface Condition {
  id: string;
  name: string;
  icon: string | null;
  stacks: boolean;
  levels: StatusLevel[] | null;
  /** Its default length in rounds (`defaultRounds`), if any. */
  defaultRounds: number | null;
  /** Its brief effect (`notes` / `note`), shown under its name everywhere (M5 gate B6). */
  note: string | null;
  /** The family it belongs to (07 `conditions[].family`, G-46): the + Status pop-up groups kinds behind one row. */
  family?: string | null;
  /** Its ring's colour (07 `conditions[].tone`, R3-6, 2026-11-08): light, harm, boon or neutral; null when not given. */
  tone?: string | null;
  /** Its own length (07 AS-T1, pp-16): as the pack writes it, read by `readDuration`; undefined without one. */
  duration?: unknown;
  /** The holder sees the symbol without its time left (07 `durationHidden`, pp-16): the timer is the GM's. */
  durationHidden?: boolean;
  /** Put on by a bad night, it ends at the character's next good night (07 `untilGoodRest`, #2425). Absent: the pack does not say so. */
  untilGoodRest?: true;
  /** Its `note` says that end already, so no screen says it again (07 `notesSayEnd`, #2813). It ends nothing by itself. */
  notesSayEnd?: true;
  /** Its option is switched off (pp-4): never offered, but a status already on keeps its symbol, tone and words. */
  off?: boolean;
  /** KG-5 (P-1, P-4): the parts its pack keeps from players (`gmOnly`), as the GM reads it; absent when none. */
  secretParts?: SecretPart[];
  /** KG-5 (P-1): the name players see while its name is secret (`appearsAs`). */
  appearsAs?: string;
}

/** A condition entry's data, read leniently; null without a name. */
export function readCondition(id: string, data: Record<string, unknown>): Condition | null {
  const name = textOrNull(data.name);
  if (!name) return null;
  const rounds = data.defaultRounds;
  return {
    id,
    name,
    icon: textOrNull(data.icon),
    stacks: data.stacks === true,
    levels: levelsOf(data.levels),
    defaultRounds: typeof rounds === 'number' && Number.isInteger(rounds) && rounds > 0 ? rounds : null,
    note: textOrNull(data.notes) ?? textOrNull(data.note),
    family: textOrNull(data.family)?.slice(0, 80) ?? null,
    tone: (STATUS_TONES as readonly unknown[]).includes(data.tone) ? String(data.tone) : null,
    ...(data.duration !== undefined && data.duration !== null ? { duration: data.duration } : {}),
    ...(data.durationHidden === true ? { durationHidden: true } : {}),
    ...(data.untilGoodRest === true ? { untilGoodRest: true as const } : {}),
    ...(data.notesSayEnd === true ? { notesSayEnd: true as const } : {}),
    ...secretPartsOf(data),
  };
}

/** KG-5: a condition's `gmOnly` parts and `appearsAs`, where the pack gives them (P-1). */
function secretPartsOf(data: Record<string, unknown>): Pick<Condition, 'secretParts' | 'appearsAs'> {
  const parts = Array.isArray(data.gmOnly) ? SECRET_PARTS.filter((p) => (data.gmOnly as unknown[]).includes(p)) : [];
  const appearsAs = textOrNull(data.appearsAs);
  return { ...(parts.length > 0 ? { secretParts: parts } : {}), ...(appearsAs ? { appearsAs } : {}) };
}

/** An entry as the setting keeps it: `optionOff` is set when the campaign's options switch it off (of-3). */
type ConditionEntry = { kind: string; packEntryId: string; data: Record<string, unknown>; optionOff?: string };

/**
 * The setting's conditions (stacked entries of kind "condition"), by name: the LOOKUP of a status already on, so one
 * whose option is off is kept, marked `off` (pp-4). What is offered is `offeredConditions`.
 */
export function conditionsOf(entries: readonly ConditionEntry[]): Condition[] {
  return entries
    .filter((e) => e.kind === 'condition')
    .flatMap((e) => {
      const condition = readCondition(e.packEntryId, e.data);
      return condition ? [e.optionOff ? { ...condition, off: true } : condition] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * What is OFFERED for a character (pp-4): + Status and the camp's list read this one, so they agree.
 * A condition for things (`appliesTo: "item"`, PKT3) is not among them; `conditionsOf` still finds one already on.
 */
export function offeredConditions(entries: readonly ConditionEntry[]): Condition[] {
  return conditionsOf(entries.filter((e) => !isForThings(e.data))).filter((c) => !c.off);
}

/** Conditions whose name (or family) holds the words typed (any order, any case); all of them for an empty search. */
export function searchConditions(conditions: readonly Condition[], typed: string): Condition[] {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return conditions.filter((c) => words.every((w) => c.name.toLowerCase().includes(w) || (c.family?.toLowerCase().includes(w) ?? false)));
}

/** A row of the + Status pop-up: one condition, or a family of the pack's kinds behind one row (M5 gate B6). */
export type ConditionRow = { kind: 'condition'; condition: Condition } | { kind: 'family'; name: string; kinds: Condition[] };

/**
 * The + Status pop-up's rows (M5 gate B6; 07 `conditions[].family`). With nothing typed: conditions sharing a family
 * (two or more) sit behind one row named after it, the rest one row each, all by name. Families come only from the
 * pack's conditions: a pack without `family` gives a flat list. With words typed: the matching conditions, flat.
 */
export function conditionRows(conditions: readonly Condition[], typed = ''): ConditionRow[] {
  if (typed.trim()) return searchConditions(conditions, typed).map((condition) => ({ kind: 'condition', condition }));
  const families = new Map<string, Condition[]>();
  for (const c of conditions) {
    if (!c.family) continue;
    const key = c.family.toLowerCase();
    families.set(key, [...(families.get(key) ?? []), c]);
  }
  const rows: ConditionRow[] = [];
  const placed = new Set<string>();
  for (const c of conditions) {
    const kinds = c.family ? families.get(c.family.toLowerCase())! : null;
    if (!kinds || kinds.length < 2) rows.push({ kind: 'condition', condition: c });
    else if (!placed.has(c.family!.toLowerCase())) {
      placed.add(c.family!.toLowerCase());
      rows.push({ kind: 'family', name: kinds[0]!.family!, kinds });
    }
  }
  const nameOf = (r: ConditionRow) => (r.kind === 'family' ? r.name : r.condition.name);
  return rows.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }));
}

/** A status's brief effect, shown under its name everywhere (M5 gate B6): its condition's `notes`, else its own note. A link in it is its words (#2143). */
export function statusEffect(status: Pick<CharacterStatus, 'conditionId' | 'note'>, conditions: readonly Condition[]): string | null {
  const fromPack = status.conditionId ? (conditions.find((c) => c.id === status.conditionId)?.note ?? null) : null;
  return fromPack === null ? status.note : plainLinks(fromPack);
}

/**
 * The units of + Status's time row (gms-3): Turns, Hours and Days when the campaign's clock has them (each counted),
 * then Until rest and Until removed.
 */
export type DurationChoice = 'turn' | 'hour' | 'day' | 'rest' | 'removed';
export function durationChoices(units: TimeUnits): { value: DurationChoice; label: string; counted: boolean }[] {
  const have = timerUnits(units);
  const counted = [
    { value: 'turn' as const, label: 'Turns' },
    { value: 'hour' as const, label: 'Hours' },
    { value: 'day' as const, label: 'Days' },
  ];
  return [
    ...counted.flatMap((c) => (have.includes(c.value) ? [{ ...c, counted: true }] : [])),
    { value: 'rest', label: 'Until rest', counted: false },
    { value: 'removed', label: 'Until removed', counted: false },
  ];
}

// A condition's own length (pp-16; 07 AS-T1) ------------------------------------------------------------------------

/** The longest timer the database takes (100 years of seconds). */
const MAX_TIMER_SECONDS = 3153600000;

/** The timer of "until dawn" (#2462). The seconds are the most it can be: the database finds the dawn (`until_dawn`). */
const dawnTimer = (units: TimeUnits) => ({ seconds: units.day!, unit: DAWN_UNIT });

/** What + Status does with a condition's length (pp-16). */
export type LengthPlan =
  /** Set at once: a timer (a number, or a formula with no figure to ask), "until rest", or none (words). */
  | { kind: 'set'; timer: { seconds: number; unit: string } | null; untilRest: boolean }
  /** Asked first: the figures its formula uses (the caster's level, the spell's level) and, for dice, the roll. */
  | { kind: 'ask'; figures: DurationFigure[] }
  /** No length of its own the app can read: the How long chips decide, as before (and `defaultRounds` first). */
  | { kind: 'chips' };

/** A duration's unit as the clock names it ("days" → "day"), or null for one the campaign's clock has no unit for. */
function durationUnit(duration: unknown, units: TimeUnits): string | null {
  const unit = isRecord(duration) && typeof duration.unit === 'string' ? unitName(duration.unit, units) : null;
  return unit && units[unit] !== undefined ? unit : null;
}

/**
 * How + Status sets a condition's length (pp-16): outside a fight its `duration` wins; in a fight `defaultRounds`
 * stays the fight's (the app has no fight yet, M6, so `inFight` is false everywhere today). A number sets the timer at
 * once; a formula with `level` or `spellLevel`, or a roll, is asked; `{ value: 1, unit: "rest" }` is "until rest";
 * words (and concentration, until broken, permanent) set no timer. A length the app can't read leaves it to the chips.
 */
export function lengthPlan(condition: Pick<Condition, 'duration' | 'defaultRounds'>, units: TimeUnits, inFight = false): LengthPlan {
  if (condition.duration === undefined || (inFight && condition.defaultRounds)) return { kind: 'chips' };
  const figures = durationFigures(condition.duration);
  // A formula with a figure is asked whenever its unit is the clock's and it reads at some level (one giving 0 at
  // level 1, "level - 1", is still asked: the GM's figure decides).
  if (figures.length > 0 && durationUnit(condition.duration, units) && [1, 2, 99].some((n) => readDuration(condition.duration, units, n, n) !== null)) {
    return { kind: 'ask', figures };
  }
  const lasting = readDuration(condition.duration, units);
  if (!lasting) return { kind: 'chips' };
  if (figures.length > 0 || lasting.kind === 'roll') return { kind: 'ask', figures };
  if (lasting.kind === 'untilRest') return { kind: 'set', timer: null, untilRest: true };
  if (lasting.kind === 'untilDawn') return { kind: 'set', timer: dawnTimer(units), untilRest: false };
  if (lasting.kind === 'timed') {
    const unit = durationUnit(condition.duration, units);
    if (!unit || lasting.seconds < 1 || lasting.seconds > MAX_TIMER_SECONDS) return { kind: 'chips' };
    return { kind: 'set', timer: { seconds: lasting.seconds, unit }, untilRest: false };
  }
  return { kind: 'set', timer: null, untilRest: false };
}

/** What the asked figures (and the roll) give (pp-16): the dice still to roll, or the timer and the figures to keep. */
export interface AskedLength {
  /** The dice named ("1d4 + 3") while the roll is still to be given; null once there are none to roll. */
  dice: string | null;
  /** The timer, once worked out; null while the roll is still to be given, or when it can't be read. */
  timer: { seconds: number; unit: string } | null;
  /** The figures it came from, to keep on the status (pp-26). */
  figures: LengthFigures;
}

/**
 * A condition's asked length (pp-16): its formula worked out at the figures given (each 1 unless given), then the
 * roll, when the result still has dice.
 */
export function askedLength(condition: Pick<Condition, 'duration'>, units: TimeUnits, answers: LengthFigures): AskedLength {
  const needs = durationFigures(condition.duration);
  const kept: LengthFigures = {};
  for (const f of needs) if (answers[f] !== undefined) kept[f] = answers[f];
  const lasting = readDuration(condition.duration, units, answers.level ?? 1, answers.spellLevel ?? 1);
  const unit = durationUnit(condition.duration, units);
  if (lasting?.kind === 'untilDawn') return { dice: null, timer: dawnTimer(units), figures: kept };
  if (!lasting || !unit) return { dice: null, timer: null, figures: kept };
  if (lasting.kind === 'timed') {
    const ok = lasting.seconds >= 1 && lasting.seconds <= MAX_TIMER_SECONDS;
    return { dice: null, timer: ok ? { seconds: lasting.seconds, unit } : null, figures: kept };
  }
  if (lasting.kind !== 'roll') return { dice: null, timer: null, figures: kept };
  if (answers.roll === undefined) return { dice: lasting.dice, timer: null, figures: kept };
  const seconds = timerSeconds(answers.roll, unit, units);
  return { dice: lasting.dice, timer: seconds && seconds <= MAX_TIMER_SECONDS ? { seconds, unit } : null, figures: { ...kept, roll: answers.roll } };
}

const FIGURE_WORDS: Record<keyof LengthFigures, string> = { level: "the caster's level", spellLevel: "the spell's level", roll: 'the roll' };

/** The ask's labels (64-C4): "Caster's level", "Spell's level". */
export const FIGURE_LABEL: Record<DurationFigure, string> = { level: "Caster's level", spellLevel: "Spell's level" };

const sentenceOf = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}${/[.!?]$/.test(words) ? '' : '.'}`;

const unitPlural = (unit: string) => `${unit}s`;

/**
 * The ask's line on how the length is worked out (64-C4): "Lasts as many days as the caster's level.", "Lasts 2 + the
 * caster's level turns.", "Lasts 1d6 turns, rolled."; the pack's own `text` when it gives one.
 */
export function lengthSentence(duration: unknown, units: TimeUnits): string | null {
  if (!isRecord(duration)) return null;
  const unit = durationUnit(duration, units);
  if (!unit) return null;
  const own = textOrNull(duration.text);
  if (own) return sentenceOf(own);
  const formula = textOrNull(duration.formula);
  if (formula) {
    const plain = formula.replace(/\s+/g, ' ').trim();
    if (/^level$/i.test(plain)) return `Lasts as many ${unitPlural(unit)} as the caster's level.`;
    if (/^spelllevel$/i.test(plain)) return `Lasts as many ${unitPlural(unit)} as the spell's level.`;
    // `level` first: it never matches inside `spellLevel` (no word break there).
    const words = plain.replace(/\blevel\b/gi, FIGURE_WORDS.level).replace(/\bspellLevel\b/gi, FIGURE_WORDS.spellLevel);
    return `Lasts ${words} ${unitPlural(unit)}.`;
  }
  const roll = textOrNull(duration.roll);
  return roll ? `Lasts ${roll} ${unitPlural(unit)}, rolled.` : null;
}

/** The figures a status's length came from, as this viewer may see them: a secret length's are the GM's (pp-26). */
export function figuresOf(status: CharacterStatus, secrets: ReadonlyMap<string, StatusSecret>, viewer: 'gm' | 'player'): LengthFigures | null {
  if (status.secret) return viewer === 'gm' ? (secrets.get(status.id)?.lengthFigures ?? null) : null;
  return status.lengthFigures ?? null;
}

/**
 * The sheet's line on how its length was worked out (64-C2): "Ends after 4 days: the caster's level (4)."; null
 * without figures, or for a length this viewer doesn't get. The length is worked out again from the condition and
 * the figures, so the GM's time-left stepper (which grows the whole length) never makes it disagree with them; the
 * stored whole length stands in only when the setting no longer has the condition.
 */
export function lengthWords(status: CharacterStatus, secrets: ReadonlyMap<string, StatusSecret>, units: TimeUnits, viewer: 'gm' | 'player', conditions: readonly Condition[] = []): string | null {
  const figures = figuresOf(status, secrets, viewer);
  if (!figures) return null;
  const condition = status.conditionId ? conditions.find((c) => c.id === status.conditionId) : undefined;
  const worked = condition?.duration !== undefined ? askedLength(condition, units, figures).timer : null;
  const secret = status.secret ? secrets.get(status.id) : undefined;
  const total = worked ? worked.seconds : secret ? secret.totalSeconds : status.totalSeconds;
  const unit = worked ? worked.unit : ((secret ? secret.unit : status.unit) ?? 'turn');
  const span = total !== null ? inUnit(total, unit, units) : null;
  if (!span) return null;
  const parts = FIGURE_KEYS.flatMap((k) => (figures[k] !== undefined ? [`${FIGURE_WORDS[k]} (${figures[k]})`] : []));
  return `Ends after ${plural(span.value, span.unit)}: ${parts.join(' and ')}.`;
}

/** A condition's length in words, for a status with no timer whose condition gives words (pp-16): "Lasts until dawn." */
export function conditionLengthWords(status: Pick<CharacterStatus, 'conditionId'>, conditions: readonly Condition[], units: TimeUnits): string | null {
  const condition = status.conditionId ? conditions.find((c) => c.id === status.conditionId) : undefined;
  const lasting = condition?.duration !== undefined ? readDuration(condition.duration, units) : null;
  if (lasting?.kind === 'stays') return lasting.text && sentenceOf(lasting.text);
  return lasting?.kind === 'words' ? sentenceOf(`Lasts ${lasting.text}`) : null;
}

/**
 * The time a condition brings of its own, at the right of its row in + Status (gms-3): "3 turns", "until rest", the
 * pack's words ("until dawn"), "1d6 turns" for one that is rolled, "by level" for one that asks a level; null when it
 * has none, so the time row decides.
 */
export function ownTimeWords(condition: Pick<Condition, 'duration' | 'defaultRounds'>, units: TimeUnits): string | null {
  const plan = lengthPlan(condition, units);
  if (plan.kind === 'ask') {
    if (plan.figures.length > 0) return 'by level';
    const roll = isRecord(condition.duration) ? textOrNull(condition.duration.roll) : null;
    const unit = durationUnit(condition.duration, units);
    return roll && unit ? `${roll} ${unitPlural(unit)}` : 'rolled';
  }
  if (plan.kind === 'set') {
    if (plan.untilRest) return 'until rest';
    if (plan.timer?.unit === DAWN_UNIT) return UNTIL_DAWN;
    const span = plan.timer ? inUnit(plan.timer.seconds, plan.timer.unit, units) : null;
    if (span) return plural(span.value, span.unit);
    const lasting = readDuration(condition.duration, units);
    return lasting?.kind === 'words' ? lasting.text : null;
  }
  return condition.defaultRounds && timerUnits(units).includes('round') ? plural(condition.defaultRounds, 'round') : null;
}

/**
 * The last figures given for a condition in the campaign (pp-16, Assumption 6: + Status's ask is filled from the
 * last answer), newest first; a secret length's from the GM's own table. Null when none was given (or on error).
 */
export async function loadLastFigures(db: Db, campaignId: string, conditionId: string, secrets: ReadonlyMap<string, StatusSecret>): Promise<LengthFigures | null> {
  const { data, error } = await db
    .from('character_statuses')
    .select('id, secret, undone, length_figures, created_at')
    .eq('campaign_id', campaignId)
    .eq('condition_id', conditionId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) return null;
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    // An add taken back with Undo was no answer.
    if (row.undone === true) continue;
    const figures = row.secret === true ? (secrets.get(String(row.id))?.lengthFigures ?? null) : readLengthFigures(row.length_figures);
    if (figures && (figures.level !== undefined || figures.spellLevel !== undefined)) return figures;
  }
  return null;
}

/**
 * A custom status kept in the campaign's homebrew (M5 gate B6): a condition entry with its name, what it does
 * (`notes`) and whether it stacks; its id unique among the setting's conditions.
 */
export function customCondition(conditions: readonly Pick<Condition, 'id'>[], name: string, whatItDoes: string, stacks: boolean): Record<string, unknown> {
  const base =
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'custom';
  const taken = new Set(conditions.map((c) => c.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return { id, name: name.trim(), ...(whatItDoes.trim() ? { notes: whatItDoes.trim() } : {}), ...(stacks ? { stacks: true } : {}) };
}

// What a status shows ------------------------------------------------------------------------------------------------

/**
 * Its name as shown: the level it's at for a status with levels ("Reeling"), else its own name; and its own name at a
 * level whose name is kept from this reader (KG-4).
 */
export function shownName(status: Pick<CharacterStatus, 'name' | 'levels' | 'level'>): string {
  if (status.levels && status.levels.length > 0) return status.levels[Math.max(0, Math.min(status.levels.length - 1, status.level ?? 0))]!.name || status.name;
  return status.name;
}

/** The letter in its circle: the first letter of the name shown. */
export function symbolOf(status: Pick<CharacterStatus, 'name' | 'levels' | 'level'>): string {
  return (shownName(status).trim().charAt(0) || '•').toUpperCase();
}

/** Its timer as the engine reads it (time left from now), from the status or (the GM's device) its secret; null without. */
export function timerOf(status: CharacterStatus, secrets: ReadonlyMap<string, StatusSecret>, now: number): StatusTimer | null {
  const secret = status.secret ? secrets.get(status.id) : undefined;
  const endsAt = secret ? secret.endsAt : status.endsAt;
  const total = secret ? secret.totalSeconds : status.totalSeconds;
  const unit = secret ? secret.unit : status.unit;
  if (status.secret && !secret) return { remaining: null, total: null, unit: unit ?? 'turn', secret: true };
  if (endsAt === null) return null;
  return { remaining: Math.max(0, endsAt - now), total, unit: unit ?? 'turn', secret: status.secret };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What one viewer sees of a status's time, in words and for the ring. */
export interface StatusTime {
  shown: TimerShown | null;
  /** "3 turns left", "Time left is the GM's", or null without a timer. */
  words: string | null;
  /** How it ends: "Ends in 3 turns", "Lasts until removed"… */
  ends: string;
}

/** A status's time for the GM or a player: a player never sees a secret timer's time left (05; 2026-10-29). */
/** `hiddenNote: false` leaves ", hidden from players" off the GM's words, where the screen says it another way. */
export function statusTime(
  status: CharacterStatus,
  secrets: ReadonlyMap<string, StatusSecret>,
  now: number,
  units: TimeUnits,
  viewer: 'gm' | 'player',
  { hiddenNote = true }: { hiddenNote?: boolean } = {},
): StatusTime {
  const timer = timerOf(status, secrets, now);
  const restEnds = status.source === 'rest' || status.untilRest ? 'Ends when they rest.' : null;
  if (!timer) return { shown: null, words: null, ends: restEnds ?? (status.levels ? 'Lasts until stepped down or removed.' : 'Lasts until removed.') };
  // KG-4 (P-3; frame 83-2): a secret condition's secret length shows a player no time words at all, not even that the
  // time is the GM's; the ring has no arc.
  if (viewer === 'player' && timer.secret && fromSecretCondition(status)) return { shown: { left: null, fillPercent: null, hiddenFromViewer: true }, words: null, ends: '' };
  if (timer.remaining === null || (timer.secret && viewer === 'player')) {
    return { shown: { left: null, fillPercent: null, hiddenFromViewer: true }, words: "Time left is the GM's", ends: 'Ends when its time is up. Only the GM sees how long.' };
  }
  const shown = showTimer(timer, units, viewer);
  if (timer.unit === DAWN_UNIT && timer.remaining > 0) return { shown, words: `${UNTIL_DAWN}${timer.secret && hiddenNote ? ', hidden from players' : ''}`, ends: 'Ends at dawn.' };
  const left = shown.left ?? inUnit(timer.remaining, 'minute', units);
  const words = left ? `${plural(left.value, left.unit)} left` : null;
  return { shown, words: `${words ?? 'Ending'}${timer.secret && hiddenNote ? ', hidden from players' : ''}`, ends: left && left.value > 0 ? `Ends in ${plural(left.value, left.unit)}.` : 'Ends with the next move of the clock.' };
}

/** Where it came from, in words. */
export function sourceWords(status: Pick<CharacterStatus, 'source'>): string {
  return status.source === 'condition' ? "From the setting's conditions" : status.source === 'rest' ? 'From pushing on without rest' : 'Typed by hand';
}

/** "Exhausted, 2 stacks" · "Blessed, 3 turns left" (06 words guide, Status label). */
export function statusLabel(status: CharacterStatus, time: StatusTime): string {
  return [shownName(status), status.stacks > 1 ? `${status.stacks} stacks` : '', time.words && !time.shown?.hiddenFromViewer ? time.words.replace(', hidden from players', '') : time.shown?.hiddenFromViewer ? 'active' : '']
    .filter(Boolean)
    .join(', ');
}

/** A timer's length from what the person entered ("3", "turn"), in seconds; null when it can't be read. */
export function timerSeconds(value: number, unit: string, units: TimeUnits): number | null {
  if (!Number.isInteger(value) || value < 1 || value > 9999) return null;
  const seconds = toSeconds({ value, unit } as Amount, units);
  return seconds && seconds > 0 ? seconds : null;
}

/** The units a timer can be set in, shortest first: rounds, turns, hours, days (those the campaign has). */
export function timerUnits(units: TimeUnits): string[] {
  return ['round', 'turn', 'hour', 'day'].filter((u) => units[unitName(u, units)] !== undefined);
}

/** A condition's `defaultRounds` as a timer, where the campaign's clock has rounds; null for none. */
export function defaultRoundsTimer(condition: Pick<Condition, 'defaultRounds'>, units: TimeUnits): { seconds: number; unit: string } | null {
  const seconds = condition.defaultRounds && timerUnits(units).includes('round') ? timerSeconds(condition.defaultRounds, 'round', units) : null;
  return seconds ? { seconds, unit: 'round' } : null;
}

/** "Blessed on Ash": a status named with its character, for the hour track. */
export function statusOnWords(status: Pick<CharacterStatus, 'name' | 'levels' | 'level'>, who: string): string {
  return `${shownName(status)} on ${who.trim() || 'someone'}`;
}

/** The timed statuses as hour-track events (docs/05 "The hour track": effects ending); a secret one is the GM's. */
export function statusEffects(statuses: readonly CharacterStatus[], secrets: ReadonlyMap<string, StatusSecret>, nameOf: (actorId: string) => string) {
  return statuses.flatMap((s) => {
    const endsAt = s.secret ? (secrets.get(s.id)?.endsAt ?? null) : s.endsAt;
    return endsAt === null ? [] : [{ id: s.id, name: statusOnWords(s, nameOf(s.actorId)), endsAt, caster: null, hidden: s.secret }];
  });
}

// Rest (DG5; the answers after #170) --------------------------------------------------------------------------------

/** A character's rest choice and when they last rested, as stored. */
export interface CharacterRest {
  id: string;
  actorId: string;
  campaignId: string;
  /** When they chose Rest this turn (Rest today) for the step under way; null when they haven't. */
  chosenAt: number | null;
  restedAt: number | null;
  /** M5b g6 (B5): when they answered Push on for the rest under way; null when they haven't. */
  pushingAt: number | null;
  /** When they last pushed on without resting; null once they rest ("Rest due · you pushed on" until then). */
  pushedOnAt: number | null;
  /** When their group's rest countdown last restarted (a rest applied to them); null: from the expedition's start. */
  periodFrom: number | null;
  /** A rest called out of turn for their group (the Rest button), and by whom; null when none is open. */
  calledAt: number | null;
  calledBy: string | null;
  version: number;
}

export function toCharacterRest(row: Record<string, unknown>): CharacterRest {
  return {
    id: String(row.id),
    actorId: String(row.actor_id),
    campaignId: String(row.campaign_id),
    chosenAt: numOrNull(row.chosen_at),
    restedAt: numOrNull(row.rested_at),
    pushingAt: numOrNull(row.pushing_at),
    pushedOnAt: numOrNull(row.pushed_on_at),
    periodFrom: numOrNull(row.period_from),
    calledAt: numOrNull(row.called_at),
    calledBy: typeof row.called_by === 'string' ? row.called_by : null,
    version: numOrNull(row.version) ?? 1,
  };
}

/** Everyone's rest rows this person can see. Null on error. */
export async function loadRests(db: Db, campaignId: string): Promise<CharacterRest[] | null> {
  const { data, error } = await db.from('character_rests').select('*').eq('campaign_id', campaignId);
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map(toCharacterRest);
}

/** What the mode's rest rule says now: how often, whether it's due this step, and its button's words. */
export interface RestNow {
  every: number;
  /** Rest fell due at the start of this step (the step right after each `every` since the expedition began). */
  due: boolean;
  /** "Rest this turn" in a Dungeon, "Rest today" elsewhere (SB1). */
  button: string;
  /** "Resting this turn" / "Resting today". */
  resting: string;
  /** The pack's condition id for Push on, if any. */
  condition: string | null;
}

/** The mode's rest rule now, worded for the way of exploring; null when the mode has none (or its length can't be read). */
export function restNow(mode: Mode | null, units: TimeUnits, startedAt: number, now: number, stepSeconds: number | null, way: WayOfExploring | null = mode && wayOfMethod(mode)): RestNow | null {
  if (!mode?.rest) return null;
  const every = toSeconds(mode.rest.every, units);
  if (!every || every <= 0) return null;
  const since = now - startedAt;
  const step = stepSeconds && stepSeconds > 0 ? stepSeconds : every;
  const due = since >= every && since % every < Math.min(step, every);
  const day = way !== 'dungeon';
  return { every, due, button: day ? 'Rest today' : 'Rest this turn', resting: day ? 'Resting today' : 'Resting this turn', condition: mode.rest.condition };
}

/** The rest rule: the pack's note where it has one, then "Rest 1 turn every 6 turns. Pushing on marks Weary on those who didn't rest." */
export function restRuleWords(mode: Mode, conditionName: string | null): string[] {
  const rest = mode.rest;
  if (!rest) return [];
  const amount = (a: Amount) => plural(a.value, a.unit.replace(/s$/, ''));
  const plain = `Rest${rest.length ? ` ${amount(rest.length)}` : ''} every ${amount(rest.every)}.${conditionName ? ` Pushing on marks ${conditionName} on those who didn't rest.` : ''}`;
  return [...(rest.note ? [rest.note] : []), plain];
}

// Commands ---------------------------------------------------------------------------------------------------------

type Character = { id: string; campaignId: string; ownerUserId: string | null };

/** 03 "Add or remove a status on a character", the remove half (and Step up / down): the GM, or the player for their own character (or hireling). */
export const mayChangeStatus = (user: CurrentUser, character: Character) =>
  isGm(user, character.campaignId) || (isMember(user, character.campaignId) && character.ownerUserId === user.id);

/** A status about to end: whose it is, and whether it is the GM's alone to end. */
type StatusEndTarget = Character & { gmEnds: boolean };

/**
 * Ending a status (Remove, or a step down from its first level): who may change it, but one whose secret condition
 * still hides a part from players is the GM's alone to end (kpgc-2). The database refuses it too.
 */
export const mayEndStatus = (user: CurrentUser, target: StatusEndTarget) => mayChangeStatus(user, target) && (!target.gmEnds || isGm(user, target.campaignId));

/** What adding a status is about: whose characters, and whether its timer is secret (the GM's only). */
export interface StatusTarget {
  campaignId: string;
  characters: Character[];
  secret: boolean;
}

/**
 * 03 "Add a status to a character" (M5 gate C1, ruled 2026-11-01): the GM's only. A player never adds one to their
 * own character; a status comes from the GM, or (from M7) automatically from a spell or ability.
 */
export const mayAddStatus = (user: CurrentUser, character: Character) => isGm(user, character.campaignId);

const mayAdd = (user: CurrentUser, target: StatusTarget) =>
  target.characters.length > 0 && target.characters.every((c) => c.campaignId === target.campaignId && mayAddStatus(user, c));

/** What + Status (or Push on) puts on: a condition, or a typed name, with an optional timer. */
export interface NewStatus {
  name: string;
  condition: Condition | null;
  /** Its timer: length in seconds and the unit it's shown in; null for none. */
  timer: { seconds: number; unit: string } | null;
  secret: boolean;
  note?: string | null;
  /** M5b g6 (B6): it ends when they rest ("Until rest"). */
  untilRest?: boolean;
  /** A typed status's own Stacks (a condition's comes from the pack). */
  stacks?: boolean;
  /** pp-26: the character whose effect it is (pp-17's "Whose?"). */
  caster?: string | null;
  /** pp-26: the figures its length was worked out from (pp-16's ask); kept only with a timer. */
  figures?: LengthFigures | null;
  /** pp-26: a running status ended in the same request (pp-17's "Which ward ends?"); Undo takes both back. */
  endStatus?: string | null;
}

async function statusRows(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<CharacterStatus[]>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  return ok(rows.filter(isRecord).map(toCharacterStatus));
}

const addArgs = (input: { target: StatusTarget; status: NewStatus }, source: StatusSource) => ({
  campaign: input.target.campaignId,
  actors: input.target.characters.map((c) => c.id),
  status_name: input.status.condition?.name ?? input.status.name.trim(),
  condition_id: input.status.condition?.id,
  icon: input.status.condition?.icon ?? undefined,
  stacking: input.status.condition?.stacks ?? input.status.stacks ?? false,
  levels: (input.status.condition?.levels ?? null) as unknown as Json,
  timer_seconds: input.status.timer?.seconds,
  timer_unit: input.status.timer?.unit,
  secret: input.status.secret,
  note: input.status.note ?? undefined,
  source,
  until_rest: input.status.untilRest === true,
  caster: input.status.caster ?? undefined,
  end_status: input.status.endStatus ?? undefined,
  length_figures: input.status.timer && input.status.figures ? (input.status.figures as unknown as Json) : undefined,
});

/**
 * + Status: a condition or a typed name on one or more characters, with an optional timer (the GM may keep it
 * secret). On a character who has it already, a condition that stacks adds 1 and one with levels steps up. Logged
 * (Simple); Undo takes it off again.
 */
export const addStatus = defineCommand({
  name: 'status.add',
  describe: addStatusSentence,
  // Undo marks the status it put on undone (M5 step 9); the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { target: StatusTarget; status: NewStatus }) => input.target,
  allowed: mayAdd,
  // The first status it put on or added to (FX3-15, #941): one request, so Undo there takes back every character's.
  wrote: (_input, rows: CharacterStatus[]) => (rows[0] ? onStatus(rows[0].id) : null),
  run: async (db, _user, input, meta) => {
    // The characters' running statuses before (FX3 review, Important 1): add_status also answers one a character had
    // already and left as it was (it doesn't stack, or is at its top), which holds no event of this run, so the answer
    // keeps only rows it put on or changed. A repeat of this request (a retry, the same id; review round 2) changes
    // nothing and answers what the first run wrote, which this request's events show: that answer is kept whole.
    // Unread, nothing is written (cs-22).
    const [before, wrote] = await Promise.all([
      db
        .from('character_statuses')
        .select('id, version')
        .in('actor_id', input.target.characters.map((c) => c.id))
        .is('ended_at', null),
      db.from('events').select('id').eq('request_id', requestIdOf(meta)).eq('target_table', 'character_statuses').limit(1),
    ]);
    if (before.error) return fromError(before.error);
    if (wrote.error) return fromError(wrote.error);
    const repeat = (wrote.data ?? []).length > 0;
    const was = new Map(((before.data ?? []) as { id: string; version: number }[]).map((r) => [r.id, Number(r.version)]));
    const answer = await statusRows(db.rpc('add_status', addArgs(input, input.status.condition ? 'condition' : 'typed')));
    return answer.ok && !repeat ? ok(answer.value.filter((s) => was.get(s.id) !== s.version)) : answer;
  },
});

/**
 * Push on (the rest reminder): the pack's condition on the names ticked (those who didn't rest); a condition that
 * stacks adds 1 each time. The GM's. Logged (Simple); Undo takes it off again.
 */
export const pushOn = defineCommand({
  name: 'rest.pushOn',
  describe: addStatusSentence,
  // Undo marks the rest condition it put on undone (M5 step 9); the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { target: StatusTarget; status: NewStatus }) => input.target,
  allowed: (user: CurrentUser, target: StatusTarget) => isGm(user, target.campaignId) && mayAdd(user, target),
  run: (db, _user, input) => statusRows(db.rpc('add_status', addArgs(input, 'rest'))),
});

type StatusChange = { character: Character; status: CharacterStatus };

/** The status's own row, which holds the event of a change to it (FX3-15, #941). */
const onStatus = (id: string): ChangeTarget => ({ table: 'character_statuses', id });

async function statusRow(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<CharacterStatus>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) && typeof row.id === 'string' ? ok(toCharacterStatus(row)) : fromError({ code: '42501', message: '' });
}

/**
 * A Remove or a Step shown at once (DC8, #894; docs/specs/device-copy.md, The taps): the status and the step (null:
 * Remove). A step down from its first level ends it; a step up past its last is refused by the database, and shows
 * nothing at once.
 */
export interface StatusStepChange {
  statusId: string;
  step: 1 | -1 | null;
}

/** The key a status is known by while a tap on it waits or goes back. */
export const statusKey = (statusId: string): string => `status:${statusId}`;

function statusStoreChange(kind: string, input: StatusChange, payload: StatusStepChange) {
  return { campaignId: input.character.campaignId, kind, values: [statusKey(input.status.id)], versioned: input.status.id, payload };
}

/** A status's row and version, as an answer carries it (a queued tap on it sends the version taken at send time). */
const statusAnswered = (status: CharacterStatus) => ({ key: status.id, version: status.version });

/** The newer of the version taken at send time (perf P7a) and the screen's copy: a status's version only grows. */
const seenStatusVersion = (status: CharacterStatus, meta?: { seenVersion?: number }) =>
  meta?.seenVersion === undefined ? status.version : Math.max(meta.seenVersion, status.version);

/** Remove: the status ends now. Logged (Simple); Undo puts it back. */
export const removeStatus = defineCommand({
  name: 'status.remove',
  describe: removeStatusSentence,
  target: (input: StatusChange): StatusEndTarget => ({ ...input.character, gmEnds: fromSecretCondition(input.status) }),
  allowed: mayEndStatus,
  change: (input) => statusStoreChange('status.remove', input, { statusId: input.status.id, step: null }),
  answered: statusAnswered,
  wrote: (input) => onStatus(input.status.id),
  run: (db, _user, input, meta) => statusRow(db.rpc('remove_status', { status: input.status.id, seen_version: seenStatusVersion(input.status, meta) })),
});

/** Step up / Step down a status with levels; down from its first level ends it. Logged (Simple); Undo steps back. */
export const stepStatus = defineCommand({
  name: 'status.step',
  describe: stepStatusSentence,
  target: (input: StatusChange & { step: 1 | -1 }): StatusEndTarget => ({
    ...input.character,
    gmEnds: input.step === -1 && (input.status.level ?? 0) <= 0 && fromSecretCondition(input.status),
  }),
  allowed: mayEndStatus,
  change: (input) => statusStoreChange('status.step', input, { statusId: input.status.id, step: input.step }),
  answered: statusAnswered,
  wrote: (input) => onStatus(input.status.id),
  run: (db, _user, input, meta) => statusRow(db.rpc('step_status', { status: input.status.id, step: input.step, seen_version: seenStatusVersion(input.status, meta) })),
});

/**
 * The GM's time-left stepper (plan m5b-creation-retest-3 F; Francis on #560, 2026-11-08): a timed status's time left
 * set from the clock's now, in seconds (at least 1; End it now ends it). The GM's only; a secret timer stays in the
 * GM's own table. Logged (Simple, the GM's); Undo puts the time back.
 */
export const setStatusTime = defineCommand({
  name: 'status.setTime',
  describe: statusTimeSentence,
  target: (input: StatusChange & { secondsLeft: number }) => input.character,
  allowed: (user: CurrentUser, character: Character) => isGm(user, character.campaignId),
  // A secret timer's time is kept in the GM's table (…_m5b_status_time.sql): its row, of the same id, holds the change.
  wrote: (input) => (input.status.secret ? { table: 'status_secrets', id: input.status.id } : onStatus(input.status.id)),
  run: (db, _user, input) => statusRow(db.rpc('set_status_time', { status: input.status.id, seconds_left: input.secondsLeft })),
});

/** Which part of which status the GM shows or hides (KG-2, P-6). */
type StatusPartChange = StatusChange & { part: StatusPart };

/**
 * Show a part (KG-2, P-6): one secret part of a status from a secret condition, shown to the whole table at once:
 * the database copies it onto the status every player reads. The GM's only. Logged (Simple); Undo hides it again.
 */
export const showStatusPart = defineCommand({
  name: 'status.show',
  describe: statusPartSentence,
  target: (input: StatusPartChange) => input.character,
  allowed: (user: CurrentUser, character: Character) => isGm(user, character.campaignId),
  // KG-5: every show and hide changes the GM's row of the status's truth (status_hidden_parts, of the same id), so its
  // toast's Undo finds the change there, as the log's does.
  wrote: (input) => ({ table: 'status_hidden_parts', id: input.status.id }),
  run: (db, _user, input) => statusRow(db.rpc('show_status_part', { status: input.status.id, part: input.part })),
});

/** Hide a part again (KG-2, P-6): a shown part taken back off the status players read. The GM's only. Logged (Simple); Undo shows it again. */
export const hideStatusPart = defineCommand({
  name: 'status.hide',
  describe: statusPartSentence,
  target: (input: StatusPartChange) => input.character,
  allowed: (user: CurrentUser, character: Character) => isGm(user, character.campaignId),
  // KG-5: every show and hide changes the GM's row of the status's truth (status_hidden_parts, of the same id), so its
  // toast's Undo finds the change there, as the log's does.
  wrote: (input) => ({ table: 'status_hidden_parts', id: input.status.id }),
  run: (db, _user, input) => statusRow(db.rpc('hide_status_part', { status: input.status.id, part: input.part })),
});

/** Who a rest choice is for: the campaign and the characters (all this person's to play). */
export interface RestTarget {
  campaignId: string;
  characters: Character[];
}

/**
 * A rest choice or answer shown at once (DC8, #894): whose, and what they said, as public.answer_rest and
 * public.choose_rest write it. An answer: `rest` sets when they chose to rest and clears Push on, `push` the reverse,
 * `wait` clears both, each only where it changes something. A choice (Rest today): `chosen` sets when they chose to
 * rest, `not` clears it; Push on is left as it is. The time set is the campaign clock's now, as the database sets it.
 */
export interface RestChange {
  actorIds: string[];
  answer: 'rest' | 'push' | 'wait' | 'chosen' | 'not';
}

/** The key a character's rest is known by while a tap on it waits or goes back. */
export const restKey = (actorId: string): string => `rest:${actorId}`;

/** The store change of a rest choice or answer. */
export function restStoreChange(kind: string, target: { campaignId: string }, payload: RestChange) {
  return { campaignId: target.campaignId, kind, values: payload.actorIds.map(restKey), payload };
}

/**
 * Rest this turn (Rest today), or not after all: the characters' choice for the step under way; the GM's next Next
 * turn (Next day) applies it. The GM's Rested marks everyone. Logged (Simple); Undo takes it back.
 */
export const chooseRest = defineCommand({
  name: 'rest.choose',
  describe: chooseRestSentence,
  target: (input: { target: RestTarget; resting: boolean }) => input.target,
  allowed: (user: CurrentUser, target: RestTarget) => target.characters.length > 0 && target.characters.every((c) => c.campaignId === target.campaignId && mayChangeStatus(user, c)),
  // The rest's target by name, not as `input.target`: a call beside `.target` reads as an answered row's (undoNamesItsRow.test.ts).
  change: ({ target, resting }) => restStoreChange('rest.choose', target, { actorIds: target.characters.map((c) => c.id), answer: resting ? 'chosen' : 'not' }),
  run: async (db, _user, input): Promise<CommandResult<CharacterRest[]>> => {
    const { data, error } = await db.rpc('choose_rest', { actors: input.target.characters.map((c) => c.id), resting: input.resting });
    if (error) return fromError(error);
    return ok((Array.isArray(data) ? data : []).filter(isRecord).map(toCharacterRest));
  },
});

export const STATUS_COMMANDS = [addStatus, pushOn, removeStatus, stepStatus, setStatusTime, showStatusPart, hideStatusPart, chooseRest] as const;
