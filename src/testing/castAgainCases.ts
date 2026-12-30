// What a cast does to one person who may have its status already (MGT3, #1002): one table for the three places that hold
// the rule. The device's `renewOrAdd` is tested on it in src/modules/expedition/spellEffect.test.ts, the stand-in's cast
// and the database's private.cast_statuses in src/testing/scenarios/castStatuses.scenario.ts.
export type CastAgainAnswer = 'add' | 'renew' | 'asCondition';

export interface CastAgainCase {
  says: string;
  /** The spell's `cumulative`; null: its pack does not say. */
  cumulative: boolean | null;
  /** How its condition grows: it stacks, it has levels, or neither. */
  grows: 'stacks' | 'levels' | 'neither';
  /** The person's status of that condition before the cast. */
  before: 'none' | 'on' | 'ended';
  answer: CastAgainAnswer;
}

const again = (cumulative: boolean | null, grows: CastAgainCase['grows'], answer: CastAgainAnswer): CastAgainCase => ({
  says: `cumulative ${cumulative ?? 'absent'}, a condition that ${{ stacks: 'stacks', levels: 'has levels', neither: 'neither stacks nor steps' }[grows]}: ${{ renew: 'starts again', asCondition: 'follows the condition', add: 'is new' }[answer]}`,
  cumulative,
  grows,
  before: 'on',
  answer,
});

export const CAST_AGAIN_CASES: readonly CastAgainCase[] = [
  again(true, 'stacks', 'asCondition'),
  again(true, 'levels', 'asCondition'),
  again(true, 'neither', 'asCondition'),
  again(false, 'stacks', 'renew'),
  again(false, 'levels', 'renew'),
  again(false, 'neither', 'renew'),
  again(null, 'stacks', 'asCondition'),
  again(null, 'levels', 'asCondition'),
  again(null, 'neither', 'renew'),
  { says: 'nobody had it: it is new', cumulative: true, grows: 'stacks', before: 'none', answer: 'add' },
  { says: 'the one before has ended: it is new', cumulative: false, grows: 'neither', before: 'ended', answer: 'add' },
];
