// A character pays for a service in a town, or buys a thing that a merchant's line sells (#2264; docs/specs/town.md, TWN9;
// L15; twn-44, twn-46, twn-60): what the pop-up reads, what each tap does, and each answer when nothing is paid. What nobody
// else learns, and the hidden lines, are in townServicesHidden.scenario.ts, the Undo in townServicesUndo.scenario.ts. The
// world: services.ts. Every name is invented.
import { expect } from 'vitest';
import { loadInventory } from '../../modules/inventory/inventory.ts';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import { buyInShop } from '../../modules/requests/townShopBuy.ts';
import { payForService } from '../../modules/requests/townServices.ts';
import { buyerOf, carrierOf, coinsOf, packOf, refusal, sentences } from './buying.ts';
import { go, leaveWithout } from './inTown.ts';
import { leaksIn, readText, type Scenario } from './scenario.ts';
import { askFor, atTheScribe, boughtThing, buyThing, DEN, FORGED, gmServices, HALL, INN, LENDER, NETS, pay, QUILL, servicesFor, TELLER, TRUE_NAME, VAULT, WHISPER } from './services.ts';
import { eye } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2264 (…_town_2264_services.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2264-services.test.ts' });
const GONE = { bought: false, why: 'stock', message: "That isn't here now. You paid nothing." };
const WREN = 'Wren of the Lantern Wardens';
const COINS = { crown: 2, heron: 5 };

export const scenarios: Scenario[] = [
  {
    says: "the pop-up reads the lines of the place where the character stands, at the book's price and never the town's: no price, two ends and words are an Ask with the price as the book has it; a thing whose name is kept is told by the line's own name, and which lines sell a thing or work on one is said",
    mirrors: mirrors('private.town_service_rows, public.town_services_for_players'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      const read = (await servicesFor(ctx, m))!;
      const plain = { item: null, note: '', per: '', ask: '', onItem: false, thing: false };
      const line = (id: string) => `service:scribe:${id}`;
      expect(read, ctx.side).toEqual({
        name: QUILL.name,
        asks: [],
        rows: [
          { ...plain, ref: line('letter'), name: 'A letter written', note: 'In a fair hand.', per: 'page', price: { heron: 2 } },
          { ...plain, ref: line('reading'), name: 'A letter read', price: null, ask: 'Ask the scribe' },
          { ...plain, ref: line('map-copy'), name: 'A map copied', price: null, ask: { from: { heron: 2 }, to: { heron: 9 } } },
          { ...plain, ref: line('advice'), name: 'Blotted advice', price: { heron: 0 } },
          { ...plain, ref: line('gossip'), name: 'Gossip', price: null },
          { ...plain, ref: line('ink'), item: 'ink', name: 'A pot of ink', per: 'pot', price: { heron: 1 }, thing: true },
          { ...plain, ref: line('quills'), item: 'quill', name: 'Cut quills', price: { heron: 3 }, thing: true },
          { ...plain, ref: line('lens'), name: 'An odd glass', price: { heron: 4 }, thing: true },
          { ...plain, ref: line('linen'), item: 'linen', name: 'Linen pressed', price: { heron: 1 } },
          { ...plain, ref: line('supper'), item: 'seal', name: 'Supper at the desk', price: { heron: 1 } },
          { ...plain, ref: line('mend'), item: 'ink', name: 'A page mended', per: 'pot', price: { heron: 1 }, onItem: true },
        ],
      });
      // The GM reads as that player, and the whole: which lines are hidden, and which of those have an eye.
      expect(await servicesFor(ctx, m, { who: 'gm', asPlayer: 'playerA' }), ctx.side).toEqual(read);
      const whole = (await gmServices(ctx, m))!;
      expect([whole.own, whole.rows.length], ctx.side).toEqual([true, 13]);
      expect(whole.rows.filter((r) => r.special || r.face).map((r) => [r.name, r.special, r.shown, r.eye, r.face, r.item]), ctx.side).toEqual([
        ['An odd glass', false, true, false, 'Cloudy lens', 'far-lens'], ['Forged seal', true, false, true, null, 'seal'], ['Whispered name', true, false, false, null, null],
      ]);
      for (const who of ['playerA', 'outsider'] as const) expect(await gmServices(ctx, m, QUILL, who), `${who} (${ctx.side})`).toBeNull();
    },
  },
  {
    says: "at an inn the read holds what is no room and no food; a shop's lines and an inn's say that the place has no services of its own",
    mirrors: mirrors('private.town_service_rows'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      await go(ctx, 'playerA', m, [m.h.wren], INN);
      expect((await servicesFor(ctx, m, { at: INN }))!.rows.map((r) => [r.name, r.thing, r.onItem]), ctx.side).toEqual([['A rope', true, false], ['A net mended', false, true]]);
      const own = await Promise.all([QUILL, NETS, INN, HALL].map(async (at) => (await gmServices(ctx, m, at))!.own));
      expect(own, ctx.side).toEqual([true, false, false, true]);
      await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'A rope', { at: INN }));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 2, heron: 3 }, ['Tarred rope ×1']]);
    },
  },
  {
    says: 'a common service of the setting is read, and paid, from any place in the town: one line with its price or its item\'s, which never sells a thing; the money changer and a common shop are none',
    mirrors: mirrors('private.town_service_rows, private.service_row_for'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      const { ash } = m.h;
      const plain = { item: null, note: '', per: '', ask: '', onItem: false, thing: false };
      const teller = { name: TELLER.name, rows: [{ ...plain, ref: TELLER.key, name: TELLER.name, note: 'She throws the bones.', per: 'item', price: { heron: 3 } }], asks: [] };
      // Ash stands on the town's own page, Wren in a house.
      expect(await servicesFor(ctx, m, { at: TELLER }), ctx.side).toEqual(teller);
      expect(await servicesFor(ctx, m, { who: 'playerB', character: ash, at: TELLER }), ctx.side).toEqual(teller);
      expect((await servicesFor(ctx, m, { at: LENDER }))!.rows, ctx.side).toEqual([{ ...plain, ref: LENDER.key, item: 'ink', name: LENDER.name, per: 'pot', price: { heron: 1 } }]);
      expect((await servicesFor(ctx, m, { at: VAULT }))!.rows.map((r) => r.price), ctx.side).toEqual([null]);
      for (const key of ['service:scales', 'service:general', 'service:no-such']) expect([await servicesFor(ctx, m, { at: { ...TELLER, key } }), await gmServices(ctx, m, { ...TELLER, key })], `${key} (${ctx.side})`).toEqual([null, null]);
      expect((await pay(ctx, 'playerA', await askFor(ctx, m, LENDER.name, { at: LENDER }))).bought, ctx.side).toBe(true);
      expect(await buyThing(ctx, 'playerA', await askFor(ctx, m, LENDER.name, { at: LENDER })), ctx.side).toEqual(GONE);
      await ctx.as('gm', addCoin, { to: carrierOf(ash), coins: { crown: 1 } });
      expect((await pay(ctx, 'playerB', await askFor(ctx, m, TELLER.name, { at: TELLER, buyer: ash }))).bought, ctx.side).toBe(true);
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren), await coinsOf(ctx, ash)], ctx.side).toEqual([{ crown: 2, heron: 4 }, [], { heron: 7 }]);
      // The GM shuts its eye in this town: it is gone for the players.
      await eye(ctx, m, TELLER, false);
      expect(await servicesFor(ctx, m, { at: TELLER }), ctx.side).toBeNull();
      expect(await pay(ctx, 'playerA', { buyer: buyerOf(m.h.wren), key: TELLER.key, ref: TELLER.key, price: { heron: 3 }, count: 1 }), ctx.side).toEqual(GONE);
    },
  },
  {
    says: 'a service, 1 to 99 at once: the coins go with change, a line says so, and nothing comes into the pack; a price of 0 takes nothing and writes no line',
    mirrors: mirrors('public.pay_town_service'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      expect((await pay(ctx, 'playerA', await askFor(ctx, m, 'A letter written', { count: 3 }))).bought, ctx.side).toBe(true);
      await pay(ctx, 'playerA', await askFor(ctx, m, 'Supper at the desk'));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 1, heron: 8 }, []]);
      expect(await pay(ctx, 'playerA', await askFor(ctx, m, 'Blotted advice', { count: 99 })), ctx.side).toEqual({ bought: true, purseId: null });
      for (const who of ['playerA', 'gm'] as const) {
        const said = (await sentences(ctx, who, m)).filter((s) => / paid for /.test(s)).map((s) => s.replace(/^.*?paid for/, 'paid for'));
        expect(said, `${who} (${ctx.side})`).toEqual([`paid for Supper at the desk for ${WREN} (1 heron).`, `paid for A letter written ×3 for ${WREN} (6 heron).`]);
      }
      const letter = await askFor(ctx, m, 'A letter written');
      for (const count of [0, 100, 1.5]) expect(await refusal(pay(ctx, 'playerA', { ...letter, count })), `${count} (${ctx.side})`).not.toBeNull();
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 1, heron: 8 });
    },
  },
  {
    says: "a line that sells a thing puts it in the pack as Add item does, at the line's price or its item's; the log says the line's own name, and nothing says what an unidentified thing is",
    mirrors: mirrors('public.buy_service_thing, private.land_bought'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      const ink = await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'A pot of ink', { count: 2 }));
      expect(await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'A pot of ink')), `on the same stack (${ctx.side})`).toBe(ink);
      await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'Cut quills'));
      await boughtThing(ctx, 'playerA', await askFor(ctx, m, 'An odd glass'));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 1, heron: 5 }, ['Cloudy lens ×1', 'Goose quill ×6', 'Oak ink ×3']]);
      const said = (await sentences(ctx, 'playerA', m)).filter((s) => / bought /.test(s));
      expect(said, ctx.side).toEqual([
        `You bought An odd glass for ${WREN} (4 heron).`, `You bought Cut quills for ${WREN} (3 heron).`, `You bought A pot of ink for ${WREN} (1 heron).`, `You bought A pot of ink ×2 for ${WREN} (2 heron).`,
      ]);
      const read = await ctx.read('playerA', async (db) => readText([await loadInventory(db, m.h.campaign.id), await servicesFor(ctx, m)]));
      expect(leaksIn(read + said.join(' '), TRUE_NAME), ctx.side).toEqual([]);
      const ready = await buyThing(ctx, 'playerA', await askFor(ctx, m, 'Cut quills'), { equipped: true });
      expect((await ctx.stored('inventory_lines', { id: ready.bought ? ready.lineId : '' }))[0], ctx.side).toMatchObject({ equipped: true, how_got: 'found' });
      for (const count of [0, 100, 1.5]) expect(await refusal(buyThing(ctx, 'playerA', { ...(await askFor(ctx, m, 'A pot of ink')), count })), `${count} (${ctx.side})`).not.toBeNull();
    },
  },
  {
    says: "a line whose item is on an inn's list, or that is on one itself, sells no thing, and one that works on an item is not paid for without the item; a service is not bought, nor a thing paid for as a service",
    mirrors: mirrors('private.service_row_for'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      for (const name of ['Linen pressed', 'Supper at the desk', 'A letter written']) expect(await buyThing(ctx, 'playerA', await askFor(ctx, m, name)), `${name} (${ctx.side})`).toEqual(GONE);
      expect(await pay(ctx, 'playerA', await askFor(ctx, m, 'A pot of ink')), ctx.side).toEqual(GONE);
      const mend = await askFor(ctx, m, 'A page mended');
      expect(await buyThing(ctx, 'playerA', mend), ctx.side).toEqual(GONE);
      for (const who of ['playerA', 'gm'] as const) expect(await refusal(pay(ctx, who, mend)), `${who} (${ctx.side})`).toBe('This works on an item. Pick the item to leave. You paid nothing.');
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([COINS, []]);
      expect((await pay(ctx, 'playerA', await askFor(ctx, m, 'Linen pressed'))).bought, ctx.side).toBe(true);
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 2, heron: 4 }, []]);
    },
  },
  {
    says: 'another price than the player read, an Ask and too little coin are each an answer of their own; no coin goes and nothing lands',
    mirrors: mirrors('private.pay_service'),
    async run(ctx) {
      const m = await atTheScribe(ctx, { heron: 3 });
      const letter = await askFor(ctx, m, 'A letter written');
      const glass = await askFor(ctx, m, 'An odd glass');
      for (const who of ['playerA', 'gm'] as const) {
        expect(await pay(ctx, who, { ...letter, price: { heron: 1 } }), `${who} (${ctx.side})`).toEqual({ bought: false, why: 'price', price: { heron: 2 }, message: 'The price is different now. You paid nothing.' });
        expect(await buyThing(ctx, who, { ...glass, price: { heron: 3 } }), `${who} (${ctx.side})`).toMatchObject({ why: 'price', price: { heron: 4 } });
      }
      for (const name of ['A letter read', 'A map copied', 'Gossip']) {
        for (const price of [{}, { heron: 2 }] as Coins[]) expect(await pay(ctx, 'playerA', { ...(await askFor(ctx, m, name)), price }), `${name} (${ctx.side})`).toEqual({ bought: false, why: 'price', price: null, message: 'Your GM names the price of this. You paid nothing.' });
      }
      const short = { bought: false, why: 'coins', missing: { heron: 1 }, message: `${WREN} needs 1 heron more.` };
      expect(await pay(ctx, 'playerA', { ...letter, count: 2 }), ctx.side).toEqual(short);
      expect(await buyThing(ctx, 'playerA', glass), ctx.side).toEqual(short);
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ heron: 3 }, []]);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => / (paid for|bought) /.test(s)), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a player pays for their own character alone and the GM for anyone, only where the character stands; a place that is not named, a hidden line, a line of another place and one that does not exist get one answer (L15)',
    mirrors: mirrors('private.service_row_for'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      const { wren, ash } = m.h;
      const letter = await askFor(ctx, m, 'A letter written');
      const ink = await askFor(ctx, m, 'A pot of ink');
      for (const who of ['playerB', 'outsider'] as const) {
        await ctx.refused(who, payForService, letter);
        await ctx.refused(who, buyInShop, { ...ink, service: ink.ref });
      }
      for (const character of [ash, wren]) expect(await servicesFor(ctx, m, { who: 'playerB', character }), ctx.side).toBeNull();
      for (const who of ['playerB', 'gm'] as const) {
        expect(await refusal(pay(ctx, who, { ...letter, buyer: buyerOf(ash) })), ctx.side).toBe("Ash of the Reedmouth isn't at that place.");
        expect(await refusal(buyThing(ctx, who, { ...ink, buyer: buyerOf(ash) })), ctx.side).toBe("Ash of the Reedmouth isn't at that place.");
      }
      for (const change of [{ ref: FORGED }, { ref: WHISPER }, { ref: 'service:scribe:nothing' }, { ref: 'item:ink' }, { ref: 'service:host:bath' }, { key: DEN.key, ref: 'service:owl:owl-reading' }, { key: 'place:nowhere' }, { key: 'service:no-such' }, { key: 'words' }]) {
        expect(await pay(ctx, 'playerA', { ...letter, ...change }), `${JSON.stringify(change)} (${ctx.side})`).toEqual(GONE);
        expect(await buyThing(ctx, 'playerA', { ...ink, ...change }), `${JSON.stringify(change)} (${ctx.side})`).toEqual(GONE);
      }
      // The GM pays for Ash once Ash is there. A hidden line that names an item is a purchase for the GM alone.
      await go(ctx, 'playerB', m, [ash], QUILL);
      await ctx.as('gm', addCoin, { to: carrierOf(ash), coins: { crown: 6 } });
      expect((await pay(ctx, 'gm', { ...letter, buyer: buyerOf(ash) })).bought, ctx.side).toBe(true);
      expect((await buyThing(ctx, 'gm', { ...ink, buyer: buyerOf(ash), ref: FORGED, price: { bit: 551 } })).bought, ctx.side).toBe(true);
      expect(await packOf(ctx, ash), ctx.side).toEqual(['Wax seal ×1']);
      // The GM shuts the place's eye: Wren's player still has its name from their own move, and pays on.
      await eye(ctx, m, QUILL, false);
      expect((await pay(ctx, 'playerA', letter)).bought, ctx.side).toBe(true);
    },
  },
  {
    says: 'one who stays in the town while the party is away pays there; the one who left reads no service',
    mirrors: mirrors('public.town_services_for_players'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], QUILL);
      const letter = await askFor(ctx, m, 'A letter written');
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      expect((await pay(ctx, 'playerA', letter)).bought, ctx.side).toBe(true);
      for (const at of [QUILL, TELLER]) expect(await servicesFor(ctx, m, { who: 'playerB', character: m.h.ash, at }), `${at.name} (${ctx.side})`).toBeNull();
      expect(await pay(ctx, 'playerB', { ...letter, buyer: buyerOf(m.h.ash) }), ctx.side).toEqual(GONE);
      await go(ctx, 'playerA', m, [m.h.wren], INN);
      expect(await refusal(pay(ctx, 'playerA', letter)), ctx.side).toBe(`${WREN} isn't at that place.`);
    },
  },
];
