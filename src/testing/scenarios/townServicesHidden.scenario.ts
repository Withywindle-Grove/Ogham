// What a service in a town tells, and whom (#2264; docs/specs/town.md, L8 and L15; twn-58, twn-64): a payment is the
// character's player's and the GM's alone; and what players never learn: a hidden line, a place that nobody named, and that
// a shop has hidden lines at all. The world: services.ts. Every name is invented.
import { expect } from 'vitest';
import { buyerOf, sentences, undoBuy, type Buying } from './buying.ts';
import { everything } from './heron.ts';
import { everyTownRead, go } from './inTown.ts';
import { leaksIn, logRead, newestLine, readText, tableRows, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { askFor, atTheScribe, boughtThing, buyThing, DEN, DEN_WORDS, FORGED, gmServices, HALL, HIDDEN_LINES, INN, NETS, openLine, pay, QUILL, servicesFor, TELLER, update, WHISPER } from './services.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2264 (…_town_2264_services.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2264-services.test.ts' });
const GONE = { bought: false, why: 'stock', message: "That isn't here now. You paid nothing." };
const PLACES = [QUILL, NETS, INN, HALL, DEN, TELLER];

/** Without the number of the read, and without Wren's pack, which every player at the table may open: what is in it, never what was paid. */
const plain = (read: string, m: Buying): string =>
  JSON.stringify(JSON.parse(read, (key, value: unknown) => (key === 'tick' ? undefined : Array.isArray(value) ? value.filter((v) => !(v?.actor_id === m.h.wren.id && 'how_got' in v)) : value)));
