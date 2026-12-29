// The Undo of a room and of a meal at an inn of a town (#2269; docs/specs/town.md, TWN11): everything goes back in one step
// or nothing does, while the purse and the rooms are as the tap left them. The world: inns.ts. Every name is invented.
import { expect } from 'vitest';
import { spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf, coinsOf, refusal } from './buying.ts';
import { ask, atTheInn, eat, innFor, type Inns, roomsOf, taken, undoAt } from './inns.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2269 (…_town_2269_rooms.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2269-rooms.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const COINS = { crown: 2, heron: 5 };
const now = async (ctx: ScenarioContext, m: Inns) => [await coinsOf(ctx, m.h.wren), await roomsOf(ctx, m.h.wren)];
const purseId = async (ctx: ScenarioContext, m: Inns) => String((await ctx.stored('purses', { actor_id: m.h.wren.id }))[0]!.id);

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of a room gives the coins back and opens the room before it, for the player and for the GM, once; the rooms go back the newest first; a player never undoes what the GM took for them',
    mirrors: mirrors('private.town_room_rules'),
    async run(ctx) {
      const m = await atTheInn(ctx, { coins: COINS });
      const attic = await ask(ctx, m, 'The attic');
      const bed = await ask(ctx, m, 'Reed bed');
      for (const who of ['playerA', 'gm'] as const) {
        const first = await taken(ctx, 'playerA', attic);
        const second = await taken(ctx, 'playerA', bed, { pay: 'inAdvance', nights: 4 });
        const third = await taken(ctx, 'playerA', attic, { pay: 'afterwards' });
        for (const early of [first, second]) expect(await undoAt(ctx, who, m, 'lodging.takeRoom', early), `${who} (${ctx.side})`).toBe(CHANGED);
        expect(await undoAt(ctx, who, m, 'lodging.takeRoom', third), `${who} (${ctx.side})`).toBeNull();
        expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 1 }, [['Reed bed', 'inAdvance', 4, null], ['The attic', 'byDay', 0, 'another']]]);
        // From the purse's line as well as from the room's.
        expect(await undoAt(ctx, who, m, 'lodging.takeRoom', who === 'gm' ? await purseId(ctx, m) : second, who === 'gm' ? 'purses' : 'town_rooms'), `${who} (${ctx.side})`).toBeNull();
        expect(await now(ctx, m), ctx.side).toEqual([COINS, [['The attic', 'byDay', 0, null]]]);
        expect((await innFor(ctx, m))!.mine?.id, ctx.side).toBe(first);
        expect(await undoAt(ctx, who, m, 'lodging.takeRoom', first), `${who} (${ctx.side})`).toBeNull();
        expect(await now(ctx, m), ctx.side).toEqual([COINS, []]);
        for (const again of [first, second, third]) expect(await undoAt(ctx, who, m, 'lodging.takeRoom', again), `again (${ctx.side})`).not.toBeNull();
      }
      const given = await taken(ctx, 'gm', attic);
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', given), ctx.side).toBe("You don't have permission to do that.");
    },
  },
  {
    says: 'after coins were spent, a room paid in advance and a meal stay as they are, and go back once the spending is undone; a room by the day goes back all the same, as it moved no coin',
    mirrors: mirrors('private.pay_service'),
    async run(ctx) {
      const m = await atTheInn(ctx, { coins: COINS });
      const spend = () => ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { crown: 1 } });
      const unspend = async () => ctx.undo('playerA', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'purses', id: await purseId(ctx, m) }, 'purse.spend') });
      const ahead = await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'inAdvance', nights: 2 });
      await spend();
      const left = await now(ctx, m);
      for (const who of ['playerA', 'gm'] as const) expect(await undoAt(ctx, who, m, 'lodging.takeRoom', ahead), `${who} (${ctx.side})`).toBe(CHANGED);
      expect(await now(ctx, m), ctx.side).toEqual(left);
      await unspend();
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', ahead), ctx.side).toBeNull();

      const purse = await purseId(ctx, m);
      await eat(ctx, 'playerA', await ask(ctx, m, 'Eel stew'), 2);
      await spend();
      expect(await undoAt(ctx, 'playerA', m, 'lodging.buy', purse), ctx.side).toBe(CHANGED);
      await unspend();
      expect(await undoAt(ctx, 'playerA', m, 'lodging.buy', purse), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([COINS, []]);
      const back = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'purses', id: purse }, 'event.undo');
      expect(await refusal(ctx.undo('playerA', { campaignId: m.h.campaign.id, eventId: back })), ctx.side).toBe("An Undo of a payment can't be undone. Pay again instead.");

      const byDay = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await spend();
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', byDay), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 1, heron: 5 }, []]);
    },
  },
];
