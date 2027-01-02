// A player asks for a service of a town that has no one price, or for one in their own words, and pays what the GM names
// (#2680; docs/specs/town.md, TWN9; twn-85): what may be asked, the answer, and the three ways to pay. What nobody may learn is
// in townServiceAsksHidden.scenario.ts, the Undo in townServiceAsksUndo.scenario.ts. The world: serviceAsks.ts.
import { expect } from 'vitest';
import type { Coins } from '../../modules/inventory/purse.ts';
import { answerServiceAsk } from '../../modules/requests/townServiceAsks.ts';
import { sentences } from './buying.ts';
import { go } from './inTown.ts';
import { gmWaiting, now, set, waiting } from './leftItems.ts';
import { refTo } from './orders.ts';
import type { Scenario } from './scenario.ts';
import {
  answer, askLine, askWords, asksHere, buyAsk, CLOSED, drop, GILD, GLASS, GM_NAMES, gmAsks, gmNotices, leaveFor, LETTER, MAP, notPaid, offered, payAsk, READING, sceneAsks, toAsk,
} from './serviceAsks.ts';
import { HALL, INN, NETS, QUILL, TELLER, update, VAULT } from './services.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2680 (…_town_2680_service_asks.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2680-service-asks.test.ts' });
const NOT_HERE = "That isn't here now.";
const WHOLE = 'Write the price in whole coins.';

