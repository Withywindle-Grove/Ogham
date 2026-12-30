// The encounter checks of a town (#2277; docs/specs/town.md, TWN13; twn-54), the GM's: which the setting has
// (`betweenAdventures.checks`), the table of each, and which are due. A day check is due once from each dawn, a night
// check once from each dusk, and one that makes no difference between the two once a day, from dawn; by the GM's own hours
// (dawnAndDusk.ts). A roll ends it, and so does the end of its part of the day. Nobody works out who is out: the GM
// decides who is active. A roll is a check result with a key of its own (`townCheckKey`), which stays the GM's (L13;
// supabase/migrations/…_town_2277_encounter_checks.sql). Pure.
import { plainTrimmed as text } from '../library/linkMarks.ts';
import type { DayTime, SettlementCheck } from './betweenAdventures.ts';
import type { TimeUnits } from './clock.ts';
import { hoursOn, type DawnAndDusk } from './dawnAndDusk.ts';
import { chanceOf, readOnHit, type Chance } from './modes.ts';

/** When a check comes due: once by day, once by night, or once a day. */
export type TownCheckTime = 'day' | 'night' | 'whole';

export interface TownCheck {
  id: string;
  name: string;
  time: TownCheckTime;
  chance: Chance | null;
  /** The pack's id of its table; null: neither the check nor the town has one. */
  tableId: string | null;
}

/** A roll of a town's check that stands, as the GM's read gives it (private.gm_scene_town_encounters). */
export interface TownRoll {
  /** The campaign's place of the town. */
  townId: string;
  checkId: string;
  /** Where the clock was. */
  at: number;
}

const KEY = 'town:';
/** The key a roll is recorded under; the database keeps each result with one for the GM. */
export const townCheckKey = (townId: string, checkId: string): string => `${KEY}${townId}:${checkId}`;
/** The campaign's place of the town that a key is for; null: the key of another check. */
export const townOfCheckKey = (key: string): string | null => (key.startsWith(KEY) ? (key.split(':')[1] ?? null) : null);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The `encounters` of the GM's `town` part; none for an answer from before it had them. */
export const readTownRolls = (value: unknown): TownRoll[] =>
  (Array.isArray(value) ? value.filter(isRecord) : []).map((r) => ({ townId: String(r.town_id), checkId: String(r.check_id), at: Number(r.at_seconds) }));

/** A table that a check names: its `tableId`, else a `tableRef` ("<pack>:<id>") without the pack. */
const tableOf = (check: Record<string, unknown>): string | null => readOnHit(check).tableId ?? (text(check.tableRef).split(':').pop() || null);

/** By night when its parts hold `night` or `dusk`; once a day with no part, or with every part of the day; else by day. */
function timeOf(parts: readonly string[], time: DayTime): TownCheckTime {
  const all = time.kind === 'pack' ? time.parts.map((p) => p.id) : ['morning', 'afternoon', 'night'];
  if (parts.length === 0 || (all.length > 1 && all.every((id) => parts.includes(id)))) return 'whole';
  return parts.includes('night') || parts.includes('dusk') ? 'night' : 'day';
}

/**
 * The checks of a town: the setting's, each with its own table, or the town's own for that part of the day (`own`, the
 * town's `encounterCheck` in the pack; by night its `atNight`, else the same as by day). The chance is the town's own
 * where it gives one.
 */
export function townChecksOf(checks: readonly SettlementCheck[], time: DayTime, own: unknown): TownCheck[] {
  const day = isRecord(own) ? own : {};
  const night = isRecord(day.atNight) ? day.atNight : {};
  return checks.map((c) => {
    const when = timeOf(c.parts, time);
    const atNight = when === 'night';
    return {
      id: c.id,
      name: c.name,
      time: when,
      chance: (atNight ? chanceOf(night.chance) : null) ?? chanceOf(day.chance) ?? c.chance,
      tableId: c.onHit.tableId ?? (atNight ? tableOf(night) : null) ?? tableOf(day),
    };
  });
}

/** The stretch of the clock in which a check is due once, if `now` is in it: from its dawn or dusk up to its end. */
function stretchOf(when: TownCheckTime, now: number, hours: DawnAndDusk, units: TimeUnits): { from: number; to: number } | null {
  const length = units.day!;
  const today = Math.floor(now / length);
  const at = (day: number, what: 'dawn' | 'dusk') => day * length + hoursOn(day, hours)[what];
  // Before dawn, the night and the day are those of the day before.
  const day = now < at(today, 'dawn') ? today - 1 : today;
  if (when === 'whole') return { from: at(day, 'dawn'), to: at(day + 1, 'dawn') };
  if (when === 'night') return now >= at(day, 'dusk') ? { from: at(day, 'dusk'), to: at(day + 1, 'dawn') } : null;
  return now < at(day, 'dusk') ? { from: at(day, 'dawn'), to: at(day, 'dusk') } : null;
}

/** Those of a town's checks that are due now: their part of the day runs, and no roll of it stands. */
export function townChecksDue(checks: readonly TownCheck[], { townId, rolls, now, hours, units }: { townId: string; rolls: readonly TownRoll[]; now: number; hours: DawnAndDusk; units: TimeUnits }): TownCheck[] {
  return checks.filter((c) => {
    const stretch = stretchOf(c.time, now, hours, units);
    return !!stretch && !rolls.some((r) => r.townId === townId && r.checkId === c.id && r.at >= stretch.from && r.at < stretch.to);
  });
}
