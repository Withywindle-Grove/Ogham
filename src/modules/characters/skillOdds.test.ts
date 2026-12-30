// A skill's figure when it is rolled the target or higher on one die (tfs-3, 2026-11-19; plan test-feedback-2026-11-19
// row C14; page M1). Invented skills only (Hark, Forage, Climb).
import { describe, expect, it } from 'vitest';
import { abilityRollFigure, skillOdds, targetFigure } from './skillOdds.ts';

describe('the target figure (tfs-3)', () => {
  // Purpose: a skill rolled the target or higher on a d6 reads "5+ on 1d6", in two parts around the die's glyph.
  it('reads "5+ on 1d6", the glyph between "5+ on" and "1d6"', () => {
    const { shown } = skillOdds(5, 'd6', 'equal-or-over');
    expect(targetFigure(shown, 6)).toEqual({ words: '5+ on 1d6', target: '5+ on', die: '1d6', sides: 6, markAt: 6, said: '5 or more on d6' });
    expect(targetFigure('4+', 8)?.words).toBe('4+ on 1d8');
  });

  // Purpose (sitting C, F2): a skill rolled the target or higher is heard in words as an ability's roll is, "5 or more
  // on d6", from the same function.
  it('is heard "5 or more on d6", the words an ability’s roll is heard in', () => {
    expect(targetFigure('5+', 6)?.said).toBe('5 or more on d6');
    expect(targetFigure('12+', 20)?.said).toBe('12 or more on d20');
    expect(abilityRollFigure({ die: 'd6', target: 5, rollMode: 'equal-or-over' }).said).toBe(targetFigure('5+', 6)?.said);
  });

  // Purpose: the glyph's place in the words falls just after "N+ on ", whatever the number's length, so the row draws
  // "N+ on", the glyph, "1dN".
  it('places the glyph just after "N+ on "', () => {
    for (const [shown, sides] of [['5+', 6], ['12+', 20], ['100+', 100]] as const) {
      const figure = targetFigure(shown, sides)!;
      expect(figure.words.slice(0, figure.markAt)).toBe(`${figure.target} `);
      expect(figure.words.slice(figure.markAt)).toBe(figure.die);
    }
  });

  // Purpose: a skill in the pack's other styles keeps them: "2-in-6", "35%", a value in words, or no value at all.
  it('leaves the other styles alone', () => {
    expect(targetFigure(skillOdds(2, 'd6').shown, 6)).toBeNull();
    expect(targetFigure(skillOdds(35, '%').shown, 100)).toBeNull();
    expect(targetFigure('1-2', 6)).toBeNull();
    expect(targetFigure('—', undefined)).toBeNull();
  });

  // Purpose: a target on a die the glyph can't draw (or none known) keeps its "5+" as before.
  it('keeps "5+" on a die the glyph cannot draw', () => {
    expect(targetFigure('5+', undefined)).toBeNull();
    expect(targetFigure('5+', 7)).toBeNull();
  });
});

describe('an ability’s roll as the skill row’s figure (plf-8; page 53, frame 53-1)', () => {
  // Purpose: a d6 roll reads "2-in-6" with the d6's glyph before it, heard as it reads.
  it('reads a d6 chance "2-in-6", the glyph before it', () => {
    expect(abilityRollFigure({ die: 'd6', target: 2 })).toEqual({ words: '2-in-6', sides: 6, markAt: 0, said: '2-in-6' });
  });
  // Purpose: a percentage roll reads as a percentage skill does, with the d100's glyph.
  it('reads a percentage chance as a percentage skill does, the d100 glyph before it', () => {
    expect(abilityRollFigure({ die: '%', target: 35 })).toEqual({ words: '35%', sides: 100, markAt: 0, said: '35%' });
  });
  // Purpose: a roll of the target or higher reads "5+ on 1d6", the glyph inside it, and is heard "5 or more on d6".
  it('reads "5+ on 1d6" with the glyph inside, heard "5 or more on d6"', () => {
    expect(abilityRollFigure({ die: 'd6', target: 5, rollMode: 'equal-or-over' })).toEqual({ words: '5+ on 1d6', sides: 6, markAt: 6, said: '5 or more on d6' });
  });
});

describe('a skill on any die reads "1-in-N" (#526; ruled 2026-12-03)', () => {
  // Purpose: a skill on a d6 reads "2-in-6", and its odds name the low faces (#1891).
  it('reads a d6 skill "2-in-6", on 1–2', () => {
    expect(skillOdds(2, 'd6')).toEqual({ shown: '2-in-6', odds: 'Succeeds on 1–2, 2 in 6' });
  });
  // Purpose: a skill on a d8 reads "1-in-8", not a bare "1", and names its faces as one on a d6 does (#1891).
  it('reads a d8 skill "1-in-8", on 1', () => {
    expect(skillOdds(1, 'd8')).toEqual({ shown: '1-in-8', odds: 'Succeeds on 1, 1 in 8' });
    expect(skillOdds(1, ' D8 ').shown).toBe('1-in-8');
  });
  // Purpose: a skill on a d10 reads "2-in-10", N the die's sides.
  it('reads a d10 skill "2-in-10"', () => {
    expect(skillOdds(2, 'd10').shown).toBe('2-in-10');
    expect(skillOdds(3, 'd12').shown).toBe('3-in-12');
  });
  // Purpose: a percentage skill still reads "35%", never "35-in-100".
  it('keeps a percentage skill "35%"', () => {
    expect(skillOdds(35, '%').shown).toBe('35%');
    expect(skillOdds(35, 'd%').shown).toBe('35%');
  });
  // Purpose: a skill on a d100 reads as a percentage, "35%", as the ruling keeps percentages (review of #542, nit 4).
  it('reads a d100 skill "35%", not "35-in-100"', () => {
    expect(skillOdds(35, 'd100')).toEqual({ shown: '35%', odds: 'Succeeds on 35 or less on d100, 35 in 100' });
    expect(skillOdds(35, 'D100').shown).toBe('35%');
  });
  // Purpose: a target skill on a die written "D6" keeps its odds in words, as one on "d6" does (review of #542, nit 3).
  it('gives a target skill on "D6" its odds, as on "d6"', () => {
    expect(skillOdds(5, 'D6', 'equal-or-over')).toEqual({ shown: '5+', odds: 'Succeeds on 5 or more, 2 in 6' });
    expect(skillOdds(5, 'd6', 'equal-or-over')).toEqual(skillOdds(5, 'D6', 'equal-or-over'));
  });
  // Purpose: a number past the die's sides, or on no die, is left as the pack gives it rather than read as a chance.
  it('leaves a number the die cannot hold as it is', () => {
    expect(skillOdds(9, 'd8').shown).toBe('9');
    expect(skillOdds(3, undefined).shown).toBe('3');
  });
});
