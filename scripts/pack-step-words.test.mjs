// Tests for the pack checker's notes on the words of a creation step (scripts/pack-step-words.mjs; #2492), on invented packs.
import { describe, expect, it } from 'vitest';
import { ADJUST_PANEL, LEANING_PANEL, METHOD_PANEL } from '../src/testing/stepWordsPack.ts';
import fixture from './fixtures/m5b-creation.fixture.json';
import { formatNotes } from './pack-format.mjs';
import { stepWordNotes } from './pack-step-words.mjs';

const STEPS = ['method', 'scores', 'spells'];
const options = [
  { id: 'way', ruleKey: 'creation-method', choices: [{ id: 'either', methods: ['long', 'short'] }, { id: 'long' }, { id: 'short' }] },
  { id: 'omens', choices: [{ id: 'off' }, { id: 'on' }] },
];
const pack = (entries, panel = {}) => ({ options, rulesSets: [{ id: 'fen', gmReference: [{ id: 'making', title: 'Making', entries, ...panel }] }] });
const both = [
  { heading: 'Long', text: 'Slow.', step: 'method', choice: 'long' },
  { heading: 'Short', text: 'Quick.', step: 'method', choice: 'short' },
];
const AT = 'rulesSets: "fen": gmReference, panel "Making", entry';

describe('the words of a creation step', () => {
  // Purpose: a page written right has no note, alone and through the checker's whole run; nor has a pack without the marks.
  it('says nothing of a page that names every method, nor of a pack with no mark', () => {
    expect(stepWordNotes(pack([{ heading: 'Omens', text: 'Read them.', step: 'method', optionalRule: ['omens'] }, ...both]), STEPS)).toEqual([]);
    const whole = { ...fixture, rulesSets: fixture.rulesSets.map((r) => ({ ...r, gmReference: [METHOD_PANEL, ADJUST_PANEL, LEANING_PANEL] })) };
    expect(formatNotes(whole)).toEqual(formatNotes(fixture));
    expect(stepWordNotes(pack([{ heading: 'Tides', text: 'High.' }]), STEPS)).toEqual([]);
    for (const odd of [null, [], {}, { rulesSets: 3, gmReference: 'x' }]) expect(stepWordNotes(odd, STEPS)).toEqual([]);
  });

  // Purpose: each mark the app can't use is named, with what comes of it.
  it('names a step that is none, a rule that names nothing, and a choice with no step or no method', () => {
    expect(
      stepWordNotes(
        pack([
          { heading: 'A', text: 'x', step: 'methods' },
          { heading: 'B', text: 'x', step: 'method', optionalRule: 'omen' },
          { heading: 'C', text: 'x', step: 'method', optionalRule: [] },
          { heading: 'D', text: 'x', optionalRule: 'omens=never' },
          { heading: 'E', text: 'x', choice: 'long' },
          { heading: 'F', text: 'x', step: 'method', choice: 'either' },
          ...both,
        ]),
        STEPS,
      ),
    ).toEqual([
      `${AT} "A": step "methods" isn't a creation step (method, scores, spells); the words show on none.`,
      `${AT} "B": optionalRule names "omen", which isn't an option in this pack; a step never shows these words.`,
      `${AT} "C": optionalRule should be an option's id, or a list of them; a step never shows these words.`,
      `${AT} "D": optionalRule names the choice "never" of "omens", which it doesn't have; a step never shows these words.`,
      `${AT} "E": choice says which choice of a step the words belong to, but there is no step.`,
      `${AT} "F": choice "either" isn't a method a player may pick (the choices a "creation-method" option lists in methods); the words never show.`,
    ]);
  });

  // Purpose: a page that leaves a method out, and a mark in a panel players never read, are said.
  it('names a method the page leaves out, and a mark in a panel of the GM alone', () => {
    expect(stepWordNotes(pack([both[0]]), STEPS)).toEqual(['step "method": the page says nothing of the method "short"; its tile shows the app\'s own lines alone.']);
    expect(stepWordNotes(pack([both[0]], { gmOnly: true }), STEPS)).toEqual([`${AT} "Long": is marked for the step "method", but its panel is the GM's alone, so it never shows there.`]);
  });

  // Purpose (#2500): the chapter on the alignments is held against the setting's own: a choice that is none, one left
  // out, and marks that name none are said; a name in other capitals is the same name.
  it('names an alignment the chapter leaves out, a choice that is none, and a chapter that names none', () => {
    const steps = [...STEPS, 'who'];
    const chapter = (entries) => {
      const file = pack(entries);
      return { ...file, rulesSets: file.rulesSets.map((r) => ({ ...r, alignments: ['Lantern', 'Reed'] })) };
    };
    const free = { heading: 'Leaning', text: 'Everybody leans.', step: 'who' };
    const of = (choice) => ({ heading: choice, text: 'x', step: 'who', choice });
    expect(stepWordNotes(chapter([free, of('lantern'), of('Reed')]), steps)).toEqual([]);
    expect(stepWordNotes(chapter([free, of('Lantern'), of('Tide')]), steps)).toEqual([
      `${AT} "Tide": choice "Tide" isn't one of the setting's alignments (Lantern, Reed); the words never show.`,
      'step "who": the chapter says nothing of the alignment "Reed"; its tile opens the alignmentNotes alone.',
    ]);
    expect(stepWordNotes(chapter([free]), steps)).toEqual(['step "who": no words are marked with an alignment (choice), so none of the marked words show.']);
  });

  // Purpose: the mark on one paragraph inside a longer entry is read, on a lead block only, and not twice.
  it('reads the mark on a lead block, and names one on another block or under a marked entry', () => {
    const text = { blocks: [{ lead: 'Prayer.', text: 'At dawn.', step: 'spells' }] };
    expect(stepWordNotes(pack([{ heading: 'Rites', text }]), STEPS)).toEqual([]);
    expect(stepWordNotes(pack([{ heading: 'Rites', text, step: 'spells' }, { heading: 'Songs', text: { blocks: [{ p: 'Low.', step: 'spells' }] } }]), STEPS)).toEqual([
      `${AT} "Rites", "Prayer.": the whole entry has a step, so the mark inside it isn't read.`,
      `${AT} "Songs": a mark for a creation step stands on a block that isn't a lead; it is read on a whole entry or on a lead block alone.`,
    ]);
  });

  // Purpose: a pack that needs another may name that pack's options and methods: nothing is said of what can't be looked up.
  it('looks up no option and no method for a pack that requires another', () => {
    const overlay = { meta: { requires: ['fen'] }, gmReference: [{ id: 'more', title: 'More', entries: [{ heading: 'G', text: 'x', step: 'method', choice: 'other', optionalRule: 'theirs' }] }] };
    expect(stepWordNotes(overlay, STEPS)).toEqual([]);
  });
});
