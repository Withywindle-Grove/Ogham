// A character changes coins in a town (#2266; docs/specs/town.md, TWN10; ts-58, ts-60, twn-50, twn-67; L15): the coins go and
// come in one step, or nothing changes and the answer says why. What nobody else learns is in townChangeHidden.scenario.ts.
// The world: changing.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin, spendCoin } from '../../modules/inventory/purse.ts';
import { changeCoins, loadMoneyChangerForGm, setChangeFee } from '../../modules/requests/moneyChanger.ts';
import { buyerOf, carrierOf, coinsOf, refusal, sentences } from './buying.ts';
import { asked, change, changed, CHANGER, changing, fee, readChanger, SCALES, undoChange, VAULT } from './changing.ts';
import { go, leaveWithout } from './inTown.ts';
import { newestLine, type Scenario } from './scenario.ts';
import { eye, lists, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2266 (…_town_2266_money_changer.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2266-change-coins.test.ts' });
const NOBODY = 'Nobody changes coins there.';
const WORTHS = { crown: 100, heron: 10, bit: 1 };
const WREN = 'Wren of the Lantern Wardens';

export const scenarios: Scenario[] = [
  {
    says: 'a player changes coins from any place in the town: what does not divide comes back in the next smaller coins, the fee is taken from what is given, and each line of the log says the sum',
    mirrors: mirrors('public.change_coins_in_town, private.change_sum'),
    async run(ctx) {
      const m = await changing(ctx);
      expect(await readChanger(ctx, 'playerA', m), ctx.side).toEqual({ name: CHANGER.name, changing: true, fee: 0, worths: WORTHS });
      await changed(ctx, 'playerA', await asked(ctx, m, 1234, 'bit', 'crown'));
      expect(await coinsOf(ctx, m.h.wren), `no fee (${ctx.side})`).toEqual({ crown: 12, heron: 8, bit: 4 });
      await fee(ctx, m, 3);
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'playerA', m, [m.h.wren], SMITHY);
      await changed(ctx, 'playerA', await asked(ctx, m, 2, 'crown', 'heron'));
      expect(await coinsOf(ctx, m.h.wren), `3% (${ctx.side})`).toEqual({ crown: 10, heron: 27, bit: 8 });
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes(' changed ')), ctx.side).toEqual([
        `You changed 2 crown into 4 bit, 19 heron for ${WREN} (fee 6 bit).`,
        `You changed 1234 bit into 4 bit, 12 crown, 3 heron for ${WREN}.`,
      ]);
    },
  },
  {
    says: 'a fee that changed after the player read it, more coins than the purse holds, more than it can hold, and a sum that no coins make are each an answer; nothing is taken',
    mirrors: mirrors('public.change_coins_in_town'),
    async run(ctx) {
      const m = await changing(ctx, { coinChanging: true, coins: { crown: 10_000_000, heron: 5 } });
      const coins = await coinsOf(ctx, m.h.wren);
      const seen = await asked(ctx, m, 10, 'crown', 'heron');
      await fee(ctx, m, 5);
      const other = { changed: false, why: 'fee', share: 5, fee: { heron: 5 }, get: { heron: 95 }, message: 'The fee is different now. No coins were changed.' };
      for (const who of ['playerA', 'gm'] as const) expect(await change(ctx, who, seen), `${who} (${ctx.side})`).toEqual(other);
      await fee(ctx, m, 0);
      expect(await change(ctx, 'playerA', await asked(ctx, m, 20, 'heron', 'crown')), ctx.side).toEqual({ changed: false, why: 'coins', has: 5, message: `${WREN} has 5 heron.` });
      expect(await change(ctx, 'playerA', await asked(ctx, m, 10_000_000, 'crown', 'bit')), ctx.side).toEqual({ changed: false, why: 'full', message: `${WREN} can't hold more than 999,999,999 bit.` });
      const no = async (count: number, from: string, into: string) => refusal(change(ctx, 'playerA', await asked(ctx, m, count, from, into)));
      expect(await no(5, 'heron', 'crown'), ctx.side).toBe('That is too little to change into that coin.');
      expect(await no(5, 'heron', 'heron'), ctx.side).toBe("Those coins can't be changed.");
      expect(await no(5, 'heron', 'pebble'), ctx.side).toBe("Those coins can't be changed.");
      for (const count of [0, -1]) expect(await refusal(change(ctx, 'playerA', { ...seen, count })), `${count} (${ctx.side})`).toBe('Say how many: a whole number, 1 or more.');
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual(coins);
    },
  },
  {
    says: 'coins are changed only where the setting says so and the character is in the town; a money changer that is shut gives a player the answer of one that is not there, and its GM may still change for them',
    mirrors: mirrors('private.money_changer, public.money_changer_for_players'),
    async run(ctx) {
      const m = await changing(ctx);
      const input = await asked(ctx, m, 100, 'bit', 'crown');
      await eye(ctx, m, CHANGER, false);
      expect(await readChanger(ctx, 'playerA', m), `shut (${ctx.side})`).toBeNull();
      expect(await refusal(change(ctx, 'playerA', input)), `shut (${ctx.side})`).toBe(NOBODY);
      expect(await refusal(change(ctx, 'playerA', { ...input, key: 'service:no-such' })), `not there (${ctx.side})`).toBe(NOBODY);
      await changed(ctx, 'gm', input);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 1, bit: 1134, heron: 5 });
      await eye(ctx, m, CHANGER, true);
      expect(await readChanger(ctx, 'gm', m, m.h.wren, 'playerA'), `the GM, as that player (${ctx.side})`).toEqual(await readChanger(ctx, 'playerA', m));
      expect(await readChanger(ctx, 'playerB', m), `another player's character (${ctx.side})`).toBeNull();
      await ctx.refused('playerB', changeCoins, input);
      // The party goes, Wren stays: the town is Wren's still, and Ash has left it.
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'playerA', m, [m.h.wren], SMITHY);
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      await changed(ctx, 'playerA', input);
      expect(await readChanger(ctx, 'playerB', m, m.h.ash), `away (${ctx.side})`).toBeNull();
      expect(await refusal(change(ctx, 'playerB', { ...input, who: buyerOf(m.h.ash) })), `away (${ctx.side})`).toBe(NOBODY);
    },
  },
  {
    says: 'the money changer is in the list of Services when coins can be changed, when there is a place to store them, and when there are both; with neither it is in no list, though the setting has it',
    mirrors: mirrors('private.town_common_rows'),
    async run(ctx) {
      const cases = [
        ['both', { coinChanging: true, storedPlaces: [VAULT] }, true, true],
        ['only changing', { coinChanging: true }, true, true],
        ['only storing', { storedPlaces: [VAULT] }, true, false],
        ['only storing, and no changing in words', { coinChanging: false, storedPlaces: [VAULT] }, true, false],
        ['neither', {}, false, false],
        ['neither, in words', { coinChanging: false, storedPlaces: [] }, false, false],
      ] as const;
      for (const [what, setting, listed, may] of cases) {
        const m = await changing(ctx, { ...setting, coins: { bit: 100 } });
        const at = `${what} (${ctx.side})`;
        expect((await lists(ctx, 'playerA', m)).services, at).toEqual(listed ? [CHANGER.name] : []);
        expect(await readChanger(ctx, 'playerA', m), at).toEqual(listed ? { name: CHANGER.name, changing: may, fee: 0, worths: may ? WORTHS : {} } : null);
        const input = { who: buyerOf(m.h.wren), key: CHANGER.key, from: 'bit', count: 100, into: 'crown', seen: { fee: {}, get: { crown: 1 } } };
        if (may) await changed(ctx, 'playerA', input);
        else {
          expect(await refusal(change(ctx, 'playerA', input)), at).toBe(NOBODY);
          expect(await refusal(fee(ctx, m, 5)), at).toBe(NOBODY);
        }
      }
    },
  },
  {
    says: "the pack's fee stands and nobody can change it; where the pack names none, the GM sets a whole percentage from 0 to 100, clears it, and has an Undo; the player reads the percentage and never who set it",
    mirrors: mirrors('public.set_in_town_shop, private.money_changer'),
    async run(ctx) {
      for (const share of [3, 0]) {
        const m = await changing(ctx, { coinChanging: true, service: { ...SCALES, fee: { share, unit: 'percent' } } });
        expect(await refusal(fee(ctx, m, 5)), ctx.side).toBe("The setting names this fee, so it can't be changed.");
        expect((await ctx.read('gm', (db) => loadMoneyChangerForGm(db, m.scales)))?.changer, ctx.side).toEqual({ changing: true, fee: share, feeFromPack: true, worths: WORTHS });
        expect((await readChanger(ctx, 'playerA', m))?.fee, ctx.side).toBe(share);
      }
      const m = await changing(ctx);
      const now = async () => [(await ctx.read('gm', (db) => loadMoneyChangerForGm(db, m.scales)))?.changer?.fee, (await readChanger(ctx, 'playerA', m))?.fee];
      const id = await fee(ctx, m, 5);
      await fee(ctx, m, 100);
      expect(await now(), ctx.side).toEqual([100, 100]);
      const undo = async () => ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'town_shop_marks', id: id! }, 'shop.setChangeFee') });
      await undo();
      expect(await now(), `undone (${ctx.side})`).toEqual([5, 5]);
      await fee(ctx, m, null);
      expect(await now(), `cleared (${ctx.side})`).toEqual([0, 0]);
      for (const wrong of [101, -1, 2.5]) expect(await refusal(fee(ctx, m, wrong)), `${wrong} (${ctx.side})`).toBe('A fee is a whole number, 0 to 100.');
      expect(await refusal(ctx.as('gm', setChangeFee, { ...m.scales, shop: 'service:no-such', fee: 5 })), ctx.side).toBe(NOBODY);
      expect(Object.keys((await readChanger(ctx, 'playerA', m))!).sort(), `no word of who set it (${ctx.side})`).toEqual(['changing', 'fee', 'name', 'worths']);
      expect((await ctx.read('playerA', (db) => loadMoneyChangerForGm(db, m.scales)))?.changer, `the GM's read (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'one Undo puts the very coins back, once, for the player and for the GM; after the purse changed it is refused, and a player never undoes what the GM changed for them',
    mirrors: mirrors('public.change_coins_in_town, private.payment_commands'),
    async run(ctx) {
      const m = await changing(ctx);
      const coins = await coinsOf(ctx, m.h.wren);
      await fee(ctx, m, 3);
      for (const who of ['playerA', 'gm'] as const) {
        await changed(ctx, 'playerA', await asked(ctx, m, 1000, 'bit', 'crown'));
        expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 9, heron: 12, bit: 234 });
        expect(await undoChange(ctx, who, m), `${who} (${ctx.side})`).toBeNull();
        expect(await coinsOf(ctx, m.h.wren), `${who} (${ctx.side})`).toEqual(coins);
        expect(await undoChange(ctx, who, m), `again (${ctx.side})`).not.toBeNull();
      }
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.startsWith('You undid')), ctx.side).toEqual(['You undid changing coins.']);
      const purse = carrierOf(m.h.wren);
      for (const later of [() => ctx.as('playerA', spendCoin, { from: purse, coins: { crown: 1 } }), () => ctx.as('playerA', addCoin, { to: purse, coins: { bit: 1 } })]) {
        await changed(ctx, 'playerA', await asked(ctx, m, 200, 'bit', 'crown'));
        await later();
        const left = await coinsOf(ctx, m.h.wren);
        for (const who of ['playerA', 'gm'] as const) expect(await undoChange(ctx, who, m), `${who} (${ctx.side})`).toBe("That's changed since. Undo the later change first.");
        expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual(left);
      }
      await changed(ctx, 'gm', await asked(ctx, m, 1, 'crown', 'bit'));
      expect(await undoChange(ctx, 'playerA', m), ctx.side).toBe("You don't have permission to do that.");
      expect(await undoChange(ctx, 'gm', m), ctx.side).toBeNull();
    },
  },
];