/** Everything a person's device can ask for: the Scene, the town, the log, the tables, and each place's services, shop and inn. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Buying): Promise<string[]> => [
  plain((await everything(ctx, who, m.h)).all, m),
  plain(`[${(await everyTownRead(ctx, who, m)).replace(/([}\]])(?=[[{])/, '$1,')}]`, m),
  readText((await logRead(ctx, who, m.h.campaign.id)).events),
  await ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const tables = await Promise.all((['events', 'purses', 'messages', 'requests', 'place_row_shows', 'campaign_clocks', 'town_shop_marks'] as const).map(async (table) => tableRows((await db.from(table as 'events').select('*').eq('campaign_id', campaign)).data)));
    const reads: unknown[] = [];
    for (const { key } of PLACES) {
      for (const c of [m.h.wren, m.h.ash]) {
        for (const name of ['town_services_for_players', 'town_shop_for_players', 'town_inn_for_players'] as const) reads.push((await db.rpc(name, { campaign, who: c.id, entry_key: key })).data);
      }
      reads.push((await db.rpc('town_services_for_gm', { campaign, town: m.market.id, entry_key: key })).data);
    }
    return readText([tables, reads]);
  }),
];
/** Every part of a read, in one order: a table asked with no order may answer its rows in another. */
const partsOf = (text: string): string[] => text.split(/(?=[{[])/).map((part) => part.replace(/[\],]+$/, '')).sort();
/** Fails with the parts of each read that were not there before. */
const sameAs = async (ctx: ScenarioContext, who: Who, m: Buying, before: string[], when: string) => {
  for (const [at, text] of (await allOf(ctx, who, m)).entries()) expect(partsOf(text).filter((part) => !before[at]!.includes(part)), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
};

export const scenarios: Scenario[] = [
  {
    says: 'nothing another player reads changes when a player pays for a service, buys a thing from a line, is refused, and undoes each, or when the GM does it for them: no sum, no line, no notice and no count; the player in the same house reads the same services (L8)',
    mirrors: mirrors('public.pay_town_service, public.buy_service_thing'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      const campaignId = m.h.campaign.id;
      await go(ctx, 'playerB', m, [m.h.ash], QUILL);
      const before = await allOf(ctx, 'playerB', m);
      const same = (when: string) => sameAs(ctx, 'playerB', m, before, when);
      const letter = await askFor(ctx, m, 'A letter written', { count: 2 });
      const ink = await askFor(ctx, m, 'A pot of ink');
      for (const who of ['playerA', 'gm'] as const) {
        const done = await pay(ctx, who, letter);
        await same(`paid, ${who}`);
        await ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'purses', id: String(done.bought && done.purseId) }, 'service.pay') });
        await same(`a service undone, ${who}`);
        const line = await boughtThing(ctx, who, ink);
        await same(`bought, ${who}`);
        expect(await undoBuy(ctx, who, m, line), ctx.side).toBeNull();
        await same(`a purchase undone, ${who}`);
      }
      expect((await pay(ctx, 'playerA', { ...letter, count: 99 })).bought, ctx.side).toBe(false);
      await same('refused');
      const lines = async (who: Who) => (await sentences(ctx, who, m)).filter((s) => / (paid for|bought|undid paying|undid buying) /.test(s));
      for (const who of ['playerA', 'gm'] as const) expect((await lines(who)).length, `${who} (${ctx.side})`).toBe(8);
      expect(await lines('playerB'), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a hidden line, and a place that nobody was told of, are in no read of a player; a place whose only line is hidden reads as one with no line, and a hidden one that names an item is read once the GM opens its eye',
    mirrors: mirrors('public.town_services_for_players'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await allOf(ctx, who, m)).join(''), [...HIDDEN_LINES, ...DEN_WORDS, 'special']), `${who} (${ctx.side})`).toEqual([]);
      const before = (await servicesFor(ctx, m))!.rows;
      await openLine(ctx, m, QUILL, FORGED);
      const after = (await servicesFor(ctx, m))!.rows;
      expect(after.slice(0, -1), ctx.side).toEqual(before);
      expect(after.at(-1), ctx.side).toEqual({ ref: FORGED, item: 'seal', name: 'Forged seal', note: '', per: '', price: { bit: 551 }, ask: '', onItem: false, thing: true });
      expect((await gmServices(ctx, m))!.rows.find((r) => r.ref === FORGED), ctx.side).toMatchObject({ eye: true, shown: true });
      // Ash is not in that house, and learns nothing of it.
      expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), HIDDEN_LINES), ctx.side).toEqual([]);
      expect((await buyThing(ctx, 'playerA', await askFor(ctx, m, 'Forged seal'))).bought, ctx.side).toBe(false);

      await go(ctx, 'playerA', m, [m.h.wren], HALL);
      expect(await servicesFor(ctx, m, { at: HALL }), ctx.side).toEqual({ name: HALL.name, rows: [], asks: [] });
      expect((await gmServices(ctx, m, HALL))!.rows.map((r) => [r.name, r.eye, r.shown]), ctx.side).toEqual([['Moot oath', false, false]]);
      await go(ctx, 'gm', m, [m.h.wren], DEN);
      expect((await servicesFor(ctx, m, { at: DEN }))!.rows.map((r) => r.name), ctx.side).toEqual(['Owl feather reading']);
      expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), DEN_WORDS), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a place with a shop alone reads the same, in every read of a player there, with its hidden lines and without them',
    mirrors: mirrors('public.town_services_for_players'),
    async run(ctx) {
      const m = await atTheScribe(ctx);
      await go(ctx, 'playerA', m, [m.h.wren], NETS);
      const withLines = await allOf(ctx, 'playerA', m);
      expect((await gmServices(ctx, m, NETS))!.rows.map((r) => [r.name, r.eye]), ctx.side).toEqual([['Tarred map', true], ['Back room', false]]);
      expect(await servicesFor(ctx, m, { at: NETS }), ctx.side).toBeNull();
      await update(ctx, m, { nets: [] });
      expect((await gmServices(ctx, m, NETS))!.rows, ctx.side).toEqual([]);
      expect((await allOf(ctx, 'playerA', m)).map(partsOf), ctx.side).toEqual(withLines.map(partsOf));
    },
  },
  {
    says: 'a hidden line that names no item has no eye: the GM cannot open it, nobody pays for it, the GM neither, and it stays in no read of a player when an Update takes the item from a line that was open',
    mirrors: mirrors('private.line_may_open, private.special_line'),
    async run(ctx) {
      const m = await atTheScribe(ctx, { crown: 20 });
      await expect(openLine(ctx, m, QUILL, WHISPER), ctx.side).rejects.toThrow("That row isn't in the book's text any more.");
      const asked = (ref: string, bit: number) => ({ buyer: buyerOf(m.h.wren), key: QUILL.key, ref, price: { bit }, count: 1 });
      const none = async (ref: string, bit: number, when: string) => {
        for (const who of ['playerA', 'gm'] as const) for (const run of [pay, buyThing]) expect(await run(ctx, who, asked(ref, bit)), `${when}, ${who} (${ctx.side})`).toEqual(GONE);
      };
      await none(WHISPER, 662, 'none from the start');
      const shut = await allOf(ctx, 'playerA', m);
      await openLine(ctx, m, QUILL, FORGED);
      expect((await servicesFor(ctx, m))!.rows.map((r) => r.ref), ctx.side).toContain(FORGED);
      await update(ctx, m, { noItem: ['forged-seal'] });
      expect((await gmServices(ctx, m))!.rows.find((r) => r.ref === FORGED), `the stored eye still says open (${ctx.side})`).toMatchObject({ shown: true, eye: false, item: null });
      await sameAs(ctx, 'playerA', m, shut, 'after the Update');
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), HIDDEN_LINES), ctx.side).toEqual([]);
      await none(FORGED, 551, 'none since the Update');
    },
  },
];
