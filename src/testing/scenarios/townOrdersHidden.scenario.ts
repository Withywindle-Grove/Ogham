// What an ask, an offer and an order at a shop tell, and whom (#2261; docs/specs/town.md, L6 to L8): the character's player and
// the GM alone, and never what an unidentified thing is. The world: orders.ts. Every name is invented.
import { expect } from 'vitest';
import { addShopItem, showShopMake } from '../../modules/requests/townShops.ts';
import { LENS_WORDS, packOf, refusal, sentences, undoBuy } from './buying.ts';
import { go } from './inTown.ts';
import { allOf, answer, ask, askingFor, asksAt, asksOf, atTheForge, boughtAsk, buyRefused, drop, FORGE, giveTo, gmAsks, gmNotices, KNIFE, morning, order, ordered, outOfStock, packsRead, refTo, time, undo } from './orders.ts';
import { answerShopAsk } from '../../modules/requests/townOrders.ts';
import { leaksIn, partsOf, type Scenario, type Who } from './scenario.ts';
import { eye, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2261 (…_town_2261_orders.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2261-orders.test.ts' });

export const scenarios: Scenario[] = [
  {
    says: 'nothing another player reads changes when a player asks, is answered, orders, buys, leaves or cancels, by any Undo of it, or by what is refused, in the same shop too: no count, no line and no notice (L8)',
    mirrors: mirrors('private.log_audience_requests, private.town_request_for_me, private.shop_asks_read'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      const before = new Set((await allOf(ctx, 'playerB', m)).flatMap(partsOf));
      const same = async (when: string) => {
        expect((await allOf(ctx, 'playerB', m)).flatMap(partsOf).filter((part) => !before.has(part)), `${when} (${ctx.side})`).toEqual([]);
        expect([await asksOf(ctx, m, 'playerB'), await asksAt(ctx, m, FORGE, 'playerB'), await gmAsks(ctx, m, 'playerB')], `${when} (${ctx.side})`).toEqual([[], null, null]);
      };
      const id = await ask(ctx, m);
      await same('asked');
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0 });
      await same('answered');
      await order(ctx, 'playerA', m, id);
      await same('ordered');
      for (const run of [() => drop(ctx, 'playerB', m, id), () => order(ctx, 'playerB', m, id)]) expect(await refusal(run()), ctx.side).not.toBeNull();
      expect(await buyRefused(ctx, 'playerB', m, id, { heron: 1 }), ctx.side).not.toBeNull();
      await same('refused');
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      await same('bought');
      expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).toBeNull();
      await same('buying undone');
      await drop(ctx, 'playerA', m, id);
      await same('cancelled');
      for (const [who, type] of [['gm', 'shop.drop'], ['playerA', 'shop.order'], ['gm', 'shop.answer'], ['playerA', 'shop.ask']] as const) {
        expect(await undo(ctx, who, m, id, type), `${type} (${ctx.side})`).toBeNull();
        await same(`${type} undone`);
      }
      expect((await sentences(ctx, 'playerB', m)).filter((s) => /shop|order|knife/i.test(s)), ctx.side).toEqual([]);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => /asked a shop|offered/.test(s)).map((s) => s.replace(/^.*?(?=asked|offered)/, '').replaceAll(m.h.wren.name, 'Wren')), ctx.side)
        .toEqual([`offered ${KNIFE} ×2 to Wren, ready now (1 heron).`, `asked a shop for ${KNIFE} ×2 for Wren.`]);
    },
  },
  {
    says: "an unidentified thing is asked for, offered and ordered by its face, a pack's and one the GM wrote, and both are bought: no read, line or refusal of any player says what it is; the GM alone reads it (L7)",
    mirrors: mirrors('public.ask_in_town_shop, private.shop_asks_read, public.shop_asks_for_gm'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      await outOfStock(ctx, m, 'far-lens', { shop: 'smith', trade: 'finds' });
      const made = { name: 'Lens of far fens, cracked', category: 'gear', details: { startsUnidentified: true, appearsAs: 'Dull lens' } };
      await ctx.as('gm', addShopItem, { ...m.smith, trade: 'finds', make: '', add: { made } });
      // `held`: a line of a pack keeps the pack's id of its item, for its owner, as every line does.
      const quiet = async (when: string, held = false) => {
        for (const who of ['playerA', 'playerB'] as Who[]) {
          const read = (await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(' ') + (await packsRead(ctx, who, m));
          expect(leaksIn(read, [...LENS_WORDS, ...(held ? [] : ['far-lens'])]), `${when}, ${who} (${ctx.side})`).toEqual([]);
        }
      };
      for (const [name, truth, ofPack] of [['Dull lens', made.name, false], ['Cloudy lens', 'Lens of far fens', true]] as const) {
        const id = await ask(ctx, m, name, { count: 1 });
        expect([(await gmAsks(ctx, m))![0], (await gmNotices(ctx, m))[0]], ctx.side).toMatchObject([{ name, trueName: truth }, { name }]);
        await quiet(`${name} asked`);
        await answer(ctx, m, id, { price: { heron: 1 }, days: 1 });
        await order(ctx, 'playerA', m, id);
        expect(await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), ctx.side).toBe("It isn't ready yet. You paid nothing.");
        await quiet(`${name} ordered`);
        await time(ctx, m, (await asksOf(ctx, m))[0]!.readyAt!);
        const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
        expect(await packOf(ctx, m.h.wren), ctx.side).toContain(`${name} ×1`);
        await quiet(`${name} bought`, ofPack);
        expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).toBeNull();
        await quiet(`${name}, its purchase undone`, ofPack);
        await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      }
    },
  },
  {
    says: "a shop and a make that are shut to players since are nowhere in what their order's player reads of the town and the asks (L2, L6)",
    mirrors: mirrors('private.shop_asks_read'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      await outOfStock(ctx, m, 'knife', { shop: 'smith', trade: 'blades', make: 'bright' });
      await ordered(ctx, m, { heron: 1 }, 1, KNIFE, { make: 'bright' });
      await ctx.as('gm', showShopMake, { ...m.smith, trade: 'blades', make: 'bright', shown: false });
      expect(leaksIn(JSON.stringify([await asksOf(ctx, m), await asksAt(ctx, m)]), ['Bright', 'bright']), ctx.side).toEqual([]);
      // Who stands there still knows where they are.
      await go(ctx, 'playerA', m, [m.h.wren], null);
      await eye(ctx, m, SMITHY, false);
      expect(leaksIn(JSON.stringify(await asksOf(ctx, m)), [SMITHY.name, 'reed-smithy', 'blades', 'Bright']), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a character who is given to another player takes the ask with them: the new player reads it and acts on it, and the one before reads and does nothing more with it',
    mirrors: mirrors('private.town_request_for_me, private.shop_ask_for'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ordered(ctx, m, { heron: 1 }, 0);
      await giveTo(ctx, m, 'playerB');
      expect([await asksOf(ctx, m), (await asksOf(ctx, m, 'playerB')).map((a) => a.id)], ctx.side).toEqual([[], [id]]);
      const table = (who: Who) => ctx.read(who, async (db) => ((await db.from('requests').select('id').eq('id', id)).data ?? []).length);
      expect([await table('playerA'), await table('playerB'), await table('gm')], ctx.side).toEqual([0, 1, 1]);
      expect(await refusal(drop(ctx, 'playerA', m, id)), ctx.side).not.toBeNull();
      expect(await undo(ctx, 'playerA', m, id, 'shop.order'), ctx.side).not.toBeNull();
      expect((await gmAsks(ctx, m))!.map((a) => a.state), ctx.side).toEqual(['order']);
      await time(ctx, m, morning(1));
      const theirs = { ...(await refTo(ctx, m, id)), ownerUserId: ctx.who('playerB').userId };
      await ctx.refused('playerB', answerShopAsk, { ask: theirs, answer: null });
      await giveTo(ctx, m, 'playerA');
      expect((await asksOf(ctx, m)).map((a) => a.id), ctx.side).toEqual([id]);
      expect((await askingFor(ctx, m)).count, ctx.side).toBe(2);
    },
  },
];
