// The results line on the GM's "An encounter" card (the encounter loop, EN4; spec "Runs and the results line", SB-1).
// Invented names and numbers.
import { describe, expect, it } from 'vitest';
import type { EncounterAnswer } from './encounterSteps.ts';
import { nextRun, resultsLine } from './encounterResults.ts';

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

describe('the results line', () => {
  it('reads a full run in the steps’ order, with a comma between (Francis, “A”: no middle dot)', () => {
    const line = resultsLine([a(1, 'reaction', 'Neutral'), a(1, 'surprise', 'others'), a(1, 'initiative', 'party'), a(1, 'distance', null, { distance: 65, unit: 'feet' })]);
    expect(line).toBe('Lurkers surprised, 65 ft, Party first, Neutral');
  });

  it('says each answer in the app’s words, yards as “yd” and any other unit as the pack wrote it', () => {
    expect(resultsLine([a(1, 'surprise', 'party')])).toBe('Party surprised');
    expect(resultsLine([a(1, 'surprise', 'both')])).toBe('Both surprised');
    expect(resultsLine([a(1, 'surprise', 'neither')])).toBe('No surprise');
    expect(resultsLine([a(1, 'initiative', 'others')])).toBe('Lurkers first');
    expect(resultsLine([a(1, 'initiative', 'tie')])).toBe('Tie');
    expect(resultsLine([a(1, 'distance', null, { distance: 999, unit: 'yards' })])).toBe('999 yd');
    expect(resultsLine([a(1, 'distance', null, { distance: 0, unit: 'paces' })])).toBe('0 paces');
  });

  it('leaves out a step that was skipped: “Both surprised, Tie”', () => {
    expect(resultsLine([a(1, 'surprise', 'both'), a(1, 'initiative', 'tie')])).toBe('Both surprised, Tie');
  });

  it('is nothing when no answer stands (none given, or every one undone)', () => {
    expect(resultsLine([])).toBeNull();
    expect(resultsLine([a(1, 'surprise', 'both', { undone: true })])).toBeNull();
  });

  it('keeps the old run’s line until the new run has an answer, then reads the new run whole (SB-1)', () => {
    const first = [a(1, 'surprise', 'others'), a(1, 'distance', null, { distance: 40, unit: 'feet' }), a(1, 'reaction', 'Neutral')];
    expect(resultsLine(first)).toBe('Lurkers surprised, 40 ft, Neutral');
    // Again: run 2 answers only Initiative; the old run's distance and reaction are left out.
    expect(resultsLine([...first, a(2, 'initiative', 'party')])).toBe('Party first');
    // The new run's only answer undone: the old run's line comes back.
    expect(resultsLine([...first, a(2, 'initiative', 'party', { undone: true })])).toBe('Lurkers surprised, 40 ft, Neutral');
  });

  it('follows the pack’s order of steps where it is given', () => {
    expect(resultsLine([a(1, 'surprise', 'party'), a(1, 'initiative', 'tie')], ['initiative', 'surprise'])).toBe('Tie, Party surprised');
  });
});

describe('the next run', () => {
  it('is 1 with no answers, and one past every run that has an answer, undone or not', () => {
    expect(nextRun([])).toBe(1);
    expect(nextRun([a(1, 'surprise', 'party'), a(3, 'surprise', 'party', { undone: true })])).toBe(4);
  });
});
