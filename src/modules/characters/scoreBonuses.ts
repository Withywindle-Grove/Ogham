// What the bonuses of a character (bonusList.ts) do to a score's pop-up (#2600; frame situation-score, approved
// 2026-12-30; docs/07, "Bonuses"): what the score changes, a row each, with a reaction or a loyalty bonus that always
// holds counted into the column of that name, and a column read higher for the kindred (#2591); then each situation with
// the score then and what the table gives then. Never on the score's tile. Pure; every word and number is the pack's.
import { capitalised } from '../../core/chargeUnit.ts';
import { scoreRange, type ColumnSteps } from '../library/fills.ts';
import type { AtTimesWords } from './attackBonuses.ts';
import type { Bonus } from './bonusList.ts';
import { columnWords, scoreEffects, type ScoreEffect } from './creationSteps.ts';
import { signed } from './explain.ts';
import { columnFigure } from './modifierColumns.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The steps of these bonuses for one score, by column: the highest alone, so "as if one step higher" said twice is one step. */
function stepsOn(bonuses: readonly Bonus[], key: string): Map<string, { by: number; source: string }> {
  const on = new Map<string, { by: number; source: string }>();
  for (const { columnSteps, source } of bonuses) {
    for (const [column, by] of Object.entries(columnSteps?.[key] ?? {})) if (by > (on.get(column)?.by ?? -Infinity)) on.set(column, { by, source });
  }
  return on;
}
const plainSteps = (on: ReturnType<typeof stepsOn>) => Object.fromEntries([...on].map(([column, { by }]) => [column, by]));

/** The columns every figure reads higher (fills.ts `columnSteps`): those of the bonuses that always hold. */
export function columnStepsOf(bonuses: readonly Bonus[]): ColumnSteps {
  const always = bonuses.filter((b) => b.when === null);
  return Object.fromEntries([...new Set(always.flatMap((b) => Object.keys(b.columnSteps ?? {})))].map((key) => [key, plainSteps(stepsOn(always, key))]));
}

/** "one step higher", "2 steps lower". */
const stepWords = (by: number) => `${Math.abs(by) === 1 ? 'one step' : `${Math.abs(by)} steps`} ${by < 0 ? 'lower' : 'higher'}`;

/** The two numbers of a bonus that a score's table has a column for. */
const KINDS = ['reaction', 'loyalty'] as const;
type Kind = (typeof KINDS)[number];

/** The column a kind counts into: for reactions the one the encounter's `actions` step names (`modifier`, docs/07), else the first named for it. */
function columnFor(kind: Kind, effects: readonly ScoreEffect[], rulesSets: readonly Record<string, unknown>[]): string | null {
  const steps = rulesSets.flatMap((r) => (Array.isArray(r.encounterSequence) ? r.encounterSequence : [])).filter(isRecord);
  const named = kind === 'reaction' ? steps.flatMap((s) => (s.kind === 'actions' && isRecord(s.modifier) ? [s.modifier.column] : [])) : [];
  const word = new RegExp(`\\b${kind}s?\\b`);
  return (effects.find((e) => named.includes(e.column)) ?? effects.find((e) => word.test(columnWords(e.column))))?.column ?? null;
}

export interface ScoreWorkingInput {
  rulesSets: readonly Record<string, unknown>[];
  key: string;
  /** The score's long name ("Charm"). */
  name: string;
  score: number | null;
  /** The character's filled row, for a setting with no table. */
  row?: unknown;
  /** A column the class decides in the score's place (its literacy), and whose it is in words. */
  own?: Readonly<Record<string, { gives: string; from: string }>>;
  bonuses: readonly Bonus[];
}

/** The pop-up's rows: what always holds, each with its number or words; then each situation (`OnlyAtTimes`). */
export interface ScoreWorking {
  counted: { words: string; number: string }[];
  atTimes: AtTimesWords[];
}

