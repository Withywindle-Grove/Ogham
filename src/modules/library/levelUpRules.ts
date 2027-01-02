// The level-up loop's pack shapes, read (spec level-up-loop, LU1; rulings lu-5 to lu-7, lu-12, lu-14 to lu-19, lu-21,
// lu-23; 07, "Characters, XP and spells"): XP sources, treasure, the share, the one-level limit, the level gates, a
// person's `mentor`, an ability's level rows, a trait list's later levels and a progression row's `hpGain`.
// Types and parsing only: no reader of party XP, no command, no screen (LU3 onwards read these). Each reader takes the
// pack data as written and gives the spec's default where the pack says nothing; a value in a shape the app can't read
// is passed over, never guessed, and `pack:check` names it (scripts/pack-level-up.mjs). Pure.
import { plainTrimmed as text } from './linkMarks.ts';
import { specText } from './optionGate.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const orNull = (value: unknown) => text(value) || null;
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isLevel = (value: unknown): value is number => isWhole(value) && value >= 1;
const isFraction = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
const ids = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);

/** The top rules set that says, as the packs stack (the last wins). */
function topXp(rulesSets: readonly Record<string, unknown>[], key: string): unknown {
  for (const rules of [...rulesSets].reverse()) if (isRecord(rules.xp) && rules.xp[key] !== undefined) return rules.xp[key];
  return undefined;
}

// XP sources (lu-5, lu-6) -------------------------------------------------------------------------------------------

/** The three sources every setting has, in this order (lu-5): the classic setting's. */
export const CORE_XP_SOURCES = ['foes', 'treasure', 'gm'] as const;

/** The app's names for the core sources when a pack doesn't name them. */
const CORE_NAMES: Record<(typeof CORE_XP_SOURCES)[number], string> = { foes: 'Foes', treasure: 'Treasure', gm: 'From the GM' };

export interface XpSource {
  id: string;
  name: string;
  note: string | null;
  /** One of the three core sources (lu-5). */
  core: boolean;
  /** Who feeds it: the app (a core source), or only the GM (a pack's own source the app can't feed yet; 11 G-299). */
  fedBy: 'app' | 'gm';
}

const isCore = (id: string): id is (typeof CORE_XP_SOURCES)[number] => (CORE_XP_SOURCES as readonly string[]).includes(id);

/**
 * The XP sources of the stack, one bucket each (lu-6): the core three first, then each pack's own in the order the
 * packs and their lists give them. A pack may list a core source to give it its own name or note. A source without an
 * id is passed over; the same id twice keeps its first place and the later pack's words.
 */
export function xpSourcesOf(rulesSets: readonly Record<string, unknown>[]): XpSource[] {
  const byId = new Map<string, XpSource>();
  for (const id of CORE_XP_SOURCES) byId.set(id, { id, name: CORE_NAMES[id], note: null, core: true, fedBy: 'app' });
  for (const rules of rulesSets) {
    const sources = isRecord(rules.xp) && Array.isArray(rules.xp.sources) ? rules.xp.sources : [];
    for (const raw of sources.filter(isRecord)) {
      const id = text(raw.id);
      if (!id) continue;
      const core = isCore(id);
      const before = byId.get(id);
      byId.set(id, { id, name: text(raw.name) || before?.name || id, note: orNull(raw.note) ?? before?.note ?? null, core, fedBy: core ? 'app' : 'gm' });
    }
  }
  return [...byId.values()];
}

// Treasure, the share, the one-level limit (lu-7, lu-11, lu-12) ------------------------------------------------------

export type XpRounding = 'nearest' | 'down' | 'up';
export const XP_ROUNDING: readonly XpRounding[] = ['nearest', 'down', 'up'];
export type XpExcess = 'lost' | 'kept';
export const XP_EXCESS: readonly XpExcess[] = ['lost', 'kept'];

