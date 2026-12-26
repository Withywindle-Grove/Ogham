// Coin in slots and the score that moves the limit (#1872; spec pack-tab, PKT11, KM4; pkb-40): the load word the database
// keeps is the app's for every case of the one table (coinSlotCases.ts), and it is right again after a change of the coin
// or of the score, and after the Undo of each. Players read the word of another player's character, and no purse.
import { expect } from 'vitest';
import { tierWords } from '../../app/packHelpers.ts';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { editCharacter, toCharacterRef } from '../../modules/characters/commands.ts';
import { createField } from '../../modules/characters/fields.ts';
import { loadLoadTiers } from '../../modules/expedition/travelPlay.ts';
import { campaignLoad, readCarried } from '../../modules/inventory/carriedReading.ts';
import { combineEncumbrance } from '../../modules/inventory/encumbrance.ts';
import { loadInventory } from '../../modules/inventory/inventory.ts';
import { loadLimitScores } from '../../modules/inventory/limitScores.ts';
import { addCoin, loadPurses } from '../../modules/inventory/purse.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { COIN_SLOT_CASES, COIN_SLOT_RULES, type CoinSlotCase } from '../coinSlotCases.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';

const mirrors = {
  rule: 'private.load_tier_words, private.score_limit_add, private.stored_score, private.settle_load_tier_on_score (supabase/migrations/20261230000030_pack_1872_coin_in_slots.sql)',
  test: 'supabase/tests/pack-1872-coin-in-slots.test.ts',
};

/** A campaign in this mode whose one pack gives these load rules. */
async function campaignWith(ctx: ScenarioContext, rules: CoinSlotCase['rules'], mode: EncumbranceMode): Promise<CampaignHandle> {
  const campaign = await ctx.build.campaign({ settings: { encumbrance: { mode } } });
  const read = readPackJson(
    JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: `Heron load, ${rules}` }, rulesSets: [{ id: 'heron-load', name: 'Heron load', encumbrance: COIN_SLOT_RULES[rules] }] }),
  );
  if (!read.ok) throw new Error(read.message);
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId: await ctx.as('gm', importPack, { pack: read.pack }) });
  return campaign;
}

async function giveCoin(ctx: ScenarioContext, to: CharacterHandle, coins: Record<string, number>): Promise<void> {
  const held = Object.fromEntries(Object.entries(coins).filter(([, n]) => n > 0));
  if (Object.keys(held).length === 0) return;
  await ctx.as('gm', addCoin, { to: { campaignId: to.campaignId, actorId: to.id, locationId: null, ownerUserId: to.ownerId, archived: false }, coins: held });
}

/** Player A's character with one thing of 1 slot and 50 weight, and this coin. */
async function carrying(ctx: ScenarioContext, campaign: CampaignHandle, given: Pick<CoinSlotCase, 'coins' | 'fields' | 'made'>): Promise<CharacterHandle> {
  const wren = await ctx.build.character(campaign, {
    owner: 'playerA',
    name: 'Wren of the Lantern Wardens',
    fields: (given.fields ?? {}) as never,
    creation: (given.made ? { scores: given.made } : {}) as never,
  });
  await ctx.build.item(wren, { slots: 1, weight_coin: 50 });
  await giveCoin(ctx, wren, given.coins);
  return wren;
}

const wordFor = async (ctx: ScenarioContext, who: 'playerA' | 'playerB', id: string) => (await ctx.read(who, (db) => loadLoadTiers(db, [id]))).get(id);

export const scenarios: Scenario[] = [
  {
    says: "the load word kept for a character is the app's, whatever coin they hold and whatever their score does to the limit",
    mirrors,
    async run(ctx) {
      const campaigns = new Map<string, CampaignHandle>();
      for (const one of COIN_SLOT_CASES) {
        const key = `${one.rules} ${one.mode}`;
        const campaign = campaigns.get(key) ?? (await campaignWith(ctx, one.rules, one.mode));
        campaigns.set(key, campaign);
        const wren = await carrying(ctx, campaign, one);
        // The stand-in keeps no word where a setting has neither rule (fakeDb/loadWords.ts); the database always does.
        if (ctx.side !== 'stand-in' || one.rules !== 'plain') expect(await wordFor(ctx, 'playerA', wren.id), `${one.what} (${ctx.side})`).toBe(one.word);
        const rules = combineEncumbrance([COIN_SLOT_RULES[one.rules]]);
        const app = await ctx.read('playerA', async (db) => {
          const inventory = await loadInventory(db, campaign.id);
          const purses = await loadPurses(db, campaign.id);
          const scores = await loadLimitScores(db, campaign.id, rules);
          return readCarried({ campaign: campaignLoad(rules, one.mode), lines: inventory!.lines, carrierId: wren.id, purse: purses!.get(wren.id) ?? null, scores: scores!.get(wren.id) ?? null });
        });
        expect({ load: app.weight, word: tierWords(app.load) }, `${one.what}, as the app counts it (${ctx.side})`).toEqual({ load: one.load, word: one.word });
      }
    },
  },
  {
    says: 'a change of the coin or of the score that moves the limit gives the load word again, and so does the Undo of each; another player reads the word and no purse',
    mirrors,
    async run(ctx) {
      const campaign = await campaignWith(ctx, 'score', 'slot');
      await ctx.as('gm', createField, { campaignId: campaign.id, label: 'Grit', type: 'number' });
      const wren = await carrying(ctx, campaign, { coins: { heron: 100 }, fields: { grit: 4 } });
      const words = async () => [await wordFor(ctx, 'playerA', wren.id), await wordFor(ctx, 'playerB', wren.id)];
      expect(await words(), `2 slots of 2 (${ctx.side})`).toEqual(['Free-handed', 'Free-handed']);

      await giveCoin(ctx, wren, { bit: 1 });
      expect(await words(), `one coin more takes a slot more (${ctx.side})`).toEqual(['Full-handed', 'Full-handed']);

      const [row] = await ctx.stored('actors', { id: wren.id });
      const character = toCharacterRef(row as unknown as Parameters<typeof toCharacterRef>[0]);
      await ctx.as('gm', editCharacter, { character, changes: { field: { key: 'grit', value: '13' } } });
      expect(await words(), `a score of 13 lifts the limit (${ctx.side})`).toEqual(['Free-handed', 'Free-handed']);

      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: wren.id }, 'character.edit') });
      expect(await words(), `the score's Undo (${ctx.side})`).toEqual(['Full-handed', 'Full-handed']);

      const [purse] = await ctx.stored('purses', { actor_id: wren.id });
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'purses', id: String(purse!.id) }, 'purse.add') });
      expect(await words(), `the coin's Undo (${ctx.side})`).toEqual(['Free-handed', 'Free-handed']);

      expect([...(await ctx.read('playerA', (db) => loadPurses(db, campaign.id)))!.keys()], `their own purse (${ctx.side})`).toContain(wren.id);
      expect([...(await ctx.read('playerB', (db) => loadPurses(db, campaign.id)))!.keys()], `no purse of another's (${ctx.side})`).not.toContain(wren.id);
    },
  },
];
