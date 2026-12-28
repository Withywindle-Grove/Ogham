// The pack reader for the between-adventures section (#2241; docs/specs/town.md, TWN1; 07, Between adventures).
//   A rules set may carry `betweenAdventures`: the named parts of the day with their hours and the hour the first
//   starts, the ways to pay for a room, whether coins can be changed, the town's encounter checks, and what a full day
//   of rest gives (#2242). It is read
//   across the stack as the town is read (townFields.ts): each field from the top rules set that gives it; a list in an
//   overlay that `extends` a rules set below merges by id (ov-1). The section, its `time` and each check may carry
//   `option`: a part whose option is off is not read.
//   Time: the pack's parts; else, where the campaign's town mode steps by the part of the day, the built three parts
//   (clock.ts); else one flat part, "downtime" (ts-10). The functions below lay the day out in clock seconds, give the
//   part for a time and the time a part starts, and say when dawn and dusk are. Pure; no screen reads it yet.

import { optionGate, type Choices } from '../library/optionGate.ts';
import { plainTrimmed as text } from '../library/linkMarks.ts';
import { morningStarts, PARTS_OF_DAY, isPartOfDay, type TimeUnits } from './clock.ts';
import type { Daylight } from './daylight.ts';
import { chanceOf, readExploration, readOnHit, type Chance, type OnHit } from './modes.ts';
import { healAmount } from './nightRules.ts';
import { stackedList } from './townFields.ts';

/** A named part of the day from the pack: its id, its name, its length in hours. */
export interface DayPart {
  id: string;
  name: string;
  hours: number;
}

/**
 * The day between adventures: the pack's parts (`pack`); the built three equal parts, for a stack whose town mode
 * steps by the part of the day and gives no section time (`threeParts`); or one flat part, "downtime" (`flat`, ts-10).
 */
export type DayTime = { kind: 'pack'; parts: DayPart[]; startsAt: number } | { kind: 'threeParts' } | { kind: 'flat' };

/** A way to pay for a room (TWN11). */
export type PayWay = 'byDay' | 'inAdvance' | 'afterwards';
const PAY_WAYS: readonly PayWay[] = ['byDay', 'inAdvance', 'afterwards'];

/**
 * An encounter check in a town (TWN13): the parts it belongs to, its chance, and what a hit rolls (`onHit`, its
 * `tableId` naming the check's table; read as a mode's check reads it, #1175). `onlyWhen` "active": only while a
 * character is away from their lodgings; null: always.
 */
export interface SettlementCheck {
  id: string;
  name: string;
  parts: string[];
  chance: Chance | null;
  onlyWhen: 'active' | null;
  onHit: OnHit;
}

/** What a full day of rest gives (TWN11): hit points as a number or dice, and the rule in the book's words. */
export interface FullDayRest {
  heal: number | string | null;
  text: string;
}

/** The between-adventures section as the campaign reads it. */
export interface BetweenAdventures {
  time: DayTime;
  lodgingPay: PayWay[];
  /** Whether coins can be changed; a pack that says nothing says no (ts-58). */
  coinChanging: boolean;
  checks: SettlementCheck[];
  /** Null: the setting has no full day of rest to choose. */
  fullDayRest: FullDayRest | null;
}

/**
 * The words of `onlyWhen` that mean "away from their lodgings". The older two name the GM's town switches, which
 * "active" replaces (TWN13); a mode's check still reads those as switches (townSwitches.ts), until #2277.
 */
const ACTIVE_WORDS: readonly unknown[] = ['active', 'outDay', 'activeNight'];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** An entry as the campaign's choices make it: null when its option is off, its `byOption` applied (optionGate). */
function inPlay(data: Record<string, unknown>, choices: Choices): Record<string, unknown> | null {
  const gated = optionGate({ kind: 'betweenAdventures', data }, choices);
  return gated.inPlay ? gated.data : null;
}

function readTime(value: Record<string, unknown> | null): DayTime | null {
  const parts = records(value?.parts).flatMap((p): DayPart[] => (text(p.id) && text(p.name) && positive(p.hours) ? [{ id: text(p.id), name: text(p.name), hours: p.hours }] : []));
  if (!value || parts.length === 0) return null;
  const startsAt = typeof value.startsAt === 'number' && Number.isFinite(value.startsAt) && value.startsAt >= 0 ? value.startsAt : 0;
  return { kind: 'pack', parts, startsAt };
}

/** Whether the campaign's town mode steps by the part of the day (07 Settlements), so the built three parts hold. */
function townModeByPartOfDay(rulesSets: readonly Record<string, unknown>[]): boolean {
  const exploration = readExploration(rulesSets);
  return !exploration.fallback && exploration.modes.some((m) => isPartOfDay(m.step.unit));
}

/**
 * The between-adventures section across the stack, as the campaign's choices make it (with no choices, every option is
 * off). A field that is absent, or written wrong, reads as its default; it never breaks the read.
 */
