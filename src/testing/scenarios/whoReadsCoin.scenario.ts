// Who reads and takes a character's coin (#1871; docs/specs/pack-tab.md, PKT2 and PKT8; rulings pkb-27 and pkb-28; hard
// rules 3 and 5): a character's purse is its player's and the GM's, well, Down or dead; a hireling's is its employer's
// and the GM's. The stash's coin is every member's, and `purse.take` still serves it. The GM gives from any purse the GM
// may change, and one Undo puts it back. The coin is put in with the app's own commands. Invented names only.
import { expect } from 'vitest';
import { addCoin, giveCoin, takeCoin, type PurseRef } from '../../modules/inventory/purse.ts';
import { readPackForPlayers } from '../../modules/inventory/packForPlayers.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.may_read_purse, public.purse_give and public.purse_take (supabase/migrations/20261230000010_pt_1871_who_reads_coin.sql)',
  test: 'supabase/tests/pt-1871-who-reads-coin.test.ts; supabase/tests/dec-6a-purse-data.test.ts, 3',
};
/** An amount no other row holds, so a read that tells it is a leak. */
const COINS = 40417;

/**
 * Player B's character in one state, holding coin, in a campaign whose rules mark Down at 0; Wren is Player A's. A dead one
 * holds coin only if it was dead before deaths moved it (KM2, #1870), so it is set dead by its row, once it has the coin.
 */
async function reedmouth(ctx: ScenarioContext, state: Record<string, unknown> = {}) {
  const { status, ...ash } = state;
  const rules = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen Marks', version: '1.0.0' }, rulesSets: [{ id: 'fen-rules', name: 'Fen rules', death: { at: 0 } }] }));
  if (!rules.ok) throw new Error(rules.message);
  const campaign = await ctx.build.campaign();
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: rules.pack }) });
  const purseOf = (id: string, owner: Who, more: Partial<PurseRef> = {}): PurseRef => ({ campaignId: campaign.id, actorId: id, locationId: null, ownerUserId: ctx.who(owner).userId, archived: false, ...more });
  const wren = purseOf((await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' })).id, 'playerA');
  const other = purseOf((await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Eel Weir', hp_max: 6, hp_current: 6, ...ash })).id, 'playerB', { archived: status === 'archived' });
  const [place] = await ctx.stored('locations', { campaign_id: campaign.id, kind: 'stash' });
  const stash: PurseRef = { campaignId: campaign.id, actorId: null, locationId: String(place?.id), ownerUserId: null, archived: false };
  await ctx.as('gm', addCoin, { to: other, coins: { heron: COINS } });
  if (status) {
    const set = await ctx.read('gm', async (db) => db.from('actors').update({ status: String(status) }).eq('id', other.actorId!).select('id'));
    expect(set.data, `set ${String(status)} (${ctx.side})`).toHaveLength(1);
  }
  const coinsIn = async (ref: PurseRef) => (await ctx.stored('purses', ref.actorId ? { actor_id: ref.actorId } : { location_id: ref.locationId! }))[0]!.coins;
  return { campaignId: campaign.id, wren, other, stash, coinsIn };
}
/** Every read that sends coin, as this person's device reads it: the table itself, the Pack's own read and the log. */
async function coinRead(ctx: ScenarioContext, who: Who, campaignId: string): Promise<string> {
  const reads = await ctx.read(who, async (db) => ({ table: (await db.from('purses').select('*').eq('campaign_id', campaignId)).data, pack: await readPackForPlayers(db, campaignId) }));
  return readText([reads, (await logRead(ctx, who, campaignId)).all]);
}
const tells = async (ctx: ScenarioContext, who: Who, campaignId: string) => leaksIn(await coinRead(ctx, who, campaignId), [String(COINS)]).length === 1;

const STATES: [string, Record<string, unknown>][] = [
  ['well', {}],
  ['Down', { hp_current: 0 }],
  ['dead', { status: 'dead' }],
  ["a hireling's, Down", { kind: 'hireling', hp_current: 0 }],
];

export const scenarios: Scenario[] = [
  ...STATES.map(
    ([state, ash]): Scenario => ({
      says: `a purse is its player's and the GM's alone to read (${state}): no read and no log line tells another player its coin, and another player's take is refused`,
      mirrors,
      async run(ctx) {
        const { campaignId, wren, other, coinsIn } = await reedmouth(ctx, ash);
        expect([await tells(ctx, 'playerB', campaignId), await tells(ctx, 'gm', campaignId)], `its player and the GM (${ctx.side})`).toEqual([true, true]);
        expect([await tells(ctx, 'playerA', campaignId), await tells(ctx, 'outsider', campaignId)], `another player and an outsider (${ctx.side})`).toEqual([false, false]);
        await ctx.refused('playerA', takeCoin, { from: other, to: wren, coins: { heron: 1 } });
        // Not its own player's or employer's way either: they give.
        await ctx.refused('playerB', takeCoin, { from: other, to: wren, coins: { heron: 1 } });
        expect(await coinsIn(other), ctx.side).toEqual({ heron: COINS });
      },
    }),
  ),
  {
    says: "every member reads the Party stash's coin and takes from it, Down characters about or not",
    mirrors,
    async run(ctx) {
      const { campaignId, wren, stash, coinsIn } = await reedmouth(ctx, { hp_current: 0 });
      await ctx.as('gm', addCoin, { to: stash, coins: { heron: 9 } });
      const pack = await ctx.read('playerA', (db) => readPackForPlayers(db, campaignId));
      expect(pack !== 'refused' && pack?.value.stashCoins.get(stash.locationId!), ctx.side).toEqual({ heron: 9 });
      await ctx.as('playerA', takeCoin, { from: stash, to: wren, coins: { heron: 4 } });
      expect([await coinsIn(stash), await coinsIn(wren)], ctx.side).toEqual([{ heron: 5 }, { heron: 4 }]);
    },
  },
  {
    says: "the GM gives from a dead or an archived character's purse, to a character and to the stash, and one Undo from the log puts both purses back",
    mirrors,
    async run(ctx) {
      for (const status of ['dead', 'archived']) {
        const { campaignId, wren, other, stash, coinsIn } = await reedmouth(ctx, { status });
        for (const to of [wren, stash]) {
          await ctx.as('gm', giveCoin, { from: other, to, coins: { heron: 17 } });
          expect([await coinsIn(other), await coinsIn(to)], `${status} (${ctx.side})`).toEqual([{ heron: COINS - 17 }, { heron: 17 }]);
          const [purse] = await ctx.stored('purses', { actor_id: other.actorId });
          await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'purses', id: String(purse!.id) }, 'purse.give') });
          expect([await coinsIn(other), await coinsIn(to)], `${status}, undone (${ctx.side})`).toEqual([{ heron: COINS }, {}]);
        }
      }
    },
  },
  {
    says: "nobody gives another person's coin: not another player, and not the GM from another person's draft",
    mirrors,
    async run(ctx) {
      const { wren, other, stash, coinsIn } = await reedmouth(ctx);
      await ctx.refused('playerA', giveCoin, { from: other, to: wren, coins: { heron: 1 } });
      expect(await coinsIn(other), ctx.side).toEqual({ heron: COINS });
      await ctx.refused('gm', giveCoin, { from: { ...wren, approval: 'draft' }, to: stash, coins: { heron: 1 } });
    },
  },
];
