// Loop 9d, SE-2 (#1003; docs/specs/magic-tab-spell-effects.md, The readers, seam A): what a spell does in play, whether
// a cast asks "on whom?", and renew or add. Invented spells only (Wenna Rook, Unmake fear reversed as Make fear, Ward of
// the fen, Phantom lantern; the condition Frightened, Warded).
import { describe, expect, it } from 'vitest';
import { CAST_AGAIN_CASES } from '../../testing/castAgainCases.ts';
import { castAsks, castLength, inPlayFacts, renewOrAdd, spellInPlay } from './spellEffect.ts';
import type { Condition } from './statusPlay.ts';

const TURN = 600;
const units = { round: 6, turn: TURN, hour: 6 * TURN };
const frightened: Condition = { id: 'frightened', name: 'Frightened', icon: null, stacks: false, levels: null, defaultRounds: null, note: null };
const warded: Condition = { id: 'warded', name: 'Warded', icon: null, stacks: true, levels: null, defaultRounds: null, note: null };
const conditions = [frightened, warded];
const keys = ['wardens'];

const makeFear = {
  name: 'Make fear',
  targets: 'creatures in range, chosen by you',
  conditionId: 'frightened',
  duration: { value: 1, unit: 'turn' },
  saves: ['spells'],
  concentration: true,
  cumulative: false,
};

describe('what a spell does in play', () => {
  // Purpose: with every field given, the reader names the targets, the condition with its length worked out at the
  // caster's level, the save, concentration and cumulative, so the sheet, the ask, the toast and the log all agree.
  it('reads every fact the pack gives', () => {
    const play = spellInPlay(makeFear, keys, 5, conditions, units);
    expect(play).toMatchObject({
      targets: { kind: 'chosen', words: 'creatures in range, chosen by you', mayIncludeCaster: false },
      condition: { id: 'frightened', name: 'Frightened' },
      length: '1 turn',
      saves: ['spells'],
      concentration: true,
      cumulative: false,
    });
    expect(inPlayFacts(play)).toEqual([
      { label: 'Targets', text: 'creatures in range, chosen by you' },
      { label: 'Puts on', text: 'Frightened, 1 turn' },
      { label: 'Concentration', text: 'yes' },
      { label: 'Cumulative', text: 'no: a second casting does not add' },
    ]);
  });

  // Purpose: the length is worked out at the caster's level, so a level-5 caster reads "7 turns" for "2 + level".
  it("works the length out at the caster's level", () => {
    const play = spellInPlay({ ...makeFear, duration: { formula: '2 + level', unit: 'turn' } }, keys, 5, conditions, units);
    expect(play.length).toBe('7 turns');
  });

  // Purpose: a length that goes by the spell's level reads the level it is cast at (#1005), as the length the cast sends does.
  it("works the length out at the spell's level too", () => {
    const spell = { ...makeFear, duration: { formula: 'level + spelllevel', unit: 'turn' } };
    expect(spellInPlay(spell, keys, 5, conditions, units, false, 3).length).toBe('8 turns');
    expect(castLength(spell, keys, units, { level: 5, spellLevel: 3 }).timer).toEqual({ seconds: 8 * TURN, unit: 'turn' });
  });

  // Purpose: a fact the pack does not give is left out, never guessed (spec: "left out, never guessed").
  it('leaves out each fact the pack does not give', () => {
    const play = spellInPlay({ name: 'Reed whisper' }, keys, 5, conditions, units);
    expect(play).toMatchObject({ targets: null, condition: null, length: null, saves: [], concentration: false, cumulative: null });
    expect(inPlayFacts(play)).toEqual([]);
    // A condition the setting lacks puts nothing on; a duration the reader can't read gives no length.
    const lost = spellInPlay({ conditionId: 'will-o-wisp', duration: { value: 1, unit: 'fortnight' } }, keys, 5, conditions, units);
    expect(lost.condition).toBeNull();
    expect(inPlayFacts(lost)).toEqual([]);
    // The condition without a readable length is named alone.
    expect(inPlayFacts(spellInPlay({ conditionId: 'frightened' }, keys, 1, conditions, units))).toEqual([{ label: 'Puts on', text: 'Frightened' }]);
  });

  // Purpose: `cumulative: true` says a second casting adds; `self` reads as the caster alone; the object form carries
  // the book's words and whether the caster may be picked.
  it('reads cumulative yes, a self spell, and targets that may include the caster', () => {
    const ward = spellInPlay({ targets: 'self', conditionId: 'warded', duration: { value: 6, unit: 'turn' }, cumulative: true }, keys, 1, conditions, units);
    expect(ward.targets).toEqual({ kind: 'self' });
    expect(inPlayFacts(ward)).toEqual([
      { label: 'Targets', text: 'you alone' },
      { label: 'Puts on', text: 'Warded, 6 turns' },
      { label: 'Cumulative', text: 'yes: a second casting adds' },
    ]);
    const blessing = spellInPlay({ targets: { text: 'allies in range', mayIncludeCaster: true } }, keys, 1, conditions, units);
    expect(blessing.targets).toEqual({ kind: 'chosen', words: 'allies in range', mayIncludeCaster: true });
  });

  // Purpose: a field keyed by class reads this class's value, as every spell field may (07).
  it('reads a field keyed by class', () => {
    const play = spellInPlay({ conditionId: { wardens: 'warded', 'eel-witches': 'frightened' } }, keys, 1, conditions, units);
    expect(play.condition?.id).toBe('warded');
  });

  // Purpose: a duration given as concentration or as words reads as its words, never as a timer.
  it('reads a length without a timer in words', () => {
    expect(spellInPlay({ conditionId: 'frightened', duration: 'concentration' }, keys, 1, conditions, units)).toMatchObject({ length: 'while you concentrate', concentration: true });
    expect(spellInPlay({ conditionId: 'frightened', duration: { roll: '1d4', unit: 'turn' } }, keys, 1, conditions, units).length).toBe('1d4 turns, rolled');
    expect(spellInPlay({ conditionId: 'frightened', duration: 'until the moon sets' }, keys, 1, conditions, units).length).toBe('until the moon sets');
  });
});

