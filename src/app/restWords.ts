// The words of a rest (scene-build SB11; #1684; page 97, 97-P19, 97-P20, approved 2026-12-21), for the players and the GM.
import type { GroupAnswer } from '../modules/expedition/restFlow.ts';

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