export interface XpRules {
  /** XP per gold piece of treasure (`xp.treasure.perGp`); null when the pack says nothing (the campaign option decides). */
  treasurePerGp: number | null;
  /** Whether magical treasure counts (`xp.treasure.magical`): never, always, or while an option is on (lu-7). */
  magical: false | true | { option: string };
  /** A retainer's share, a fraction (`xp.retainerShare`); null when the pack sets none. */
  retainerShare: number | null;
  /** A hireling's share (`xp.shares.hireling`); absent, none (0). */
  hirelingShare: number;
  /** How a share is rounded; absent, nearest with halves up. */
  rounding: XpRounding;
  /** A share-out gives at most one level (`xp.maxOneLevelPerSession`). */
  maxOneLevelPerSession: boolean;
  /** What the cap does with the rest (`xp.excess`); absent, lost (lu-12). */
  excess: XpExcess;
}

/** `xp.treasure.magical`: false, true, or `{ option }`; absent or unreadable, false. */
export function readMagical(value: unknown): XpRules['magical'] {
  if (value === true) return true;
  if (isRecord(value)) {
    const option = specText(value.option);
    if (option) return { option };
  }
  return false;
}

/** The stack's XP rules, each field from the top rules set that writes it in a shape the app reads. */
export function xpRulesOf(rulesSets: readonly Record<string, unknown>[]): XpRules {
  const treasure = topXp(rulesSets, 'treasure');
  const perGp = isRecord(treasure) && typeof treasure.perGp === 'number' && treasure.perGp >= 0 ? treasure.perGp : null;
  const shares = topXp(rulesSets, 'shares');
  const retainerShare = topXp(rulesSets, 'retainerShare');
  const rounding = topXp(rulesSets, 'rounding');
  const excess = topXp(rulesSets, 'excess');
  return {
    treasurePerGp: perGp,
    magical: isRecord(treasure) ? readMagical(treasure.magical) : false,
    retainerShare: isFraction(retainerShare) ? retainerShare : null,
    hirelingShare: isRecord(shares) && isFraction(shares.hireling) ? shares.hireling : 0,
    rounding: XP_ROUNDING.includes(rounding as XpRounding) ? (rounding as XpRounding) : 'nearest',
    maxOneLevelPerSession: topXp(rulesSets, 'maxOneLevelPerSession') === true,
    excess: XP_EXCESS.includes(excess as XpExcess) ? (excess as XpExcess) : 'lost',
  };
}

// Level gates (lu-14 to lu-18; G-32) --------------------------------------------------------------------------------

export const GATE_KINDS = ['place', 'time', 'requirement'] as const;
export type GateKind = (typeof GATE_KINDS)[number];

interface GateBase {
  /** The option the gate holds under (of-3, of-12); null: always. */
  option: string | null;
  note: string | null;
  source: string | null;
}

/** XP from party XP is given out only in a safe place (lu-14). */
export interface PlaceGate extends GateBase {
  kind: 'place';
}

/** A level is taken only in downtime (lu-14). */
export interface TimeGate extends GateBase {
  kind: 'time';
}

/** A requirement before a level is taken: training (lu-16 to lu-18; G-32). */
export interface RequirementGate extends GateBase {
  kind: 'requirement';
  id: string;
  name: string;
  /** How long: a roll the player types, or a set number of weeks; null when the pack gives neither. */
  weeks: { roll: string } | { set: number } | null;
  /** The cost in coin; times the weeks when `perWeek`, times the character's present level when `timesLevel`; null when the pack gives none. */
  cost: { coin: number; perWeek: boolean; timesLevel: boolean } | null;
  /** Who may train the character: of the same class, of a higher level. */
  by: { sameClass: boolean; levelAbove: boolean };
  /** Training alone: the weeks multiplied, and the whole cost with a mentor multiplied; null when it can't be done alone. */
  alone: { weeksTimes: number; costTimes: number } | null;
  /** XP while training: lost (the share is lost, lu-18) or kept; absent, kept. */
  xpWhile: 'lost' | 'kept';
  /** Done only in downtime. */
  inDowntime: boolean;
}

