// What a purchase in a town's shop tells, and whom (#2259; docs/specs/town.md, L7 and L8): the buyer's player and the GM
// alone, and never what an unidentified thing is. The world: buying.ts. Every name is invented.
import { expect } from 'vitest';
import { loadInventory } from '../../modules/inventory/inventory.ts';
import { addShopItem, loadOpenShop } from '../../modules/requests/townShops.ts';
import { bought, buy, buying, coinsOf, LENS_WORDS, packOf, purchase, rowAt, sentences, STALL, undoBuy, type Buying } from './buying.ts';
import { everything } from './heron.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { everyRead, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000480_town_2259_buy.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2259-buy.test.ts' });

/**
 * A Scene without Wren's pack, which every player at the table reads as before (what is in it, never what was paid), and
 * without the number of its read.
 */
const withoutPack = (read: string, m: Buying): string =>
  JSON.stringify(JSON.parse(read, (key, value: unknown) => (key === 'tick' ? undefined : Array.isArray(value) ? value.filter((v) => !(v?.actor_id === m.h.wren.id && 'how_got' in v)) : value)));
/** Everything of a person's Scene, town, log, notices and purses, and the two shops as their own character reads them. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Buying): Promise<string[]> => [
  withoutPack((await everything(ctx, who, m.h)).all, m),
  withoutPack(await everyRead(ctx, who, m), m),
  // The lines alone: the names beside them are of the things in every pack, which this person may open.
  readText((await logRead(ctx, who, m.h.campaign.id)).events),
  await ctx.read(who, async (db) => {
    const campaignId = m.h.campaign.id;
    const tables = await Promise.all((['events', 'purses', 'requests', 'messages', 'town_shop_marks', 'character_settlements'] as const).map(async (table) => (await db.from(table as 'events').select('*').eq('campaign_id', campaignId)).data));
    const shops = await Promise.all([STALL.key, SMITHY.key].map((key) => loadOpenShop(db, { campaignId, who: m.h.ash.id, key })));
    return readText([tables, shops, (await db.rpc('town_whereabouts', { campaign: campaignId })).data]);
  }),
];

export const scenarios: Scenario[] = [
  {
    says: 'nothing another player reads changes when a player buys, when a purchase is refused, when it is undone, and when the GM buys for that player: no log line, no notice, no coin, no price and no stock; the thing itself is in the pack, which every player may open (L8)',
    mirrors: mirrors('public.buy_in_town_shop, private.log_audience'),
    async run(ctx) {
      const m = await buying(ctx);
      const before = await allOf(ctx, 'playerB', m);
      // Read by read, each as the changes of its text: a whole read is too long to compare by eye.
      const same = async (when: string) => {
        for (const [at, text] of (await allOf(ctx, 'playerB', m)).entries()) expect(text.split(/(?=[{[])/).filter((part) => !before[at]!.includes(part)), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      const twine = await purchase(ctx, m, 'Tarred twine', 2);
      const line = await bought(ctx, 'playerA', twine);
      await same('bought');
      await bought(ctx, 'playerA', twine);
      await same('on the same stack');
      expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).toBeNull();
      await same('undone');
      expect((await buy(ctx, 'playerA', { ...twine, count: 99 })).bought, ctx.side).toBe(false);
      await same('refused');
      const knife = await bought(ctx, 'gm', await purchase(ctx, m, 'Gutting knife', 1, { key: SMITHY.key, make: 'bright' }));
      await same('by the GM');
      expect(await undoBuy(ctx, 'gm', m, knife), ctx.side).toBeNull();
      await same('undone by the GM');
      // The buyer's player and the GM read each of them.
      for (const who of ['playerA', 'gm'] as const) {
        const said = (await sentences(ctx, who, m)).filter((s) => /b(ought|uying) /.test(s));
        expect(said.map((s) => s.replace(/^\S+( \S+)*? (?=bought|undid)/, '')), `${who} (${ctx.side})`).toEqual([
          'undid buying Gutting knife.',
          'bought Gutting knife for Wren of the Lantern Wardens (12 heron).',
          'undid buying Tarred twine ×2.',
          'bought Tarred twine ×2 for Wren of the Lantern Wardens (4 heron).',
          'bought Tarred twine ×2 for Wren of the Lantern Wardens (4 heron).',
        ]);
      }
    },
  },
  {
    says: 'a thing that starts unidentified is bought by its face at the price its shop asks: no answer, no line of the log, no pack and no Undo says what it is; one with no price, or one that the GM wrote, has Ask, and Buy refuses it (L7)',
    mirrors: mirrors('public.buy_in_town_shop, public.town_shop_for_players'),
    async run(ctx) {
      const m = await buying(ctx);
      const read = async (who: Who) =>
        (await allOf(ctx, who, m)).join('') + (await ctx.read(who, async (db) => readText([await loadInventory(db, m.h.campaign.id), await loadOpenShop(db, { campaignId: m.h.campaign.id, who: m.h.wren.id, key: SMITHY.key })]))) + (await sentences(ctx, who, m)).join(' ');
      const lens = await purchase(ctx, m, 'Cloudy lens', 1, { key: SMITHY.key });
      const done = await buy(ctx, 'playerA', lens);
      if (!done.bought) throw new Error(done.message);
      expect(await packOf(ctx, m.h.wren), ctx.side).toEqual(['Cloudy lens ×1']);
      expect((await sentences(ctx, 'playerA', m))[0], ctx.side).toBe('You bought Cloudy lens for Wren of the Lantern Wardens (9 heron).');
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(await read(who), LENS_WORDS), `${who}, bought (${ctx.side})`).toEqual([]);
      expect(await undoBuy(ctx, 'playerA', m, done.lineId), ctx.side).toBeNull();
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn(await read(who), LENS_WORDS), `${who}, undone (${ctx.side})`).toEqual([]);

      // In the common shop its price would tell what it is, and what the GM wrote tells its price in its own words.
      const made = { name: 'Lens of far fens, cracked', category: 'gear', details: { startsUnidentified: true, appearsAs: 'Dull lens', madeValue: { heron: 7 } } };
      await ctx.as('gm', addShopItem, { ...m.stall, trade: 'goods', make: '', add: { made } });
      const coins = await coinsOf(ctx, m.h.wren);
      for (const name of ['Cloudy lens', 'Dull lens']) {
        const asked = await purchase(ctx, m, name);
        expect((await rowAt(ctx, m, name)).row.price, `${name} (${ctx.side})`).toBeNull();
        const answer = await buy(ctx, 'playerA', { ...asked, price: { heron: 7 } });
        expect(answer, `${name} (${ctx.side})`).toEqual({ bought: false, why: 'price', price: null, message: 'Your GM names the price of this. You paid nothing.' });
      }
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([coins, []]);
      expect(leaksIn(await read('playerA'), LENS_WORDS), `refused (${ctx.side})`).toEqual([]);
    },
  },
];
