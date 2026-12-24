// The name of an everyone's skill by its id, across the rules sets in play (#2101). Every name here is one that the id
// alone cannot give ("hark" is "Listen at doors"), so a name read from the id by mistake fails. Invented content only.
import { describe, expect, it } from 'vitest';
import { skillName } from './skillName.ts';

const fen = { skills: [{ id: 'mud-trap', name: 'Find mud traps' }, { id: 'hark', name: 'Listen at doors' }] };
const zine = { skills: [{ id: 'mud-trap', name: 'Spot mud traps' }] };

describe("a skill's name by its id", () => {
  // Purpose: the rules sets come lowest first, and the highest that names the skill gives the name.
  it("takes the highest rules set's name", () => {
    expect(skillName('mud-trap', [fen, zine])).toBe('Spot mud traps');
    expect(skillName('mud-trap', [zine, fen])).toBe('Find mud traps');
  });

  // Purpose: a skill that only a lower rules set names keeps that set's name, also under a set that has other skills,
  // one with no skills, or one that names it blank.
  it("keeps a lower set's name for a skill the higher sets do not name", () => {
    expect(skillName('hark', [fen, zine])).toBe('Listen at doors');
    expect(skillName('hark', [fen, {}])).toBe('Listen at doors');
    expect(skillName('hark', [fen, { skills: [{ id: 'hark', name: ' ' }] }])).toBe('Listen at doors');
  });

  // Purpose: with no rules set that names it there is no answer, so the caller keeps the id as the pack wrote it.
  it('has no answer where no rules set names the skill', () => {
    expect(skillName('reed-call', [fen, zine])).toBeUndefined();
    expect(skillName('hark', [])).toBeUndefined();
  });
});
