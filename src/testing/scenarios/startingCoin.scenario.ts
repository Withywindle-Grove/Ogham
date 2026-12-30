// The starting coin reaches the purse (#2628): what creation leaves after the gear is paid when the character is approved,
// once, in the coins the review named; the Undo of the approval takes it back. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { moneyOf } from '../../app/creationReview.ts';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import { undoEvent } from '../../core/undo.ts';
import { editCharacter, resubmitCharacter, reviewCharacter, sendCharacter, toCharacterRef } from '../../modules/characters/commands.ts';
import { coinsOf } from '../../modules/characters/startingGear.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { addCoin, spendCoin } from '../../modules/inventory/purse.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.pay_starting_coin and private.starting_coin_left in supabase/migrations/20270102001530_fix_2628_starting_coin.sql',
  test: 'supabase/tests/scenarios.test.ts (this scenario)',
};
const registry = createAppRegistry();

/** Three coins: a heron is 100 bits, a wren 10. */
const CURRENCY = [
  { key: 'bit', label: 'Bit', valueInBase: 1 },
  { key: 'heron', label: 'Heron', valueInBase: 100 },
  { key: 'wren', label: 'Wren', valueInBase: 10 },
];
const HERON = { key: 'heron', valueInBase: 100 };

async function campaignWithCoins(ctx: ScenarioContext, settings: Row = {}): Promise<CampaignHandle> {
  const campaign = await ctx.build.campaign({ settings: settings as never });
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Heron coin' }, rulesSets: [{ id: 'heron-coin', name: 'Heron coin', currency: CURRENCY }] }));
  if (!read.ok) throw new Error(read.message);
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: read.pack }) });
  return campaign;
}

/** Player A's character as creation left it, waiting for the GM unless said. */
const made = (ctx: ScenarioContext, campaign: CampaignHandle, creation: Row, approval: 'pending' | 'draft' = 'pending') =>
  ctx.build.character(campaign, { owner: 'playerA', name: 'Tamsin Reedwalker', approval, creation: creation as never });

const carrierOf = (who: CharacterHandle) => ({ campaignId: who.campaignId, actorId: who.id, locationId: null, ownerUserId: who.ownerId, archived: false });
const purseRow = async (ctx: ScenarioContext, who: CharacterHandle) => (await ctx.stored('purses', { actor_id: who.id }))[0];
const purse = async (ctx: ScenarioContext, who: CharacterHandle) => (await purseRow(ctx, who))?.coins ?? {};
const refOf = async (ctx: ScenarioContext, who: CharacterHandle) => toCharacterRef((await ctx.stored('actors', { id: who.id }))[0] as unknown as Parameters<typeof toCharacterRef>[0]);
const approves = async (ctx: ScenarioContext, who: CharacterHandle) => ctx.as('gm', reviewCharacter, { character: await refOf(ctx, who), decision: 'approved' });
const approvalLine = (ctx: ScenarioContext, who: CharacterHandle) => newestLine(ctx, { campaignId: who.campaignId, table: 'actors', id: who.id }, 'character.review');
const words = async (ctx: ScenarioContext, who: Who, campaign: CampaignHandle) => {
  const { events } = await logRead(ctx, who, campaign.id);
  const names = await ctx.read(who, (db, user) => loadLogNames(db, campaign.id, user.id));
  return groupEntries(events).map((entry) => describeEntry(entry, names!, registry));
};

/** What creation recorded, and what the purse then holds. */
const CASES: { says: string; creation: Row; coins: Row }[] = [
  { says: 'the coin left after the gear', creation: { startingMoney: 150, moneyCoin: HERON, spentBase: 2500 }, coins: { heron: 125 } },
  { says: 'the rest in smaller coins, as the review says it', creation: { startingMoney: 3, moneyCoin: HERON, spentBase: 145 }, coins: { heron: 1, wren: 5, bit: 5 } },
  { says: 'the coin that creation counted in, not the biggest', creation: { startingMoney: 40, moneyCoin: { key: 'wren', valueInBase: 10 }, spentBase: 5 }, coins: { wren: 39, bit: 5 } },
  { says: "a pick's coin too, with nothing typed", creation: { traitMoney: { 'reed-cutter': 10, 'eel-smoker': 2 }, moneyCoin: HERON, spentBase: 0 }, coins: { heron: 12 } },
  { says: 'a coin the setting does not name, under its own name', creation: { startingMoney: 7, moneyCoin: { key: 'shells', valueInBase: 1 } }, coins: { shells: 7 } },
];
const NOTHING: { says: string; creation: Row }[] = [
  { says: 'all of it spent', creation: { startingMoney: 5, moneyCoin: HERON, spentBase: 500 } },
  { says: 'more spent than there was', creation: { startingMoney: 5, moneyCoin: HERON, spentBase: 700 } },
  { says: 'no coin typed', creation: { moneyCoin: HERON, spentBase: 0 } },
  { says: 'no record of creation', creation: {} },
  { says: 'a record that is not made by the app', creation: { startingMoney: 'many', moneyCoin: 'heron', spentBase: null, traitMoney: [4] } },
  // A record a player wrote by hand: it never pays coin that the review does not show.
  { says: 'less than nothing spent', creation: { startingMoney: 5, moneyCoin: HERON, spentBase: -100000 } },
  { says: 'less than nothing spent, and nothing typed', creation: { spentBase: -100000 } },
  { says: 'a coin name the purse can not hold', creation: { startingMoney: 500, moneyCoin: { key: 'bit ', valueInBase: 1 }, spentBase: 0 } },
  { says: 'a part of a coin typed', creation: { startingMoney: 5.5, moneyCoin: HERON, spentBase: 0 } },
  { says: 'a coin worth a part of the smallest', creation: { startingMoney: 5, moneyCoin: { key: 'heron', valueInBase: 0.5 }, spentBase: 0 } },
];

