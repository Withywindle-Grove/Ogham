// The one case table of the replaced encounter rule (spec scene-build, SB8 and SB14; srp-9; #1924; cs-36): each case is one
// chain of invented places, nearest first, and the names of the rules players read there. The GM's reader (`levelsAt`) runs
// it in src/modules/expedition/placeLevels.test.ts; src/testing/scenarios/placeReads.scenario.ts runs it on the stand-in
// and on the real database (public.place_rules_for_players), so the copies can't part. A rule's name is its whole text
// here, so a rule that is left out is a word that must not be found.

export interface EncounterCaseRule {
  /** The rule's id; its own name when left out. */
  id?: string;
  /** The rule's name; '' for a rule nobody can read. */
  name: string;
  /** The pack's mark, as written: only `true` is one. */
  encounter?: unknown;
  gmOnly?: boolean;
}

export interface EncounterCasePlace {
  rules?: EncounterCaseRule[];
  /** The place's own check, as written: only an object is one. */
  encounterCheck?: unknown;
  /** The fields the pack keeps for the GM. */
  gmOnly?: string[];
}

export interface EncounterCase {
  what: string;
  /** The place the group is at, then the places it sits in. */
  chain: EncounterCasePlace[];
  /** The rules players read, nearest first, in the pack's order. */
  open: string[];
}

const wide: EncounterCasePlace = { rules: [{ name: 'Fen walkers', encounter: true }, { name: 'Fen fog' }] };
const check = { name: 'Bell check', chance: { die: 'd6', on: [1] } };

export const ENCOUNTER_RULE_CASES: EncounterCase[] = [
  { what: 'marks on two levels: the narrower rule', chain: [{ rules: [{ name: 'Cellar knocks', encounter: true }] }, wide], open: ['Cellar knocks', 'Fen fog'] },
  { what: 'marks on three levels: the narrowest alone', chain: [{ rules: [{ name: 'Cellar knocks', encounter: true }] }, { rules: [{ name: 'Shrine steps', encounter: true }] }, wide], open: ['Cellar knocks', 'Fen fog'] },
  { what: 'the place says nothing: the nearest level that does', chain: [{ rules: [{ name: 'Wet stairs' }] }, { rules: [{ name: 'Shrine steps', encounter: true }] }, wide], open: ['Wet stairs', 'Shrine steps', 'Fen fog'] },
  { what: 'a narrower check with no rule', chain: [{ encounterCheck: check }, wide], open: ['Fen fog'] },
  { what: 'a narrower check that says none', chain: [{ encounterCheck: { none: true } }, wide], open: ['Fen fog'] },
  { what: 'a narrower check the pack keeps for the GM', chain: [{ encounterCheck: check, gmOnly: ['encounterCheck'] }, wide], open: ['Fen fog'] },
  { what: 'a narrower rule for the GM alone', chain: [{ rules: [{ name: 'Cellar knocks', encounter: true, gmOnly: true }] }, wide], open: ['Fen fog'] },
  { what: 'every narrower rule kept for the GM', chain: [{ rules: [{ name: 'Cellar knocks', encounter: true }], gmOnly: ['rules'] }, wide], open: ['Fen fog'] },
  { what: 'two marks on one place: both', chain: [{ rules: [{ name: 'Cellar knocks', encounter: true }, { name: 'Cellar eyes', encounter: true }] }, wide], open: ['Cellar knocks', 'Cellar eyes', 'Fen fog'] },
  { what: 'a check and a rule on one place: the rule holds', chain: [{ rules: [{ name: 'Cellar knocks', encounter: true }], encounterCheck: check }, wide], open: ['Cellar knocks', 'Fen fog'] },
  { what: 'two marks on the wider place: both go', chain: [{ encounterCheck: check }, { rules: [{ name: 'Fen walkers', encounter: true }, { name: 'Fen lights', encounter: true }, { name: 'Fen fog' }] }], open: ['Fen fog'] },
  { what: 'a mark that is the word true is none', chain: [{ rules: [{ name: 'Cellar knocks', encounter: 'true' }] }, wide], open: ['Cellar knocks', 'Fen walkers', 'Fen fog'] },
  { what: 'a mark that is false is none, on the wider place too', chain: [{ encounterCheck: check }, { rules: [{ name: 'Fen walkers', encounter: false }] }], open: ['Fen walkers'] },
  { what: 'a check that is a list is none', chain: [{ encounterCheck: [check] }, wide], open: ['Fen walkers', 'Fen fog'] },
  { what: 'a narrower marked rule with no name still replaces', chain: [{ rules: [{ id: 'constructor', name: '', encounter: true }] }, wide], open: ['Fen fog'] },
  { what: 'a check alone at the middle level', chain: [{ rules: [{ name: 'Wet stairs' }] }, { encounterCheck: check }, wide], open: ['Wet stairs', 'Fen fog'] },
  { what: 'a check with nothing in it is still one', chain: [{ encounterCheck: {} }, wide], open: ['Fen fog'] },
  { what: 'two rules of one id on the wider place, one marked: both go', chain: [{ encounterCheck: check }, { rules: [{ id: 'twin', name: 'Fen walkers', encounter: true }, { id: 'twin', name: 'Fen lights' }, { name: 'Fen fog' }] }], open: ['Fen fog'] },
  { what: 'an id with spaces round it on the wider place', chain: [{ encounterCheck: check }, { rules: [{ id: ' walkers ', name: 'Fen walkers', encounter: true }, { name: 'Fen fog' }] }], open: ['Fen fog'] },
  { what: 'no mark at all: every rule', chain: [{ rules: [{ name: 'Wet stairs' }] }, { rules: [{ name: 'Fen fog' }] }], open: ['Wet stairs', 'Fen fog'] },
  { what: 'a mark on the wider place alone', chain: [{ rules: [{ name: 'Wet stairs' }] }, wide], open: ['Wet stairs', 'Fen walkers', 'Fen fog'] },
];

/** A case's place as a pack writes it. */
export const encounterCaseEntry = (place: EncounterCasePlace): Record<string, unknown> => ({
  ...(place.rules ? { rules: place.rules.map(({ id, ...rule }) => ({ id: id ?? rule.name.toLowerCase().replaceAll(' ', '-'), ...rule, text: `${rule.name || 'A rule with no name'}, told whole.` })) } : {}),
  ...(place.encounterCheck === undefined ? {} : { encounterCheck: place.encounterCheck }),
  ...(place.gmOnly ? { gmOnly: place.gmOnly } : {}),
});