export type LevelGate = PlaceGate | TimeGate | RequirementGate;

/** Where the gates came from: `levelUp.gates`, the older `levelUp.when` mapped, or nothing (no gate). */
export type GatesFrom = 'gates' | 'when' | 'none';

const DICE = /^\d*d\d+([+-]\d+)?$/;

function readWeeks(value: unknown): RequirementGate['weeks'] {
  if (!isRecord(value)) return null;
  if (isLevel(value.set)) return { set: value.set };
  const roll = text(value.roll).replace(/\s+/g, '');
  return DICE.test(roll) ? { roll } : null;
}

function readCost(value: unknown): RequirementGate['cost'] {
  if (!isRecord(value) || !isWhole(value.coin) || value.coin < 0) return null;
  return { coin: value.coin, perWeek: value.perWeek === true, timesLevel: value.timesLevel === true };
}

function readAlone(value: unknown): RequirementGate['alone'] {
  if (!isRecord(value)) return null;
  const times = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 1);
  return { weeksTimes: times(value.weeksTimes), costTimes: times(value.costTimes) };
}

/** One entry of `levelUp.gates`; null when its kind isn't one the app reads. */
export function readGate(raw: unknown): LevelGate | null {
  if (!isRecord(raw) || !(GATE_KINDS as readonly string[]).includes(raw.kind as string)) return null;
  const base: GateBase = { option: specText(raw.option) || null, note: orNull(raw.note), source: orNull(raw.source) };
  if (raw.kind === 'place') return { kind: 'place', ...base };
  if (raw.kind === 'time') return { kind: 'time', ...base };
  const by = isRecord(raw.by) ? raw.by : {};
  return {
    kind: 'requirement',
    ...base,
    id: text(raw.id),
    name: text(raw.name),
    weeks: readWeeks(raw.weeks),
    cost: readCost(raw.cost),
    by: { sameClass: by.sameClass === true, levelAbove: by.levelAbove === true },
    alone: readAlone(raw.alone),
    xpWhile: raw.xpWhile === 'lost' ? 'lost' : 'kept',
    inDowntime: raw.inDowntime === true,
  };
}

/**
 * The stack's level gates, in the pack's order, from the top rules set whose `levelUp` writes `gates` or `when`.
 * `levelUp.gates` wins; the older `levelUp.when` maps `downtime` to one time gate and `anyTime` to none. No entry, no
 * gate. Gates of a kind the app doesn't read are passed over. Several combine: all must be met (the gate reader, LU9).
 */
export function levelGatesOf(rulesSets: readonly Record<string, unknown>[]): { gates: LevelGate[]; from: GatesFrom } {
  for (const rules of [...rulesSets].reverse()) {
    const levelUp = rules.levelUp;
    if (!isRecord(levelUp)) continue;
    if (Array.isArray(levelUp.gates)) return { gates: levelUp.gates.map(readGate).filter((g): g is LevelGate => g !== null), from: 'gates' };
    if (levelUp.when === 'downtime') return { gates: [{ kind: 'time', option: null, note: null, source: null }], from: 'when' };
    if (levelUp.when === 'anyTime') return { gates: [], from: 'when' };
  }
  return { gates: [], from: 'none' };
}

// Mentors (lu-16, lu-19) --------------------------------------------------------------------------------------------

export interface Mentor {
  /** The class ids the person trains, or every class. */
  classes: string[] | 'any';
  /** The person's own level. */
  level: number;
  /** The highest level the person trains to; null: no limit of its own. */
  trainsTo: number | null;
  /** Where training with them starts: `placeId`, else the person's own `locationId`; null when neither. */
  placeId: string | null;
}

