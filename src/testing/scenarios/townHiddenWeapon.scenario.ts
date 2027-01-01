// An unidentified magic thing with attack numbers of its own, in a town's shop and in an ask (#2669, hard rule 5): it reads
// there as a weapon, as it does in a pack (weaponFace.scenario.ts), so that the word of its category does not tell it from a
// plain one. A magic thing with no attack numbers keeps its own word. Invented names only.
import { expect } from 'vitest';
import { addShopItem, loadOpenShop, setShopPrice } from '../../modules/requests/townShops.ts';
import { bought, buying, purchase, STALL } from './buying.ts';
import { answer, asksOf, askWords, atTheForge, boughtAsk } from './orders.ts';
import type { Scenario } from './scenario.ts';

const mirrors = {
  rule: 'private.town_items, private.town_shop and private.made_line (supabase/migrations/20270102002100_town_2669_unidentified_weapons.sql)',
  test: 'supabase/tests/scenarios.test.ts (this scenario)',
};

const hidden = { category: 'magic-misc', startsUnidentified: true, forSale: true, availability: { chance: 'always' }, value: { heron: 90 } };
const PIKE = { ...hidden, id: 'reed-pike', name: 'Pike of the ninth heron', weapon: { damage: '1d8' } };
const CHARM = { ...hidden, id: 'eel-charm', name: 'Charm of the ninth eel' };
/** What the GM writes. */
const HOOK = { name: 'Hook of the ninth moon', category: 'magic-misc', weightCoin: 10, slots: 1, stack: 1, details: { startsUnidentified: true, weapon: { damage: '1d6' } } };

export const scenarios: Scenario[] = [
  {
    says: "an unidentified magic thing with attack numbers is a weapon in a shop's list and in the pack that it goes to, a pack's thing and one that the GM made; one without them keeps the word of its category",
    mirrors,
    async run(ctx) {
      const m = await buying(ctx, { crown: 2, heron: 5 }, [PIKE, CHARM]);
      const names = async () =>
        (await ctx.read('playerA', async (db) => (await loadOpenShop(db, { campaignId: m.h.campaign.id, who: m.h.wren.id, key: STALL.key }))!.shop))!.trades
          .flatMap((t) => t.rows.map((r) => r.name))
          .filter((name) => /weapon|misc|ninth/i.test(name))
          .sort();
      expect(await names(), ctx.side).toEqual(['Misc', 'Weapon']);

      await ctx.as('gm', setShopPrice, { ...m.stall, trade: 'goods', make: '', itemId: PIKE.id, price: { heron: 1 } });
      const line = await bought(ctx, 'playerA', await purchase(ctx, m, 'Weapon'));
      expect((await ctx.stored('inventory_lines', { id: line }))[0], ctx.side).toMatchObject({ name: 'Weapon', category: 'weapon', identified: false });

      await ctx.as('gm', addShopItem, { ...m.stall, trade: 'goods', make: '', add: { made: HOOK } });
      expect(await names(), `with the GM's own (${ctx.side})`).toEqual(['Misc', 'Weapon', 'Weapon']);
    },
  },
  {
    says: 'an unidentified magic thing with attack numbers that the GM makes for an ask is a weapon in the offer and in the pack that it goes to',
    mirrors,
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await askWords(ctx, m, 'A hook for deep water');
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0, made: { ...HOOK, libraryEntryId: null } });
      expect((await asksOf(ctx, m))[0], ctx.side).toMatchObject({ name: 'Weapon', thing: { name: 'Weapon', category: 'weapon', identified: false } });
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      expect((await ctx.stored('inventory_lines', { id: line }))[0], ctx.side).toMatchObject({ name: 'Weapon', category: 'weapon', identified: false });
    },
  },
];