export const scenarios: Scenario[] = [
  {
    says: 'a player asks for a line with no one price; the GM reads what the book says, names a price and names another; the player pays that one at once, nothing comes into the pack, and the ask is closed',
    mirrors: mirrors('public.ask_town_service, public.answer_service_ask, public.pay_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const id = await askLine(ctx, m, MAP);
      const asked = { id, actorId: m.h.wren.id, name: 'A map copied', words: null, state: 'waiting', price: null, thing: false, onItem: false, at: { key: QUILL.key, place: QUILL.name, ref: MAP } };
      expect([await asksHere(ctx, m), await sceneAsks(ctx, m)], ctx.side).toEqual([[{ ...asked, version: 1, here: true }], [{ ...asked, version: 1, here: true }]]);
      expect(await gmAsks(ctx, m), ctx.side).toEqual([{ ...asked, version: 1, townId: m.market.id, note: '', per: '', bookPrice: { from: { heron: 2 }, to: { heron: 9 } }, startsAt: { heron: 2 } }]);
      expect(await gmNotices(ctx, m), ctx.side).toEqual([{ id, actorId: m.h.wren.id, name: 'A map copied', words: null }]);
      expect(await notPaid(payAsk(ctx, 'playerA', m, id, { heron: 2 })), ctx.side).toBe(GM_NAMES);
      await answer(ctx, m, id, { heron: 9 });
      await answer(ctx, m, id, { heron: 4 });
      expect([(await asksHere(ctx, m))!.map((a) => [a.state, a.price]), await gmNotices(ctx, m)], ctx.side).toEqual([[['offer', { heron: 4 }]], []]);
      expect(await payAsk(ctx, 'playerA', m, id, { heron: 9 }), ctx.side).toMatchObject({ bought: false, why: 'price', price: { heron: 4 } });
      expect(await payAsk(ctx, 'playerA', m, id, { heron: 4 }), ctx.side).toEqual({ bought: true, purseId: null });
      expect([await now(ctx, m), await asksHere(ctx, m), await sceneAsks(ctx, m), await gmAsks(ctx, m)], ctx.side).toEqual([[{ crown: 2, heron: 1 }, []], [], [], []]);
      expect(await notPaid(payAsk(ctx, 'playerA', m, id, { heron: 4 })), ctx.side).toBe(CLOSED);
      expect((await sentences(ctx, 'playerA', m)).slice(0, 4).map((s) => s.replaceAll(m.h.wren.name, 'Wren').replace(/^.*?(?= (paid|offered|asked))/, '…')), ctx.side).toEqual([
        '… paid for A map copied for Wren (4 heron).', '… offered A map copied to Wren (4 heron).', '… offered A map copied to Wren (9 heron).', '… asked for A map copied for Wren.',
      ]);
    },
  },
  {
    says: 'a player asks in their own words, 1 to 500 characters, also at a place with no line that they read; the GM answers with 0, which is free, or that it is not available, and the player leaves that',
    mirrors: mirrors('public.ask_town_service, public.drop_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const long = 'é'.repeat(500);
      for (const words of ['', '   ', `${long}é`]) await expect(askWords(ctx, m, words), ctx.side).rejects.toThrow('Write what you ask for, in 1 to 500 characters.');
      const free = await askWords(ctx, m, `  ${long} `);
      expect((await gmAsks(ctx, m))!.map((a) => [a.name, a.words, a.at.ref, a.bookPrice, a.startsAt]), ctx.side).toEqual([['', long, '', '', null]]);
      await answer(ctx, m, free, { heron: 0 });
      expect((await asksHere(ctx, m))!.map((a) => [a.state, a.price]), ctx.side).toEqual([['offer', { heron: 0 }]]);
      const before = await now(ctx, m);
      expect(await payAsk(ctx, 'playerA', m, free, { heron: 0 }), ctx.side).toMatchObject({ bought: true });
      expect([await now(ctx, m), await asksHere(ctx, m)], ctx.side).toEqual([before, []]);
      await go(ctx, 'playerA', m, [m.h.wren], HALL);
      const none = await askWords(ctx, m, 'A judge for an hour', { key: HALL.key });
      await answer(ctx, m, none, null);
      expect((await asksHere(ctx, m, HALL))!.map((a) => [a.state, a.price]), ctx.side).toEqual([['notAvailable', null]]);
      expect(await notPaid(payAsk(ctx, 'playerA', m, none, { heron: 0 })), ctx.side).toBe(GM_NAMES);
      await drop(ctx, 'playerA', m, none);
      expect([await asksHere(ctx, m, HALL), await gmAsks(ctx, m)], ctx.side).toEqual([[], []]);
      await expect(answer(ctx, m, none, { heron: 1 }), ctx.side).rejects.toThrow('The player has answered already.');
    },
  },
  {
    says: 'the place is that of a service: a common one is asked from any place in the town, and another only where the character stands; what has a price, a place with no services and both ways at once are refused; what waits can be taken back',
    mirrors: mirrors('public.ask_town_service'),
    async run(ctx) {
      const m = await toAsk(ctx);
      await expect(askLine(ctx, m, LETTER), ctx.side).rejects.toThrow('This has a price. You can pay for it now.');
      const both = await ctx.read('playerA', async (db) => db.rpc('ask_town_service', { campaign: m.h.campaign.id, actor: m.h.wren.id, entry_key: QUILL.key, ref: MAP, words: 'And a song' }));
      expect(both.error?.message, ctx.side).toBe('Ask for a service of the list, or in your own words.');
      for (const at of [NETS, INN, HALL]) await expect(askWords(ctx, m, 'A net', { key: at.key }), `${at.name} (${ctx.side})`).rejects.toThrow(NOT_HERE);
      await expect(askLine(ctx, m, TELLER.key, { key: TELLER.key }), ctx.side).rejects.toThrow('This has a price. You can pay for it now.');
      const vault = await askLine(ctx, m, VAULT.key, { key: VAULT.key });
      await go(ctx, 'playerA', m, [m.h.wren], null);
      await expect(askLine(ctx, m, READING), ctx.side).rejects.toThrow(NOT_HERE);
      const teller = await askWords(ctx, m, 'Whose bones are these?', { key: TELLER.key });
      expect((await sceneAsks(ctx, m)).map((a) => [a.id, a.here]), ctx.side).toEqual([[vault, true], [teller, true]]);
      const stale = await refTo(ctx, m, teller);
      await answer(ctx, m, teller, { heron: 1 });
      await expect(drop(ctx, 'playerA', m, teller, stale), ctx.side).rejects.toThrow("That's changed since. Here's the latest.");
      await drop(ctx, 'playerA', m, vault);
      await expect(answer(ctx, m, vault, { heron: 1 }), ctx.side).rejects.toThrow('Nobody asks for that any more.');
      expect((await sentences(ctx, 'playerA', m))[0]!.replaceAll(m.h.wren.name, 'Wren'), ctx.side).toBe('You took back the ask for Reed vault for Wren.');
      expect(await payAsk(ctx, 'playerA', m, teller, { heron: 1 }), ctx.side).toMatchObject({ bought: true });
    },
  },
  {
    says: 'the price is whole coins of the setting; too little coin pays nothing and leaves the offer; the GM pays for the player too; and the offer stands when an Update takes the line away',
    mirrors: mirrors('public.answer_service_ask, public.pay_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx, { heron: 5 });
      const id = await askLine(ctx, m, READING);
      const ask = await refTo(ctx, m, id);
      for (const price of [{}, { heron: -1 }, { heron: 1.5 }, { shell: 1 }] as Coins[]) await expect(ctx.as('gm', answerServiceAsk, { ask, price }), JSON.stringify(price)).rejects.toThrow(WHOLE);
      await answer(ctx, m, id, { heron: 6 });
      expect(await payAsk(ctx, 'playerA', m, id, { heron: 6 }), ctx.side).toMatchObject({ bought: false, why: 'coins', missing: { heron: 1 } });
      expect([await now(ctx, m), (await asksHere(ctx, m))!.map((a) => a.state)], ctx.side).toEqual([[{ heron: 5 }, []], ['offer']]);
      await answer(ctx, m, id, { heron: 2, bit: 0 });
      await update(ctx, m, { gone: ['A letter read'] });
      expect((await gmAsks(ctx, m))!.map((a) => [a.name, a.bookPrice, a.startsAt]), ctx.side).toEqual([['A letter read', '', null]]);
      expect(await payAsk(ctx, 'gm', m, id, { heron: 2, bit: 0 }), ctx.side).toMatchObject({ bought: true });
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 3 }, []]);
    },
  },
  {
    says: 'a line that works on an item takes the item at the agreed price, as one with a price does, and its days come from the GM after that; a line that sells a thing puts it into the pack; none is paid in the way of another',
    mirrors: mirrors('public.leave_for_service_ask, public.buy_service_ask, private.service_ask_due'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const page = await ctx.build.item(m.h.wren, { name: 'Torn page', qty: 2, stack: 5 });
      const gild = await offered(ctx, m, GILD, { heron: 3 });
      const glass = await offered(ctx, m, GLASS, { heron: 1 });
      const map = await offered(ctx, m, MAP, { heron: 1 });
      expect((await asksHere(ctx, m))!.map((a) => [a.name, a.onItem, a.thing]), ctx.side).toEqual([['A page gilded', true, false], ['An old glass', false, true], ['A map copied', false, false]]);
      const before = await now(ctx, m);
      const [ITEM, NO_ITEM] = ['This works on an item. Pick the item to leave. You paid nothing.', 'This service takes no item. You paid nothing.'];
      expect([await notPaid(payAsk(ctx, 'playerA', m, gild, { heron: 3 })), await notPaid(buyAsk(ctx, 'playerA', m, gild, { heron: 3 }))], ctx.side).toEqual([ITEM, ITEM]);
      for (const ask of [glass, map]) expect(await notPaid(leaveFor(ctx, 'playerA', m, ask, page.id, { heron: 1 })), ctx.side).toBe(NO_ITEM);
      expect(await notPaid(buyAsk(ctx, 'playerA', m, map, { heron: 1 })), ctx.side).not.toBeNull();
      expect(await notPaid(payAsk(ctx, 'playerA', m, glass, { heron: 1 })), ctx.side).not.toBeNull();
      expect(await notPaid(leaveFor(ctx, 'playerA', m, gild, crypto.randomUUID(), { heron: 3 })), ctx.side).toBe("That item isn't there any more. You paid nothing.");
      expect(await notPaid(leaveFor(ctx, 'playerA', m, gild, page.id, { heron: 1 })), ctx.side).toBe('The price is different now. You paid nothing.');
      expect([await now(ctx, m), (await asksHere(ctx, m))!.length], ctx.side).toEqual([before, 3]);

      const left = await leaveFor(ctx, 'playerA', m, gild, page.id, { heron: 3 });
      expect(left, ctx.side).toMatchObject({ bought: true });
      expect((await gmWaiting(ctx, m))!.map((t) => [t.service, t.item, t.price, t.readyDays]), ctx.side).toEqual([['A page gilded', 'Torn page', { heron: 3 }, null]]);
      await set(ctx, m, String(left.bought && left.leftId), 0);
      expect((await waiting(ctx, m))!.map((t) => [t.service, t.ready, t.here]), ctx.side).toEqual([['A page gilded', true, true]]);
      expect(await buyAsk(ctx, 'playerA', m, glass, { heron: 1 }), ctx.side).toMatchObject({ bought: true });
      expect([await now(ctx, m), (await asksHere(ctx, m))!.map((a) => a.id)], ctx.side).toEqual([[{ crown: 2, heron: 1 }, ['Cloudy lens ×1', 'Torn page ×1']], [map]]);
    },
  },
];
