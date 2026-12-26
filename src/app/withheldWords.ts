// What a level that the patron withholds says (#2141, 104-A4), on the Magic tab and on the Player tab's pinned Cast
// (#1005), so the two give one answer.
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';

type Words = Parameters<typeof patronWordsOf>[0];

/** The patron as said inside a sentence ("withheld by the Lantern Saint"); "your patron", in its own word, with none. */
export const patronInSentence = (name: string | null, said: string) => (name?.trim() ? name.trim().replace(/^The\s/, 'the ') : `your ${said}`);

/** By the patron, as Pray says it (84-D2): "withheld by the Lantern Saint". */
export const withheldBy = (setting: Words, patron: Patron | null) => `withheld by ${patronInSentence(patron?.name ?? null, patronWordsOf(setting, patron).said)}`;

/** Why its Cast can't cast: the title and the line under it. */
export const withheldCastWords = (setting: Words, patron: Patron | null, level: number): [title: string, why: string] => [
  `Level ${level} spells are withheld.`,
  `They are ${withheldBy(setting, patron)} until you atone.`,
];

/** Why no spell of the patron's is cast while its standing is not known: still being read (undefined), or not readable (null). */
export const unreadCastWords = (setting: Words, patron: Patron | null, standing: PatronStanding | null | undefined): [title: string, why: string] =>
  standing === undefined
    ? [`Still reading your ${patronWordsOf(setting, patron).said}’s favour.`, 'Try again in a moment.']
    : [`Couldn’t read your ${patronWordsOf(setting, patron).said}’s favour.`, 'Check your connection and try again.'];