export const scenarios: Scenario[] = [
  {
    // Purpose: the fault of #2628. 150 typed, 25 spent, 125 on the review, and nothing in the purse after the approval.
    says: "an approval puts into the purse the coin that creation left, in the review's own coins, and nothing where nothing is left",
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      for (const one of CASES) {
        const tamsin = await made(ctx, campaign, one.creation);
        expect(await purse(ctx, tamsin), `${one.says}, before (${ctx.side})`).toEqual({});
        await approves(ctx, tamsin);
        const coins = await purse(ctx, tamsin);
        expect(coins, `${one.says} (${ctx.side})`).toEqual(one.coins);
        // The review's own words name the same coins.
        const left = moneyOf(one.creation, coinsOf([{ currency: CURRENCY }])).text.split(': ')[1];
        const inOrder = ['heron', 'wren', 'bit', 'shells'].filter((key) => key in one.coins).map((key) => `${String(one.coins[key])} ${key}`);
        expect(left, one.says).toBe(`${inOrder.join(' ')} left`);
      }
      for (const one of NOTHING) {
        const tamsin = await made(ctx, campaign, one.creation);
        await approves(ctx, tamsin);
        expect((await ctx.stored('actors', { id: tamsin.id }))[0]!.approval, one.says).toBe('approved');
        expect(await purse(ctx, tamsin), `${one.says} (${ctx.side})`).toEqual({});
      }
    },
  },
  {
    // Purpose: with no approval in the campaign's settings, sending the draft is what pays.
    says: 'a character that joins at once, with no approval, gets its starting coin when it is sent',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx, { characterApproval: false, startLevel: 'one' });
      const tamsin = await made(ctx, campaign, { startingMoney: 150, moneyCoin: HERON, spentBase: 2500 }, 'draft');
      const sent = await ctx.as('playerA', sendCharacter, { character: await refOf(ctx, tamsin) });
      expect(sent.approval, ctx.side).toBe('approved');
      expect(await purse(ctx, tamsin), ctx.side).toEqual({ heron: 125 });
      expect(await words(ctx, 'playerA', campaign), ctx.side).toContain('Tamsin Reedwalker started with 125 heron');
    },
  },
  {
    // Purpose: hard rule 5, a purse is its player's and the GM's; the approval's own line stays everyone's.
    says: "the log says the starting coin to its player and the GM, and to no other player",
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 7341, moneyCoin: HERON, spentBase: 0 });
      await approves(ctx, tamsin);
      const line = 'Tamsin Reedwalker started with 7341 heron';
      for (const who of ['gm', 'playerA'] as Who[]) expect(await words(ctx, who, campaign), `${who} (${ctx.side})`).toContain(line);
      const others = await words(ctx, 'playerB', campaign);
      expect(others.some((said) => said.includes('approved Tamsin Reedwalker')), ctx.side).toBe(true);
      expect(others.join('\n'), ctx.side).not.toContain('7341');
    },
  },
  {
    // Purpose: paid once. A character sent back after its approval and approved again has its coin already.
    says: 'a character sent back after its approval, and approved again, is paid once',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 150, moneyCoin: HERON, spentBase: 2500 });
      await approves(ctx, tamsin);
      await ctx.as('gm', reviewCharacter, { character: await refOf(ctx, tamsin), decision: 'rejected', note: 'A longer story, please.' });
      expect(await purse(ctx, tamsin), `sent back (${ctx.side})`).toEqual({ heron: 125 });
      await ctx.as('playerA', resubmitCharacter, { character: await refOf(ctx, tamsin) });
      await approves(ctx, tamsin);
      expect(await purse(ctx, tamsin), `approved again (${ctx.side})`).toEqual({ heron: 125 });
    },
  },
  {
    // Purpose: coin the GM put there by hand is never taken: not by the approval, and not by its Undo.
    says: 'coin that the GM gave before the approval stays, and the starting coin comes on top of it',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 5, moneyCoin: HERON, spentBase: 50 });
      await ctx.as('gm', addCoin, { to: carrierOf(tamsin), coins: { heron: 2, bit: 3 } });
      await approves(ctx, tamsin);
      expect(await purse(ctx, tamsin), ctx.side).toEqual({ heron: 6, wren: 5, bit: 3 });
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await approvalLine(ctx, tamsin) });
      expect(await purse(ctx, tamsin), `undone (${ctx.side})`).toEqual({ heron: 2, bit: 3 });
    },
  },
  {
    // Purpose: the characters already in play. Their purse is the GM's to put right: no other change pays them.
    says: 'a character that was approved before is paid nothing by a later change',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await ctx.build.character(campaign, { owner: 'playerA', name: 'Tamsin Reedwalker', creation: { startingMoney: 5, moneyCoin: HERON, spentBase: 0 } as never });
      await ctx.as('gm', editCharacter, { character: await refOf(ctx, tamsin), changes: { name: 'Tamsin of the Weir', hpCurrent: 3 } });
      expect(await purse(ctx, tamsin), ctx.side).toEqual({});
    },
  },
  {
    // Purpose: the Undo of the approval leaves no coin behind, and the next approval pays again.
    says: "the Undo of an approval takes the starting coin back, and the next approval pays it once more",
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 3, moneyCoin: HERON, spentBase: 145 });
      await approves(ctx, tamsin);
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await approvalLine(ctx, tamsin) });
      expect((await ctx.stored('actors', { id: tamsin.id }))[0]!.approval, ctx.side).toBe('pending');
      expect(await purse(ctx, tamsin), `undone (${ctx.side})`).toEqual({});
      await approves(ctx, tamsin);
      expect(await purse(ctx, tamsin), `approved again (${ctx.side})`).toEqual({ heron: 1, wren: 5, bit: 5 });
    },
  },
  {
    // Purpose: an Undo never takes coin that is no longer there, and changes nothing when it refuses.
    says: 'the Undo of an approval is refused once the starting coin is spent, and changes nothing',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 5, moneyCoin: HERON, spentBase: 0 });
      await approves(ctx, tamsin);
      await ctx.as('playerA', spendCoin, { from: carrierOf(tamsin), coins: { heron: 1 } });
      const eventId = await approvalLine(ctx, tamsin);
      const undone = await ctx.read('gm', (db, user) => undoEvent(registry, db, user, campaign.id, eventId, null));
      expect(undone, ctx.side).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
      expect((await ctx.stored('actors', { id: tamsin.id }))[0]!.approval, ctx.side).toBe('approved');
      expect(await purse(ctx, tamsin), ctx.side).toEqual({ heron: 4 });
    },
  },
  {
    // Purpose: the purse may hold as much as was paid and still not hold that coin: what replaced it is the GM's gift.
    says: 'the Undo of an approval never takes coin the GM gave after some of the starting coin was spent, and works once both are undone',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 5, moneyCoin: HERON, spentBase: 0 });
      await approves(ctx, tamsin);
      await ctx.as('playerA', spendCoin, { from: carrierOf(tamsin), coins: { heron: 3 } });
      const theirs = { campaignId: campaign.id, table: 'purses', id: String((await purseRow(ctx, tamsin))!.id) };
      const spending = await newestLine(ctx, theirs, 'purse.spend');
      await ctx.as('gm', addCoin, { to: carrierOf(tamsin), coins: { heron: 3 } });
      const gift = await newestLine(ctx, theirs, 'purse.add');
      const eventId = await approvalLine(ctx, tamsin);
      const undone = await ctx.read('gm', (db, user) => undoEvent(registry, db, user, campaign.id, eventId, null));
      expect(undone, ctx.side).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
      expect(await purse(ctx, tamsin), ctx.side).toEqual({ heron: 5 });

      // Newest first, as every Undo: the gift, the spending, the approval.
      for (const change of [gift, spending]) await ctx.undo('gm', { campaignId: campaign.id, eventId: change });
      expect(await purse(ctx, tamsin), `the gift and the spending undone (${ctx.side})`).toEqual({ heron: 5 });
      await ctx.undo('gm', { campaignId: campaign.id, eventId });
      expect(await purse(ctx, tamsin), `the approval undone (${ctx.side})`).toEqual({});
    },
  },
  {
    // Purpose: a sum no purse can hold must not stop the GM's yes.
    says: 'an approval stands when the purse can not hold the starting coin on top of what is there, and pays nothing',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWithCoins(ctx);
      const tamsin = await made(ctx, campaign, { startingMoney: 5, moneyCoin: HERON, spentBase: 0 });
      await ctx.as('gm', addCoin, { to: carrierOf(tamsin), coins: { heron: 999_999_999 } });
      await approves(ctx, tamsin);
      expect((await ctx.stored('actors', { id: tamsin.id }))[0]!.approval, ctx.side).toBe('approved');
      expect(await purse(ctx, tamsin), ctx.side).toEqual({ heron: 999_999_999 });
    },
  },
];