describe("a reversible spell's two ways", () => {
  const unmakeFear = {
    name: 'Unmake fear',
    reversible: true,
    targets: 'allies in range',
    duration: { value: 1, unit: 'turn' },
    reversed: { name: 'Make fear', conditionId: 'frightened', targets: 'creatures in range, chosen by you', duration: { value: 2, unit: 'turn' } },
  };

  // Purpose: the part follows the way cast: Unmake fear puts nothing on, Make fear puts on Frightened with its own
  // targets and length.
  it('reads the reversed form by its own fields', () => {
    const normal = spellInPlay(unmakeFear, keys, 1, conditions, units);
    expect(normal).toMatchObject({ targets: { kind: 'chosen', words: 'allies in range' }, condition: null });
    const reversed = spellInPlay(unmakeFear, keys, 1, conditions, units, true);
    expect(reversed).toMatchObject({ targets: { kind: 'chosen', words: 'creatures in range, chosen by you' }, condition: { id: 'frightened' }, length: '2 turns' });
  });

  // Purpose: the reversed form shares the spell's targets, length, saves, concentration and cumulative where it gives
  // none of its own, but never borrows the spell's condition: a missing condition is left out, never guessed.
  it("shares the spell's other facts but never its condition", () => {
    const spell = { targets: 'one ally', conditionId: 'warded', duration: { value: 3, unit: 'turn' }, saves: ['spells'], cumulative: false, reversed: { name: 'Unward' } };
    const reversed = spellInPlay(spell, keys, 1, conditions, units, true);
    expect(reversed).toMatchObject({ targets: { words: 'one ally' }, condition: null, length: '3 turns', saves: ['spells'], cumulative: false });
  });
});

describe('whether a cast asks "on whom?"', () => {
  // Purpose: only a spell that puts a condition on someone asks; `self` goes on the caster; no condition casts at once.
  it('asks for a condition on others, puts a self spell on the caster, and casts the rest at once', () => {
    expect(castAsks(spellInPlay(makeFear, keys, 1, conditions, units))).toEqual({ kind: 'ask', offerCaster: false });
    expect(castAsks(spellInPlay({ targets: 'self', conditionId: 'warded' }, keys, 1, conditions, units))).toEqual({ kind: 'self' });
    expect(castAsks(spellInPlay({ targets: 'creatures in range' }, keys, 1, conditions, units))).toEqual({ kind: 'none' });
  });

  // Purpose: the caster is offered when the targets say so, and (sitting B, B3) when the pack gives no targets yet.
  it('offers the caster when the targets may include them, or when the pack gives none', () => {
    expect(castAsks(spellInPlay({ targets: { text: 'allies in range', mayIncludeCaster: true }, conditionId: 'warded' }, keys, 1, conditions, units))).toEqual({ kind: 'ask', offerCaster: true });
    expect(castAsks(spellInPlay({ conditionId: 'warded' }, keys, 1, conditions, units))).toEqual({ kind: 'ask', offerCaster: true });
  });
});

