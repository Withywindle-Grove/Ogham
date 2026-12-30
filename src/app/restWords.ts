// The words of a rest (scene-build SB11; #1684; page 97, 97-P19, 97-P20, approved 2026-12-21), for the players and the GM.
import { andList } from '../modules/characters/kindredTables.ts';
import type { GroupAnswer } from '../modules/expedition/restFlow.ts';
import type { LinkDetails } from './placeLinesAtHand.ts';

/** The setting's rest rule: its words with their link marks, the pack they come from, and the book's page. */
export interface RestRuleText {
  /** What it is a rule on; "Rest" where it is left out. */
  name?: string;
  text: string;
  home: string | null;
  links: LinkDetails | null;
  source: string | null;
  /** The app's own line, where the pack wrote none: it begins with the word itself, so no name stands before it. */
  plain?: boolean;
}

/** A group that sleeps, and when its night ends ("21:00", `untilWords`); null where this device has not read it. */
export interface Sleeping {
  name: string;
  until: string | null;
}

/** "Group 1 rests until 21:00"; two groups with one hour share it, and with two hours none is said. */
const rests = (groups: readonly Sleeping[]): string => {
  const until = groups.every((g) => g.until === groups[0]?.until) ? groups[0]?.until : null;
  return `${andList(groups.map((g) => g.name))} ${groups.length === 1 ? 'rests' : 'rest'}${until ? ` until ${until}` : ''}`;
};

/** A night's rest (SB26, #1805; the hour, #2424). `open`: why a tap that would move a sleeping group does nothing. */
export const NIGHT_WORDS = {
  open: 'End the night first.',
  /** End expedition, tapped on an awake group's page while others sleep. */
  others: (groups: readonly Sleeping[]) => `${rests(groups)}. End the night there first, or put it away.`,
  camp: { title: 'Sleep', why: 'The party has made camp. The camp’s own night gives the morning.' },
  /** Camp, tapped for the awake groups while others sleep. */
  noCamp: (groups: readonly Sleeping[]) => `${rests(groups)}, so ${groups.length === 1 ? 'it makes' : 'they make'} no camp.`,
  /** Sleep, tapped where another device began this group's night a moment ago. */
  already: 'The party rests already.',
  unread: 'The party couldn’t be read. Check your connection and try again.',
  who: 'Who slept well?',
  /** Asked of the casters, where the setting's spells may fail after a watch (#2426). */
  watch: 'Who stood watch?',
  /** Morning, tapped while an effect "until rest" of a bad sleeper has no answer (#2425). */
  unanswered: 'Say for each effect if it ends or stays.',
} as const;

export const REST_WORDS = {
  due: 'Rest due',
  elect: 'Elect a caller',
  electWhy: 'Select a player to provide final answers for the party. Tell the GM your decision.',
  answer: 'Rest, or push on?',
  rest: 'Rest',
  push: 'Push on',
} as const;

/** "The party rests", "Group 2 pushes on": a group's answer in one line. */
export const restAnswerWords = (who: string, answer: GroupAnswer): string => `${who} ${answer === 'rest' ? 'rests' : 'pushes on'}`;
