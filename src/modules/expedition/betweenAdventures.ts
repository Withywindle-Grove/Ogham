// The pack reader for the between-adventures section (STL1, #1139; docs/specs/town-settlement.md SM1, SM13; rulings
// ts-10, ts-16, ts-58, ts-59 in docs/design/rulings/town-settlement-a-2026-12-11.md, sb-1 in …-b-2026-12-11.md).
//   A rules set may carry `betweenAdventures`: the named parts of the day with their hours and the hour the first
//   starts, the block of time and its visits, the ways to pay for lodging, whether coins can be changed, the two
//   encounter checks, the procedure steps, the activities and the book. It is read across the stack as the town is
//   read (town.ts): each field from the top rules set that gives it; a list in an overlay that `extends` a rules set
//   below merges by id (ov-1). The section, its `time` and `book`, and each check, step and action may carry `option`:
//   a part whose option is off is not read.
//   Time: the pack's parts; else, where the campaign's town mode steps by the part of the day, the built three parts
//   (clock.ts); else one flat part, "downtime" (ts-10). The functions below lay the day out in clock seconds, give the
//   part and block for a time, and the time a part starts. Pure; no screen reads it yet (STL8, #1145, moves them).

import { optionGate, type Choices } from '../library/optionGate.ts';
import { morningStarts, PARTS_OF_DAY, isPartOfDay, type TimeUnits } from './clock.ts';
import { chanceOf, readExploration, readOnHit, type Chance, type OnHit } from './modes.ts';
import { ruleBlocks, type RuleBlock } from './placeRules.ts';
import { onlyWhenOf, type OnlyWhen } from './townSwitches.ts';

/** A named part of the day from the pack: its id, its name, its length in hours. */
export interface DayPart {
  id: string;
  name: string;
  hours: number;
}

/** The pack's unit of a character's time (a "block", a word for the pack and code only, ts-26) and its visits. */
export interface TimeBlock {
  hours: number;
  visits: number;
}

/**
 * The day between adventures: the pack's parts (`pack`); the built three equal parts, for a stack whose town mode
 * steps by the part of the day and gives no section time (`threeParts`); or one flat part, "downtime" (`flat`, ts-10).
 */
export type DayTime = { kind: 'pack'; parts: DayPart[]; startsAt: number; block: TimeBlock | null } | { kind: 'threeParts' } | { kind: 'flat' };

/** A way to pay for lodging (SM9). */
export type PayWay = 'byDay' | 'inAdvance' | 'afterwards';
const PAY_WAYS: readonly PayWay[] = ['byDay', 'inAdvance', 'afterwards'];

/**
 * An encounter check in a settlement (SM13): the parts it belongs to, its chance, the switch it waits on, and what a hit
 * rolls (`onHit`, its `tableId` naming the check's table; read as a mode's check reads it, #1175).
 */
export interface SettlementCheck {
  id: string;
  name: string;
  parts: string[];
  chance: Chance | null;
  onlyWhen: OnlyWhen | null;
  onHit: OnHit;
}

/** A step of the settlement procedure. */
export interface ProcedureStep {
  id: string;
  name: string;
  icon: string;
  kind: string;
  text: string;
}

/** An activity: `settlement` (a routine activity, 87-E1) or `downtime`; `at` names the place types it is done at. */
export interface SettlementAction {
  id: string;
  name: string;
  kind: 'settlement' | 'downtime';
  at: string[];
  text: string;
  source: string;
}

/** An item of the book: text (with an optional id, for a `rulesRef`), or a `ref` to an action. */
export type BookItem = { kind: 'text'; id?: string; blocks: RuleBlock[] } | { kind: 'ref'; ref: string };

export interface SettlementBook {
  title: string;
  items: BookItem[];
}

