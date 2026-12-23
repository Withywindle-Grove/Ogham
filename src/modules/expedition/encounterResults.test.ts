// The results on the GM's "An encounter" card (the encounter loop, EN4, SB-1; as a list since encounter steps, ES3, es-2).
// Invented names and numbers.
import { describe, expect, it } from 'vitest';
import type { EncounterAnswer } from './encounterSteps.ts';
import { nextRun, resultsList } from './encounterResults.ts';

let n = 0;
const a = (run: number, kind: EncounterAnswer['kind'], answer: string | null, extra: Partial<EncounterAnswer> = {}): EncounterAnswer => ({
  id: `a${(n += 1)}`,
  campaignId: 'c',
  encounterId: 'e',
  run,
  kind,
  answer,
  otherName: 'Lurkers',
  distance: null,
  unit: null,
  undone: false,
  createdAt: `2026-12-05T10:00:${String(n).padStart(2, '0')}Z`,
  ...extra,
});

describe('the results list (es-2; 78-4, 78-5 C and D)', () => {
  const r = (step: string, words: string) => ({ step, words });

  // Purpose: a full run reads one result a line, in the steps' order, each with its step's plain name; the distance
  // with its unit in full.
  it('reads a full run in the steps’ order, each result beside its step’s plain name', () => {
    const list = resultsList([a(1, 'reaction', 'Neutral'), a(1, 'surprise', 'others'), a(1, 'initiative', 'party'), a(1, 'distance', null, { distance: 65, unit: 'feet' })]);
    expect(list).toEqual([r('Surprise', 'Lurkers surprised'), r('Distance', '65 feet'), r('Initiative', 'Party first'), r('Reaction', 'Neutral')]);
  });

  // Purpose: each answer reads in the app's words; the unit is never shortened (yards, feet or the pack's own).
  it('says each answer in the app’s words, the unit in full', () => {
    expect(resultsList([a(1, 'surprise', 'party')])).toEqual([r('Surprise', 'Party surprised')]);
    expect(resultsList([a(1, 'surprise', 'both')])).toEqual([r('Surprise', 'Both surprised')]);
    expect(resultsList([a(1, 'surprise', 'neither')])).toEqual([r('Surprise', 'No one surprised')]);
    expect(resultsList([a(1, 'initiative', 'others')])).toEqual([r('Initiative', 'Lurkers first')]);
    expect(resultsList([a(1, 'initiative', 'tie')])).toEqual([r('Initiative', 'Tie')]);
    expect(resultsList([a(1, 'distance', null, { distance: 999, unit: 'yards' })])).toEqual([r('Distance', '999 yards')]);
    expect(resultsList([a(1, 'distance', null, { distance: 0, unit: 'paces' })])).toEqual([r('Distance', '0 paces')]);
    expect(resultsList([a(1, 'distance', null, { distance: 30, unit: null })])).toEqual([r('Distance', '30')]);
  });

  // Purpose (78-5 D): a step skipped in the run is left out of the list.
  it('leaves out a step that was skipped', () => {
    expect(resultsList([a(1, 'surprise', 'both'), a(1, 'reaction', 'Friendly')])).toEqual([r('Surprise', 'Both surprised'), r('Reaction', 'Friendly')]);
  });

  // Purpose: with no answer standing there is no list (the card shows Start encounter).
  it('is nothing when no answer stands (none given, or every one undone)', () => {
    expect(resultsList([])).toBeNull();
    expect(resultsList([a(1, 'surprise', 'both', { undone: true })])).toBeNull();
  });

  // Purpose (SB-1, the built rule): the old run's list stays until the new run has an answer, then the new run's
  // replaces it whole.
  it('keeps the old run’s list until the new run has an answer, then reads the new run whole', () => {
    const first = [a(1, 'surprise', 'others'), a(1, 'distance', null, { distance: 40, unit: 'feet' }), a(1, 'reaction', 'Neutral')];
    const old = [r('Surprise', 'Lurkers surprised'), r('Distance', '40 feet'), r('Reaction', 'Neutral')];
    expect(resultsList(first)).toEqual(old);
    // Again: run 2 answers only Initiative; the old run's distance and reaction are left out.
    expect(resultsList([...first, a(2, 'initiative', 'party')])).toEqual([r('Initiative', 'Party first')]);
    // The new run's only answer undone: the old run's list comes back.
    expect(resultsList([...first, a(2, 'initiative', 'party', { undone: true })])).toEqual(old);
  });

  // Purpose: the pack's order of steps is the list's order where it is given.
  it('follows the pack’s order of steps where it is given', () => {
    expect(resultsList([a(1, 'surprise', 'party'), a(1, 'initiative', 'tie')], ['initiative', 'surprise'])).toEqual([r('Initiative', 'Tie'), r('Surprise', 'Party surprised')]);
  });

  // Purpose (78-5 C): a 45-letter name stays whole in its result; the card wraps it, the reader never cuts it.
  it('keeps a long name whole', () => {
    const name = 'Bartholomew Reedwater-Finch of the Lower Fens';
    expect(name).toHaveLength(45);
    expect(resultsList([a(1, 'initiative', 'others', { otherName: name })])).toEqual([r('Initiative', `${name} first`)]);
  });
});

describe('the next run', () => {
  it('is 1 with no answers, and one past every run that has an answer, undone or not', () => {
    expect(nextRun([])).toBe(1);
    expect(nextRun([a(1, 'surprise', 'party'), a(3, 'surprise', 'party', { undone: true })])).toBe(4);
  });
});
