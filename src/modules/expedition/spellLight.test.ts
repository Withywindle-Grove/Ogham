// The magic loop, MG6 (#668; SB-8 "A"): the light a cast starts, read from the spell's pack entry. Invented spells
// and light types only (Fen Rules: "Spark of the Fen", the light type "fen-glow").
import { describe, expect, it } from 'vitest';
import { spellLight } from './spellLight.ts';

const TURN = 600;
const units = { round: 6, turn: TURN, hour: 6 * TURN };
const fenGlow = { name: 'Fen glow', duration: 6, unit: 'turn', warnAt: 1 };
const types = new Map<string, Record<string, unknown>>([
  ['fen-glow', fenGlow],
  ['marsh-candle', { name: 'Marsh candle', duration: 'permanent' }],
  ['bog-lamp', { name: 'Bog lamp', duration: { formula: '1d6' }, unit: 'turn' }],
]);
const at = (spell: Record<string, unknown>, level = 1, reversed = false, keys = ['wardens']) => spellLight(spell, keys, level, types, units, reversed);

describe('the light a cast starts (SB-8)', () => {
  it('a spell that names no light type lights nothing', () => {
    expect(at({ duration: { value: 2, unit: 'turn' } })).toBeNull();
  });

  it('a light type the pack does not have lights nothing', () => {
    expect(at({ lightTypeId: 'will-o-wisp' })).toBeNull();
  });

  it("the spell's own duration as a value times the light, warning as the light type says", () => {
    expect(at({ lightTypeId: 'fen-glow', duration: { value: 3, unit: 'turns' } })).toEqual({ typeId: 'fen-glow', seconds: 3 * TURN, warnSeconds: TURN });
  });

  // #573: the unit is read without regard to case, for the spell's own duration and the light type's.
  it("reads the spell's and the light type's unit without regard to case", () => {
    for (const unit of ['Turns', 'TURNS', 'turns']) {
      expect(at({ lightTypeId: 'fen-glow', duration: { value: 6, unit } })?.seconds).toBe(6 * TURN);
      expect(at({ lightTypeId: 'fen-glow', duration: { formula: '2 + level', unit } }, 4)?.seconds).toBe(6 * TURN);
      const capital = new Map([['fen-glow', { ...fenGlow, unit }]]);
      expect(spellLight({ lightTypeId: 'fen-glow', duration: 'Until dawn' }, ['wardens'], 1, capital, units)).toEqual({ typeId: 'fen-glow', seconds: 6 * TURN, warnSeconds: TURN });
    }
  });

  it("the spell's duration as a formula is worked out at the caster's level", () => {
    expect(at({ lightTypeId: 'fen-glow', duration: { formula: '2 + level', unit: 'turn' } }, 4)).toEqual({ typeId: 'fen-glow', seconds: 6 * TURN, warnSeconds: TURN });
  });

  it("a duration in words, or rolled, gives way to the light type's length", () => {
    expect(at({ lightTypeId: 'fen-glow', duration: 'Instant' })?.seconds).toBe(6 * TURN);
    expect(at({ lightTypeId: 'fen-glow', duration: { roll: '1d4', unit: 'turn' } })?.seconds).toBe(6 * TURN);
  });

  it('with neither length, the light burns until put out', () => {
    expect(at({ lightTypeId: 'marsh-candle', duration: 'Instant' })).toEqual({ typeId: 'marsh-candle', seconds: null, warnSeconds: null });
    expect(at({ lightTypeId: 'bog-lamp' })).toEqual({ typeId: 'bog-lamp', seconds: null, warnSeconds: null });
  });

  it('a lightTypeId keyed by class reads the caster class, and lights nothing for a class it does not name', () => {
    const spell = { lightTypeId: { wardens: 'fen-glow', reedwitch: 'marsh-candle' } };
    expect(at(spell, 1, false, ['reedwitch'])?.typeId).toBe('marsh-candle');
    expect(at(spell, 1, false, ['wardens'])?.typeId).toBe('fen-glow');
    expect(at(spell, 1, false, ['ferryman'])).toBeNull();
  });

  it('the reversed form lights nothing', () => {
    expect(at({ lightTypeId: 'fen-glow' }, 1, true)).toBeNull();
  });
});
