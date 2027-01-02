// The Undo of stored coins (#2268; docs/specs/town.md, TWN10; L8): each is one step, whole or not at all, and none goes back
// over a later change. The world: storing.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin, spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf, coinsOf, refusal } from './buying.ts';
import type { Changing } from './changing.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';
import { ask, cancel, done, give, left, morning, noon, readStore, store, storing, take, these, time, undo, vault } from './storing.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2268 (…_town_2268_stored_coins.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2268-stored-coins.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const now = async (ctx: ScenarioContext, m: Changing) => [await coinsOf(ctx, m.h.wren), await left(ctx, m)];

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of a deposit gives the coins back; once some of them were taken out it is refused, until that is undone too',
    mirrors: mirrors('public.store_coins_in_town, private.undo_check_made'),
    async run(ctx) {
      const m = await storing(ctx);
      const first = await done(ctx, store(ctx, 'playerA', these(m, 40)));
      expect(await undo(ctx, 'playerA', m, 'town_deposits', first, 'shop.storeCoins'), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 100 }, []]);
      const second = await done(ctx, store(ctx, 'playerA', these(m, 40)));
      await time(ctx, m, morning(30));
      const purse = await done(ctx, take(ctx, 'playerA', these(m, 15)));
      // The purse as the deposit left it, so that the store alone stands against the Undo.
      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { heron: 15 } });
      expect(await undo(ctx, 'playerA', m, 'town_deposits', second, 'shop.storeCoins'), `partly taken out (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 60 }, [25]]);
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 15 } });
      expect(await undo(ctx, 'playerA', m, 'purses', purse, 'shop.takeCoins'), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 60 }, [40]]);
      expect(await undo(ctx, 'gm', m, 'town_deposits', second, 'shop.storeCoins'), `by the GM (${ctx.side})`).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 100 }, []]);
    },
  },
  {
    says: 'the Undo of a withdrawal from two deposits puts each part back where it was, and is refused after a later withdrawal from one of them',
    mirrors: mirrors('public.take_stored_coins'),
    async run(ctx) {
      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 40)));
      await time(ctx, m, noon(1));
      await done(ctx, store(ctx, 'playerA', these(m, 24)));
      await time(ctx, m, noon(40));
      const purse = await done(ctx, take(ctx, 'playerA', these(m, 50)));
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 86 }, [14]]);
      const campaignId = m.h.campaign.id;
      const eventId = await newestLine(ctx, { campaignId, table: 'purses', id: purse }, 'shop.takeCoins');
      await done(ctx, take(ctx, 'playerA', these(m, 4)));
      expect(await refusal(ctx.undo('playerA', { campaignId, eventId })), `a later one (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 90 }, [10]]);
      expect(await undo(ctx, 'playerA', m, 'purses', purse, 'shop.takeCoins'), ctx.side).toBeNull();
      expect(await refusal(ctx.undo('playerA', { campaignId, eventId })), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 36 }, [40, 24]]);
    },
  },
  {
    says: "the Undo of the GM's confirm puts the coins back and the request waits again; it is refused while the player has asked anew, and so is a confirm that took every coin as its fee put back whole",
    mirrors: mirrors('public.give_stored_coins, private.town_coin_ask_opened'),
    async run(ctx) {
      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 60)));
      const first = await done(ctx, ask(ctx, 'playerA', m, these(m, 40)));
      await done(ctx, give(ctx, m, first, { heron: 4 }));
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 76 }, [20]]);
      const second = await done(ctx, ask(ctx, 'playerA', m, these(m, 10)));
      expect(await undo(ctx, 'gm', m, 'town_coin_asks', first, 'shop.giveCoins'), `asked anew (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 76 }, [20]]);
      await cancel(ctx, 'playerA', m, second);
      expect(await undo(ctx, 'gm', m, 'town_coin_asks', first, 'shop.giveCoins'), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 40 }, [60]]);
      expect((await readStore(ctx, m))?.request, ctx.side).toEqual({ id: first, coin: 'heron', count: 40, sum: { fee: { heron: 4 }, get: { heron: 36 } } });
      // A fee of everything moves no purse.
      await done(ctx, give(ctx, m, first, { heron: 4 }, { heron: 40 }));
      expect(await now(ctx, m), `all of it (${ctx.side})`).toEqual([{ heron: 40 }, [20]]);
      expect(await undo(ctx, 'gm', m, 'town_coin_asks', first, 'shop.giveCoins'), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 40 }, [60]]);
      expect((await readStore(ctx, m))?.request?.id, ctx.side).toBe(first);
    },
  },
  {
    says: 'the Undo of a cancel makes the request wait again, for its player and for the GM, unless another waits by then',
    mirrors: mirrors('public.cancel_stored_coins, private.town_coin_ask_opened'),
    async run(ctx) {
      const m = await storing(ctx, vault({ share: 10 }));
      await done(ctx, store(ctx, 'playerA', these(m, 60)));
      const waits = async () => (await readStore(ctx, m))?.request?.id ?? null;
      const first = await done(ctx, ask(ctx, 'playerA', m, these(m, 40)));
      for (const who of ['playerA', 'gm'] as const) {
        await cancel(ctx, who, m, first);
        expect(await waits(), `${who} (${ctx.side})`).toBeNull();
        expect(await undo(ctx, who, m, 'town_coin_asks', first, 'shop.cancelCoins'), `${who} (${ctx.side})`).toBeNull();
        expect(await waits(), `${who} (${ctx.side})`).toBe(first);
      }
      await cancel(ctx, 'playerA', m, first);
      const second = await done(ctx, ask(ctx, 'playerA', m, these(m, 10)));
      expect(await undo(ctx, 'playerA', m, 'town_coin_asks', first, 'shop.cancelCoins'), `another waits (${ctx.side})`).toBe(CHANGED);
      expect(await waits(), ctx.side).toBe(second);
    },
  },
];
