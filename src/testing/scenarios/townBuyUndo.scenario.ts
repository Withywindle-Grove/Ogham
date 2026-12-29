// The Undo of a purchase in a town's shop (#2259; docs/specs/town.md, TWN8; deletion exception 5): the coins come back and
// the thing goes, together, while the thing and the purse are as the purchase left them. The world: buying.ts. Every name
// is invented.
import { expect } from 'vitest';
import { equipItem, moveItem, setItemQty, useItem, type LineRef } from '../../modules/inventory/inventory.ts';
import { markCondition } from '../../modules/inventory/markCondition.ts';
import { addCoin, spendCoin } from '../../modules/inventory/purse.ts';
import { bought, buying, carrierOf, coinsOf, packOf, purchase, refusal, undoBuy, type Buying } from './buying.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000480_town_2259_buy.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2259-buy.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const COINS = { crown: 2, heron: 5 };

const now = async (ctx: ScenarioContext, m: Buying) => [await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)];
const lineIn = (m: Buying, id: string): LineRef => ({ id, carrier: carrierOf(m.h.wren) });
const purseId = async (ctx: ScenarioContext, m: Buying) => String((await ctx.stored('purses', { actor_id: m.h.wren.id }))[0]!.id);

export const scenarios: Scenario[] = [
  {
    says: 'one step gives back the very coins and takes the thing out, for the player and for the GM, from either line of the log, once; a player never undoes what the GM bought for them, and the Undo has no Undo',
    mirrors: mirrors('private.undo_body, private.undo_check_bought'),
    async run(ctx) {
      const m = await buying(ctx, COINS);
      for (const [who, table] of [['playerA', 'inventory_lines'], ['gm', 'purses'], ['playerA', 'purses']] as const) {
        const line = await bought(ctx, 'playerA', await purchase(ctx, m, 'Reed torches (6)', 3));
        expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 1, bit: 4 }, ['Reed torch ×18']]);
        expect(await undoBuy(ctx, who, m, table === 'purses' ? await purseId(ctx, m) : line, table), `${who}, ${table} (${ctx.side})`).toBeNull();
        expect(await now(ctx, m), `${who}, ${table} (${ctx.side})`).toEqual([COINS, []]);
        expect(await undoBuy(ctx, who, m, line), `again (${ctx.side})`).not.toBeNull();
      }
      const back = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'purses', id: await purseId(ctx, m) }, 'event.undo');
      for (const who of ['playerA', 'gm'] as const) expect(await refusal(ctx.undo(who, { campaignId: m.h.campaign.id, eventId: back })), ctx.side).toBe("An Undo of a payment can't be undone. Pay again instead.");
      const given = await bought(ctx, 'gm', await purchase(ctx, m, 'Heron feather'));
      expect(await undoBuy(ctx, 'playerA', m, given), ctx.side).toBe("You don't have permission to do that.");
      expect(await undoBuy(ctx, 'gm', m, given), `a price of 0 (${ctx.side})`).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([COINS, []]);
    },
  },
  {
    says: 'a purchase whose thing was used, moved to another person, counted anew, marked, filled or made ready since stays whole, with its coins',
    mirrors: mirrors('private.undo_check_bought'),
    async run(ctx) {
      const m = await buying(ctx, { crown: 9 });
      const buyOne = async (name: string, count = 1) => {
        const id = await bought(ctx, 'playerA', await purchase(ctx, m, name, count));
        return { id, line: lineIn(m, id) };
      };
      const stays = async (what: string, id: string) => {
        const before = [await now(ctx, m), await packOf(ctx, m.h.ash)];
        for (const who of ['playerA', 'gm'] as const) expect(await undoBuy(ctx, who, m, id), `${what}, ${who} (${ctx.side})`).toBe(CHANGED);
        expect([await now(ctx, m), await packOf(ctx, m.h.ash)], `${what} (${ctx.side})`).toEqual(before);
      };
      const used = await buyOne('Reed torches (6)');
      await ctx.as('playerA', useItem, { line: used.line, of: 6, verb: 'Use' });
      await stays('used', used.id);
      const moved = await buyOne('Eelskin sack');
      await ctx.as('playerA', moveItem, { line: moved.line, to: carrierOf(m.h.ash), qty: 1, of: 1 });
      await stays('moved', moved.id);
      const counted = await buyOne('Tarred twine', 2);
      await ctx.as('playerA', setItemQty, { line: counted.line, qty: 3 });
      await stays('counted', counted.id);
      const marked = await buyOne('Eelskin sack');
      await ctx.as('playerA', markCondition, { line: marked.line, qty: 1, condition: { name: 'Damp', words: 'It drips.' } });
      await stays('marked', marked.id);
      const ready = await buyOne('Eelskin sack');
      await ctx.as('playerA', equipItem, { line: ready.line, equipped: true });
      await stays('made ready', ready.id);
      const filled = await buyOne('Eelskin sack');
      await ctx.as('playerA', moveItem, { line: counted.line, to: carrierOf(m.h.wren), containerLineId: filled.id, qty: 3, of: 3 });
      await stays('filled', filled.id);
    },
  },
  {
    says: 'a purchase on an older stack gives back its own part alone, the newest purchase first; once some of that part was used, all of it stays',
    mirrors: mirrors('private.undo_check_join, private.is_join_event'),
    async run(ctx) {
      const m = await buying(ctx, COINS);
      const stack = await bought(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine', 2));
      const first = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'inventory_lines', id: stack }, 'shop.buy');
      expect(await bought(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine', 5)), ctx.side).toBe(stack);
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 1, heron: 1 }, ['Tarred twine ×7']]);
      expect(await refusal(ctx.undo('playerA', { campaignId: m.h.campaign.id, eventId: first })), `the older one first (${ctx.side})`).toBe(CHANGED);
      expect(await undoBuy(ctx, 'playerA', m, stack), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 1 }, ['Tarred twine ×2']]);
      expect(await refusal(ctx.undo('playerA', { campaignId: m.h.campaign.id, eventId: first })), `then the older (${ctx.side})`).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([COINS, []]);

      const again = await bought(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine', 2));
      await bought(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine', 2));
      await ctx.as('playerA', useItem, { line: lineIn(m, again), of: 4, verb: 'Use' });
      const before = await now(ctx, m);
      for (const who of ['playerA', 'gm'] as const) expect(await undoBuy(ctx, who, m, again), `${who} (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual(before);
    },
  },
  {
    says: 'an Undo after the coins that were left were spent, or after more came in, is refused, and the thing stays; once that change is undone, the purchase goes back',
    mirrors: mirrors('private.undo_body'),
    async run(ctx) {
      const m = await buying(ctx, COINS);
      const line = await bought(ctx, 'playerA', await purchase(ctx, m, 'Eelskin sack'));
      const purse = { ...carrierOf(m.h.wren) };
      const left = { crown: 2, heron: 4 };
      const changes = [() => ctx.as('playerA', spendCoin, { from: purse, coins: left }), () => ctx.as('playerA', addCoin, { to: purse, coins: { heron: 1 } })];
      for (const [at, change] of changes.entries()) {
        await change();
        const before = await now(ctx, m);
        for (const who of ['playerA', 'gm'] as const) expect(await undoBuy(ctx, who, m, line), `${who} (${ctx.side})`).toBe(CHANGED);
        expect(await now(ctx, m), ctx.side).toEqual(before);
        const event = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'purses', id: await purseId(ctx, m) }, at === 0 ? 'purse.spend' : 'purse.add');
        await ctx.undo('playerA', { campaignId: m.h.campaign.id, eventId: event });
      }
      expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([COINS, []]);
    },
  },
];
