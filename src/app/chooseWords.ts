// "Nothing ready"'s words on the Magic tab, and where a caster chooses its spells (moved out of MagicTab.tsx, cs-10).
import type { CastingKind } from '../modules/characters/magicTabView.ts';

/** "Nothing ready"'s line for a caster who hasn't chosen (mockup magic/04; B's Departure 2, back with C and D). */
export const NOTHING_CHOSEN = "You haven't chosen since your last rest. Choose in Prepare; they're ready after you rest.";

/**
 * Where a caster chooses (MP-3, MP-4; stories 1, 23): Memorise for an arcane caster, Pray for a divine one, Prepare for
 * a class with no casting kind (review of PR 1320, nit 2).
 */
export const chooseIn = (kind: CastingKind | null) => (kind === 'arcane' ? 'Memorise' : kind === 'divine' ? 'Pray' : 'Prepare');

/** "Nothing ready"'s line, naming where this caster chooses (`NOTHING_CHOSEN` for Prepare). */
export const nothingChosen = (kind: CastingKind | null) => NOTHING_CHOSEN.replace('Prepare', chooseIn(kind));

/** "Nothing ready"'s line while the first spells are open (fsr-10; page 46, 46A). */
export const CHOOSE_AT_ONCE = 'Choose in Prepare. What you choose is ready at once.';

/** "Nothing ready"'s line while the first spells are open, naming where this caster chooses. */
export const chooseAtOnce = (kind: CastingKind | null) => CHOOSE_AT_ONCE.replace('Prepare', chooseIn(kind));
