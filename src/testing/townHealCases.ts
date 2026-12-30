// One table of cases for what the dice of a night or a full day can give (#2274): the app's diceRange and the database's
// private.dice_range are held to it. `null`: no dice.
export const DICE_CASES: readonly (readonly [dice: string, range: readonly [least: number, most: number] | null])[] = [
  ['1d4', [1, 4]],
  ['d6', [1, 6]],
  [' 2 d 6 + 1 ', [3, 13]],
  ['1D3-1', [0, 2]],
  ['1d4 − 6', [0, 0]],
  ['3d6 × 10', [30, 180]],
  ['1d3 hp', [1, 3]],
  ['0d6', null],
  ['1d0', null],
  ['1d4 per level', null],
  ['a good meal', null],
  ['', null],
];
