// Cases for how the hidden-values canary finds a number mark in a text, without a database: `sceneSecretsIn`
// (hiddenCanaryScene.ts). The sweep itself is hidden-canary.test.ts. Each id is invented, but the first, which a run
// on GitHub drew by chance on 27 Dec 2026.
import { describe, expect, it } from 'vitest';
import { numberMark } from './hiddenCanaryLater.ts';
import { sceneSecretsIn } from './hiddenCanaryScene.ts';

const BY_CHANCE = 'fd2966a4-4592-46b3-b058-13d990004410';
const indexesIn = (text: string, rows = new Map<string, number>()) => sceneSecretsIn(text, { rows }).map((s) => s.index);

describe('the canary: a number mark in a text', () => {
  // Purpose: nine digits that chance put inside a whole row id are no secret, wherever in the id they lie, and in
  // capitals too.
  it.each([
    ['at the end of the last part', BY_CHANCE],
    ['at the start of the last part', 'fd2966a4-4592-46b3-b058-990004410d13'],
    ['in the middle of the last part', 'fd2966a4-4592-46b3-b058-d990004410d1'],
    ['in capitals', BY_CHANCE.toUpperCase()],
  ])('passes one inside a row id, %s', (_where, id) => {
    expect(indexesIn(JSON.stringify({ id, name: 'Grey rod' }))).toEqual([]);
  });

  // Purpose: a mark that is not inside a whole row id is still found, whatever stands beside it: this check guards
  // against leaks, so only a whole row id excuses the digits.
  it.each([
    ['as a number', `{"count":${numberMark(37)}}`],
    ['in words', `${numberMark(37)} feathers`],
    ['after a hex letter', `d${numberMark(37)}`],
    ['before a hex letter', `${numberMark(37)}feathers`],
    ['after a dash', `-${numberMark(37)}`],
    ['joined to a row id by a dash', `${BY_CHANCE}-${numberMark(37)}`],
    ['in a part of a row id', `b058-13d${numberMark(37)}`],
    ['in a row id with a character too many', `fd2966a4-4592-46b3-b058-13d${numberMark(37)}e`],
  ])('finds one %s', (_where, text) => {
    expect(indexesIn(text)).toEqual([37]);
  });

  // Purpose: an id that holds the digits by chance hides nothing beside it: a real mark in the same text is found, and
  // so is a word mark, and a row that is itself a secret is still found by its id.
  it('finds the real marks in a text that also holds such an id', () => {
    expect(indexesIn(`{"id":"${BY_CHANCE}","count":${numberMark(37)},"name":"Q7Z0012"}`)).toEqual([37, 12]);
    expect(indexesIn(`{"id":"${BY_CHANCE}"}`, new Map([[BY_CHANCE, 9]]))).toEqual([9]);
  });
});
