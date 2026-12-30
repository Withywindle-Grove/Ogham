// A thing asked for in a player's own words at a shop of a town, which the GM makes (#2262; docs/specs/town.md, TWN8; L7,
// L8), and what a thing that the GM wrote tells once it is bought. The world: orders.ts. Every name is invented.
import { expect } from 'vitest';
import type { ItemCopy } from '../../modules/inventory/inventory.ts';
import { addShopItem } from '../../modules/requests/townShops.ts';
import { answerShopAsk } from '../../modules/requests/townOrders.ts';
import { bought, buy, packOf, purchase, refusal, sentences, STALL, undoBuy } from './buying.ts';
import { go } from './inTown.ts';
import { allOf, answer, ask, asksAt, asksOf, askWords, atTheForge, boughtAsk, buyRefused, drop, FORGE, gmAsks, gmNotices, morning, now, order, packsRead, refTo, time, undo } from './orders.ts';
import { leaksIn, partsOf, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { eye, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2262 (…_town_2262_made.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2262-made.test.ts' });
const NOTHING = [{ crown: 2, heron: 5 }, []];
const WORDS = 'A key for an old lock, small enough to hide';

const thing = (name: string, details: Record<string, unknown> = {}, over: Partial<ItemCopy> = {}): ItemCopy => ({ libraryEntryId: null, name, category: 'gear', weightCoin: 10, slots: 1, stack: 1, details, ...over });
/** One that players know as "Green key", with a bonus, a note and a field that the GM keeps. */
const KEY = thing('Key of the drowned vault', {
  startsUnidentified: true, appearsAs: 'Green key', noticed: 'It is always cold.', description: 'It opens the drowned vault.', bonus: '+2 against heron folk', looks: 'Green with age',
  fields: { Maker: 'Old Sedge', Age: 'Very old' }, gmOnly: ['fields.Maker', 'notes'], notes: 'The eel king wants it back',
});
const KEY_SECRETS = ['drowned vault', 'heron folk', 'Old Sedge', 'eel king', 'startsUnidentified', 'gmOnly'];
/** One that players know by its name, with a modifier, a field that they read and one that the GM keeps. */
const LAMP = thing('Eel-oil lamp', {
  description: 'It smells of eel.', madeValue: { heron: 1 }, modifiers: [{ custom: true, name: 'Dented', words: 'One side is flat.', effects: {} }], fields: { Burns: 'Six hours' }, gmOnly: ['notes'], notes: 'Stolen from the abbey',
}, { weightCoin: 30, slots: 2 });
const LAMP_SECRETS = ['abbey', 'gmOnly'];
/** Nothing that a player reads now, the log and the packs too, holds one of these words. */
const noneRead = async (ctx: ScenarioContext, m: Awaited<ReturnType<typeof atTheForge>>, secrets: string[], when: string) => {
  for (const who of ['playerA', 'playerB'] as Who[]) {
    const read = (await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(' ') + (await packsRead(ctx, who, m)) + JSON.stringify(await asksOf(ctx, m, who));
    expect(leaksIn(read, secrets), `${when}, ${who} (${ctx.side})`).toEqual([]);
  }
};

export const scenarios: Scenario[] = [
  {
    says: 'a player asks in their own words, the GM makes the thing with a price and days, and it is ordered and bought as any order; it lands as the GM made it, and no less',
    mirrors: mirrors('public.ask_town_shop_in_words, public.answer_shop_ask, public.buy_shop_ask, private.made_line'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await askWords(ctx, m, `  ${WORDS}  `);
      const [read] = await asksOf(ctx, m);
      expect(read, ctx.side).toMatchObject({ id, actorId: m.h.wren.id, name: '', words: WORDS, thing: null, count: 1, state: 'waiting', price: null, make: null, at: { key: FORGE, shop: SMITHY.name }, here: true });
      expect([await asksAt(ctx, m), await asksAt(ctx, m, STALL.key)], ctx.side).toEqual([[read], []]);
      expect(await gmNotices(ctx, m), ctx.side).toEqual([{ id, actorId: m.h.wren.id, name: '', words: WORDS, count: 1, shop: SMITHY.name, make: '' }]);
      expect((await gmAsks(ctx, m))![0], ctx.side).toMatchObject({ id, townId: m.market.id, words: WORDS, itemId: '', trueName: null, usualPrice: null, made: null, state: 'waiting' });

      await answer(ctx, m, id, { price: { heron: 4 }, days: 2, made: LAMP });
      const seen = { name: LAMP.name, identified: true, category: 'gear', weightCoin: 30, slots: 2, stack: 1, noticed: '', details: { description: 'It smells of eel.', madeValue: { heron: 1 }, fields: { Burns: 'Six hours' } } };
      expect((await asksOf(ctx, m))[0], ctx.side).toMatchObject({ name: LAMP.name, words: WORDS, thing: seen, state: 'offer', price: { heron: 4 }, days: 2, readyAt: morning(2), ready: false });
      expect((await asksOf(ctx, m))[0]!.thing!.conditions.map((c) => c.name), ctx.side).toEqual(['Dented']);
      expect((await gmAsks(ctx, m))![0], ctx.side).toMatchObject({ name: LAMP.name, trueName: null, made: LAMP });
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 4 }), ctx.side).toBe('Order this first. You paid nothing.');
      await order(ctx, 'playerA', m, id);
      expect(await now(ctx, m), ctx.side).toEqual(NOTHING);
      await time(ctx, m, morning(2));
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 4 });
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 1 }, [`${LAMP.name} ×1`]]);
      const [landed] = await ctx.stored('inventory_lines', { id: line });
      expect(landed, ctx.side).toMatchObject({ name: LAMP.name, category: 'gear', weight_coin: 30, slots: 2, stack: 1, identified: true, item_data: seen.details, conditions: [{ name: 'Dented', words: 'One side is flat.' }] });
      expect([await asksOf(ctx, m), await gmAsks(ctx, m)], ctx.side).toEqual([[], []]);
      const said = (await sentences(ctx, 'playerA', m)).filter((s) => /lamp|an item/.test(s)).map((s) => s.replace(m.h.wren.name, 'Wren').replace(/^.*(?=offered)/, ''));
      expect(said, ctx.side).toEqual(['You bought Eel-oil lamp for Wren (4 heron).', 'You ordered Eel-oil lamp for Wren, ready in 2 days (4 heron).', 'offered Eel-oil lamp to Wren, ready in 2 days (4 heron).', 'You asked a shop for an item for Wren.']);
    },
  },
  {
    says: "what the GM keeps of a made thing reaches no player: its true name, its bonus and the GM's fields are in no read, line, live answer or refusal, from the ask to the purchase and its Undo; the GM alone reads them (L7)",
    mirrors: mirrors('private.made_line, private.made_line_shown, private.land_bought, private.check_face'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const quiet = (when: string) => noneRead(ctx, m, KEY_SECRETS, when);
      const id = await askWords(ctx, m, WORDS);
      await answer(ctx, m, id, { price: { heron: 1 }, days: 1, made: KEY });
      expect((await asksOf(ctx, m))[0], ctx.side).toMatchObject({ name: 'Green key', thing: { name: 'Green key', identified: false, noticed: 'It is always cold.', weightCoin: 10, details: { looks: 'Green with age', fields: { Age: 'Very old' } }, conditions: [] } });
      expect((await gmAsks(ctx, m))![0], ctx.side).toMatchObject({ name: 'Green key', trueName: KEY.name, made: KEY });
      await quiet('offered');
      const refusals = [await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), await refusal(answer(ctx, m, id, { price: { heron: 1 }, days: 0 })), await refusal(drop(ctx, 'playerB', m, id))];
      await order(ctx, 'playerA', m, id);
      await quiet('ordered');
      refusals.push(await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), await undo(ctx, 'playerA', m, id, 'shop.answer'));
      await time(ctx, m, morning(1));
      refusals.push(await buyRefused(ctx, 'playerA', m, id, { heron: 2 }), await buyRefused(ctx, 'playerB', m, id, { heron: 1 }));
      expect(refusals.map((said) => said !== null && leaksIn(said, KEY_SECRETS).length === 0), `${JSON.stringify(refusals)} (${ctx.side})`).toEqual(refusals.map(() => true));
      for (const who of ['playerA', 'gm'] as const) {
        const line = await boughtAsk(ctx, who, m, id, { heron: 1 });
        expect((await ctx.stored('inventory_lines', { id: line }))[0], ctx.side).toMatchObject({ name: 'Green key', identified: false, appears_as: 'Green key', noticed: 'It is always cold.', category: 'gear', weight_coin: 10, item_data: { looks: 'Green with age', fields: { Age: 'Very old' } } });
        await quiet(`bought by ${who}`);
        expect(await undoBuy(ctx, who, m, line), ctx.side).toBeNull();
        expect(await now(ctx, m), ctx.side).toEqual(NOTHING);
        await quiet(`undone by ${who}`);
      }
      await drop(ctx, 'playerA', m, id);
      for (const [who, type] of [['playerA', 'shop.drop'], ['playerA', 'shop.order'], ['gm', 'shop.answer'], ['playerA', 'shop.ask']] as const) {
        expect(await undo(ctx, who, m, id, type), `${type} (${ctx.side})`).toBeNull();
        await quiet(`${type} undone`);
      }
    },
  },
  {
    says: "the GM's notes and hidden fields of a made thing that players know by its name are in no player's read or line either, offered or bought (L7)",
    mirrors: mirrors('private.made_line, private.made_line_shown, private.land_bought'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await askWords(ctx, m, WORDS);
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0, made: LAMP });
      await noneRead(ctx, m, LAMP_SECRETS, 'the lamp offered');
      await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      await noneRead(ctx, m, LAMP_SECRETS, 'the lamp bought');
    },
  },
  {
    says: 'a thing that the GM wrote into a shop: what the GM keeps of it does not come with it when it is bought plainly, and one that players know by its look alone has no price to buy it at, for the GM too (L7)',
    mirrors: mirrors('private.land_bought'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const price = { madeValue: { heron: 1 } };
      for (const made of [LAMP, { ...KEY, details: { ...KEY.details, ...price } }]) {
        const { name, category, weightCoin, slots, stack, details } = made;
        await ctx.as('gm', addShopItem, { ...m.stall, trade: 'goods', make: '', add: { made: { name, category, weightCoin, slots, stack, details } } });
      }
      const line = await bought(ctx, 'playerA', await purchase(ctx, m, LAMP.name));
      expect((await ctx.stored('inventory_lines', { id: line }))[0], ctx.side).toMatchObject({ name: LAMP.name, identified: true, weight_coin: 30, conditions: [{ name: 'Dented' }] });
      for (const who of ['playerA', 'playerB'] as Who[]) {
        const read = (await allOf(ctx, who, m)).join('') + (await packsRead(ctx, who, m)) + (await sentences(ctx, who, m)).join(' ');
        expect(leaksIn(read, [...LAMP_SECRETS, ...KEY_SECRETS]), `${who} (${ctx.side})`).toEqual([]);
      }
      const key = await purchase(ctx, m, 'Green key');
      for (const who of ['playerA', 'gm'] as const) expect(await buy(ctx, who, { ...key, price: { heron: 1 } }), ctx.side).toMatchObject({ bought: false, why: 'price', price: null });
      expect(await packOf(ctx, m.h.wren), ctx.side).toEqual([`${LAMP.name} ×1`]);
    },
  },
  {
    says: 'nothing another player reads changes when a player asks in words, is answered with a made thing, orders, buys or cancels, or by an Undo of it, in the same shop too (L8)',
    mirrors: mirrors('private.is_town_request, private.shop_asks_read'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      const before = new Set((await allOf(ctx, 'playerB', m)).flatMap(partsOf));
      const same = async (when: string) => {
        expect((await allOf(ctx, 'playerB', m)).flatMap(partsOf).filter((part) => !before.has(part)), `${when} (${ctx.side})`).toEqual([]);
        expect([await asksOf(ctx, m, 'playerB'), await asksAt(ctx, m, FORGE, 'playerB'), await gmAsks(ctx, m, 'playerB')], `${when} (${ctx.side})`).toEqual([[], null, null]);
      };
      const id = await askWords(ctx, m, WORDS);
      await same('asked');
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0, made: LAMP });
      await same('answered');
      await order(ctx, 'playerA', m, id);
      await same('ordered');
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      await same('bought');
      expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).toBeNull();
      await drop(ctx, 'playerA', m, id);
      await same('cancelled');
      expect(await undo(ctx, 'gm', m, id, 'shop.drop'), ctx.side).toBeNull();
      await same('cancelling undone');
      expect((await sentences(ctx, 'playerB', m)).filter((s) => /shop|order|lamp/i.test(s)), ctx.side).toEqual([]);
    },
  },
  {
    says: 'an ask in words is 1 to 500 characters that are not all blanks, by the character’s own player, at an open shop where the character stands; any other shop has the answer of one that does not exist (L15)',
    mirrors: mirrors('public.ask_town_shop_in_words'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const LENGTH = 'Write what you ask for, in 1 to 500 characters.';
      for (const words of ['', '   ', ' \n\t ', 'é'.repeat(501)]) expect(await refusal(askWords(ctx, m, words)), `${words.length} (${ctx.side})`).toBe(LENGTH);
      for (const words of ['é', 'é'.repeat(500), ` ${'🔑'.repeat(500)} `]) {
        const id = await askWords(ctx, m, words);
        expect((await asksOf(ctx, m)).map((a) => a.words), ctx.side).toEqual([words.trim()]);
        await drop(ctx, 'playerA', m, id);
      }
      const NONE = "That shop isn't open here.";
      for (const key of ['place:none', 'service:none', '', 'place:hut']) expect(await refusal(askWords(ctx, m, WORDS, { key })), `${key} (${ctx.side})`).toBe(NONE);
      for (const who of ['gm', 'playerB'] as const) await expect(askWords(ctx, m, WORDS, { who }), `${who} (${ctx.side})`).rejects.toThrow();
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect(await refusal(askWords(ctx, m, WORDS)), ctx.side).toBe(`${m.h.wren.name} isn't at that shop.`);
      await eye(ctx, m, SMITHY, false);
      expect(await refusal(askWords(ctx, m, WORDS)), ctx.side).toBe(NONE);
      expect(await gmAsks(ctx, m), ctx.side).toEqual([]);
      // The common shop is open from any place in the town.
      await askWords(ctx, m, WORDS, { key: STALL.key });
      expect((await asksOf(ctx, m)).map((a) => [a.words, a.at?.shop, a.here]), ctx.side).toEqual([[WORDS, STALL.name, true]]);
    },
  },
  {
    says: 'the GM can make another thing until the player answers, and no more after; an Undo of an answer brings back the thing and the name of the one before; Not available needs no thing',
    mirrors: mirrors('public.answer_shop_ask, public.buy_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await askWords(ctx, m, WORDS);
      await answer(ctx, m, id, null);
      expect((await asksOf(ctx, m)).map((a) => [a.state, a.name, a.thing]), ctx.side).toEqual([['notAvailable', '', null]]);
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0, made: LAMP });
      await answer(ctx, m, id, { price: { heron: 2 }, days: 0, made: KEY });
      expect((await asksOf(ctx, m)).map((a) => [a.name, a.price]), ctx.side).toEqual([['Green key', { heron: 2 }]]);
      expect(await undo(ctx, 'gm', m, id, 'shop.answer'), ctx.side).toBeNull();
      expect((await asksOf(ctx, m)).map((a) => [a.name, a.thing?.name, a.price]), ctx.side).toEqual([[LAMP.name, LAMP.name, { heron: 1 }]]);
      await order(ctx, 'playerA', m, id);
      expect(await refusal(answer(ctx, m, id, { price: { heron: 1 }, days: 0, made: KEY })), ctx.side).toBe('The player has answered already.');
      await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      expect((await now(ctx, m))[1], ctx.side).toEqual([`${LAMP.name} ×1`]);
    },
  },
  {
    says: 'an offer for an ask in words needs a thing with a name that a pack can take, and an ask for a thing of the shop takes none; what is refused changes nothing',
    mirrors: mirrors('public.answer_shop_ask, private.made_line_shown'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await askWords(ctx, m, WORDS);
      const tried = async (made?: ItemCopy, ask_ = id) => refusal(ctx.as('gm', answerShopAsk, { ask: await refTo(ctx, m, ask_), answer: { price: { heron: 1 }, days: 0, ...(made ? { made } : {}) } }));
      for (const made of [undefined, thing(''), thing('   '), thing('x'.repeat(201))]) expect(await tried(made), `${made?.name.length} (${ctx.side})`).toBe('The item needs a name.');
      expect(await tried(thing('Long tale', { description: 'x'.repeat(20_001) })), ctx.side).toBe('That item is too long.');
      expect(await tried(thing('Odd lamp', { modifiers: [{ id: 'no-such-condition' }] })), ctx.side).toBe("That condition isn't one for things here.");
      expect((await asksOf(ctx, m)).map((a) => [a.state, a.name]), ctx.side).toEqual([['waiting', '']]);
      const listed = await ask(ctx, m);
      expect(await tried(LAMP, listed), ctx.side).toBe('That needs no item of your own.');
      // A name that is a link mark, and words with one that players may not open, are read as words.
      expect(await tried(thing('[[item:far-lens|Fen glass]]', { description: 'As [[item:far-lens|the old one]].' })), ctx.side).toBeNull();
      expect((await asksOf(ctx, m))[0], ctx.side).toMatchObject({ name: 'Fen glass', thing: { name: 'Fen glass', details: { description: 'As the old one.' } } });
      await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      expect(await packOf(ctx, m.h.wren), ctx.side).toEqual(['Fen glass ×1']);
    },
  },
];
