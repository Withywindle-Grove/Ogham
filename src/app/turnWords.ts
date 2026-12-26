// Turn the undead's words (loop 9a, RC-9 #987; 84-B1, 84-I1): the targets line. The app rolls
// nothing: the player rolls at the table (mgt-30, #2133). Pure; the screens (`turnUndead.tsx`) draw it.
import type { Turning } from '../modules/characters/turning.ts';

/** The targets in words, "2 HD: 5+, 3 HD: 9+" (a comma, never a middle dot: words rule 11), an automatic result as the pack writes it ("1 HD: S"); '' with none. */
export const targetsWords = (turning: Pick<Turning, 'targets'>): string =>
  (turning.targets ?? []).map((t) => ('roll' in t ? `${t.column}: ${t.roll}+` : `${t.column}: ${t.auto}`)).join(', ');
