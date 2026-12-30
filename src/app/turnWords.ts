// Turn the undead's words (loop 9a, RC-9 #987; 84-B1, 84-I1): the targets line. The app rolls
// nothing: the player rolls at the table (mgt-30, #2133). Pure; the screens (`turnUndead.tsx`) draw it.
import { usesWords } from '../modules/characters/magicLists.ts';
import { countedUses, type Turning } from '../modules/characters/turning.ts';

/** The targets in words, "2 HD: 5+, 3 HD: 9+" (a comma, never a middle dot: words rule 11), an automatic result as the pack writes it ("1 HD: S"); '' with none. */
export const targetsWords = (turning: Pick<Turning, 'targets'>): string =>
  (turning.targets ?? []).map((t) => ('roll' in t ? `${t.column}: ${t.roll}+` : `${t.column}: ${t.auto}`)).join(', ');

/** The limit of a turning after its die on the row (#2536): "back each day" for a use that is counted, "once a turn" for one that is not; '' with none. */
export const turnLimit = (turning: Pick<Turning, 'uses'>): string => {
  const counted = countedUses(turning);
  return counted ? (counted.per ? `back each ${counted.per}` : '') : usesWords(turning.uses).toLowerCase();
};
