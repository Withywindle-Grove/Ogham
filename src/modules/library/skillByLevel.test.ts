// A skill's chance that rises by level (spec setting-format, A-D3; ruling lb-23, C-F2; 11 G-116): a rules set skill's
// number for a class (or a kindred, or everyone) may be `{ "byLevel": [{ "level", "value" }] }`, and the character's
// filled skill reads the row with the highest level at or below theirs, through the built fill path, so every place
// that shows a filled skill shows it with no change of its own. Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { ruleFills } from './fills.ts';
import { rowAtLevel } from './byLevel.ts';
import { skillsOf } from '../characters/play.ts';

const reedSense = { byLevel: [{ level: 1, value: '1 in 6' }, { level: 4, value: '2 in 6' }, { level: 8, value: '3 in 6' }] };
const rules = { skills: [{ id: 'reed-sense', name: 'Reed-sense', die: 'd6', fill: { classes: { 'lantern-warden': reedSense } } }] };
const warden = { id: 'lantern-warden', name: 'Lantern Warden' };
const fillsAt = (level: number) => ruleFills([rules], { klass: warden, race: null, classRef: 'lantern-warden', level }, {});

describe("a skill's chance by level (A-D3)", () => {
  // Purpose: a Lantern Warden's Reed-sense reads the row for their level: 1 in 6 at levels 1 to 3, 2 in 6 at 4 to 7,
  // 3 in 6 from 8 on.
  it('reads the row with the highest level at or below the character’s', () => {
    expect(fillsAt(1)['skills.reed-sense']).toBe(1);
    expect(fillsAt(3)['skills.reed-sense']).toBe(1);
    expect(fillsAt(4)['skills.reed-sense']).toBe(2);
    expect(fillsAt(7)['skills.reed-sense']).toBe(2);
    expect(fillsAt(8)['skills.reed-sense']).toBe(3);
    expect(fillsAt(12)['skills.reed-sense']).toBe(3);
  });

  // Purpose: a character below the first row gets no chance: the skill is passed over, never guessed.
  it('gives no chance below the first row', () => {
    expect(fillsAt(0)['skills.reed-sense']).toBeUndefined();
    // Without the level known, nothing is guessed either.
    expect(ruleFills([rules], { klass: warden, race: null, classRef: 'lantern-warden' }, {})['skills.reed-sense']).toBeUndefined();
  });

  // Purpose: the Skills list shows the filled chance as it shows any skill, with no change of its own.
  it('shows on the Skills list as any filled skill', () => {
    const skill = skillsOf(fillsAt(4), warden, {}, [rules]).find((s) => s.code === 'reed-sense');
    expect(skill?.shown).toBe('2-in-6');
    expect(skill?.chance).toEqual({ hits: 2, sides: 6 });
  });

  // Purpose: on a skill rolled equal-or-over, a row's chance is written on the skill's own scale (2 in 6 is 5+).
  it('writes the row on the skill’s own scale', () => {
    const over = { skills: [{ id: 'reed-sense', die: 'd6', rollMode: 'equal-or-over', default: reedSense }] };
    expect(ruleFills([over], { klass: null, race: null, level: 5 }, {})['skills.reed-sense']).toBe(5);
  });
});

describe('the row for a level (one function)', () => {
  // Purpose: the row with the highest whole level at or below the one asked counts, in whatever order the rows are
  // written; none when every row is higher; a row with no whole level is passed over.
  it('picks the highest row at or below the level', () => {
    const rows = [{ level: 8, v: 'c' }, { level: 1, v: 'a' }, { level: 4, v: 'b' }, { level: 'x', v: 'odd' }, { level: 2.5, v: 'half' }];
    expect(rowAtLevel<{ v: string }>(rows, 5)?.v).toBe('b');
    expect(rowAtLevel<{ v: string }>(rows, 1)?.v).toBe('a');
    expect(rowAtLevel(rows, 0)).toBeNull();
    expect(rowAtLevel('not a list', 3)).toBeNull();
  });
});