/** The between-adventures section as the campaign reads it. */
export interface BetweenAdventures {
  time: DayTime;
  lodgingPay: PayWay[];
  /** Whether coins can be changed; a pack that says nothing says no (ts-58). */
  coinChanging: boolean;
  checks: SettlementCheck[];
  procedure: ProcedureStep[];
  actions: SettlementAction[];
  book: SettlementBook | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** An entry as the campaign's choices make it: null when its option is off, its `byOption` applied (optionGate). */
function inPlay(data: Record<string, unknown>, choices: Choices): Record<string, unknown> | null {
  const gated = optionGate({ kind: 'betweenAdventures', data }, choices);
  return gated.inPlay ? gated.data : null;
}

/** Each rules set's section, lowest first, with the set's id and `extends`; a section whose option is off is left out. */
function sections(rulesSets: readonly Record<string, unknown>[], choices: Choices) {
  return rulesSets.map((set) => {
    const section = isRecord(set.betweenAdventures) ? inPlay(set.betweenAdventures, choices) : null;
    return { id: text(set.id), extends: text(set.extends), section };
  });
}

type Sections = ReturnType<typeof sections>;

/** A field from the top section that gives it; undefined when none does. */
function topField(stack: Sections, read: (section: Record<string, unknown>) => unknown): unknown {
  for (let i = stack.length - 1; i >= 0; i--) {
    const section = stack[i]!.section;
    const value = section ? read(section) : undefined;
    if (value !== undefined) return value;
  }
  return undefined;
}

/**
 * A list across the stack, as the town's lists (town.ts `stackedList`): a section with the list replaces what's below,
 * except an overlay that `extends` a rules set below it, whose entries merge by id.
 */
function stackedList(stack: Sections, list: string): Record<string, unknown>[] {
  let out: Record<string, unknown>[] = [];
  const below = new Set<string>();
  for (const set of stack) {
    if (set.section && Array.isArray(set.section[list])) {
      const entries = records(set.section[list]);
      if (set.extends && below.has(set.extends)) {
        const merged = [...out];
        for (const entry of entries) {
          const at = text(entry.id) ? merged.findIndex((e) => text(e.id) === text(entry.id)) : -1;
          if (at >= 0) merged[at] = entry;
          else merged.push(entry);
        }
        out = merged;
      } else out = entries;
    }
    if (set.id) below.add(set.id);
  }
  return out;
}

function readTime(value: unknown): DayTime | null {
  if (!isRecord(value)) return null;
  const parts = records(value.parts).flatMap((p): DayPart[] => (text(p.id) && text(p.name) && positive(p.hours) ? [{ id: text(p.id), name: text(p.name), hours: p.hours }] : []));
  if (parts.length === 0) return null;
  const startsAt = typeof value.startsAt === 'number' && Number.isFinite(value.startsAt) && value.startsAt >= 0 ? value.startsAt : 0;
  const block = isRecord(value.block) && positive(value.block.hours) ? { hours: value.block.hours, visits: Number.isInteger(value.block.visits) && (value.block.visits as number) >= 0 ? (value.block.visits as number) : 1 } : null;
  return { kind: 'pack', parts, startsAt, block };
}

function readBook(value: Record<string, unknown>): SettlementBook {
  const items = (Array.isArray(value.items) ? value.items : []).flatMap((item): BookItem[] => {
    if (!isRecord(item)) return [];
    if ('ref' in item) return text(item.ref) ? [{ kind: 'ref', ref: text(item.ref) }] : [];
    const { id, ...rest } = item;
    const blocks = ruleBlocks(rest.text !== undefined ? rest.text : rest);
    if (blocks.length === 0) return [];
    return [text(id) ? { kind: 'text', id: text(id), blocks } : { kind: 'text', blocks }];
  });
  return { title: text(value.title), items };
}

/** Whether the campaign's town mode steps by the part of the day (07 Settlements), so the built three parts hold. */
function townModeByPartOfDay(rulesSets: readonly Record<string, unknown>[]): boolean {
  const exploration = readExploration(rulesSets);
  return !exploration.fallback && exploration.modes.some((m) => isPartOfDay(m.step.unit));
}

/**
 * The between-adventures section across the stack (SM1), as the campaign's choices make it (with no choices, every
 * option is off). `shareLimit` and the block's `who` are not read (ts-59).
 */
export function readBetweenAdventures(rulesSets: readonly Record<string, unknown>[], choices: Choices = {}): BetweenAdventures {
  const stack = sections(rulesSets, choices);
  const gatedField = (key: string) => {
    const value = topField(stack, (s) => s[key]);
    return isRecord(value) ? inPlay(value, choices) : null;
  };
  const list = (key: string): Record<string, unknown>[] => stackedList(stack, key).flatMap((e) => {
      const data = inPlay(e, choices);
      return data ? [data] : [];
    });

  const time = readTime(gatedField('time')) ?? (townModeByPartOfDay(rulesSets) ? { kind: 'threeParts' as const } : { kind: 'flat' as const });
  const pay = topField(stack, (s) => (isRecord(s.lodging) ? s.lodging.pay : undefined));
  const lodgingPay = PAY_WAYS.filter((w) => texts(pay).includes(w));
  const coinChanging = topField(stack, (s) => s.coinChanging) === true;
  const checks = list('checks').flatMap((c): SettlementCheck[] =>
    text(c.id) && text(c.name) ? [{ id: text(c.id), name: text(c.name), parts: texts(c.parts), chance: chanceOf(c.chance), onlyWhen: onlyWhenOf(c.onlyWhen), onHit: readOnHit(c) }] : [],
  );
  const procedure = list('procedure').flatMap((p): ProcedureStep[] =>
    text(p.id) && text(p.name) ? [{ id: text(p.id), name: text(p.name), icon: text(p.icon), kind: text(p.kind), text: text(p.text) }] : [],
  );
  const actions = list('actions').flatMap((a): SettlementAction[] =>
    text(a.id) && text(a.name) && (a.kind === 'settlement' || a.kind === 'downtime')
      ? [{ id: text(a.id), name: text(a.name), kind: a.kind, at: texts(a.at), text: text(a.text), source: text(a.source) }]
      : [],
  );
  const bookData = gatedField('book');
  return { time, lodgingPay, coinChanging, checks, procedure, actions, book: bookData ? readBook(bookData) : null };
}

/** What a `rulesRef` names (a stored place's, SM1): a book item that holds text, or an action; null for anything else. */
export function resolveRulesRef(between: Pick<BetweenAdventures, 'book' | 'actions'>, ref: string): { kind: 'book'; item: Extract<BookItem, { kind: 'text' }> } | { kind: 'action'; action: SettlementAction } | null {
  const id = ref.trim();
  if (!id) return null;
  const item = between.book?.items.find((i): i is Extract<BookItem, { kind: 'text' }> => i.kind === 'text' && i.id === id);
  if (item) return { kind: 'book', item };
  const action = between.actions.find((a) => a.id === id);
  return action ? { kind: 'action', action } : null;
}

/** A part laid on the day: where it starts after the day's start (seconds since midnight), its length, its blocks. */
export interface PartSpan {
  id: string;
  name: string;
  /** Seconds from the calendar day's start (midnight) to the part's start. */
  start: number;
  length: number;
  /** How many blocks it holds: the pack's block, else the part is one block. */
  blocks: number;
}

/**
 * The parts of a day in clock seconds, in order from the first. The pack's start at its `startsAt` hour; the three
 * built parts and the flat part start where the built morning does (clock.ts `morningStarts`, 06:00 on a 24-hour day).
 */
export function dayPartsOf(time: DayTime, units: TimeUnits): PartSpan[] {
  const day = units.day!;
  if (time.kind === 'flat') return [{ id: 'downtime', name: 'downtime', start: morningStarts(units), length: day, blocks: 1 }];
  if (time.kind === 'threeParts') return PARTS_OF_DAY.map((id, i) => ({ id, name: id, start: morningStarts(units) + (i * day) / 3, length: day / 3, blocks: 1 }));
  const hour = units.hour!;
  let at = time.startsAt * hour;
  return time.parts.map((p) => {
    const length = p.hours * hour;
    const span = { id: p.id, name: p.name, start: at, length, blocks: time.block ? Math.max(1, Math.floor(p.hours / time.block.hours)) : 1 };
    at += length;
    return span;
  });
}

/** Where a time on the clock sits: its part, the block in that part (from 0), and the day counted from the first part. */
export interface PartAt {
  part: PartSpan;
  block: number;
  /** Day 0 starts at the first part's start on the clock's first day; a time before it is in day -1. */
  day: number;
}

/** The named part and the block in it for a time on the clock (seconds). */
export function partAt(seconds: number, time: DayTime, units: TimeUnits): PartAt {
  const day = units.day!;
  const parts = dayPartsOf(time, units);
  const first = parts[0]!.start;
  const dayIndex = Math.floor((seconds - first) / day);
  const into = seconds - first - dayIndex * day;
  const part = parts.find((p) => into < p.start - first + p.length) ?? parts[parts.length - 1]!;
  const blockLength = part.length / part.blocks;
  const block = Math.min(part.blocks - 1, Math.floor((into - (part.start - first)) / blockLength));
  return { part, block, day: dayIndex };
}

/** The clock time (seconds) a part starts on a day (counted as `partAt` counts it); null for a part the day lacks. */
export function partStart(partId: string, day: number, time: DayTime, units: TimeUnits): number | null {
  const part = dayPartsOf(time, units).find((p) => p.id === partId);
  return part ? day * units.day! + part.start : null;
}