// Purpose (#1002): the length a cast sends is worked out at the caster's level and the way cast, in the shape the
// database takes: figures only with a timer, a rest as a rest, and no timer for words, concentration or dice not rolled.
describe('the length a cast sends', () => {
  const none = { timer: null, untilRest: false, figures: null };
  it.each([
    ['a number', { value: 6, unit: 'turn' }, {}, { ...none, timer: { seconds: 6 * TURN, unit: 'turn' } }],
    ["a formula at the caster's level", { formula: '6 + level', unit: 'turns' }, { level: 3 }, { ...none, timer: { seconds: 9 * TURN, unit: 'turn' }, figures: { level: 3 } }],
    ['dice, rolled', { roll: '1d6', unit: 'hour' }, { roll: 4 }, { ...none, timer: { seconds: 24 * TURN, unit: 'hour' }, figures: { roll: 4 } }],
    ['dice, not rolled yet', { roll: '1d6', unit: 'hour' }, { level: 3 }, none],
    ['a rest', { value: 1, unit: 'rest' }, {}, { ...none, untilRest: true }],
    ['concentration', 'concentration', { level: 3 }, none],
    ['words', 'until the moon sets', {}, none],
    ['nothing', undefined, {}, none],
  ])('%s', (_says, duration, answers, length) => {
    expect(castLength({ duration }, keys, units, answers)).toEqual(length);
  });

  it("reads the reversed way's own length, else the spell's, by class", () => {
    const spell = { duration: { wardens: { value: 1, unit: 'turn' }, others: { value: 9, unit: 'turn' } }, reversed: { duration: { value: 2, unit: 'turn' } } };
    expect(castLength(spell, keys, units, {}).timer?.seconds).toBe(TURN);
    expect(castLength(spell, keys, units, {}, true).timer?.seconds).toBe(2 * TURN);
    expect(castLength({ ...spell, reversed: {} }, keys, units, {}, true).timer?.seconds).toBe(TURN);
  });
});

describe('renew or add', () => {
  const on = [{ actorId: 'pell', conditionId: 'frightened', endedAt: null }];

  // Purpose: a target without the condition gets a new status whatever `cumulative` says.
  it('adds when the target has none of the condition', () => {
    expect(renewOrAdd({ cumulative: false, condition: frightened }, on, 'tamsin')).toBe('add');
    expect(renewOrAdd({ cumulative: true, condition: frightened }, on, 'tamsin')).toBe('add');
  });

  // Purpose: `cumulative: false` renews the length on a target that has it; `true` leaves it to the condition's own
  // stacking (status.add); absent reads as the condition's own stacking: renew when it does not stack, stack when it does.
  it('renews or follows the condition by cumulative true, false and absent', () => {
    expect(renewOrAdd({ cumulative: false, condition: warded }, [{ actorId: 'pell', conditionId: 'warded', endedAt: null }], 'pell')).toBe('renew');
    expect(renewOrAdd({ cumulative: true, condition: frightened }, on, 'pell')).toBe('asCondition');
    expect(renewOrAdd({ cumulative: null, condition: frightened }, on, 'pell')).toBe('renew');
    expect(renewOrAdd({ cumulative: null, condition: warded }, [{ actorId: 'pell', conditionId: 'warded', endedAt: null }], 'pell')).toBe('asCondition');
  });

  // Purpose: the device answers each case of the table that the database's cast is tested on too (#1002).
  it.each(CAST_AGAIN_CASES.map((c) => [c.says, c] as const))('%s', (_says, c) => {
    const levels = c.grows === 'levels' ? [{ id: 'slow', name: 'Slow' }, { id: 'stuck', name: 'Stuck' }] : null;
    const condition = { ...frightened, stacks: c.grows === 'stacks', levels };
    const statuses = c.before === 'none' ? [] : [{ actorId: 'pell', conditionId: 'frightened', endedAt: c.before === 'ended' ? 60 : null }];
    expect(renewOrAdd({ cumulative: c.cumulative, condition }, statuses, 'pell')).toBe(c.answer);
  });

  // Purpose: a status that has ended no longer counts, so the cast adds a fresh one.
  it('adds when the earlier status has ended', () => {
    expect(renewOrAdd({ cumulative: false, condition: frightened }, [{ actorId: 'pell', conditionId: 'frightened', endedAt: 1200 }], 'pell')).toBe('add');
  });
});