export function scoreWorking(input: ScoreWorkingInput): ScoreWorking {
  const { rulesSets, key, name, score, row } = input;
  const own = Object.fromEntries(Object.entries(input.own ?? {}).map(([column, { gives }]) => [column, gives]));
  const always = input.bonuses.filter((b) => b.when === null);
  const standing = stepsOn(always, key);
  const plain = scoreEffects(rulesSets, key, score, { row, own });
  const stepped = scoreEffects(rulesSets, key, score, { row, own, steps: plainSteps(standing) });
  const columns = Object.fromEntries(KINDS.map((kind) => [kind, columnFor(kind, plain, rulesSets)])) as Record<Kind, string | null>;
  const kindOf = (column: string) => KINDS.find((kind) => columns[kind] === column) ?? null;
  const parts = (kind: Kind | null) => (kind === null ? [] : always.flatMap((b) => (b[kind] ? [{ value: b[kind], source: b.source }] : [])));

  /** A column's figure with a sum of bonuses added; words of the pack's take no sum. */
  const withSum = (effect: ScoreEffect, sum: number) => (typeof effect.value !== 'number' ? effect.gives : columnFigure(effect.value + sum, effect.kind === 'value' ? 'value' : 'modifier'));
  const sumOf = (kind: Kind | null) => parts(kind).reduce((n, p) => n + p.value, 0);

  const counted = stepped.flatMap((effect) => {
    const before = plain.find((p) => p.column === effect.column)!;
    const kind = kindOf(effect.column);
    const step = before.gives === effect.gives ? undefined : standing.get(effect.column);
    const given = parts(kind).map((p) => `${signed(p.value)} from ${p.source}`);
    // The pack writes this column in words: what is added to it is a row of its own.
    if (given.length > 0 && effect.kind === 'text') return [{ words: effect.name, number: effect.gives }, { words: `${effect.name}: ${given.join(', ')}`, number: signed(sumOf(kind)) }];
    if (!step && given.length === 0) return [{ words: [effect.name, input.own?.[effect.column]?.from].filter(Boolean).join(': '), number: effect.gives }];
    const start = before.value === 0 && before.kind === 'modifier' ? [] : [`${before.gives} from ${name}`];
    return [{ words: `${effect.name}: ${[...start, ...(step ? [`${stepWords(step.by)} from ${step.source}`] : []), ...given].join(', ')}`, number: withSum(effect, sumOf(kind)) }];
  });

  const range = scoreRange(rulesSets, key);
  const situations = new Map<string, Bonus[]>();
  for (const bonus of input.bonuses) {
    if (bonus.when === null) continue;
    if (bonus.scores?.by[key] === undefined && bonus.columnSteps?.[key] === undefined && !KINDS.some((kind) => bonus[kind] !== undefined && columns[kind] !== null)) continue;
    const at = bonus.when.toLowerCase();
    situations.set(at, [...(situations.get(at) ?? []), bonus]);
  }
  const atTimes = [...situations.values()].flatMap((bonuses): AtTimesWords[] => {
    // Of two givers of one number in one situation the better alone (Francis, 29 Dec 2026), the first on a tie.
    const best = <T extends { value: number }>(all: readonly T[]) => all.reduce<T | null>((kept, one) => (kept && kept.value >= one.value ? kept : one), null);
    // The score then: inside the score's table and never above the book's highest (`most`), and a score already past
    // that stays. The stop is said where the book gives it, or where the table's end held the score.
    const raised = bonuses.flatMap(({ scores, source }) => {
      const add = scores?.by[key];
      if (add === undefined || score === null) return [];
      const most = scores?.most ?? null;
      const end = add > 0 ? Math.min(range?.max ?? Infinity, most ?? Infinity) : (range?.min ?? -Infinity);
      const value = add > 0 ? Math.max(score, Math.min(score + add, end)) : Math.min(score, Math.max(score + add, end));
      const limit = add > 0 ? (most !== null || value < score + add ? `, ${end} at most` : '') : value > score + add ? `, ${end} at least` : '';
      return value === score ? [] : [{ value, source, words: signed(add), limit }];
    });
    const then = best(raised);
    const added = KINDS.map((kind) => ({ kind, bonus: best(bonuses.flatMap((b) => (b[kind] && columns[kind] !== null ? [{ value: b[kind], source: b.source }] : []))) }));
    const steps = stepsOn(bonuses, key);
    const effects = scoreEffects(rulesSets, key, then?.value ?? score, { row, own, steps: plainSteps(stepsOn([...always, ...bonuses], key)) });
    const figures = effects.flatMap((effect) => {
      const kind = kindOf(effect.column);
      const extra = added.find((a) => a.kind === kind)?.bonus?.value ?? 0;
      const today = stepped.find((e) => e.column === effect.column);
      const figure = withSum(effect, sumOf(kind) + extra);
      if (effect.kind === 'text' && extra !== 0) return [`${effect.name} ${signed(sumOf(kind) + extra)}`];
      return today && figure === withSum(today, sumOf(kind)) ? [] : [`${effect.name} ${figure}`];
    });
    const shown = [...(then ? [`${name} ${then.value}`] : []), ...figures];
    if (shown.length === 0) return [];
    // Who gives what; each number is named only where the row has more than one.
    const givers = [
      ...(then ? [{ what: `to ${name}`, change: then.words, source: then.source, limit: then.limit }] : []),
      ...added.flatMap(({ kind, bonus }) => (bonus ? [{ what: `to ${kind}`, change: signed(bonus.value), source: bonus.source, limit: '' }] : [])),
      ...[...steps].map(([column, { by, source }]) => ({ what: `for ${columnWords(column)}`, change: stepWords(by), source, limit: '' })),
    ];
    const from = givers.map((g) => `${g.change}${givers.length > 1 ? ` ${g.what}` : ''} from ${g.source}${g.limit}`).join('; ');
    return [{ words: capitalised(bonuses[0]!.when!), from, then: shown }];
  });
  return { counted, atTimes };
}
