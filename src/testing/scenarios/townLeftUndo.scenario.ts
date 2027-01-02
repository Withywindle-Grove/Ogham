// The Undo of an item left at a service of a town, of the GM's days, answer and "Not available", and of collecting (#2265;
// docs/specs/town.md, TWN9; deletion exception 5): each whole or not at all, while all stands as the tap left it, in any
// order. The world: leftItems.ts. Every name is invented.
import { expect } from 'vitest';
import { equipItem, moveItem, setItemQty } from '../../modules/inventory/inventory.ts';
import { spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf, sentences } from './buying.ts';
import { answers, atTheMender, collect, gmWaiting, left, lineOf, morning, notAvailable, now, set, time, undo, waiting } from './leftItems.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2265 (…_town_2265_left_items.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2265-left-items.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const COINS = { crown: 2, heron: 5 };

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of leaving gives back the very coins and the item where it was, or its part to the stack, for the player and for the GM, once; a player never undoes what the GM left for them, and the Undo has no Undo',
    mirrors: mirrors('private.undo_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx, COINS);
      const { wren } = m.h;
      const sack = await ctx.build.item(wren, { name: 'Eelskin sack', item_data: { capacityCoins: 100 } });
      const map = await ctx.build.item(wren, { name: 'Torn map', container_line_id: sack.id });
      const pages = await ctx.build.item(wren, { name: 'Loose page', qty: 3, stack: 10, equipped: true });
      const before = await now(ctx, m);
      for (const line of [map.id, pages.id]) {
        for (const who of ['playerA', 'gm'] as const) {
          const id = await left(ctx, 'playerA', m, line);
          expect(await now(ctx, m), ctx.side).not.toEqual(before);
          expect(await undo(ctx, 'playerB', m, id, 'service.leaveItem'), ctx.side).not.toBeNull();
          expect(await undo(ctx, who, m, id, 'service.leaveItem'), `${who} (${ctx.side})`).toBeNull();
          expect([await now(ctx, m), await waiting(ctx, m), await gmWaiting(ctx, m)], `${who} (${ctx.side})`).toEqual([before, [], []]);
          expect(await undo(ctx, who, m, id, 'service.leaveItem'), `again (${ctx.side})`).toBe('That was already undone.');
          expect(await undo(ctx, who, m, id, 'event.undo'), `the Undo itself (${ctx.side})`).not.toBeNull();
        }
      }
      expect((await sentences(ctx, 'playerA', m)).filter((s) => / undid /.test(s))[0], ctx.side).toMatch(/ undid leaving an item at a service\.$/);
      const id = await left(ctx, 'gm', m, map.id);
      expect(await undo(ctx, 'playerA', m, id, 'service.leaveItem'), ctx.side).not.toBeNull();
      expect(await undo(ctx, 'gm', m, id, 'service.leaveItem'), ctx.side).toBeNull();
      expect(await now(ctx, m), ctx.side).toEqual(before);
    },
  },
  {
    says: 'leaving is not undone while the coins, the stack, the bag or the ready day are not as it left them, and is once they are again; nothing changes at a refusal',
    mirrors: mirrors('private.undo_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx, COINS);
      const { wren } = m.h;
      const sack = await ctx.build.item(wren, { name: 'Eelskin sack', item_data: { capacityCoins: 100 } });
      const map = await ctx.build.item(wren, { name: 'Torn map', container_line_id: sack.id });
      const pages = await ctx.build.item(wren, { name: 'Loose page', qty: 3, stack: 10 });
      const refused = async (id: string, why: string) => {
        const stands = [await now(ctx, m), await waiting(ctx, m)];
        for (const who of ['playerA', 'gm'] as const) expect(await undo(ctx, who, m, id, 'service.leaveItem'), `${why}, ${who} (${ctx.side})`).toBe(CHANGED);
        expect([await now(ctx, m), await waiting(ctx, m)], `${why} (${ctx.side})`).toEqual(stands);
      };
      const one = await left(ctx, 'playerA', m, map.id);
      await set(ctx, m, one, 2);
      await refused(one, 'the ready day');
      expect(await undo(ctx, 'gm', m, one, 'service.setReady'), ctx.side).toBeNull();
      await ctx.as('playerA', spendCoin, { from: carrierOf(wren), coins: { heron: 1 } });
      await refused(one, 'the coins');
      const [purse] = await ctx.stored('purses', { actor_id: wren.id });
      expect(await undo(ctx, 'playerA', m, String(purse!.id), 'purse.spend', 'purses'), ctx.side).toBeNull();
      await ctx.as('playerA', moveItem, { line: lineOf(wren, sack.id), to: carrierOf(m.h.ash), qty: 1, of: 1 });
      await refused(one, 'the bag');
      expect(await undo(ctx, 'playerA', m, sack.id, 'inventory.move', 'inventory_lines'), ctx.side).toBeNull();
      expect(await undo(ctx, 'playerA', m, one, 'service.leaveItem'), ctx.side).toBeNull();
      const two = await left(ctx, 'playerA', m, pages.id);
      await ctx.as('playerA', setItemQty, { line: lineOf(wren, pages.id), qty: 9 });
      await refused(two, 'the stack');
      expect((await now(ctx, m))[1], ctx.side).toEqual(['Eelskin sack ×1', 'Loose page ×9', 'Torn map ×1, in a bag']);
    },
  },
  {
    says: "the GM's days and words go back in one step as they were, the newest first, and stay once the item was collected",
    mirrors: mirrors('private.undo_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx, COINS);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const id = await left(ctx, 'playerA', m, map.id);
      const stands = async () => {
        const [item] = (await gmWaiting(ctx, m))!;
        return [item!.readyDays, item!.answer];
      };
      await set(ctx, m, id, 2, 'A road.');
      await set(ctx, m, id, 0, 'A reed road.');
      expect(await undo(ctx, 'playerA', m, id, 'service.setReady'), ctx.side).not.toBeNull();
      expect(await undo(ctx, 'gm', m, id, 'service.setReady'), ctx.side).toBeNull();
      expect(await stands(), ctx.side).toEqual([2, 'A road.']);
      await set(ctx, m, id, 2, 'A dry road.');
      expect(await undo(ctx, 'gm', m, id, 'service.setReady'), `the line of the days, its words changed since (${ctx.side})`).not.toBeNull();
      expect(await undo(ctx, 'gm', m, id, 'service.setReady', 'town_left_answers'), ctx.side).toBeNull();
      expect(await stands(), ctx.side).toEqual([2, 'A road.']);
      await collect(ctx, 'gm', m, id);
      expect(await undo(ctx, 'gm', m, id, 'service.setReady', 'town_left_answers'), ctx.side).not.toBeNull();
      expect((await answers(ctx, m, 'gm')).map((a) => a.answer), ctx.side).toEqual(['A road.']);
    },
  },
  {
    says: 'collecting, and "Not available", go back whole while the item is as it came: the item is at the service again, with its days and its answer; an item used, moved or gone since stays, and leaving is undone only after them',
    mirrors: mirrors('private.undo_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx, COINS);
      const { wren, ash } = m.h;
      const map = await ctx.build.item(wren, { name: 'Torn map' });
      const before = await now(ctx, m);
      const id = await left(ctx, 'playerA', m, map.id);
      await set(ctx, m, id, 1, 'It is old.');
      await time(ctx, m, morning(1));
      const paid = [await now(ctx, m), await waiting(ctx, m), await gmWaiting(ctx, m)];
      const stands = async () => [await now(ctx, m), await waiting(ctx, m), await gmWaiting(ctx, m)];
      for (const who of ['playerA', 'gm'] as const) {
        await collect(ctx, 'playerA', m, id);
        expect(await undo(ctx, who, m, id, 'service.leaveItem'), `out of order, ${who} (${ctx.side})`).toBe(CHANGED);
        expect(await undo(ctx, who, m, id, 'service.collect'), `${who} (${ctx.side})`).toBeNull();
        expect([await stands(), await answers(ctx, m)], `${who} (${ctx.side})`).toEqual([paid, []]);
      }
      await collect(ctx, 'playerA', m, id);
      await ctx.as('playerA', equipItem, { line: lineOf(wren, map.id), equipped: true });
      expect(await undo(ctx, 'playerA', m, id, 'service.collect'), ctx.side).toBe(CHANGED);
      expect(await undo(ctx, 'playerA', m, map.id, 'inventory.equip', 'inventory_lines'), ctx.side).toBeNull();
      await ctx.as('playerA', moveItem, { line: lineOf(wren, map.id), to: carrierOf(ash), qty: 1, of: 1 });
      expect(await undo(ctx, 'playerA', m, id, 'service.collect'), ctx.side).toBe(CHANGED);
      expect(await undo(ctx, 'playerA', m, map.id, 'inventory.move', 'inventory_lines'), ctx.side).toBeNull();
      expect(await undo(ctx, 'playerA', m, id, 'service.collect'), ctx.side).toBeNull();
      await notAvailable(ctx, m, id);
      expect(await now(ctx, m), ctx.side).toEqual(before);
      expect(await undo(ctx, 'playerA', m, id, 'service.notAvailable'), ctx.side).not.toBeNull();
      await ctx.as('playerA', spendCoin, { from: carrierOf(wren), coins: { heron: 5 } });
      expect(await undo(ctx, 'gm', m, id, 'service.notAvailable'), ctx.side).toBe(CHANGED);
      const [purse] = await ctx.stored('purses', { actor_id: wren.id });
      expect(await undo(ctx, 'playerA', m, String(purse!.id), 'purse.spend', 'purses'), ctx.side).toBeNull();
      expect(await undo(ctx, 'gm', m, id, 'service.notAvailable'), ctx.side).toBeNull();
      expect(await stands(), ctx.side).toEqual(paid);
    },
  },
];
