// pack:check on a condition's short word for a Save tile (pp-15; docs/specs/player-pack-loop.md, Seam 2's pack:check
// notes). Invented names and figures (hard rule 2).
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { saveShortNotes } from './pack-save-short.mjs';

const fen = { id: 'fen-rules', name: 'Fen rules', saveCategories: [{ key: 'F', name: 'Fever' }, { key: 'W', name: 'Wisps' }] };

describe('a short word for a Save tile (pp-15)', () => {
  // Purpose: a clean pack with short words of 12 letters or fewer, one per condition, gets no note about them.
  it('notes nothing on a clean pack', () => {
    const file = {
      rulesSets: [{ ...fen, saveModifiers: [{ id: 'dusk', name: 'Dusk ward', value: 2, appliesWhen: 'at dusk', short: 'dusk' }] }],
      races: [{ id: 'bog-folk', name: 'Bog folk', saveBonus: [{ bonus: 2, vs: 'marsh-rot fever', short: 'rot' }], saveBonusByCon: { saves: ['F(choking smoke)'], byCon: [{ con: '7+', bonus: 1 }], short: 'smoke' } }],
      classes: [{ id: 'lantern-warden', name: 'Lantern Warden', saveBonus: { bonus: 1, vs: 'Vs Marsh-rot fever', short: 'rot' } }],
      traitLists: [{ id: 'gifts', name: 'Gifts', entries: [{ id: 'twelve', name: 'Twelve', saveBonus: { bonus: 1, vs: 'barrow-lights', short: 'twelve lette' } }] }],
    };
    expect(saveShortNotes(file)).toEqual([]);
    expect(formatNotes(file).filter((n) => n.includes('short'))).toEqual([]);
  });

  // Purpose: a short word over 12 letters is noted wherever it stands: a kindred's, a class's or a trait's saveBonus,
  // a kindred's by-Constitution table (once, not once a save), a rules set's saveModifiers entry.
  it('notes a short word over 12 letters, in each place it may stand', () => {
    const file = {
      rulesSets: [{ ...fen, saveModifiers: [{ id: 'dusk', name: 'Dusk ward', value: 2, appliesWhen: 'at dusk', short: 'dusk and dawn' }] }],
      races: [{ id: 'bog-folk', name: 'Bog folk', saveBonus: { bonus: 2, vs: 'marsh-rot fever', short: 'marsh-rot fever' }, saveBonusByCon: { saves: ['F(choking smoke)', 'W(reek)'], byCon: [{ con: '7+', bonus: 1 }], short: 'smoke and reek' } }],
      classes: [{ id: 'lantern-warden', name: 'Lantern Warden', saveBonus: [{ bonus: 1, vs: 'venom', short: 'thirteen-long' }] }],
      traitLists: [{ id: 'gifts', name: 'Gifts', entries: [{ id: 'hide', name: 'Hide', saveBonus: { bonus: 1, vs: 'barrow-lights', short: 'barrow-lights' } }] }],
    };
    const notes = saveShortNotes(file);
    expect(notes).toEqual([
      'races: "bog-folk": saveBonus: short "marsh-rot fever" is 15 letters; over 12 it wraps on a Save tile. Keep it to a word or two (pp-15).',
      'races: "bog-folk": saveBonusByCon: short "smoke and reek" is 14 letters; over 12 it wraps on a Save tile. Keep it to a word or two (pp-15).',
      'classes: "lantern-warden": saveBonus: short "thirteen-long" is 13 letters; over 12 it wraps on a Save tile. Keep it to a word or two (pp-15).',
      'traitLists: "gifts", "hide": saveBonus: short "barrow-lights" is 13 letters; over 12 it wraps on a Save tile. Keep it to a word or two (pp-15).',
      'rulesSets: "fen-rules": saveModifiers "dusk": short "dusk and dawn" is 13 letters; over 12 it wraps on a Save tile. Keep it to a word or two (pp-15).',
    ]);
    for (const note of notes) expect(formatNotes(file)).toContain(note);
  });

  // Purpose: two entries with one condition (case and a leading "vs" ignored) and different short words are noted,
  // naming both; the same short word twice is not.
  it('notes two entries with one condition and different short words', () => {
    const file = {
      rulesSets: [fen],
      races: [{ id: 'bog-folk', name: 'Bog folk', saveBonus: { bonus: 2, vs: 'venom', short: 'bite' } }],
      classes: [
        { id: 'lantern-warden', name: 'Lantern Warden', saveBonus: { bonus: 1, vs: 'Vs Venom', short: 'sting' } },
        { id: 'reed-witch', name: 'Reed Witch', saveBonus: { bonus: 1, vs: 'venom', short: 'bite' } },
      ],
    };
    const notes = saveShortNotes(file);
    expect(notes).toEqual(['vs "venom" has 2 short words, "bite" (races: "bog-folk": saveBonus; classes: "reed-witch": saveBonus) and "sting" (classes: "lantern-warden": saveBonus); a Save tile shows one line for it with the first, so give them one (pp-15).']);
    expect(formatNotes(file)).toContain(notes[0]);
  });

  // Purpose: the condition of a by-Constitution table's part of a save and of a saveModifiers entry is compared too.
  it('compares a by-Constitution part and a saveModifiers condition with a saveBonus', () => {
    const file = {
      rulesSets: [{ ...fen, saveModifiers: [{ id: 'smoke', name: 'Smoke sense', value: 1, appliesWhen: 'choking smoke', short: 'reek' }] }],
      races: [{ id: 'bog-folk', name: 'Bog folk', saveBonusByCon: { saves: ['F(choking smoke)'], byCon: [{ con: '7+', bonus: 1 }], short: 'smoke' } }],
    };
    expect(saveShortNotes(file)).toEqual(['vs "choking smoke" has 2 short words, "smoke" (races: "bog-folk": saveBonusByCon) and "reek" (rulesSets: "fen-rules": saveModifiers "smoke"); a Save tile shows one line for it with the first, so give them one (pp-15).']);
  });
});
