// Which number counts when a kindred and a class both give one for a skill in one situation (#2532; docs/07).
import { describe, expect, it } from 'vitest';
import { skillTargetsBySource, targetNotes, type SituationScale } from './skillTargets.ts';

const scale: SituationScale = (id) => (id === 'delve' ? { die: 'd6', rollMode: 'equal-or-over' } : id === 'hark' ? { die: 'd6' } : { die: '%' });
const given = (delve: number, hark: number, rope: number) => ({
  skillTargets: { delve: { value: delve, when: 'wading' }, hark: { value: hark, when: 'wading' }, rope: { value: rope, when: 'wading' } },
});

describe('a kindred and a class with a number for the same situation', () => {
  // Purpose: only the better chance counts: the lower target, else the higher number of faces or percent.
  it('keeps the number with the better odds, under whoever gave it', () => {
    const { all, ofRace, ofClass } = skillTargetsBySource(scale, given(5, 2, 40), given(4, 3, 30));
    expect(targetNotes(all, scale)).toEqual({ 'skills.delve': '4+ when wading', 'skills.hark': '3-in-6 when wading', 'skills.rope': '40% when wading' });
    expect(targetNotes(ofRace, scale)).toEqual({ 'skills.rope': '40% when wading' });
    expect(targetNotes(ofClass, scale)).toEqual({ 'skills.delve': '4+ when wading', 'skills.hark': '3-in-6 when wading' });
  });

  // Purpose: a tie is said once, as the kindred's.
  it('says a tie once', () => {
    const { ofRace, ofClass } = skillTargetsBySource(scale, given(5, 2, 40), given(5, 2, 40));
    expect(Object.keys(targetNotes(ofRace, scale))).toHaveLength(3);
    expect(targetNotes(ofClass, scale)).toEqual({});
  });

  // Purpose: numbers for two different situations both stay.
  it('keeps two different situations', () => {
    const other = { skillTargets: { delve: { value: 4, when: 'foraging' } } };
    expect(targetNotes(skillTargetsBySource(scale, given(5, 2, 40), other).all, scale)['skills.delve']).toBe('5+ when wading; 4+ when foraging');
  });
});
