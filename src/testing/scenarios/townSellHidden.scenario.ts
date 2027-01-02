// What a sale at a shop tells, and whom (#2263; docs/specs/town.md, L6 to L8): the seller's player and the GM alone, and never
// that a thing is more than it looks. The world: selling.ts. Every name is invented.
import { expect } from 'vitest';
import { moveItem, tellItem, untellItem } from '../../modules/inventory/inventory.ts';
import { sellInShop } from '../../modules/requests/townSell.ts';
import { setShopBuying } from '../../modules/requests/townShops.ts';
import { carrierOf, LENS_WORDS, LONG_NAME, sentences, STALL, type Buying } from './buying.ts';
import { go } from './inTown.ts';
import { allOf as townReads, FORGE, giveTo, packsRead, undo } from './orders.ts';
import { leaksIn, newestLine, partsOf, readText,type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { askToSell, carries, GM_NAMES, gmSaleAsks, gmSaleNotices, keep, name, offered, saleAsksOf, saleAt, sell, sellRefused, sold, saleOf, takeOffer, toSell, undoSale } from './selling.ts';
import { eye, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2263 (…_town_2263_sell.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2263-sell.test.ts' });
/** Everything a person's device can ask for, with what the shops give for what each character carries. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Buying): Promise<string[]> => [
  ...(await townReads(ctx, who, m)),
  await ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const sales = await Promise.all([m.h.wren, m.h.ash].flatMap((c) => [STALL.key, FORGE].map(async (key) => (await db.rpc('shop_sale_for_players', { campaign, who: c.id, entry_key: key })).data)));
    return readText([sales, (await db.rpc('shop_sales_for_gm', { campaign })).data]);
  }),
];

export const scenarios: Scenario[] = [
  {
    says: 'two characters carry things that look the same, one of them with hidden facts: both read the same rows but for the ids, all with Ask, also where the shown face has a price; and both read the same refusal (L7)',
    mirrors: mirrors('public.shop_sale_for_players, private.sale_prices'),
    async run(ctx) {
      const m = await toSell(ctx);
      const { wren, ash } = m.h;
      await go(ctx, 'playerB', m, [ash], SMITHY);
      // What is hidden: a true name, a price of the pack's, and a price that the GM took off a thing with a price on its face.
      const lens = await carries(ctx, m, 'far-lens');
      const pearl = await carries(ctx, m, 'pearl');
      const face = await ctx.build.item(wren, { name: 'Dull ring', identified: false, item_data: { madeValue: { heron: 8 } } });
      const plain = [];
      for (const [says, qty] of [['Cloudy lens', 1], ['River pearl', 1], ['Dull ring', 1]] as const) plain.push(await ctx.build.item(ash, { name: says, qty }));
      for (const key of [STALL.key, FORGE]) {
        const mine = (await saleAt(ctx, m, { key }))!;
        const theirs = (await saleAt(ctx, m, { key, who: 'playerB', character: ash }))!;
        const bare = (sale: typeof mine) => sale.rows.map((row) => ({ ...row, lineId: '' }));
        expect(bare(mine), ctx.side).toEqual(bare(theirs));
        expect(bare(mine), ctx.side).toEqual(['Cloudy lens', 'Dull ring', 'River pearl'].map((said) => ({ lineId: '', name: said, count: 1, prices: null })));
      }
      // The whole answer as it is sent, not only the parts that the app reads.
      const sent = (who: Who, c: typeof wren) => ctx.read(who, async (db) => (await db.rpc('shop_sale_for_players', { campaign: m.h.campaign.id, who: c.id, entry_key: FORGE })).data);
      const keys = (value: unknown) => ((value as { rows: object[] }).rows).map((row) => JSON.stringify({ ...row, line: '' }));
      expect(keys(await sent('playerA', wren)), ctx.side).toEqual(keys(await sent('playerB', ash)));
      for (const lineId of [lens, pearl, face.id]) {
        const sale = { seller: { id: wren.id, campaignId: m.h.campaign.id, ownerUserId: wren.ownerId }, key: FORGE, lineId, count: 1, price: { heron: 4 } };
        expect(await sellRefused(sell(ctx, 'playerA', sale)), ctx.side).toBe(GM_NAMES);
      }
      const other = { seller: { id: ash.id, campaignId: m.h.campaign.id, ownerUserId: ash.ownerId }, key: FORGE, lineId: plain[0]!.id, count: 1, price: { heron: 4 } };
      expect(await sellRefused(sell(ctx, 'playerB', other)), ctx.side).toBe(GM_NAMES);
    },
  },
  {
    says: 'a thing that players know by its look is asked about, offered for and sold by that look: no read, line or refusal of any player says what it is or what it is worth; the GM alone reads both (L7)',
    mirrors: mirrors('public.ask_town_shop_to_buy, private.shop_sales_read, public.shop_sales_for_gm'),
    async run(ctx) {
      const m = await toSell(ctx);
      const lens = await carries(ctx, m, 'far-lens');
      const quiet = async (when: string) => {
        for (const who of ['playerA', 'playerB'] as Who[]) {
          const read = (await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(' ') + (await packsRead(ctx, who, m));
          // The half of its price is 45 herons.
          expect(leaksIn(read, [...LENS_WORDS, '"heron":45', '"heron":90', 'true_name', 'usual"']), `${when}, ${who} (${ctx.side})`).toEqual([]);
        }
      };
      const id = await askToSell(ctx, m, lens);
      expect([await gmSaleAsks(ctx, m), await gmSaleNotices(ctx, m)], ctx.side).toMatchObject([[{ name: 'Cloudy lens', trueName: 'Lens of far fens', usualPrice: { heron: 45 } }], [{ name: 'Cloudy lens' }]]);
      await quiet('asked');
      await name(ctx, m, id, { heron: 7 });
      await quiet('offered');
      expect(await takeOffer(ctx, 'playerA', m, id, { heron: 8 }), ctx.side).toMatchObject({ sold: false, price: { heron: 7 } });
      expect(await takeOffer(ctx, 'playerA', m, id, { heron: 7 }), ctx.side).toMatchObject({ sold: true });
      await quiet('sold');
      expect((await sentences(ctx, 'playerA', m))[0]!.replaceAll(m.h.wren.name, 'Wren'), ctx.side).toBe('You sold Cloudy lens for Wren (7 heron).');
      expect(await undoSale(ctx, 'playerA', m, lens), ctx.side).toBeNull();
      expect((await ctx.stored('inventory_lines', { id: lens })).map((l) => [l.name, l.identified]), ctx.side).toEqual([['Cloudy lens', false]]);
      await quiet('undone');
    },
  },
  ...(['hidden again', 'its tell undone'] as const).map((how): Scenario => ({
    says: `a thing that was told, asked about, sold and given back, and then ${how}: its player reads the look alone in the ask, the pack and the log, and the GM reads the lines as they were${how === 'hidden again' ? '; the Undo of the hide brings the name back to all of them' : ''} (L7)`,
    mirrors: { rule: 'private.town_names_follow and private.name_line_hidden in supabase/migrations/20270102002110_town_last_repairs.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await toSell(ctx);
      const campaignId = m.h.campaign.id;
      const lens = await carries(ctx, m, 'far-lens');
      const other = await ctx.build.item(m.h.wren, { name: 'Odd stone' });
      const line = { id: lens, carrier: carrierOf(m.h.wren) };
      const asked = async () => (await saleAsksOf(ctx, m)).map((a) => a.name).sort();
      const early = await askToSell(ctx, m, lens);
      await askToSell(ctx, m, other.id);
      await ctx.as('gm', tellItem, { line, fact: 'everything' });
      // The ask made before goes by the name that the item shows now.
      expect(await asked(), `told (${ctx.side})`).toEqual(['Lens of far fens', 'Odd stone']);
      await name(ctx, m, early, { heron: 7 });
      expect(await takeOffer(ctx, 'playerA', m, early, { heron: 7 }), ctx.side).toMatchObject({ sold: true });
      expect(await undoSale(ctx, 'playerA', m, lens), ctx.side).toBeNull();
      const said = async (who: Who) => leaksIn((await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(' '), ['Lens of far fens']);
      const sales = async (who: Who) => (await sentences(ctx, who, m)).filter((s) => s.includes('Lens of far fens') && /sold|sell/i.test(s)).length;
      const before = await sales('playerA');
      expect(before, ctx.side).toBeGreaterThan(0);
      expect(await said('playerB'), `another player, told (${ctx.side})`).toEqual(['Lens of far fens']);

      if (how === 'hidden again') await ctx.as('gm', untellItem, { line, fact: 'everything' });
      else await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'inventory_lines', id: lens }, 'inventory.tell') });
      expect([await said('playerA'), await said('playerB'), await asked()], `${how} (${ctx.side})`).toEqual([[], [], ['Cloudy lens', 'Odd stone']]);
      expect(await sales('gm'), `the GM (${ctx.side})`).toBeGreaterThan(0);
      if (how !== 'hidden again') return;
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'inventory_lines', id: lens }, 'inventory.untell') });
      expect([await sales('playerA'), await asked()], `the hide undone (${ctx.side})`).toEqual([before, ['Lens of far fens', 'Odd stone']]);
    },
  })),
  {
    says: "a thing told, sold and given back, then merged into another of its kind that was told later: once the GM undoes that later tell, no player's log holds the true name in the lines of the sale, and the Undo of that Undo gives them back (L7, #1992)",
    mirrors: { rule: 'private.town_names_follow in supabase/migrations/20270102002110_town_last_repairs.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await toSell(ctx);
      const campaignId = m.h.campaign.id;
      const [mine, theirs] = [await carries(ctx, m, 'far-lens'), await carries(ctx, m, 'far-lens', 1, m.h.ash)];
      await ctx.as('gm', tellItem, { line: { id: mine, carrier: carrierOf(m.h.wren) }, fact: 'everything' });
      const ask = await offered(ctx, m, mine, { heron: 7 });
      expect(await takeOffer(ctx, 'playerA', m, ask, { heron: 7 }), ctx.side).toMatchObject({ sold: true });
      expect(await undoSale(ctx, 'playerA', m, mine), ctx.side).toBeNull();
      await ctx.as('gm', tellItem, { line: { id: theirs, carrier: carrierOf(m.h.ash) }, fact: 'everything' });
      await ctx.as('playerA', moveItem, { line: { id: mine, carrier: carrierOf(m.h.wren) }, to: carrierOf(m.h.ash), qty: 1, of: 1 });
      expect(await ctx.stored('inventory_lines', { id: mine }), `merged (${ctx.side})`).toEqual([]);
      const sales = async (who: Who) => (await sentences(ctx, who, m)).filter((s) => s.includes('Lens of far fens') && /sold|sell/i.test(s)).length;
      const before = await sales('playerA');
      expect(before, `told (${ctx.side})`).toBeGreaterThan(0);
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'inventory_lines', id: theirs }, 'inventory.tell') });
      for (const who of ['playerA', 'playerB'] as Who[]) {
        expect(leaksIn((await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(' '), ['Lens of far fens']), `${who}, the tell undone (${ctx.side})`).toEqual([]);
      }
      expect(await sales('gm'), `the GM (${ctx.side})`).toBeGreaterThan(0);
      const [undo] = (await ctx.stored('events', { campaign_id: campaignId, target_id: theirs })).filter((e) => e.reverts_event_id != null);
      await ctx.undo('gm', { campaignId, eventId: String(undo!.id) });
      expect(await sales('playerA'), `that Undo undone (${ctx.side})`).toBe(before);
    },
  },
  {
    says: 'a thing whose true name is longer than a line of the log holds, told, sold, given back and hidden again: its player reads no part of the name in the log (L7)',
    mirrors: { rule: 'private.town_names_follow in supabase/migrations/20270102002110_town_last_repairs.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await toSell(ctx);
      const horn = await carries(ctx, m, 'long-horn');
      const line = { id: horn, carrier: carrierOf(m.h.wren) };
      await ctx.as('gm', tellItem, { line, fact: 'everything' });
      const ask = await askToSell(ctx, m, horn);
      await name(ctx, m, ask, { heron: 7 });
      expect(await takeOffer(ctx, 'playerA', m, ask, { heron: 7 }), ctx.side).toMatchObject({ sold: true });
      expect(await undoSale(ctx, 'playerA', m, horn), ctx.side).toBeNull();
      const start = LONG_NAME.slice(0, 40);
      const read = async () => leaksIn((await allOf(ctx, 'playerA', m)).join('') + (await sentences(ctx, 'playerA', m)).join(' '), [start]);
      expect(await read(), `told (${ctx.side})`).toEqual([start]);
      await ctx.as('gm', untellItem, { line, fact: 'everything' });
      expect(await read(), `hidden again (${ctx.side})`).toEqual([]);
      expect((await sentences(ctx, 'gm', m)).some((s) => s.includes(start) && /sold/i.test(s)), `the GM (${ctx.side})`).toBe(true);
    },
  },
  {
    says: 'nothing another player reads changes when a player sells, asks, is answered, takes the price or keeps the thing, by any Undo of it, or by what is refused, in the same shop too: no coin, no line, no ask and no notice; the pack itself, which every player may open, has the thing no more (L8)',
    mirrors: mirrors('private.do_sale, private.log_audience_requests, private.shop_sales_read'),
    async run(ctx) {
      const m = await toSell(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      const twine = await carries(ctx, m, 'twine', 4);
      const stone = await ctx.build.item(m.h.wren, { name: 'Odd stone' });
      const before = new Set((await allOf(ctx, 'playerB', m)).flatMap(partsOf));
      const same = async (when: string) => {
        expect((await allOf(ctx, 'playerB', m)).flatMap(partsOf).filter((part) => !before.has(part)), `${when} (${ctx.side})`).toEqual([]);
        expect([await saleAsksOf(ctx, m, 'playerB'), await saleAt(ctx, m, { who: 'playerB' }), await gmSaleAsks(ctx, m, 'playerB')], `${when} (${ctx.side})`).toEqual([[], null, null]);
      };
      await sold(ctx, 'playerA', await saleOf(ctx, m, twine, 3));
      await same('sold in part');
      expect(await undoSale(ctx, 'playerA', m, twine), ctx.side).toBeNull();
      await same('undone');
      const id = await askToSell(ctx, m, stone.id);
      await same('asked');
      await name(ctx, m, id, { heron: 5 });
      await same('answered');
      for (const run of [() => takeOffer(ctx, 'playerB', m, id, { heron: 5 }), () => keep(ctx, 'playerB', m, id)]) await expect(run(), ctx.side).rejects.toThrow();
      await same('refused');
      await takeOffer(ctx, 'playerA', m, id, { heron: 5 });
      await same('sold');
      expect(await undoSale(ctx, 'gm', m, stone.id), ctx.side).toBeNull();
      await same('its sale undone');
      await keep(ctx, 'playerA', m, id);
      await same('kept');
      for (const type of ['shop.dropSale', 'shop.answerSale', 'shop.askSale']) {
        expect(await undo(ctx, 'gm', m, id, type), `${type} (${ctx.side})`).toBeNull();
        await same(`${type} undone`);
      }
      // How the thing came into the pack is every player's to read; how it left is not.
      expect((await sentences(ctx, 'playerB', m)).filter((s) => /sold|sell|shop|stone|twine/i.test(s) && !/ added /.test(s)), ctx.side).toEqual([]);
    },
  },
  {
    says: 'the share is in no answer that a player is sent, and a shop that is shut to players since is named in none (L2, L6)',
    mirrors: mirrors('public.shop_sale_for_players, private.shop_sales_read'),
    async run(ctx) {
      const m = await toSell(ctx);
      await ctx.as('gm', setShopBuying, { ...m.smith, set: { share: 37 } });
      const stone = await ctx.build.item(m.h.wren, { name: 'Odd stone' });
      await askToSell(ctx, m, stone.id);
      const sent = await ctx.read('playerA', async (db) => (await db.rpc('shop_sale_for_players', { campaign: m.h.campaign.id, who: m.h.wren.id, entry_key: FORGE })).data);
      expect(Object.keys(sent as object).sort(), ctx.side).toEqual(['asks', 'rows']);
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), ['"share"', ':37,', ':37}']), ctx.side).toEqual([]);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      await eye(ctx, m, SMITHY, false);
      // Nobody can go to a shut shop, so the ask can be settled from anywhere in the town, as an item left at a service (#2265).
      const asks = await saleAsksOf(ctx, m);
      expect([asks.map((a) => [a.at, a.here]), leaksIn(JSON.stringify(asks), [SMITHY.name, 'reed-smithy'])], ctx.side).toEqual([[[null, true]], []]);
      expect(await saleAt(ctx, m, { key: FORGE }), ctx.side).toBeNull();
    },
  },
  {
    says: 'a character who is given to another player takes the ask with them: the new player reads it and takes the price, and the one before reads and does nothing more with it',
    mirrors: mirrors('private.shop_sale_for, private.shop_sales_read'),
    async run(ctx) {
      const m = await toSell(ctx);
      const stone = await ctx.build.item(m.h.wren, { name: 'Odd stone' });
      const id = await offered(ctx, m, stone.id, { heron: 5 });
      await giveTo(ctx, m, 'playerB');
      expect([await saleAsksOf(ctx, m), (await saleAsksOf(ctx, m, 'playerB')).map((a) => a.id)], ctx.side).toEqual([[], [id]]);
      expect(await sellRefused(takeOffer(ctx, 'playerA', m, id, { heron: 5 })), ctx.side).not.toBeNull();
      const seller = { id: m.h.wren.id, campaignId: m.h.campaign.id, ownerUserId: ctx.who('playerB').userId };
      expect(await ctx.as('playerB', sellInShop, { ask: id, seller, price: { heron: 5 } }), ctx.side).toMatchObject({ sold: true });
      expect(await undoSale(ctx, 'playerA', m, stone.id), ctx.side).not.toBeNull();
    },
  },
];
