// Tests for the pack checker's burden words (FX2-5, #746; fx2-15, fx2-17; scripts/pack-burden-words.mjs): unnamed
// burden levels with no levelNames of the rules set's own, a levelNames that isn't a list of words or isn't as long as
// the levels, and a heading that isn't words. Warnings and notes only. Every name is made up.
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { burdenWordNotes } from './pack-burden-words.mjs';

const pack = (encumbrance, more = {}) => ({ rulesSets: [{ id: 'fen-rules', name: 'Fen rules', encumbrance, ...more }] });
const named = { mode: 'coin', coin: { maxLoadCoin: 800, tiers: [{ label: 'Fleet', max: 400 }, { label: 'Laden', max: 800 }] } };
const unnamed = { mode: 'coin', coin: { maxLoadCoin: 800, tiers: [{ max: 400 }, { label: 'Up to 800 coins', max: 800 }] } };

describe('burden levels with no names', () => {
  // Purpose: a pack whose burden levels all have names, a heading in words and a list of names as long as its levels passes with no note.
  it('passes a rules set with named levels, a heading and a list as long as its levels', () => {
    expect(burdenWordNotes(pack(named))).toEqual([]);
    expect(burdenWordNotes(pack({ ...unnamed, heading: 'Load', levelNames: ['Fleet', 'Laden'] }))).toEqual([]);
    // A homebrew pack with no levels of its own may give level names alone (B17).
    expect(burdenWordNotes(pack({ levelNames: ['Fleet', 'Laden', 'Weighed down', 'Staggering'] }))).toEqual([]);
  });

  // Purpose: the checker warns, among the Format notes, when a rules set's burden levels have no names (none, or one that only says its limit) and it gives no levelNames.
  it('warns on unnamed levels with no levelNames, there or under a byOption', () => {
    const note =
      'rulesSets: "fen-rules" encumbrance: 2 of the 2 levels in coin.tiers have no name (no label, or a label that only says its limit), and the rules set gives no levelNames; the app borrows names from another pack, else shows the level as built. Give each level a label, or add encumbrance.levelNames.';
    expect(burdenWordNotes(pack(unnamed))).toEqual([note]);
    expect(formatNotes(pack(unnamed))).toContain(note);
    // The levels an option gives, under the rules set's own byOption.
    expect(burdenWordNotes(pack({ mode: 'none' }, { byOption: { 'burden-rules=detailed': { encumbrance: unnamed } } }))).toEqual([
      'rulesSets: "fen-rules" encumbrance: 2 of the 2 levels in byOption "burden-rules=detailed" coin.tiers have no name (no label, or a label that only says its limit), and the rules set gives no levelNames; the app borrows names from another pack, else shows the level as built. Give each level a label, or add encumbrance.levelNames.',
    ]);
  });

  // Purpose: the checker notes a levelNames that is not a list of words, or not as long as the pack's own levels, and a heading that is not words.
  it('notes a levelNames that is not words or not as long as the levels, and a heading that is not words', () => {
    expect(burdenWordNotes(pack({ ...unnamed, levelNames: 'Fleet' }))).toEqual(['rulesSets: "fen-rules" encumbrance.levelNames should be a list of words, lowest level first; the app reads none of it.']);
    expect(burdenWordNotes(pack({ ...unnamed, levelNames: ['Fleet', 3] }))).toEqual(['rulesSets: "fen-rules" encumbrance.levelNames should be a list of words, lowest level first; the app reads none of it.']);
    expect(burdenWordNotes(pack({ ...unnamed, levelNames: ['Fleet', 'Laden', 'Stuck'] }))).toEqual([
      'rulesSets: "fen-rules" encumbrance.levelNames has 3 names, but the pack\'s levels number 2; the app uses names only where the list is as long as the levels.',
    ]);
    expect(burdenWordNotes(pack({ ...named, heading: '' }))).toEqual(['rulesSets: "fen-rules" encumbrance.heading should be words (the setting\'s word for the burden, "Load"); the app shows "Encumbrance".']);
  });
});