export function readBetweenAdventures(rulesSets: readonly Record<string, unknown>[], choices: Choices = {}): BetweenAdventures {
  // Each rules set with its section as the choices make it, or none: an id and an `extends` still count for the lists.
  const stack = rulesSets.map((set) => ({ ...set, betweenAdventures: isRecord(set.betweenAdventures) ? inPlay(set.betweenAdventures, choices) : null }));
  /** A field from the top section that gives it; undefined when none does. */
  const topField = (read: (section: Record<string, unknown>) => unknown): unknown =>
    stack.reduce<unknown>((below, { betweenAdventures: section }) => (section ? (read(section) ?? below) : below), undefined);

  const timeData = topField((s) => s.time);
  const time = readTime(isRecord(timeData) ? inPlay(timeData, choices) : null) ?? (townModeByPartOfDay(rulesSets) ? { kind: 'threeParts' as const } : { kind: 'flat' as const });
  const pay = texts(topField((s) => (isRecord(s.lodging) ? s.lodging.pay : undefined)));
  const restData = topField((s) => s.fullDayRest);
  const rest = isRecord(restData) ? inPlay(restData, choices) : null;
  const gives: FullDayRest = { heal: healAmount(rest?.heal), text: text(rest?.text) };
  const checks = stackedList(stack, 'betweenAdventures', 'checks').flatMap((entry): SettlementCheck[] => {
    const c = inPlay(entry, choices);
    if (!c || !text(c.id) || !text(c.name)) return [];
    return [{ id: text(c.id), name: text(c.name), parts: texts(c.parts), chance: chanceOf(c.chance), onlyWhen: ACTIVE_WORDS.includes(c.onlyWhen) ? 'active' : null, onHit: readOnHit(c) }];
  });
  return { time, lodgingPay: PAY_WAYS.filter((w) => pay.includes(w)), coinChanging: topField((s) => s.coinChanging) === true, checks, fullDayRest: gives.heal !== null || gives.text ? gives : null };
}

/** A part laid on the day: seconds from the calendar day's start (midnight) to its start, and its length. */
export interface PartSpan {
  id: string;
  name: string;
  start: number;
  length: number;
}

/**
 * The parts of a day in clock seconds, in order from the first. The pack's start at its `startsAt` hour; the three
 * built parts and the flat part start where the built morning does (clock.ts `morningStarts`, 06:00 on a 24-hour day).
 */
export function dayPartsOf(time: DayTime, units: TimeUnits): PartSpan[] {
  const day = units.day!;
  if (time.kind === 'flat') return [{ id: 'downtime', name: 'downtime', start: morningStarts(units), length: day }];
  if (time.kind === 'threeParts') return PARTS_OF_DAY.map((id, i) => ({ id, name: id, start: morningStarts(units) + (i * day) / 3, length: day / 3 }));
  const hour = units.hour!;
  let at = time.startsAt * hour;
  return time.parts.map((p) => {
    const span = { id: p.id, name: p.name, start: at, length: p.hours * hour };
    at += span.length;
    return span;
  });
}

/** Where a time on the clock sits: its part, and the day counted from the first part. */
export interface PartAt {
  part: PartSpan;
  /** Day 0 starts at the first part's start on the clock's first day; a time before it is in day -1. */
  day: number;
}

/** The named part for a time on the clock (seconds). */
export function partAt(seconds: number, time: DayTime, units: TimeUnits): PartAt {
  const parts = dayPartsOf(time, units);
  const first = parts[0]!.start;
  const day = Math.floor((seconds - first) / units.day!);
  const into = seconds - day * units.day!;
  return { part: parts.find((p) => into < p.start + p.length) ?? parts[parts.length - 1]!, day };
}

/** The clock time (seconds) a part starts on a day (counted as `partAt` counts it); null for a part the day lacks. */
export function partStart(partId: string, day: number, time: DayTime, units: TimeUnits): number | null {
  const part = dayPartsOf(time, units).find((p) => p.id === partId);
  return part ? day * units.day! + part.start : null;
}

/**
 * When dawn and dusk are, in seconds from midnight (TWN1). Each by itself: the start of the pack's part of the day with
 * the id "dawn" or "dusk"; else the setting's sunrise or sunset (`daylight`, the pair for the day in question:
 * daylight.ts `daylightOn`); else 06:00 or 18:00, a quarter and three quarters of the day.
 */
export function dawnAndDusk(time: DayTime, daylight: Daylight | null, units: TimeUnits): { dawn: number; dusk: number } {
  const day = units.day!;
  const partOf = (id: string) => {
    const start = time.kind === 'pack' ? partStart(id, 0, time, units) : null;
    return start === null ? null : start % day;
  };
  return {
    dawn: partOf('dawn') ?? (daylight ? daylight.sunrise * units.minute! : morningStarts(units)),
    dusk: partOf('dusk') ?? (daylight ? daylight.sunset * units.minute! : (day * 3) / 4),
  };
}
