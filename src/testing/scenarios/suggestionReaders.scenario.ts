// Who reads the log's line of a suggestion whose writer has no character in play any more (#2018; hard rule 5): its writer
// and the GM, and not the caller of a group it was not in. The other rules of a suggestion are sceneSuggestions.scenario.ts's.
// Every name is invented.
import { expect } from 'vitest';
import { archiveCharacter, type CharacterRef } from '../../modules/characters/commands.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { putAwaySceneSuggestion, sendSceneSuggestion } from '../../modules/expedition/sceneSuggestions.ts';
import { leaksIn, logRead, readText, type Scenario, type Who } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    says: "a suggestion taken back once its writer's character is out of play is in the log of its writer and the GM, and in no other player's: not the caller's of another group",
    mirrors: {
      rule: 'private.log_audience_scene_suggestions in supabase/migrations/20261226021606_fix_2018_suggestion_readers_and_times.sql',
      test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-2018-suggestion-readers-and-times.test.ts',
    },
    async run(ctx) {
      const callerId = crypto.randomUUID();
      const campaign = await ctx.build.campaign({ mode: 'adventure', settings: { caller: callerId } });
      await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens' });
      const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
      await ctx.build.visit(await ctx.build.place(campaign, { name: 'The Eel Weir' }));
      const character: CharacterRef = { id: ash.id, campaignId: campaign.id, ownerType: 'user', ownerUserId: ash.ownerId, approval: 'approved', archived: false };
      const linesOf = async (who: Who, id: string) => await ctx.read(who, async (db) => (await db.from('events').select('type').eq('target_id', id)).data ?? []);

      // While Ash is in the caller's group, the caller reads the line, so an empty log below would mean something.
      const together = await ctx.as('playerB', sendSceneSuggestion, { character, what: { kind: 'wait', wait: 'dusk' } });
      expect(await linesOf('playerA', together), `the caller of the writer's own group (${ctx.side})`).toHaveLength(1);

      await ctx.as('playerB', chooseGroup, { character: { id: ash.id, campaignId: campaign.id, ownerUserId: ash.ownerId }, group: null });
      const id = await ctx.as('playerB', sendSceneSuggestion, { character, what: { kind: 'wait', wait: 'dawn' } });
      await ctx.as('gm', archiveCharacter, { character });
      await ctx.as('playerB', putAwaySceneSuggestion, { suggestion: { id, campaignId: campaign.id, mine: true }, caller: null });

      for (const who of ['playerB', 'gm'] as Who[]) expect(await linesOf(who, id), `${who} reads both lines (${ctx.side})`).toHaveLength(2);
      const caller = readText(await linesOf('playerA', id)) + (await logRead(ctx, 'playerA', campaign.id)).all;
      expect(leaksIn(caller, [id, 'dawn', 'takenBack']), `the caller of the other group (${ctx.side})`).toEqual([]);
    },
  },
];
