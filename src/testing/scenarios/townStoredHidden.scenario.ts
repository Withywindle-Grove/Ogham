// What stored coins tell, and whom (#2268; docs/specs/town.md, L8, L9 and L15): the character's player and the GM alone. The
// world: storing.ts. Every name is invented.
import { expect } from 'vitest';
import { askCoins, cancelCoins, giveCoins, storeCoins, takeCoins } from '../../modules/requests/storedCoins.ts';
import { sentences } from './buying.ts';
import { CHANGER, type Changing } from './changing.ts';
import { everything } from './heron.ts';
import { logRead, readText, tableRows, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { everyRead } from './stiltMarket.ts';
import { ask, cancel, done, give, morning, readStore, readStores, refTo, store, storing, take, these, time, undo, WREN } from './storing.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2268 (…_town_2268_stored_coins.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2268-stored-coins.test.ts' });

/** Without the number of the read, which moves with the clock of the campaign. */
const withoutTick = (read: string): string => JSON.stringify(JSON.parse(read, (key, value: unknown) => (key === 'tick' ? undefined : value)));
/** Everything of a person's Scene, town, log and tables, and every answer of the two reads. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Changing): Promise<string[]> => [
  withoutTick((await everything(ctx, who, m.h)).all),
  withoutTick(await everyRead(ctx, who, m)),
  readText(await logRead(ctx, who, m.h.campaign.id)),
  await ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const tables = await Promise.all((['events', 'purses', 'requests', 'messages', 'carrier_loads', 'town_deposits', 'town_coin_asks', 'character_settlements'] as const).map(async (table) => tableRows((await db.from(table as 'events').select('*').eq('campaign_id', campaign)).data)));
    const reads = await Promise.all([
      ...[m.h.wren, m.h.ash].map(async (c) => (await db.rpc('stored_coins_for_players', { campaign, who: c.id, entry_key: CHANGER.key })).data),
      (async () => (await db.rpc('stored_coins_for_gm', { campaign })).data)(),
    ]);
    return readText([tables, reads]);
  }),
];

export const scenarios: Scenario[] = [
  {
    says: "nothing another player reads changes when a player stores coins, takes them out, asks, cancels or is refused, when the GM confirms, and when any of it is undone; the character's player and the GM read each line (L9)",
    mirrors: mirrors('public.town_deposits, public.town_coin_asks, private.log_audience_town_deposits, private.log_audience_town_coin_asks'),
    async run(ctx) {
      const m = await storing(ctx);
      let before = await allOf(ctx, 'playerB', m);
      const same = async (when: string) => {
        for (const [at, text] of (await allOf(ctx, 'playerB', m)).entries()) expect(text.split(/(?=[{[])/).filter((part) => !before[at]!.includes(part)), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      const deposit = await done(ctx, store(ctx, 'playerA', these(m, 61)));
      await same('stored');
      expect((await store(ctx, 'playerA', these(m, 900))).done, ctx.side).toBe(false);
      expect((await take(ctx, 'playerA', these(m, 61))).done, ctx.side).toBe(false);
      await same('refused');
      const first = await done(ctx, ask(ctx, 'playerA', m, these(m, 40)));
      await same('asked');
      await cancel(ctx, 'playerA', m, first);
      await same('cancelled');
      expect(await undo(ctx, 'playerA', m, 'town_coin_asks', first, 'shop.cancelCoins'), ctx.side).toBeNull();
      await same('the cancel undone');
      await done(ctx, give(ctx, m, first, { heron: 4 }));
      await same('confirmed');
      expect(await undo(ctx, 'gm', m, 'town_coin_asks', first, 'shop.giveCoins'), ctx.side).toBeNull();
      await same('the confirm undone');
      await done(ctx, give(ctx, m, first, { heron: 4 }, { heron: 40 }));
      expect(await undo(ctx, 'gm', m, 'town_coin_asks', first, 'shop.giveCoins'), ctx.side).toBeNull();
      await cancel(ctx, 'gm', m, first);
      await same('confirmed with no coin left, undone, and cancelled by the GM');
      await time(ctx, m, morning(30));
      before = await allOf(ctx, 'playerB', m);
      const purse = await done(ctx, take(ctx, 'playerA', these(m, 21)));
      await same('taken out');
      expect(await undo(ctx, 'playerA', m, 'purses', purse, 'shop.takeCoins'), ctx.side).toBeNull();
      expect(await undo(ctx, 'playerA', m, 'town_deposits', deposit, 'shop.storeCoins'), ctx.side).toBeNull();
      await same('undone');

      const said = async (who: Who) => (await sentences(ctx, who, m)).filter((s) => /stor(ed|ing)|the store/.test(s)).map((s) => s.replace(/^\S+( \S+)*? (?=stored|took|asked|cancelled|confirmed|undid)/, ''));
      const lines = [
        'undid storing coins.',
        'undid taking coins out of the store.',
        `took 21 heron out of the store for ${WREN}.`,
        `cancelled taking 40 heron out of the store for ${WREN}.`,
        'undid confirming stored coins.',
        `confirmed 40 heron out of the store for ${WREN} (fee 40 heron).`,
        'undid confirming stored coins.',
        `confirmed 40 heron out of the store for ${WREN} (fee 4 heron).`,
        'undid cancelling a request for stored coins.',
        `cancelled taking 40 heron out of the store for ${WREN}.`,
        `asked to take 40 heron out of the store for ${WREN} (fee 4 heron).`,
        `stored 61 heron for ${WREN}.`,
      ];
      expect(await said('playerA'), ctx.side).toEqual(lines);
      expect(await said('gm'), ctx.side).toEqual(lines);
      expect(await said('playerB'), ctx.side).toEqual([]);
    },
  },
  {
    says: "another player reads nothing of a store and touches nothing of it, and is answered as if it were not there (L9, L15); the GM reads it, as its player too",
    mirrors: mirrors('public.stored_coins_for_players, public.stored_coins_for_gm, private.stored_ask_for'),
    async run(ctx) {
      const m = await storing(ctx);
      await done(ctx, store(ctx, 'playerA', these(m, 61)));
      const id = await done(ctx, ask(ctx, 'playerA', m, these(m, 40)));
      expect(await readStore(ctx, m, { who: 'playerB' }), ctx.side).toBeNull();
      expect(await readStores(ctx, m, 'playerB'), ctx.side).toBeNull();
      expect(await readStores(ctx, m, 'playerA'), ctx.side).toBeNull();
      expect((await readStore(ctx, m, { who: 'playerB', character: m.h.ash }))?.coins, ctx.side).toEqual({});
      expect(await readStore(ctx, m, { who: 'gm', asPlayer: 'playerA' }), ctx.side).toEqual(await readStore(ctx, m));
      expect(await readStore(ctx, m, { who: 'playerB', asPlayer: 'playerA' }), ctx.side).toBeNull();
      await ctx.refused('playerB', storeCoins, these(m, 1));
      await ctx.refused('playerB', takeCoins, these(m, 1));
      await ctx.refused('playerB', askCoins, { ...these(m, 1), seen: {} });
      await ctx.refused('playerB', cancelCoins, { request: refTo(m, id) });
      for (const who of ['playerA', 'playerB'] as const) await ctx.refused(who, giveCoins, { request: refTo(m, id), seen: { heron: 4 }, fee: {} });
      // Straight to the database: a request of another's, and one that is not there.
      const straight = (ask: string) => ctx.read('playerB', async (db) => {
        const answers = [await db.rpc('cancel_stored_coins', { ask }), await db.rpc('give_stored_coins', { ask, seen_fee: {}, fee: {} })];
        return answers.map(({ data, error }) => [data, error?.code, error?.message]);
      });
      expect(await straight(id), ctx.side).toEqual(await straight('00000000-0000-4000-8000-000000000000'));
      expect((await readStore(ctx, m))?.request?.id, ctx.side).toBe(id);
    },
  },
];