/** A person entry's `mentor` (`npcs[]`, 07 §5); null when it has none or it isn't the shape. */
export function mentorOf(person: Record<string, unknown>): Mentor | null {
  const raw = person.mentor;
  if (!isRecord(raw) || !isLevel(raw.level)) return null;
  const classes = raw.classes === 'any' ? 'any' : ids(raw.classes);
  if (classes !== 'any' && classes.length === 0) return null;
  return { classes, level: raw.level, trainsTo: isLevel(raw.trainsTo) ? raw.trainsTo : null, placeId: orNull(raw.placeId) ?? orNull(person.locationId) };
}

// Abilities, trait lists and progression at a level (lu-21, lu-23; G-263, G-250) ------------------------------------

/** The whole levels of a `byLevel` list's rows, rising, once each. */
function rowLevels(rows: unknown): number[] {
  if (!Array.isArray(rows)) return [];
  return [...new Set(rows.filter(isRecord).map((row) => row.level).filter(isLevel))].sort((a, b) => a - b);
}

/**
 * An ability's levels (07, classes' `abilities`): the level it comes at (`fromLevel`; null: from the start) and the
 * levels at which it changes, the rows of its `uses.byLevel` and its own `byLevel` table (the pack check, gap 7) after
 * the first, so the preview lists it as New at `fromLevel` and Changed at each of these. A first row above the level the
 * ability comes at is a change too: a daily use that begins later (#2641), or new words from that level.
 */
export function abilityLevelsOf(ability: Record<string, unknown>): { fromLevel: number | null; changesAt: number[] } {
  const uses = isRecord(ability.uses) ? ability.uses.byLevel : undefined;
  const fromLevel = isLevel(ability.fromLevel) ? ability.fromLevel : null;
  const changes = (rows: unknown) => rowLevels(rows).filter((level, at) => at > 0 || level > (fromLevel ?? 1));
  const levels = [...new Set([...changes(uses), ...changes(ability.byLevel)])].sort((a, b) => a - b);
  return { fromLevel, changesAt: levels };
}

/** The challenge a class's level asks for (`progression[].challenge`, #2641; clw-8), in the book's words; null for none. */
export const challengeAt = (klass: Record<string, unknown> | null, level: number): string | null =>
  (Array.isArray(klass?.progression) ? klass.progression : []).filter(isRecord).flatMap((row) => (row.level === level && orNull(row.challenge) ? [orNull(row.challenge)] : []))[0] ?? null;

/** A trait list's picks at set levels (`atLevels` with `forClasses`, ZS-F5, G-263); null when it has none. */
export function traitListLevelsOf(list: Record<string, unknown>): { atLevels: number[]; forClasses: string[] } | null {
  if (!Array.isArray(list.atLevels) || list.atLevels.length === 0 || !list.atLevels.every(isLevel)) return null;
  return { atLevels: [...new Set(list.atLevels)].sort((a, b) => a - b), forClasses: ids(list.forClasses) };
}

/**
 * The levels at which a class learns one more language (`languagesAtLevels`, #2569): `from` limits what it may pick to
 * those ids, `also` opens ids that others can't learn. Null when it has none, or no whole levels.
 */
export function languageLevelsOf(klass: Record<string, unknown> | null): { levels: number[]; from: string[]; also: string[] } | null {
  const raw = klass?.languagesAtLevels;
  if (!isRecord(raw) || !Array.isArray(raw.levels) || raw.levels.length === 0 || !raw.levels.every(isLevel)) return null;
  return { levels: [...new Set(raw.levels)].sort((a, b) => a - b), from: ids(raw.from), also: ids(raw.also) };
}

/** A progression row's set hit point gain (`hpGain`, E44, G-250); null when the row rolls. `addCon` absent: false. */
export function hpGainOf(row: Record<string, unknown>): { fixed: number; addCon: boolean } | null {
  const raw = row.hpGain;
  if (!isRecord(raw) || !isWhole(raw.fixed) || raw.fixed < 0) return null;
  return { fixed: raw.fixed, addCon: raw.addCon === true };
}
