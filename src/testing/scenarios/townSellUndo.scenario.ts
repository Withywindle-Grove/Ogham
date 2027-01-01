// The Undo of a sale at a shop, and of each step of an ask (#2263; docs/specs/town.md, TWN8; hard rule 4): the thing back as it
// was and the coins out of the purse, whole or not at all. The world: selling.ts. Every name is invented.
import { expect } from 'vitest';
import { spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf, sentences } from './buying.ts';
import { giveTo, now, undo } from './orders.ts';
import type { Scenario } from './scenario.ts';
import { askToSell, carries, gmSaleNotices, keep, name, offered, saleAsksOf, saleOf, setQty, sold, takeOffer, toSell, undoSale } from './selling.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2263 (…_town_2263_sell.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2263-sell.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const PURSE = { crown: 2, heron: 5 };

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of a sale puts the thing back as it was, in use and with its hidden half, and takes the coins back; of a part of a stack the count; by the seller’s player or the GM, once',
    mirrors: mirrors('private.payment_commands, public.undoable_deletions'),
    async run(ctx) {
      const m = await toSell(ctx);
      const cloak = await ctx.build.item(m.h.wren, { name: 'Reed cloak', equipped: true, notes: 'From the hut', item_data: { madeValue: { crown: 3 } } });
      const twine = await carries(ctx, m, 'twine', 5);
      const lens = await carries(ctx, m, 'far-lens');
      // A row put back is made again, by the one who undid it.
      const same = (line: Record<string, unknown>) => ({ ...line, version: 0, updated_at: '', created_at: '', created_by: '' });
      const kept = async () => [await now(ctx, m), (await ctx.stored('inventory_lines', { id: cloak.id })).map(same), (await ctx.stored('inventory_line_secrets', { id: lens })).map(same)];
      const before = await kept();
      for (const who of ['playerA', 'gm'] as const) {
        await sold(ctx, 'playerA', await saleOf(ctx, m, cloak.id));
        expect(await undoSale(ctx, who, m, cloak.id), `${who} (${ctx.side})`).toBeNull();
        expect(await kept(), `${who} (${ctx.side})`).toEqual(before);
        expect(await undoSale(ctx, who, m, cloak.id), `again (${ctx.side})`).not.toBeNull();
        await sold(ctx, 'playerA', await saleOf(ctx, m, twine, 3));
        expect(await undoSale(ctx, who, m, twine), `${who} (${ctx.side})`).toBeNull();
        expect(await kept(), `${who} (${ctx.side})`).toEqual(before);
        const id = await offered(ctx, m, lens, { heron: 7 });
        expect(await takeOffer(ctx, 'playerA', m, id, { heron: 7 }), ctx.side).toMatchObject({ sold: true });
        expect(await undoSale(ctx, who, m, lens), `${who} (${ctx.side})`).toBeNull();
        expect([await kept(), (await saleAsksOf(ctx, m)).map((a) => a.state)], `${who} (${ctx.side})`).toEqual([before, ['offer']]);
        // The offer stands again, and the thing is as it was offered.
        expect(await takeOffer(ctx, 'playerA', m, id, { heron: 7 }), ctx.side).toMatchObject({ sold: true });
        expect(await undoSale(ctx, who, m, lens), ctx.side).toBeNull();
        await keep(ctx, 'playerA', m, id);
      }
      expect((await sentences(ctx, 'playerA', m)).filter((s) => /^You undid selling/.test(s))[0], ctx.side).toMatch(/^You undid selling /);
    },
  },
  {
    says: 'a sale whose coins were spent since stays whole, and so does one whose stack changed since or whose character is another player’s now',
    mirrors: mirrors('private.undo_payment'),
    async run(ctx) {
      const m = await toSell(ctx, {});
      const { wren } = m.h;
      const knife = await carries(ctx, m, 'knife');
      const twine = await carries(ctx, m, 'twine', 5);
      await sold(ctx, 'playerA', await saleOf(ctx, m, knife));
      await ctx.as('playerA', spendCoin, { from: carrierOf(wren), coins: { heron: 1 }, whatFor: 'Ale' });
      const spent = await now(ctx, m);
      for (const who of ['playerA', 'gm'] as const) expect(await undoSale(ctx, who, m, knife), `${who} (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual(spent);
      await sold(ctx, 'playerA', await saleOf(ctx, m, twine, 3));
      await setQty(ctx, wren, twine, 1);
      const stands = await now(ctx, m);
      expect(await undoSale(ctx, 'playerA', m, twine), ctx.side).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual(stands);
      await sold(ctx, 'playerA', await saleOf(ctx, m, twine));
      await giveTo(ctx, m, 'playerB');
      expect(await undoSale(ctx, 'playerA', m, twine), ctx.side).not.toBeNull();
      expect(await undoSale(ctx, 'gm', m, twine), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual(stands);
    },
  },
  {
    says: 'each step of an ask goes back, the newest first, by the one who took it or by the GM, and none before what came after it',
    mirrors: mirrors('private.request_rules_shop_sell'),
    async run(ctx) {
      const m = await toSell(ctx);
      const stone = await ctx.build.item(m.h.wren, { name: 'Odd stone' });
      for (const who of ['playerA', 'gm'] as const) {
        const id = await askToSell(ctx, m, stone.id);
        await name(ctx, m, id, { heron: 9 });
        expect(await undo(ctx, 'gm', m, id, 'shop.askSale'), ctx.side).toBe(CHANGED);
        await name(ctx, m, id, { heron: 5 });
        expect(await undo(ctx, 'gm', m, id, 'shop.answerSale'), ctx.side).toBeNull();
        expect((await saleAsksOf(ctx, m)).map((a) => [a.state, a.price]), ctx.side).toEqual([['offer', { heron: 9 }]]);
        await takeOffer(ctx, 'playerA', m, id, { heron: 9 });
        for (const type of ['shop.answerSale', 'shop.askSale']) expect(await undo(ctx, 'gm', m, id, type), `${type}, sold (${ctx.side})`).not.toBeNull();
        expect(await undoSale(ctx, who, m, stone.id), ctx.side).toBeNull();
        await keep(ctx, 'playerA', m, id);
        expect(await undo(ctx, 'playerA', m, id, 'shop.askSale'), ctx.side).not.toBeNull();
        expect(await undo(ctx, who, m, id, 'shop.dropSale'), ctx.side).toBeNull();
        expect(await undo(ctx, 'playerA', m, id, 'shop.answerSale'), `the GM's own (${ctx.side})`).not.toBeNull();
        expect((await saleAsksOf(ctx, m)).map((a) => a.price), ctx.side).toEqual([{ heron: 9 }]);
        const waits = await askToSell(ctx, m, stone.id);
        await keep(ctx, 'playerA', m, waits);
        expect(await undo(ctx, who, m, waits, 'shop.dropSale'), ctx.side).toBeNull();
        expect((await gmSaleNotices(ctx, m)).map((a) => a.id), ctx.side).toEqual([waits]);
        expect(await undo(ctx, who, m, waits, 'shop.askSale'), ctx.side).toBeNull();
        await keep(ctx, 'playerA', m, id);
        expect([await saleAsksOf(ctx, m), await gmSaleNotices(ctx, m), await now(ctx, m)], ctx.side).toEqual([[], [], [PURSE, ['Odd stone ×1']]]);
      }
    },
  },
];
