// An item left at a service of a town (#2265; docs/specs/town.md, TWN9, from "On an item"; twn-40, twn-64): what the tap
// takes, what nobody can do with the item meanwhile, the GM's days, answer and "Not available", and how it comes back. What a
// player must never learn is in townLeftHidden.scenario.ts, the Undo in townLeftUndo.scenario.ts. The world: leftItems.ts.
import { expect } from 'vitest';
import { recharge, revealCharges, revealSpent, setCharges, useCharge } from '../../modules/inventory/charges.ts';
import {
  approveItem, declineItem, editItemLook, emptyContainer, equipAnyway, equipItem, giveAway, hideFromAtHand, loadInventory, moveItem, pinItem, removeItem, revealItemField, setBaseArmour, setItemQty, setWeaponMode, tellItem, untellItem, useItem,
} from '../../modules/inventory/inventory.ts';
import { endCondition, markCondition } from '../../modules/inventory/markCondition.ts';
import { collectLeftItem, leaveItem, refuseLeftItem, setReady } from '../../modules/requests/townLeftItems.ts';
import { buyerOf, carrierOf, refusal, sentences } from './buying.ts';
import { DAY, NOON } from './dawns.ts';
import { go, leaveWithout } from './inTown.ts';
import { answers, atTheMender, collect, gmWaiting, leave, left, lineOf, MEND, MEND_NAME, morning, notAvailable, now, refTo, set, time, waiting, WREN } from './leftItems.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { askFor, INN, pay, QUILL, update } from './services.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2265 (…_town_2265_left_items.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2265-left-items.test.ts' });
const GONE = "That item isn't there any more.";
const COINS = { crown: 2, heron: 5 };
/** A character of the campaign gets this state, as the GM's own page sets it. */
const status = (ctx: ScenarioContext, c: CharacterHandle, to: string) =>
  ctx.read('gm', async (db) => {
    const { error } = await db.from('actors').update({ status: to }).eq('id', c.id).select('id');
    if (error) throw new Error(error.message);
  });

export const scenarios: Scenario[] = [
  {
    says: 'one tap pays and leaves the item: the coins go, the item is in no pack and in nobody\'s list, and a line says so; of a stack one goes and the rest stays; the GM reads who left what, where, for which service and what it cost',
    mirrors: mirrors('public.leave_at_town_service, public.left_items_for_gm'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const { wren } = m.h;
      const map = await ctx.build.item(wren, { name: 'Torn map', weight_coin: 10, equipped: true });
      const pages = await ctx.build.item(wren, { name: 'Loose page', qty: 3, stack: 10 });
      await left(ctx, 'playerA', m, map.id);
      await left(ctx, 'gm', m, pages.id);
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 3 }, ['Loose page ×2']]);
      for (const who of ['playerA', 'playerB', 'gm'] as const) {
        const lines = await ctx.read(who, async (db) => (await loadInventory(db, m.h.campaign.id))!.lines);
        expect(lines.map((l) => [l.name, l.qty]), `${who} (${ctx.side})`).toEqual([['Loose page', 2]]);
      }
      const base = { key: QUILL.key, ref: MEND, service: MEND_NAME, readyAt: null, ready: false };
      const mine = (await waiting(ctx, m))!;
      expect(mine, ctx.side).toEqual([{ ...base, id: mine[0]!.id, item: 'Torn map', here: true, answer: null }, { ...base, id: mine[1]!.id, item: 'Loose page', here: true, answer: null }]);
      expect(await waiting(ctx, m, { who: 'gm', asPlayer: 'playerA' }), ctx.side).toEqual(mine);
      const whole = (await gmWaiting(ctx, m))!;
      const known = { ...base, actorId: wren.id, townId: m.market.id, note: '', price: { heron: 1 }, trueName: null, entry: null, leftSeconds: NOON, readyDays: null, answer: '' };
      expect(whole, ctx.side).toEqual([{ ...known, id: mine[0]!.id, item: 'Torn map', lineId: map.id }, { ...known, id: mine[1]!.id, item: 'Loose page', lineId: whole[1]!.lineId }]);
      expect((await sentences(ctx, 'playerA', m))[1], ctx.side).toBe(`You left Torn map at a service for ${WREN}: ${MEND_NAME} (1 heron).`);
    },
  },
  {
    says: 'nothing is paid and nothing goes for a container with things in it, a thing that is lit, a thing of another, one that is gone or has changed, a service that takes no item, another price, too little coin, and a place where the character is not; a service on an item is not paid for without one',
    mirrors: mirrors('public.leave_at_town_service, public.pay_town_service'),
    async run(ctx) {
      const m = await atTheMender(ctx, { heron: 1 });
      const { wren, ash } = m.h;
      const map = await ctx.build.item(wren, { name: 'Torn map' });
      const sack = await ctx.build.item(wren, { name: 'Eelskin sack', item_data: { capacityCoins: 100 } });
      await ctx.build.item(wren, { name: 'Reed pipe', container_line_id: sack.id });
      const theirs = await ctx.build.item(ash, { name: 'Bent key' });
      const before = await now(ctx, m);
      expect(await refusal(leave(ctx, 'playerA', m, sack.id)), ctx.side).toBe('There are things in it. Take them out first. You paid nothing.');
      for (const id of [theirs.id, crypto.randomUUID()]) expect(await refusal(leave(ctx, 'playerA', m, id)), ctx.side).toBe(`${GONE} You paid nothing.`);
      expect(await refusal(leave(ctx, 'playerA', m, map.id, { version: 99 })), ctx.side).toBe("stale, That's changed since. Here's the latest.");
      expect(await refusal(leave(ctx, 'playerA', m, map.id, { ref: 'service:scribe:letter', price: { heron: 2 } })), ctx.side).toBe('This service takes no item. You paid nothing.');
      expect(await leave(ctx, 'playerA', m, map.id, { price: { heron: 7 } }), ctx.side).toMatchObject({ bought: false, why: 'price', price: { heron: 1 } });
      expect(await leave(ctx, 'playerA', m, map.id, { key: INN.key, ref: 'service:host:none' }), ctx.side).toMatchObject({ bought: false, why: 'stock' });
      expect(await refusal(leave(ctx, 'playerA', m, map.id, { key: INN.key, ref: 'service:host:net-mend' })), ctx.side).toBe(`${WREN} isn't at that place.`);
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, leaveItem, { buyer: buyerOf(wren), key: QUILL.key, ref: MEND, price: { heron: 1 }, line: { id: map.id } });
      for (const who of ['playerA', 'gm'] as const) expect(await refusal(pay(ctx, who, await askFor(ctx, m, MEND_NAME))), ctx.side).toBe('This works on an item. Pick the item to leave. You paid nothing.');
      expect([await now(ctx, m), await waiting(ctx, m)], ctx.side).toEqual([before, []]);
      await left(ctx, 'playerA', m, map.id);
      const pipe = await ctx.build.item(wren, { name: 'Bone pipe' });
      expect(await leave(ctx, 'playerA', m, pipe.id), ctx.side).toMatchObject({ bought: false, why: 'coins', missing: { heron: 1 } });
      expect((await waiting(ctx, m))!.length, ctx.side).toBe(1);
    },
  },
  {
    says: "every command of the pack finds an item at a service gone, for its player and for the GM, and it comes back as it was",
    mirrors: mirrors('private.guard_left_line'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const { wren, ash } = m.h;
      const map = await ctx.build.item(wren, { name: 'Torn map', item_data: { capacityCoins: 100 }, charges_left: 3 });
      const id = await left(ctx, 'playerA', m, map.id);
      const line = lineOf(wren, map.id);
      const commands: Record<string, (who: Who) => Promise<unknown>> = {
        remove: (who) => ctx.as(who, removeItem, { line, qty: 1, of: 1 }),
        setQty: (who) => ctx.as(who, setItemQty, { line, qty: 5 }),
        use: (who) => ctx.as(who, useItem, { line, of: 1, verb: 'Use' }),
        setMode: (who) => ctx.as(who, setWeaponMode, { line, modeId: 'edge' }),
        equip: (who) => ctx.as(who, equipItem, { line, equipped: true }),
        equipAnyway: (who) => ctx.as(who, equipAnyway, { line }),
        move: (who) => ctx.as(who, moveItem, { line, to: carrierOf(ash), qty: 1, of: 1 }),
        movePart: (who) => ctx.as(who, moveItem, { line, to: carrierOf(ash), qty: 1, of: 2 }),
        giveAway: (who) => ctx.as(who, giveAway, { line, qty: 1, of: 1, to: 'A ferryman' }),
        pin: (who) => ctx.as(who, pinItem, { line, pinned: true }),
        atHand: (who) => ctx.as(who, hideFromAtHand, { line, hidden: true }),
        baseArmour: (who) => ctx.as(who, setBaseArmour, { line: { ...line, baseArmourId: null }, baseArmourId: 'reed-coat' }),
        useCharge: (who) => ctx.as(who, useCharge, { line, hidden: false }),
        setCharges: (who) => ctx.as(who, setCharges, { line, value: 4, hidden: false }),
        recharge: (who) => ctx.as(who, recharge, { line, amount: 1, hidden: false }),
        mark: (who) => ctx.as(who, markCondition, { line, qty: 1, condition: { name: 'Damp', words: '' } }),
        endMark: (who) => ctx.as(who, endCondition, { line, conditionId: 'damp' }),
        approve: () => ctx.as('gm', approveItem, { line }),
        decline: () => ctx.as('gm', declineItem, { line }),
        reveal: () => ctx.as('gm', revealItemField, { line, field: 'description', value: 'Words' }),
        tell: () => ctx.as('gm', tellItem, { line, fact: 'everything' }),
        untell: () => ctx.as('gm', untellItem, { line, fact: 'everything' }),
        editLook: () => ctx.as('gm', editItemLook, { line, appearsAs: 'Old skin', noticed: '' }),
        revealCharges: () => ctx.as('gm', revealCharges, { line, left: 2 }),
        revealSpent: () => ctx.as('gm', revealSpent, { line }),
      };
      expect(Object.keys(commands).length, 'the 24 commands of the pack that take one line, one of them twice').toBe(25);
      for (const [name, run] of Object.entries(commands)) for (const who of ['playerA', 'gm'] as const) expect(await refusal(run(who)), `${name}, ${who} (${ctx.side})`).not.toBeNull();
      // Empty has no line to move: it does nothing, and the item stays where it is.
      await refusal(ctx.as('playerA', emptyContainer, { line, to: 'carried' }));
      expect(await refusal(leave(ctx, 'playerA', m, map.id)), ctx.side).toBe(`${GONE} You paid nothing.`);
      await collect(ctx, 'gm', m, id);
      expect((await ctx.stored('inventory_lines', { id: map.id }))[0], ctx.side).toMatchObject({ actor_id: wren.id, location_id: null, name: 'Torn map', qty: 1, charges_left: 3, equipped: false, conditions: [] });
    },
  },
  {
    says: "the days count from the day it was left and end as the header's day starts; the owner reads that it waits, then the ready day, then that it is ready with the answer; the GM changes the days and the answer until it is collected",
    mirrors: mirrors('public.set_left_item, private.left_ready_at'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const id = await left(ctx, 'playerA', m, map.id);
      const mine = async () => {
        const [item] = (await waiting(ctx, m))!;
        return [item!.readyAt, item!.ready, item!.answer];
      };
      expect(await mine(), ctx.side).toEqual([null, false, null]);
      await set(ctx, m, id, 3, 'It shows the drowned road.');
      expect(await mine(), ctx.side).toEqual([morning(3), false, null]);
      await time(ctx, m, morning(3) - 1);
      expect([await mine(), await refusal(collect(ctx, 'playerA', m, id))], ctx.side).toEqual([[morning(3), false, null], "It isn't ready yet."]);
      await time(ctx, m, morning(3));
      expect(await mine(), ctx.side).toEqual([morning(3), true, 'It shows the drowned road.']);
      await set(ctx, m, id, 3, '  It shows the reed road.  ');
      expect(await mine(), ctx.side).toEqual([morning(3), true, 'It shows the reed road.']);
      await set(ctx, m, id, 4, 'It shows the reed road.');
      expect(await mine(), ctx.side).toEqual([morning(4), false, null]);
      await set(ctx, m, id, null, '');
      expect(await mine(), ctx.side).toEqual([null, false, null]);
      await set(ctx, m, id, 0, '');
      expect(await mine(), ctx.side).toEqual([morning(0), true, '']);
      expect((await gmWaiting(ctx, m))![0], ctx.side).toMatchObject({ readyDays: 0, readyAt: morning(0), ready: true, answer: '' });
      for (const days of [-1, 1000]) expect(await refusal(set(ctx, m, id, days)), `${days} (${ctx.side})`).toBe('The days are a whole number from 0 to 999.');
      expect(await refusal(set(ctx, m, id, 1, 'a'.repeat(2001))), ctx.side).toBe('The answer is too long. It can have 2,000 characters.');
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        await ctx.refused(who, setReady, { item: refTo(m, id), days: 1, answer: '' });
        await ctx.refused(who, refuseLeftItem, { item: refTo(m, id) });
      }
      await collect(ctx, 'playerA', m, id);
      expect([await refusal(set(ctx, m, id, 1)), await refusal(collect(ctx, 'playerA', m, id)), await refusal(notAvailable(ctx, m, id))], ctx.side).toEqual(Array(3).fill("That item isn't at a service any more."));
      const said = (await sentences(ctx, 'gm', m)).filter((s) => / (set|took|wrote|collected) /.test(s) && / service/.test(s) && /Torn map/.test(s)).map((s) => s.replace(/^You /, ''));
      expect(said, ctx.side).toEqual([
        'set 0 days for Torn map at a service.', 'took the ready day off Torn map at a service, and took the answer away.', 'set 4 days for Torn map at a service.',
        'wrote the answer for Torn map at a service.', 'set 3 days for Torn map at a service, and wrote the answer.',
      ]);
      expect((await sentences(ctx, 'playerA', m))[0], ctx.side).toBe(`You collected Torn map for ${WREN}: ${MEND_NAME}.`);
    },
  },
  {
    says: 'the answer stays with the item: who carries it now reads it, whoever left it, and a clock that is back before the ready day hides it again while the item stays collected; the item stands beside its stack, not in it',
    mirrors: mirrors('public.left_item_answers, private.stack_joinable'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const { wren, ash } = m.h;
      const pages = await ctx.build.item(wren, { name: 'Loose page', qty: 3, stack: 10 });
      const id = await left(ctx, 'playerA', m, pages.id);
      await set(ctx, m, id, 1, 'It names a well.');
      await time(ctx, m, morning(1));
      const line = await collect(ctx, 'playerA', m, id);
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 4 }, ['Loose page ×1', 'Loose page ×2']]);
      const told = [{ lineId: line, service: MEND_NAME, answer: 'It names a well.' }];
      expect([await answers(ctx, m), await answers(ctx, m, 'playerB'), await answers(ctx, m, 'gm'), await answers(ctx, m, 'gm', 'playerB')], ctx.side).toEqual([told, [], told, []]);
      await time(ctx, m, morning(1) - 1);
      expect([await answers(ctx, m), await answers(ctx, m, 'gm'), await waiting(ctx, m)], ctx.side).toEqual([[], told, []]);
      expect((await now(ctx, m))[1], ctx.side).toEqual(['Loose page ×1', 'Loose page ×2']);
      await time(ctx, m, morning(1));
      const other = await ctx.build.item(ash, { name: 'Loose page', qty: 4, stack: 10 });
      await ctx.as('playerA', moveItem, { line: lineOf(wren, line), to: carrierOf(ash), qty: 1, of: 1 });
      expect((await ctx.stored('inventory_lines', { id: other.id }))[0]!.qty, ctx.side).toBe(4);
      expect([await answers(ctx, m), await answers(ctx, m, 'playerB')], ctx.side).toEqual([[], told]);
      for (const who of ['outsider'] as const) expect(await answers(ctx, m, who), ctx.side).toEqual([]);
    },
  },
  {
    says: 'the player collects where the item is, from the ready day on, and the GM at any time and from anywhere; one who left the town reads nothing of it and finds it there on the next visit',
    mirrors: mirrors('private.at_left_item, public.collect_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const { wren, ash } = m.h;
      const map = await ctx.build.item(wren, { name: 'Torn map' });
      const pipe = await ctx.build.item(wren, { name: 'Reed pipe' });
      const id = await left(ctx, 'playerA', m, map.id);
      const second = await left(ctx, 'playerA', m, pipe.id);
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, collectLeftItem, { item: refTo(m, id) });
      await collect(ctx, 'gm', m, second);
      await set(ctx, m, id, 0);
      await go(ctx, 'playerA', m, [wren], INN);
      expect([(await waiting(ctx, m))![0], await refusal(collect(ctx, 'playerA', m, id))], ctx.side).toEqual([expect.objectContaining({ ready: true, here: false }), `${WREN} isn't at that place.`]);
      // Ash stays: Wren leaves with the party.
      await leaveWithout(ctx, m, ash, m.hut);
      expect([await waiting(ctx, m), await refusal(collect(ctx, 'playerA', m, id))], ctx.side).toEqual([[], `${WREN} isn't at that place.`]);
      expect((await gmWaiting(ctx, m))!.map((t) => t.item), ctx.side).toEqual(['Torn map']);
    },
  },
  {
    says: "an Update that takes the service, or the whole place, away leaves the owner a way to the item: it is read, and collected from anywhere in the town",
    mirrors: mirrors('private.at_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const pipe = await ctx.build.item(m.h.wren, { name: 'Reed pipe' });
      const [one, two] = [await left(ctx, 'playerA', m, map.id), await left(ctx, 'playerA', m, pipe.id)];
      for (const id of [one, two]) await set(ctx, m, id, 0, 'It is old.');
      await update(ctx, m, { gone: [MEND_NAME] });
      expect((await waiting(ctx, m))!.map((t) => [t.item, t.service, t.here, t.answer]), ctx.side).toEqual([['Torn map', MEND_NAME, true, 'It is old.'], ['Reed pipe', MEND_NAME, true, 'It is old.']]);
      expect((await gmWaiting(ctx, m))!.map((t) => [t.service, t.note]), ctx.side).toEqual([[MEND_NAME, ''], [MEND_NAME, '']]);
      await collect(ctx, 'playerA', m, one);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect((await waiting(ctx, m))![0]!.here, ctx.side).toBe(false);
      await update(ctx, m, { gone: [QUILL.name] });
      expect((await waiting(ctx, m))![0], ctx.side).toMatchObject({ item: 'Reed pipe', here: true, ready: true });
      await collect(ctx, 'playerA', m, two);
      expect((await now(ctx, m))[1], ctx.side).toEqual(['Reed pipe ×1', 'Torn map ×1']);
    },
  },
  {
    says: '"Not available" gives the coins and the item back in one step, in the pack and from anywhere, and a line says so',
    mirrors: mirrors('public.refuse_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const id = await left(ctx, 'playerA', m, map.id);
      await set(ctx, m, id, 2, 'Never read.');
      await time(ctx, m, NOON + 5 * DAY);
      await go(ctx, 'playerA', m, [m.h.wren], INN);
      await notAvailable(ctx, m, id);
      expect([await now(ctx, m), await waiting(ctx, m), await gmWaiting(ctx, m), await answers(ctx, m), await answers(ctx, m, 'gm')], ctx.side).toEqual([[COINS, ['Torn map ×1']], [], [], [], []]);
      expect((await sentences(ctx, 'playerA', m))[0], ctx.side).toMatch(new RegExp(` gave Torn map back to ${WREN}: ${MEND_NAME} is not available \\(1 heron\\)\\.$`));
    },
  },
  {
    says: 'an owner who is dead or out of play keeps the item at the service: their player reads nothing, and the GM gives it back into the Party stash',
    mirrors: mirrors('public.collect_left_item'),
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      const pipe = await ctx.build.item(m.h.wren, { name: 'Reed pipe' });
      const [one, two] = [await left(ctx, 'playerA', m, map.id), await left(ctx, 'playerA', m, pipe.id)];
      await status(ctx, m.h.wren, 'dead');
      expect(await waiting(ctx, m), ctx.side).toBeNull();
      expect((await gmWaiting(ctx, m))!.map((t) => t.item), ctx.side).toEqual(['Torn map', 'Reed pipe']);
      await collect(ctx, 'gm', m, one);
      await status(ctx, m.h.wren, 'archived');
      await collect(ctx, 'gm', m, two);
      const stash = await ctx.read('playerB', async (db) => (await loadInventory(db, m.h.campaign.id))!);
      expect(stash.lines.filter((l) => l.name !== 'Bent key').map((l) => l.name).sort(), ctx.side).toEqual(['Reed pipe', 'Torn map']);
    },
  },
];
