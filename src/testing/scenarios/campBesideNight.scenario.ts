// No camp of the GM's beside a group's open night (final review of the Scene, N10; docs/specs/scene-build.md, SB26): each
// gives a morning, and a group gets one. The night beside an open camp: groupNights.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { NIGHT_WORDS } from '../../app/restWords.ts';
import { openCamp } from '../../modules/expedition/campPlay.ts';
import { putNightAway } from '../../modules/expedition/groupNights.ts';
import { atTheTable, lieDown, split } from './groupNights.scenario.ts';
import type { Scenario } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    says: "the GM makes no camp for a group whose night is open, and can for a group awake and once the night is put away; a player's own camp is answered as with no night, so no refusal tells of one",
    mirrors: { rule: 'public.open_camp in supabase/migrations/20261227000035_scene_n10_no_camp_beside_night.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      const other = await split(ctx, t);
      const night = await lieDown(ctx, t);
      const camp = (group: number, day = 0) => ctx.as('gm', openCamp, { target: { campaignId, group, mine: false }, day });
      const camps = async () => (await ctx.stored('camps', { campaign_id: campaignId })).filter((c) => !c.undone).map((c) => [c.group_number, c.day]);
      await expect(camp(1), `asleep (${ctx.side})`).rejects.toThrow(NIGHT_WORDS.open); // SceneTime.tsx knows the refusal by these words (#2191).
      expect(await camps(), `nothing made (${ctx.side})`).toEqual([]);
      await camp(other);
      expect(await camps(), `the group awake (${ctx.side})`).toEqual([[other, 0]]);

      // Wren's player, whose group sleeps: the answer of any evening.
      await ctx.as('playerA', openCamp, { target: { campaignId, group: 1, mine: true }, day: 1 });
      expect(await camps(), `a player's own (${ctx.side})`).toEqual(expect.arrayContaining([[1, 1]]));

      await ctx.as('gm', putNightAway, { campaignId, nightId: night.id });
      await camp(1);
      expect(await camps(), `the night put away (${ctx.side})`).toEqual(expect.arrayContaining([[1, 0]]));
    },
  },
];
