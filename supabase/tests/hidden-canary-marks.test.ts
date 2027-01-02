// Cases for how the hidden-values canary finds a number mark in a text (`sceneSecretsIn`, hiddenCanaryScene.ts) and a
// status's rest length in an answer (`restsIn`, hiddenCanaryLater.ts), without a database. The sweep itself is
// hidden-canary.test.ts. Each id is invented, but the first, which a run on GitHub drew by chance on 27 Dec 2026.
import { describe, expect, it } from 'vitest';
import { numberMark, restsIn } from './hiddenCanaryLater.ts';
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

describe("the canary: a status's rest length (#2189)", () => {
  const status = 'fd2966a4-4592-46b3-b058-13d9900044aa';
  const rests = new Map([[status, 186]]);

  // Purpose: "until a rest" is found wherever a read can say it of the status: in its own row, in a log line about it,
  // and in a list inside an answer, by the database's name of the field or the app's.
  it.each([
    ['in its own row', [{ id: status, until_rest: true }], 'until_rest'],
    ['in a log line about it', [{ id: BY_CHANCE, target_id: status, after: { until_rest: true } }], 'after'],
    ['deep in an answer', { parts: { statuses: [{ id: status, untilRest: true }] } }, 'untilRest'],
  ])('finds it %s', (_where, read, column) => {
    expect(restsIn(read, rests)).toEqual([{ index: 186, column }]);
  });

  // Purpose: what says nothing of this status's rest is no hit: its own "no", or another status's "yes" beside it.
  it.each([
    ['its own "no"', [{ id: status, until_rest: false }]],
    ['another status\'s "yes"', [{ id: BY_CHANCE, until_rest: true }, { id: status, until_rest: false }]],
  ])('passes %s', (_what, read) => {
    expect(restsIn(read, rests)).toEqual([]);
  });
});
