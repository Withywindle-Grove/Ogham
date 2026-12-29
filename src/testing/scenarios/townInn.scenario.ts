// A character takes a room, eats and has a bath at an inn of a town (#2269; docs/specs/town.md, TWN11; L15; twn-46, twn-47):
// what the inn's pop-up reads, the three ways to pay, and each answer when nothing is taken. What nobody else learns is in
// townInnHidden.scenario.ts, the Undo in townInnUndo.scenario.ts. The world: inns.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import { buyAtInn, takeRoom } from '../../modules/requests/townInn.ts';
import { buyerOf, carrierOf, coinsOf, packOf } from './buying.ts';
import { ask, ALL_WAYS, atTheInn, CELLAR_ROOM, eat, gmInn, innFor, innLines, NO_ITEM_DISH, NO_ITEM_ROOM, refused, REST, roomsOf, take, taken, TAVERN, TOAD } from './inns.ts';
import { go, leaveWithout } from './inTown.ts';
import type { Scenario } from './scenario.ts';
import { eye } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2269 (…_town_2269_rooms.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2269-rooms.test.ts' });
const GONE = { bought: false, why: 'stock', message: "That isn't here now. You paid nothing." };
const WREN = 'Wren of the Lantern Wardens';

export const scenarios: Scenario[] = [
  {
    says: "the pop-up reads the inn's own rooms and food first, then the setting's of its quality, at the book's price and never the town's; a tavern has no rooms; a room that the rules set gives an inn is not there",
    mirrors: mirrors('private.town_inn, public.town_inn_for_players'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      const inn = (await innFor(ctx, m))!;
      const plain = { note: '', per: '', item: null, sleeps: null };
      expect(inn, ctx.side).toEqual({
        name: REST.name,
        // No way of living here, so no room is free (#2275; townLifestyle.scenario.ts).
        rooms: [
          { ref: 'service:rest-host:attic', ...plain, name: 'The attic', note: 'Under the thatch.', per: 'night', price: { heron: 3 }, sleeps: 2, free: false },
          { ref: 'service:rest-host:loft', ...plain, name: 'The loft', price: null, free: false },
          { ref: 'item:reed-bed', ...plain, item: 'reed-bed', name: 'Reed bed', per: 'night', price: { heron: 1 }, sleeps: 1, free: false },
        ],
        food: [
          { ref: 'service:rest-host:stew', ...plain, name: 'Eel stew', price: { heron: 2 } },
          { ref: 'service:rest-host:bath', ...plain, name: 'A hot bath', price: { bit: 5 } },
          { ref: 'service:rest-host:water', ...plain, name: 'Well water', price: { heron: 0 } },
          { ref: 'item:soup', ...plain, item: 'soup', name: 'Barley soup', price: { bit: 4 } },
        ],
        pay: ALL_WAYS,
        mine: null,
        shared: null,
      });
      // The GM reads as that player, and the whole.
      expect(await innFor(ctx, m, { who: 'gm', asPlayer: 'playerA' }), ctx.side).toEqual(inn);
      const whole = (await gmInn(ctx, m))!;
      expect(whole.rooms.map((r) => [r.name, r.special, r.shown]), ctx.side).toEqual([['The attic', false, true], ['The loft', false, true], ['Eel cellar', true, false], ['Bat loft', true, false], ['Reed bed', false, true]]);
      expect(whole.food.map((r) => [r.name, r.face, r.thing, r.shown]), ctx.side).toEqual([
        ['Eel stew', null, false, true], ['A hot bath', null, false, true], ['Well water', null, false, true], ['Black pie', null, false, false], ['Grave ale', null, false, false], ['A rope', null, true, true],
        ['Barley soup', null, false, true], ['Broth of far fens', 'Grey broth', false, true],
      ]);
      expect(await gmInn(ctx, m, REST, 'playerA'), ctx.side).toBeNull();
      await go(ctx, 'playerA', m, [m.h.wren], TAVERN);
      const tavern = (await innFor(ctx, m, { at: TAVERN }))!;
      expect([tavern.rooms, tavern.food.map((r) => r.name)], ctx.side).toEqual([[], ['Barley soup']]);
    },
  },
  {
    says: 'by the day and afterwards take no coin at the tap, in advance takes the price of every night at once with change; another room replaces the one before and gives no coin back; every room stays on record',
    mirrors: mirrors('public.take_town_room, private.pay_service'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      expect([await coinsOf(ctx, m.h.wren), await roomsOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 2, heron: 5 }, [['The attic', 'byDay', 0, null]]]);
      const second = await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'inAdvance', nights: 7 });
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 1, heron: 8 });
      expect((await innFor(ctx, m))!.mine, ctx.side).toEqual({ id: second, here: true, free: false, ref: 'item:reed-bed', name: 'Reed bed', pay: 'inAdvance', price: { heron: 1 }, nightsAhead: 7, nightsSlept: 0, sharerIds: [] });
      await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'), { pay: 'afterwards' });
      expect(await coinsOf(ctx, m.h.wren), `nothing back (${ctx.side})`).toEqual({ crown: 1, heron: 8 });
      expect(await roomsOf(ctx, m.h.wren), ctx.side).toEqual([['Reed bed', 'inAdvance', 7, 'another'], ['The attic', 'afterwards', 0, null], ['The attic', 'byDay', 0, 'another']]);
      expect((await gmInn(ctx, m))!.sleepers.map((s) => [s.actorId, s.name, s.pay]), ctx.side).toEqual([[m.h.wren.id, 'The attic', 'afterwards']]);
      expect(await innLines(ctx, 'playerA', m), ctx.side).toEqual([
        `You took a room for ${WREN}: The attic, to pay afterwards.`,
        `You took a room for ${WREN}: Reed bed, 7 nights in advance (7 heron).`,
        `You took a room for ${WREN}: The attic, to pay by the day.`,
      ]);
      // The same room again: the same way, or once it is paid in advance.
      const attic = await ask(ctx, m, 'The attic');
      expect(await refused(take(ctx, 'playerA', attic, { pay: 'afterwards' })), ctx.side).toBe(`${WREN} has that room already. You paid nothing.`);
      await taken(ctx, 'playerA', attic, { pay: 'inAdvance', nights: 1 });
      for (const way of [{ pay: 'byDay' }, { pay: 'inAdvance', nights: 2 }] as const) expect(await refused(take(ctx, 'playerA', attic, way)), ctx.side).toBe(`${WREN} has that room already. You paid nothing.`);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 1, heron: 5 });
      for (const nights of [0, 100, 1.5]) expect(await refused(take(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'inAdvance', nights })), `${nights} (${ctx.side})`).not.toBeNull();
    },
  },
  {
    says: 'a setting with no ways to pay, or none the app knows, has by the day alone; a way that it does not give is refused',
    mirrors: mirrors('private.lodging_pay'),
    async run(ctx) {
      for (const pay of [null, ['on credit']]) {
        const m = await atTheInn(ctx, { pay });
        expect((await innFor(ctx, m))!.pay, ctx.side).toEqual(['byDay']);
        const attic = await ask(ctx, m, 'The attic');
        for (const way of [{ pay: 'afterwards' }, { pay: 'inAdvance', nights: 2 }] as const) expect(await refused(take(ctx, 'playerA', attic, way)), ctx.side).toBe("A room isn't paid that way here.");
        await taken(ctx, 'playerA', attic);
        expect([await coinsOf(ctx, m.h.wren), await roomsOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 2, heron: 5 }, [['The attic', 'byDay', 0, null]]]);
      }
    },
  },
  {
    says: 'a meal or a bath, 1 to 99 at once: the coins go, a line says so, and nothing comes into the pack; a price of 0 takes nothing and writes no line',
    mirrors: mirrors('public.buy_at_town_inn'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      expect((await eat(ctx, 'playerA', await ask(ctx, m, 'Eel stew'), 3)).bought, ctx.side).toBe(true);
      await eat(ctx, 'playerA', await ask(ctx, m, 'A hot bath'));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 1, heron: 8, bit: 5 }, []]);
      expect(await eat(ctx, 'playerA', await ask(ctx, m, 'Well water'), 99), ctx.side).toEqual({ bought: true, purseId: null });
      expect(await innLines(ctx, 'playerA', m), ctx.side).toEqual([`You bought A hot bath for ${WREN} (5 bit).`, `You bought Eel stew ×3 for ${WREN} (6 heron).`]);
      for (const count of [0, 100, 1.5]) expect(await refused(eat(ctx, 'playerA', await ask(ctx, m, 'Eel stew'), count)), `${count} (${ctx.side})`).not.toBeNull();
      // A room is not on the list of food, nor food on the list of rooms.
      expect(await eat(ctx, 'playerA', await ask(ctx, m, 'The attic')), ctx.side).toEqual(GONE);
      expect(await take(ctx, 'playerA', await ask(ctx, m, 'Eel stew')), ctx.side).toEqual(GONE);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 1, heron: 8, bit: 5 });
    },
  },
  {
    says: 'another price than the player read, a price in words and too little coin are each an answer of their own; no room is taken and no coin goes',
    mirrors: mirrors('private.pay_service'),
    async run(ctx) {
      const m = await atTheInn(ctx, { coins: { heron: 5 } });
      const attic = await ask(ctx, m, 'The attic');
      const other = { bought: false, why: 'price', price: { heron: 3 }, message: 'The price is different now. You paid nothing.' };
      expect(await take(ctx, 'playerA', { ...attic, price: { heron: 2 } }), ctx.side).toEqual(other);
      expect(await take(ctx, 'gm', { ...attic, price: { heron: 2 } }, { pay: 'inAdvance', nights: 1 }), ctx.side).toEqual(other);
      expect(await eat(ctx, 'playerA', { ...(await ask(ctx, m, 'Eel stew')), price: { heron: 1 } }), ctx.side).toMatchObject({ why: 'price', price: { heron: 2 } });
      const loft = await ask(ctx, m, 'The loft');
      for (const price of [{}, { heron: 1 }] as Coins[]) expect(await take(ctx, 'playerA', { ...loft, price }), ctx.side).toEqual({ bought: false, why: 'price', price: null, message: 'Your GM names the price of this. You paid nothing.' });
      expect(await take(ctx, 'playerA', attic, { pay: 'inAdvance', nights: 2 }), ctx.side).toEqual({ bought: false, why: 'coins', missing: { heron: 1 }, message: `${WREN} needs 1 heron more.` });
      expect((await eat(ctx, 'playerA', await ask(ctx, m, 'Eel stew'), 3)).bought, ctx.side).toBe(false);
      expect([await coinsOf(ctx, m.h.wren), await roomsOf(ctx, m.h.wren)], ctx.side).toEqual([{ heron: 5 }, []]);
      expect(await innLines(ctx, 'playerA', m), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a player pays for their own character alone and the GM for anyone, only where the character stands; an inn that is not named, a shut special line and a row that does not exist get one answer (L15)',
    mirrors: mirrors('private.inn_guest, private.inn_row_for'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      const { wren, ash } = m.h;
      const attic = await ask(ctx, m, 'The attic');
      const stew = await ask(ctx, m, 'Eel stew');
      for (const who of ['playerB', 'outsider'] as const) {
        await ctx.refused(who, takeRoom, { ...attic, pay: 'byDay' });
        await ctx.refused(who, buyAtInn, { ...stew, count: 1 });
      }
      // Ash is in the town, and not in the inn: nothing to read there, and nothing to take.
      expect(await innFor(ctx, m, { who: 'playerB', character: ash }), ctx.side).toBeNull();
      expect(await innFor(ctx, m, { who: 'playerB', character: wren }), ctx.side).toBeNull();
      for (const who of ['playerB', 'gm'] as const) expect(await refused(take(ctx, who, { ...attic, buyer: buyerOf(ash) })), ctx.side).toBe("Ash of the Reedmouth isn't at that inn.");
      for (const change of [{ ref: CELLAR_ROOM }, { ref: 'service:rest-host:nothing' }, { ref: 'item:silk-bed' }, { ref: 'service:rest-host:rope' }, { ref: 'service:rest-host:mend' }, { key: TOAD.key, ref: 'service:toad-host:toad-room' }, { key: 'place:nowhere' }, { key: 'service:general' }]) {
        expect(await take(ctx, 'playerA', { ...attic, ...change }), `${JSON.stringify(change)} (${ctx.side})`).toEqual(GONE);
        expect(await eat(ctx, 'playerA', { ...stew, ...change }), `${JSON.stringify(change)} (${ctx.side})`).toEqual(GONE);
      }
      // The GM takes a room for Ash once Ash is there, and may take the shut one.
      await go(ctx, 'playerB', m, [ash], REST);
      await ctx.as('gm', addCoin, { to: carrierOf(ash), coins: { crown: 1 } });
      await taken(ctx, 'gm', { ...attic, buyer: buyerOf(ash), ref: CELLAR_ROOM, price: { heron: 1 } }, { pay: 'inAdvance', nights: 2 });
      expect([await coinsOf(ctx, ash), await roomsOf(ctx, ash)], ctx.side).toEqual([{ heron: 8 }, [['Eel cellar', 'inAdvance', 2, null]]]);
      // Never one that names no item, the GM neither (#2264).
      const asGm = { buyer: buyerOf(ash), price: { heron: 1 } };
      expect(await take(ctx, 'gm', { ...attic, ...asGm, ref: NO_ITEM_ROOM }), ctx.side).toEqual(GONE);
      expect(await eat(ctx, 'gm', { ...stew, ...asGm, ref: NO_ITEM_DISH }), ctx.side).toEqual(GONE);
      // The GM shuts the inn's eye: Wren's player still has its name from their own move, and pays on.
      await eye(ctx, m, REST, false);
      expect((await eat(ctx, 'playerA', stew)).bought, ctx.side).toBe(true);
    },
  },
  {
    says: 'one who stays in the town while the party is away takes a room there; the one who left reads no inn',
    mirrors: mirrors('public.town_inn_for_players'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], REST);
      const attic = await ask(ctx, m, 'The attic');
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      await taken(ctx, 'playerA', attic);
      expect(await innFor(ctx, m, { who: 'playerB', character: m.h.ash }), ctx.side).toBeNull();
      expect(await take(ctx, 'playerB', { ...attic, buyer: buyerOf(m.h.ash) }), ctx.side).toEqual(GONE);
      await go(ctx, 'playerA', m, [m.h.wren], TAVERN);
      expect((await innFor(ctx, m, { at: TAVERN }))!.mine, ctx.side).toMatchObject({ here: false, name: 'The attic' });
      expect(await refused(take(ctx, 'playerA', attic)), ctx.side).toBe(`${WREN} isn't at that inn.`);
    },
  },
];
