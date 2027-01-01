// The Undo of a service in a town, and of a thing that a merchant's line sold (#2264; docs/specs/town.md, TWN9; deletion
// exception 5): everything goes back in one step or nothing does, while the purse and the thing are as the tap left them.
// The world: services.ts. Every name is invented.
import { expect } from 'vitest';
import { useItem } from '../../modules/inventory/inventory.ts';
import { spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf, coinsOf, packOf, refusal, sentences, undoBuy, type Buying } from './buying.ts';
import { newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { askFor, atTheScribe, boughtThing, pay } from './services.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001770_town_2259_buy.sql and the migration of #2264`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2264-services.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const COINS = { crown: 2, heron: 5 };
const now = async (ctx: ScenarioContext, m: Buying) => [await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)];
/** Undo of the newest payment for a service: null, or why not. */
const unpay = async (ctx: ScenarioContext, who: Who, m: Buying, purse: string) => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'purses', id: purse }, 'service.pay') }));
};

export const scenarios: Scenario[] = [
  {
    says: 'one step gives back the very coins of a service, for the player and for the GM, once; after more coins went it stays, until that is undone; a player never undoes what the GM paid for them, and the Undo has no Undo',
    mirrors: mirrors('private.undo_payment'),
    async run(ctx) {
      const m = await atTheScribe(ctx, COINS);
      const campaignId = m.h.campaign.id;
      const letter = await askFor(ctx, m, 'A letter written', { count: 4 });
      const paid = async (who: Who) => {
        const done = await pay(ctx, who, letter);
        return String(done.bought && done.purseId);
      };
      for (const who of ['playerA', 'gm'] as const) {
        const purse = await paid('playerA');
        expect(await now(ctx, m), ctx.side).toEqual([{ crown: 1, heron: 7 }, []]);
        expect(await unpay(ctx, who, m, purse), `${who} (${ctx.side})`).toBeNull();
        expect(await now(ctx, m), `${who} (${ctx.side})`).toEqual([COINS, []]);
        expect(await unpay(ctx, who, m, purse), `again (${ctx.side})`).not.toBeNull();
      }
      const purse = await paid('playerA');
      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { crown: 1 } });
      for (const who of ['playerA', 'gm'] as const) expect(await unpay(ctx, who, m, purse), `${who} (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 7 }, []]);
      await ctx.undo('playerA', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'purses', id: purse }, 'purse.spend') });
      expect(await unpay(ctx, 'playerA', m, purse), ctx.side).toBeNull();
      const back = await newestLine(ctx, { campaignId, table: 'purses', id: purse }, 'event.undo');
      expect(await refusal(ctx.undo('playerA', { campaignId, eventId: back })), ctx.side).toBe("An Undo of a payment can't be undone. Pay again instead.");
      expect((await sentences(ctx, 'playerA', m))[0], ctx.side).toBe('You undid paying for a service.');
      await paid('gm');
      expect(await unpay(ctx, 'playerA', m, purse), ctx.side).toBe("You don't have permission to do that.");
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 1, heron: 7 }, []]);
    },
  },
  {
    says: 'the Undo of a thing that a line sold takes it out and gives the coins back, together, from either line of the log; one that joined a stack gives back its own part alone, the newest first; once some was used, all of it stays',
    mirrors: mirrors('private.undo_body, private.undo_check_bought, private.undo_check_join'),
    async run(ctx) {
      const m = await atTheScribe(ctx, COINS);
      const campaignId = m.h.campaign.id;
      const purse = String((await ctx.stored('purses', { actor_id: m.h.wren.id }))[0]!.id);
      for (const [who, table] of [['playerA', 'inventory_lines'], ['gm', 'purses']] as const) {
        const glass = await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'An odd glass'));
        expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 1 }, ['Cloudy lens ×1']]);
        expect(await undoBuy(ctx, who, m, table === 'purses' ? purse : glass, table), `${who} (${ctx.side})`).toBeNull();
        expect(await now(ctx, m), `${who} (${ctx.side})`).toEqual([COINS, []]);
      }
      const stack = await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'A pot of ink', { count: 2 }));
      const first = await newestLine(ctx, { campaignId, table: 'inventory_lines', id: stack }, 'shop.buy');
      const undoFirst = () => refusal(ctx.undo('playerA', { campaignId, eventId: first }));
      expect(await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'A pot of ink')), ctx.side).toBe(stack);
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 2 }, ['Oak ink ×3']]);
      expect(await undoFirst(), `the older one first (${ctx.side})`).toBe(CHANGED);
      expect(await undoBuy(ctx, 'playerA', m, stack), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 3 }, ['Oak ink ×2']]);
      await ctx.as('playerA', useItem, { line: { id: stack, carrier: carrierOf(m.h.wren) }, of: 2, verb: 'Use' });
      expect(await undoFirst(), `one used (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 3 }, ['Oak ink ×1']]);
    },
  },
];
