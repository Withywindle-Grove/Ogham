// npm run pack:check on a weapon rule's `bars` (pp-11) and an `armourAllowed` under a class's byOption or a patch
// (pp-12), ruled 2026-12-05 at sitting A of the player-pack loop (scripts/pack-weapon-bars.mjs). Notes only; the ruled
// shapes pass. Every name is made up (hard rule 2).
import { describe, expect, it } from 'vitest';
import { armourNarrowNotes, weaponBarAndArmourLibraryNotes, weaponBarNameNotes, weaponBarShapeNotes } from './pack-weapon-bars.mjs';
import { formatNotes } from './pack-format.mjs';

const classes = [
  { id: 'lantern-warden', name: 'Lantern Warden', weaponProficiencyCategory: 'martial', armourAllowed: { types: ['light', 'medium'], shields: true } },
  { id: 'fen-scribe', name: 'Fen scribe', weaponProficiencyCategory: 'lettered', armourAllowed: { types: ['light'], shields: 'wood' } },
];
const races = [{ id: 'reed-folk', name: 'Reed-folk' }];
const withBars = (bars, more = {}) => ({ classes, races, rulesSets: [{ id: 'fen-rules', name: 'Fen rules', weaponRules: [{ category: 'Hand-cannon', classCategories: ['martial'], bars }] }], ...more });

describe('a weapon rule’s bars (pp-11)', () => {
  // Purpose: the ruled shape, naming what the pack has, passes without a word, among the format notes too.
  it('passes the ruled shape', () => {
    const file = withBars({ classCategories: ['lettered'], classes: ['fen-scribe'], races: ['reed-folk'] });
    expect(weaponBarShapeNotes(file)).toEqual([]);
    expect(weaponBarNameNotes([file])).toEqual([]);
    expect(formatNotes(file).filter((n) => n.includes('bars'))).toEqual([]);
  });

  // Purpose: a bars that isn't the ruled shape is noted, since the app bars no one by it.
  it('notes a bars the app cannot read', () => {
    expect(weaponBarShapeNotes(withBars(['lettered']))).toEqual(['rulesSets: "fen-rules", weaponRules 1 ("Hand-cannon"): bars should be { classCategories, classes, races }, each a list; the app bars no one.']);
    expect(weaponBarShapeNotes(withBars({ races: 'reed-folk' }))).toEqual(['rulesSets: "fen-rules", weaponRules 1 ("Hand-cannon"): bars.races should be a list of kindred ids; the app reads only its words.']);
  });

  // Purpose: a class category, class or kindred no checked pack has is noted (a typo bars no one), among the format notes.
  it('notes a name no checked pack has', () => {
    const file = withBars({ classCategories: ['letterd'], classes: ['fen-scrib'], races: ['reed-fok'] });
    const notes = [
      'rulesSets: "fen-rules", weaponRules 1 ("Hand-cannon"): bars.classCategories names "letterd", a class category no class here carries as weaponProficiencyCategory; it bars no one.',
      'rulesSets: "fen-rules", weaponRules 1 ("Hand-cannon"): bars.classes names "fen-scrib", a class that isn\'t here; it bars no one.',
      'rulesSets: "fen-rules", weaponRules 1 ("Hand-cannon"): bars.races names "reed-fok", a kindred that isn\'t here; it bars no one.',
    ];
    expect(weaponBarNameNotes([file])).toEqual(notes);
    expect(formatNotes(file)).toEqual(expect.arrayContaining(notes));
  });

  // Purpose: an overlay checked alone names its base's classes and kindreds, so it says nothing; checked with the base,
  // a name the base has passes and one no pack has is noted.
  it('checks names across the files given', () => {
    const overlay = { rulesSets: [{ id: 'gun-rules', weaponRules: [{ category: 'Hand-cannon', classCategories: [], bars: { classes: ['fen-scribe', 'bog-knight'], races: ['reed-folk'] } }] }] };
    expect(weaponBarNameNotes([overlay])).toEqual([]);
    expect(weaponBarAndArmourLibraryNotes([{ classes, races }, overlay])).toEqual(['rulesSets: "gun-rules", weaponRules 1 ("Hand-cannon"): bars.classes names "bog-knight", a class that isn\'t here; it bars no one.']);
  });
});

describe('armourAllowed by option (pp-12)', () => {
  // Purpose: a byOption or a patch that widens the class's armour passes without a word.
  it('passes a widening byOption and patch', () => {
    const widened = { ...classes[0], byOption: { 'heavy-mail=on': { armourAllowed: { types: ['light', 'medium', 'heavy'], shields: true } } } };
    const patches = [{ id: 'mail-for-all', byOption: 'heavy-mail=on', match: { kind: 'class', ids: ['lantern-warden', 'fen-scribe'] }, change: { 'armourAllowed.types': { append: 'heavy' } } }];
    expect(armourNarrowNotes([{ classes: [widened, classes[1]], patches }])).toEqual([]);
  });

  // Purpose: a byOption whose armourAllowed drops a type or the shields the class had is noted ("narrows"), among the
  // format notes too.
  it('notes a byOption that narrows', () => {
    const narrowed = { classes: [{ ...classes[0], byOption: { 'heavy-mail=on': { armourAllowed: { types: ['heavy'] } } } }] };
    const note = 'classes: "lantern-warden", byOption "heavy-mail=on": armourAllowed drops "light", "medium" and the shields, which the class\'s own allows; byOption replaces it whole, so write the class\'s own too.';
    expect(armourNarrowNotes([narrowed])).toEqual([note]);
    expect(formatNotes(narrowed)).toContain(note);
  });

  // Purpose: a patch on several classes that sets or removes from armourAllowed and drops what a class had is noted for
  // that class.
  it('notes a patch that narrows', () => {
    const patches = [
      { id: 'iron-ban', byOption: 'heavy-mail=on', match: { kind: 'class', ids: ['lantern-warden', 'fen-scribe'] }, change: { armourAllowed: { types: ['light', 'heavy'], shields: true } } },
      { id: 'no-medium', byOption: 'heavy-mail=on', match: { kind: 'class', ids: ['lantern-warden'] }, change: { 'armourAllowed.types': { remove: ['medium'] } } },
    ];
    expect(armourNarrowNotes([{ classes, patches }])).toEqual([
      'patches 1 (iron-ban) on classes: "lantern-warden": armourAllowed drops "medium", which the class\'s own allows; a set replaces it whole, so write the class\'s own too.',
      'patches 2 (no-medium) on classes: "lantern-warden": armourAllowed drops "medium", which the class\'s own allows; check the patch means to take it away.',
    ]);
  });
});
