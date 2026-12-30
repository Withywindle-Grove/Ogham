// The `rolls` head of the shared P1-like character (layoutP1Character.ts): abilities with a roll (page 53, frames 53-1
// and 53-2; plf-8, plf-9). Invented names and numbers only (hard rule 2).

/** The kindred's long-named ability with a roll (frame 53-1's messy data): 57 characters. */
export const P1_LONG_ROLL = 'Sense of the deep and drowned stonework of the elder weir';

/** The kindred's: Water sense (2-in-6), Marsh sight (no roll), the long one rolled the target or higher (5+ on d6) in one situation (#2555). */
export const ROLL_KINDRED_ABILITIES = [
  { name: 'Water sense', note: 'Marsh-born hear water moving behind a wall when they stop and listen.', roll: { die: 'd6', target: 2 } },
  { name: 'Marsh sight', note: 'Sees through the marsh mist.' },
  { name: P1_LONG_ROLL, note: 'Keeps their feet on wet ground.', roll: { die: 'd6', target: 5, rollMode: 'equal-or-over', when: 'in tall reeds or thick undergrowth' } },
];

/** The class's: Lantern oath (3 uses a day, 35% underground) and Ward of light (at level 5, its roll not shown yet). */
export const ROLL_CLASS_ABILITIES = [
  { name: 'Lantern oath', note: 'A Lantern Warden reads old weir-marks.', uses: { count: 3, per: 'day' }, roll: { die: '%', target: 35, when: 'underground' } },
  { name: 'Ward of light', note: 'Wards a lit lamp.', fromLevel: 5, roll: { die: 'd6', target: 3 } },
];

/** The play state: four pinned (two rows, the block, the long row), one use of Lantern oath spent. */
export const ROLL_PLAY = {
  pins: ['Water sense', 'Marsh sight', 'Lantern oath', P1_LONG_ROLL].map((key) => ({ kind: 'trait', key })),
  uses_spent: { 'Lantern oath': 1 },
};
