// A place whose parent the pack keeps for the GM (`gmOnly: ["parentId"]`; #1957; hard rule 5): the database walks up from
// it by the whole entry, for the way of exploring and for a rule of the place above, and no player's read tells of that
// place. The way's own cases are exploration.scenario.ts's. The pack is imported by the GM through the app; every name is
// invented.
import { expect } from 'vitest';
import { hitByRule } from '../../modules/expedition/ruleHits.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { leaksIn, newestLine, readText, type Scenario, type Who } from './scenario.ts';

const BEAM = { id: 'low-beam-7k', name: 'The low beam 7k', text: 'Save or duck.' };
const CRYPT = { id: 'crypt-7k', name: 'The Heron Crypt 7k', type: 'area', mode: 'dungeon', rules: [BEAM] };
const LOFT = { id: 'loft', name: 'The Moth Loft', type: 'location', parentId: CRYPT.id, gmOnly: ['parentId'] };

export const scenarios: Scenario[] = [
  {
    says: "where the pack keeps for the GM which place this one sits in, a rule of that place still catches people and its way of exploring still holds, and no player's read tells of that place or its rule",
    mirrors: {
      rule: 'private.place_chain_whole, private.exploration_chain and private.keep_rule_hit in supabase/migrations/20261226021603_fix_1957_suggestions_and_hidden_parent.sql',
      test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-1957-suggestions.test.ts',
    },
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
      await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
      const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'heron-crypt', name: 'Moth loft', version: '1.0.0', kind: 'adventure' }, locations: [CRYPT, LOFT] }));
      if (!read.ok) throw new Error(read.message);
      const packId = await ctx.as('gm', importPack, { pack: read.pack });
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      const loft = await ctx.build.place(campaign, { name: LOFT.name, pack_id: packId, pack_entry_id: LOFT.id });
      await ctx.build.visit(loft);

      const secrets = [CRYPT.id, CRYPT.name, BEAM.id, BEAM.name];
      const everything = async (who: Who) =>
        readText(
          await ctx.read(who, async (db) => ({
            scene: (await db.rpc('scene_for_players', { campaign: campaign.id })).data,
            hits: (await db.from('rule_hits').select('*').eq('campaign_id', campaign.id)).data ?? [],
            events: (await db.from('events').select('*').eq('campaign_id', campaign.id)).data ?? [],
            library: await readEntries(db, { packIds: [packId], hidden: true }),
          })),
        );
      const check = async (when: string) => {
        expect(leaksIn(await everything('gm'), secrets), `the GM's own reads hold each, ${when} (${ctx.side})`).toEqual(secrets);
        for (const who of ['playerA', 'playerB', 'outsider'] as Who[]) expect(leaksIn(await everything(who), secrets), `${who} reads none, ${when} (${ctx.side})`).toEqual([]);
        const ways = await ctx.read('playerA', async (db) => (await db.rpc('group_exploration', { campaign: campaign.id })).data);
        expect(ways, `the way alone, ${when} (${ctx.side})`).toEqual([{ group_number: 1, way: 'dungeon', outdoors: false }]);
      };

      const hit = await ctx.as('gm', hitByRule, { campaignId: campaign.id, group: 1, placeId: loft.id, entryId: CRYPT.id, ruleId: BEAM.id, people: [{ characterId: wren.id, damage: 2 }], condition: null });
      expect(await ctx.stored('rule_hits', { id: hit.id }), ctx.side).toMatchObject([{ entry_id: CRYPT.id, place_name: CRYPT.name, rule_name: BEAM.name }]);
      // The player reads that Wren was hurt, so an empty log would be seen.
      const harmed = await ctx.read('playerA', async (db) => (await db.from('events').select('type').eq('campaign_id', campaign.id).eq('type', 'character.harmed')).data);
      expect(harmed, ctx.side).toHaveLength(1);
      await check('after the hit');
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'rule_hits', id: hit.id }, 'rule.hit') });
      await check('after its Undo');
    },
  },
];
