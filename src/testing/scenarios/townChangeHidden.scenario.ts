// What a change of coins in a town tells, and whom (#2266; docs/specs/town.md, L8 and L9): the character's player and the GM
// alone. The world: changing.ts. Every name is invented.
import { expect } from 'vitest';
import { loadMoneyChangerForGm } from '../../modules/requests/moneyChanger.ts';
import { sentences } from './buying.ts';
import { asked, change, changed, CHANGER, changing, fee, readChanger, undoChange, type Changing } from './changing.ts';
import { everything } from './heron.ts';
import { logRead, newestLine, readText, tableRows, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { everyRead } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2266 (…_town_2266_money_changer.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2266-change-coins.test.ts' });

/** Without the number of the read, which moves with the clock of the campaign. */
const withoutTick = (read: string): string => JSON.stringify(JSON.parse(read, (key, value: unknown) => (key === 'tick' ? undefined : value)));
/** Everything of a person's Scene, town, log, notices, purses and store. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Changing): Promise<string[]> => [
  withoutTick((await everything(ctx, who, m.h)).all),
  withoutTick(await everyRead(ctx, who, m)),
  readText(await logRead(ctx, who, m.h.campaign.id)),
  await ctx.read(who, async (db) => {
    const campaignId = m.h.campaign.id;
    const tables = await Promise.all((['events', 'purses', 'requests', 'messages', 'town_shop_marks', 'character_settlements'] as const).map(async (table) => tableRows((await db.from(table as 'events').select('*').eq('campaign_id', campaignId)).data)));
    return readText([tables, (await db.rpc('town_whereabouts', { campaign: campaignId })).data]);
  }),
];

export const scenarios: Scenario[] = [
  {
    says: 'nothing another player reads changes when a player changes coins, when it is refused, when it is undone, and when the GM changes coins for that player (L8)',
    mirrors: mirrors('public.change_coins_in_town, private.log_audience'),
    async run(ctx) {
      const m = await changing(ctx);
      const before = await allOf(ctx, 'playerB', m);
      const same = async (when: string) => {
        for (const [at, text] of (await allOf(ctx, 'playerB', m)).entries()) expect(text.split(/(?=[{[])/).filter((part) => !before[at]!.includes(part)), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      const input = await asked(ctx, m, 1000, 'bit', 'crown');
      await changed(ctx, 'playerA', input);
      await same('changed');
      expect(await undoChange(ctx, 'playerA', m), ctx.side).toBeNull();
      await same('undone');
      expect((await change(ctx, 'playerA', await asked(ctx, m, 9000, 'bit', 'crown'))).changed, ctx.side).toBe(false);
      await same('refused');
      await changed(ctx, 'gm', input);
      await same('by the GM');
      expect(await undoChange(ctx, 'gm', m), ctx.side).toBeNull();
      await same('undone by the GM');
      // The character's player and the GM read each of them.
      for (const who of ['playerA', 'gm'] as const) {
        const said = (await sentences(ctx, who, m)).filter((s) => /chang(ed|ing) /.test(s));
        expect(said.map((s) => s.replace(/^\S+( \S+)*? (?=changed|undid)/, '')), `${who} (${ctx.side})`).toEqual([
          'undid changing coins.',
          'changed 1000 bit into 10 crown for Wren of the Lantern Wardens.',
          'undid changing coins.',
          'changed 1000 bit into 10 crown for Wren of the Lantern Wardens.',
        ]);
      }
    },
  },
  {
    says: "the GM's line on the fee, its Undo and its row are the GM's alone; a player learns the percentage from the money changer that they may open, and from nothing else (L9)",
    mirrors: mirrors('public.set_in_town_shop, public.logged_commands'),
    async run(ctx) {
      const m = await changing(ctx);
      const before = { playerA: await allOf(ctx, 'playerA', m), playerB: await allOf(ctx, 'playerB', m) };
      const same = async (when: string) => {
        for (const who of ['playerA', 'playerB'] as const)
          for (const [at, text] of (await allOf(ctx, who, m)).entries()) expect(text.split(/(?=[{[])/).filter((part) => !before[who][at]!.includes(part)), `${who}, read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      const id = await fee(ctx, m, 7);
      await same('set');
      expect((await readChanger(ctx, 'playerA', m))?.fee, ctx.side).toBe(7);
      const campaignId = m.h.campaign.id;
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'town_shop_marks', id: id! }, 'shop.setChangeFee') });
      await same('undone');
      expect((await sentences(ctx, 'gm', m)).some((s) => s === 'You set the fee to change coins to 7%.'), ctx.side).toBe(true);
      for (const who of ['playerA', 'playerB'] as const) {
        expect((await ctx.read(who, (db) => loadMoneyChangerForGm(db, m.scales)))?.changer, `${who} (${ctx.side})`).toBeNull();
        expect((await sentences(ctx, who, m)).filter((s) => s.includes('fee')), `${who} (${ctx.side})`).toEqual([]);
      }
      expect(CHANGER.key, ctx.side).toBe(m.scales.shop);
    },
  },
];
