// FX2-4 (#745), item 3 (fx2-16; dec-save-bonus-in-number-2026-11-24.md; page 72, frame 72-A4, approved 2026-12-07).
// Seam 1, the save number without a screen. Invented content only (hard rule 2): Bog folk, Lantern Warden, Lamp-eye,
// the Fever (F) and Wisps (W) saves. Purposes, each a plain sentence:
//   1. Each shape of always-on bonus the packs use is counted into the number to roll: a kindred's, a class's, a
//      trait's, and one from a score's row (the kindred's by-Constitution table naming a whole save).
//   2. All four on one save: the number is the base moved by each, and the save's pop-up lists the base (the class at
//      its level) and then each modifier on its own line, with the number it gives.
//   3. A bonus that holds at times is never in the number: it is a row of its own on the save's pop-up.
import { describe, expect, it } from 'vitest';
import { saveWorking, type SaveWorkingInput } from '../modules/characters/saveWorking.ts';
import { saveSheetOf } from './FigureSheets.tsx';

const input = (over: Partial<SaveWorkingInput> = {}): SaveWorkingInput => ({
  filled: { 'saves.F': 15, 'saves.W': 14 },
  rulesSets: [{ rolls: { save: { die: 'd20', pass: 'atOrOver' } } }],
  race: null,
  raceName: 'Bog folk',
  klass: { name: 'Lantern Warden' },
  className: 'Lantern Warden',
  level: 3,
  scores: {},
  label: (k) => k,
  ...over,
});

describe('the save number counts every always-on bonus (fx2-16)', () => {
  it("counts a kindred's bonus", () => {
    expect(saveWorking('F', input({ race: { saveBonus: 2 } }))!.figure).toBe(13);
  });

  it("counts a class's bonus", () => {
    expect(saveWorking('F', input({ klass: { name: 'Lantern Warden', saveBonus: 1 } }))!.figure).toBe(14);
  });

  it("counts a trait's bonus", () => {
    expect(saveWorking('F', input({ traits: [{ name: 'Lamp-eye', saveBonus: 3 }] }))!.figure).toBe(12);
  });

  it("counts a bonus from a score's row (the kindred's table by Constitution, naming a whole save)", () => {
    const race = { saveBonusByCon: { saves: ['F'], byCon: [{ con: '9+', bonus: 2 }] } };
    expect(saveWorking('F', input({ race, scores: { CON: 12 } }))!.figure).toBe(13);
  });

  it('with all four on one save, the tile number has each counted and the pop-up lists the base and each modifier', () => {
    const race = { saveBonus: 1, saveBonusByCon: { saves: ['F'], byCon: [{ con: '9+', bonus: 2 }] } };
    const klass = { name: 'Lantern Warden', saveBonus: 1 };
    const traits = [{ name: 'Lamp-eye', saveBonus: 3 }];
    const worked = saveWorking('F', input({ race, klass, traits, scores: { CON: 12 } }))!;
    expect(worked.figure).toBe(15 - 2 - 1 - 1 - 3);
    const sheet = saveSheetOf(worked, 3);
    expect(sheet.working.map((r) => [r.words, r.number])).toEqual([
      ['Lantern Warden at level 3', 15],
      ['+2 from Bog folk', 13],
      ['+1 from Bog folk', 12],
      ['+1 from Lantern Warden', 11],
      ['+3 from Lamp-eye', 8],
    ]);
    expect(sheet.atTimes).toEqual([]);
  });

  it("a bonus that holds at times is not in the number: it is a row on the save's pop-up, with who gives it", () => {
    const traits = [{ name: 'Lamp-eye', saveBonus: [{ bonus: 2, against: 'vs marsh-rot fever', short: 'rot' }] }];
    const worked = saveWorking('F', input({ race: { saveBonus: 4 }, traits }))!;
    expect(worked.figure).toBe(11);
    expect(worked.atTimes.map((r) => r.number)).toEqual([9]);
    expect(saveSheetOf(worked, 3).atTimes.map((r) => [r.words, r.from])).toEqual([['Vs marsh-rot fever', '+2 from Lamp-eye']]);
  });
});
