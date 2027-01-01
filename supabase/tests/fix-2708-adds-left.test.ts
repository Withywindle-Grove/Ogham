// What is left of each add on the GM's note (#2708): private.adds_left
// (supabase/migrations/20270102002140_fix_2708_small_saved_faults.sql) and its copy in the stand-in (addsLeft,
// src/testing/fakeDb/addedNotes.ts). Test database only. The note itself: src/testing/scenarios/addedNotes*.scenario.ts.
//   Purpose:
//   1. Over many made-up orders of adds, take-backs and their Undos the database and the stand-in give the same counts.
//   2. The counts are true: where the stack never held less than it had at first, and each Undo of an add took at least
//      what was left of it, just what the stack holds over what it had is noted.
import { expect, it } from 'vitest';
import { addsLeft, type AddStep } from '../../src/testing/fakeDb/addedNotes.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

/** The same made-up numbers in every run. */
function numbers(seed: number) {
  let now = seed;
  return (below: number) => {
    now = (now * 1103515245 + 12345) % 2147483648;
    return Math.floor((now / 2147483648) * below);
  };
}

/**
 * One stack's life, its Undos as the app's (private.joined_left): the steps, what the stack holds over what it had, and
 * whether it ever held less than that, or an Undo took less than was left of its add (`past`).
 */
function life(seed: number): { steps: AddStep[]; over: number; past: boolean } {
  const pick = numbers(seed);
  const had = 3;
  let holds = had;
  let past = false;
  const steps: AddStep[] = [];
  const before = new Map<number, number>();
  const standing = (kind: AddStep['kind']) => steps.filter((s) => s.kind === kind && (kind === 'take' ? s.other === null : !steps.some((u) => u.kind === 'undo' && u.other === s.seq)));
  for (let seq = 1; seq <= 4 + pick(8); seq++) {
    const does = pick(5);
    const [adds, takes] = [standing('add'), standing('take')];
    if (does === 2 && holds > 0) {
      const n = 1 + pick(holds);
      steps.push({ seq, kind: 'take', n, other: null });
      holds -= n;
    } else if (does === 3 && adds.length > 0) {
      const add = adds[pick(adds.length)]!;
      const n = Math.min(add.n, holds - before.get(add.seq)!);
      if (n <= 0) continue;
      past ||= addsLeft(steps).find((a) => a.seq === add.seq)!.left > n;
      steps.push({ seq, kind: 'undo', n, other: add.seq });
      holds -= n;
    } else if (does === 4 && takes.length > 0) {
      const take = takes[pick(takes.length)]!;
      take.other = seq;
      holds += take.n;
    } else {
      const n = 1 + pick(4);
      before.set(seq, holds);
      steps.push({ seq, kind: 'add', n, other: null });
      holds += n;
    }
    past ||= holds < had;
  }
  return { steps, over: holds - had, past };
}

const lives = Array.from({ length: 400 }, (_, i) => life(i * 7919 + 1)).filter((l) => l.steps.length > 0);

it('what is noted is what the stack holds over what it had', () => {
  const whole = lives.filter((l) => !l.past);
  expect(whole.filter((l) => l.steps.some((s) => s.kind === 'undo') && l.steps.some((s) => s.kind === 'take')).length).toBeGreaterThan(20);
  for (const { steps, over } of whole) expect(addsLeft(steps).reduce((sum, a) => sum + a.left, 0), JSON.stringify(steps)).toBe(over);
});

it('the database and the stand-in give the same counts', () => {
  const list = (values: readonly (number | null)[]) => `array[${values.map((v) => v ?? 'null').join(',')}]::bigint[]`;
  const rows = JSON.parse(runSql(
    sqlTarget(),
    lives.map(({ steps }, i) => `select ${i} as life, l.* from private.adds_left(${list(steps.map((s) => s.seq))}, array[${steps.map((s) => `'${s.kind}'`).join(',')}]::text[], ${list(steps.map((s) => s.n))}, ${list(steps.map((s) => s.other))}) l`).join(' union all '),
  )) as Record<string, number | string | null>[];
  const said = rows.map((r) => [r.life, r.seq, r.left_of_it, r.seen_of_it, r.undo_seq ?? 0].map(Number).join(' ')).sort();
  expect(said).toEqual(lives.flatMap(({ steps }, i) => addsLeft(steps).map((a) => [i, a.seq, a.left, a.seen, a.undoSeq].join(' '))).sort());
});
