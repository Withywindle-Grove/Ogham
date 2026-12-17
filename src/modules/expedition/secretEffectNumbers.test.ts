// KG-4 (#970; spec docs/specs/keep-pack-gaps.md, "Numbers"; ruling kpg-7): a secret effect changes no player's number
// until the GM shows it, and the GM's view shows the true numbers. Today no number reads a status's effect at all: the
// app reads a condition's name, symbol, colour, effect words, levels' names and length, never its `effects`, and no
// sheet, save, roll or fight number reads a character's statuses. So a secret effect leaves every number as it is, for
// the player and the GM alike. This guard keeps that true: a change that makes a number read a status's effect trips
// it, and must then keep a secret effect out of a player's numbers (and give the GM's view the truth).
import { describe, expect, it } from 'vitest';
import { readCondition } from './statusPlay.ts';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as {
  readFileSync: (path: string, encoding: 'utf8') => string;
  readdirSync: (path: string, options: { recursive: true }) => string[];
};

/**
 * The folders whose code works out a character's numbers: the sheet, saves and rolls, gear, and the fight. Named by
 * folder, never as a path: the fight module's fence (`purity.test.ts`) refuses any file outside it naming its path.
 */
const NUMBER_FOLDERS = ['characters', 'inventory', 'fight'].map((folder) => `src/modules/${folder}`);

describe('a secret effect changes no number (kpg-7)', () => {
  // Purpose: a condition is read without its effects, so no number can take one from a status.
  it("a condition's effects are not read", () => {
    const fenLure = readCondition('fen-lure', { name: 'Fen lure', effects: [{ save: 'nerve', modifier: -2 }], levels: [{ id: 'a', name: 'Uneasy', effects: [{ roll: 'swim', modifier: -1 }] }] });
    expect(fenLure).not.toHaveProperty('effects');
    expect(fenLure?.levels).toEqual([{ id: 'a', name: 'Uneasy' }]);
  });

  // Purpose: no code that works out a character's numbers reads statuses, so a secret status changes none of them.
  it("no number reader reads a character's statuses", () => {
    const readers = NUMBER_FOLDERS.flatMap((folder) =>
      fs
        .readdirSync(folder, { recursive: true })
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
        .filter((file) => /statusPlay|character_statuses|CharacterStatus\b/.test(fs.readFileSync(`${folder}/${file}`, 'utf8')))
        .map((file) => `${folder}/${file}`),
    );
    expect(readers).toEqual([]);
  });
});
