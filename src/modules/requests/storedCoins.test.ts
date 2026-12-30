// Coins stored in a town, in the app (#2268): the fee and what comes by the one table of cases, the sum of a withdrawal over
// more than one deposit, what each answer of the database becomes, and the words of a line in the log. What the commands do
// is in townStored.scenario.ts and its sisters. Invented names and coins.
import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { STORED_FEE_CASES, STORED_GET_CASES } from '../../testing/storedCoinsCases.ts';
import { askCoins, loadStoredCoins, storedFee, storedGet, takeOutSum, type StoredDeposit } from './storedCoins.ts';

const TENS = { crown: 100, heron: 10, bit: 1 };

describe('the sums', () => {
  // Purpose: the app says the fee that the database will work out, case by case.
  it.each(STORED_FEE_CASES)('the fee: $says', ({ worths, coin, owing, fee, is }) => {
    expect(storedFee(worths, coin, owing, fee)).toEqual(is);
  });
  // Purpose: and what comes, for that fee or one of the GM's own.
  it.each(STORED_GET_CASES)('what comes: $says', ({ worths, coin, count, fee, is }) => {
    expect(storedGet(worths, coin, count, fee)).toEqual(is);
  });

  const deposit = (count: number, free: boolean): StoredDeposit => ({ count, since: 0, freeAt: null, free });
  const store = { worths: TENS, fee: { share: 10 }, coins: { heron: [deposit(40, true), deposit(24, false)] } };
  // Purpose: the oldest coins leave first, so a fee is due only on what is taken of the later deposit.
  it.each([
    [40, { fee: {}, get: { heron: 40 } }],
    [41, { fee: { bit: 1 }, get: { heron: 40, bit: 9 } }],
    [64, { fee: { heron: 2, bit: 4 }, get: { heron: 61, bit: 6 } }],
    [65, { no: 'coins' }],
  ])('%i of 40 free coins and 24 that are not', (count, sum) => {
    expect(takeOutSum(store, 'heron', count)).toEqual(sum);
  });
  it('says that there are no coins where none of that kind are stored', () => {
    expect(takeOutSum(store, 'crown', 1)).toEqual({ no: 'coins' });
  });
});

describe('the answers', () => {
  const user: CurrentUser = { id: 'sam', roles: { c: 'player' } } as unknown as CurrentUser;
  const asked = { who: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'service:changer', coin: 'heron', count: 40, seen: { heron: 4 } };
  const answering = (data: unknown, error: { code?: string; message: string; details?: string } | null = null) => ({ rpc: async () => ({ data, error }) }) as unknown as Db;

  // Purpose: each refusal of its own is an answer the screen can act on, and any other stays an error.
  it.each([
    [null, { done: true, id: 'row-1' }],
    [{ code: 'GR426', message: 'Other.', details: '{"fee": {"heron": 3}, "get": {"heron": 37}}' }, { done: false, why: 'fee', fee: { heron: 3 }, get: { heron: 37 }, message: 'Other.' }],
    [{ code: 'GR422', message: 'Short.', details: '{"has": 4}' }, { done: false, why: 'coins', has: 4, message: 'Short.' }],
    [{ code: 'GR422', message: 'Short.', details: 'no JSON' }, { done: false, why: 'coins', has: 0, message: 'Short.' }],
    [{ code: 'GR423', message: 'Full.' }, { done: false, why: 'full', message: 'Full.' }],
  ])('%j', async (error, value) => {
    expect(await askCoins.run(answering(error ? null : 'row-1', error), user, asked)).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    expect((await askCoins.run(answering(null, { code: 'P0001', message: 'Nobody stores coins there.' }), user, asked)).ok).toBe(false);
  });

  // Purpose: "there is none" and "it couldn't be read" are not the same answer, and a request whose sum can't be made has none.
  it('reads a store, none, and a fault', async () => {
    const at = { campaignId: 'c', who: 'wren', key: 'service:changer' };
    expect(await loadStoredCoins(answering(null), at)).toEqual({ store: null });
    expect(await loadStoredCoins(answering(null, { message: 'Offline.' }), at)).toBeNull();
    const sent = { coins: { heron: [{ count: 4, since: 9, free_at: null, free: false }] }, request: { id: 'ask-1', coin: 'heron', count: 5 }, fee: null, worths: TENS };
    expect(await loadStoredCoins(answering(sent), at)).toEqual({ store: { coins: { heron: [{ count: 4, since: 9, freeAt: null, free: false }] }, request: { id: 'ask-1', coin: 'heron', count: 5, sum: null }, fee: null, worths: TENS } });
  });
});
