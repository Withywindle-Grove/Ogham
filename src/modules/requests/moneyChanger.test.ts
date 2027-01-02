// The money changer of a town, in the app (#2266): the sum by the one table of cases, what each answer of the database
// becomes, and the words of its lines in the log. The change itself is in townChange.scenario.ts and its sisters. Invented
// names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { CHANGE_COINS_CASES } from '../../testing/changeCoinsCases.ts';
import { changeCoins, changeSum, type CoinsToChange } from './moneyChanger.ts';

describe('the sum of a change', () => {
  // Purpose: the app says the sum that the database will work out, case by case.
  it.each(CHANGE_COINS_CASES)('$says', ({ worths, from, count, into, share, sum }) => {
    expect(changeSum(worths, from, count, into, share)).toEqual(sum);
  });
  // Purpose: no coin is lost and none is made, whatever the coins, the number and the fee.
  it('gives as much as it takes, with the fee', () => {
    for (const { worths, from, count, into, share } of CHANGE_COINS_CASES) {
      const said = changeSum(worths, from, count, into, share);
      if ('no' in said) continue;
      const worth = (coins: Record<string, number>) => Object.entries(coins).reduce((sum, [coin, n]) => sum + BigInt(n) * BigInt(worths[coin]!), 0n);
      expect(worth(said.fee) + worth(said.get)).toBe(worth(said.give));
    }
  });
});

const asked: CoinsToChange = { who: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'service:changer', from: 'bit', count: 100, into: 'crown', seen: { fee: {}, get: { crown: 1 } } };
const user = { id: 'sam', roles: { c: 'player' as const } };
const answered = (error: { code?: string; message: string; details?: string } | null) =>
  changeCoins.run({ rpc: async () => ({ data: error ? null : 'purse-1', error }) } as unknown as Db, user, asked);

describe('the answer to a change', () => {
  // Purpose: each refusal of its own is an answer the screen can act on, and any other stays an error.
  it.each([
    [null, { changed: true, purseId: 'purse-1' }],
    [{ code: 'GR426', message: 'Other.', details: '{"share": 3, "fee": {"heron": 3}, "get": {"crown": 9, "heron": 7}}' }, { changed: false, why: 'fee', share: 3, fee: { heron: 3 }, get: { crown: 9, heron: 7 }, message: 'Other.' }],
    [{ code: 'GR422', message: 'Short.', details: '{"name": "Wren", "coin": "bit", "has": 4}' }, { changed: false, why: 'coins', has: 4, message: 'Short.' }],
    [{ code: 'GR422', message: 'Short.', details: 'no JSON' }, { changed: false, why: 'coins', has: 0, message: 'Short.' }],
    [{ code: 'GR423', message: 'Full.' }, { changed: false, why: 'full', message: 'Full.' }],
  ])('%j', async (error, value) => {
    expect(await answered(error)).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    expect((await answered({ code: 'P0001', message: 'Nobody changes coins there.' })).ok).toBe(false);
  });
});

describe('the log of a change', () => {
  const registry = createAppRegistry();
  const names = {
    me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(),
    eventTypes: new Map([['changed', 'shop.changeCoins']]),
  } as unknown as LogNames;
  const line = (type: string, more: Partial<LogEvent> = {}): string => {
    const main: LogEvent = { id: 'e', seq: 1, type, level: 'simple', actorUserId: 'sam', targetTable: 'purses', targetId: 'purse-1', before: { coins: { bit: 100 } }, after: { coins: { crown: 1 } }, fiat: false, reason: null, revertsEventId: null, requestId: null, createdAt: '2026-12-29T12:00:00Z', ...more };
    return describeEntry({ main, events: [main] }, names, registry);
  };
  const reason = (fee: Record<string, number>) => JSON.stringify({ changed: { give: { bit: 1000 }, fee, get: { heron: 7, crown: 9 }, who: 'wren' } });

  // Purpose: a line says what went, what came and for whom, and names a fee only where there was one.
  it('says the coins, the character and the fee', () => {
    expect(line('shop.changeCoins', { reason: reason({ heron: 3 }) })).toBe('You changed 1000 bit into 9 crown, 7 heron for Wren (fee 3 heron).');
    expect(line('shop.changeCoins', { reason: reason({}) })).toBe('You changed 1000 bit into 9 crown, 7 heron for Wren.');
  });
  // Purpose: a line whose record can't be read is still a sentence.
  it('is a plain sentence without that record', () => {
    expect(line('shop.changeCoins', { reason: 'words' })).toBe('You changed coins for a character.');
  });
  // Purpose: the Undo has words of its own; another Undo keeps core's.
  it('says its Undo', () => {
    expect(line('event.undo', { revertsEventId: 'changed' })).toBe('You undid changing coins.');
    expect(line('event.undo', { revertsEventId: 'other' })).not.toContain('changing coins');
  });
  // Purpose: the GM's line on the fee says what it left, a clearing too.
  it.each([
    [5, 'You set the fee to change coins to 5%.'],
    [0, 'You set the fee to change coins to 0%.'],
    [null, 'You put the fee to change coins back to none.'],
  ])('says the fee left at %j', (value, says) => {
    expect(line('shop.setChangeFee', { targetTable: 'town_shop_marks', before: { value: 1 }, after: { value } })).toBe(says);
  });
});
