// A character archived and brought back (#2194) has the status that stood before: a dead one is still dead. Every name is
// invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { undoLatest } from '../../core/undo.ts';
import { archiveCharacter, restoreCharacter, toCharacterRef, type CharacterRef } from '../../modules/characters/commands.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'restoreCharacter in src/modules/characters/commands.ts; private.log_change; private.undo_body', test: 'supabase/tests/scenarios.test.ts (this scenario)' };
const registry = createAppRegistry();

interface Camp {
  campaign: CampaignHandle;
  hero: CharacterHandle;
}
const sedge = async (ctx: ScenarioContext, values: Row = {}): Promise<Camp> => {
  const campaign = await ctx.build.campaign();
  return { campaign, hero: await ctx.build.character(campaign, { owner: 'playerA', name: 'Sedge of the Reedmouth', ...values }) };
};
const rowOf = async (ctx: ScenarioContext, { hero }: Camp): Promise<Row> => (await ctx.stored('actors', { id: hero.id }))[0]!;
const statusOf = async (ctx: ScenarioContext, camp: Camp) => (await rowOf(ctx, camp)).status;
const refOf = async (ctx: ScenarioContext, camp: Camp): Promise<CharacterRef> => toCharacterRef((await rowOf(ctx, camp)) as unknown as Parameters<typeof toCharacterRef>[0]);
const archive = async (ctx: ScenarioContext, camp: Camp) => ctx.as('gm', archiveCharacter, { character: await refOf(ctx, camp) });
const restore = async (ctx: ScenarioContext, camp: Camp) => ctx.as('gm', restoreCharacter, { character: await refOf(ctx, camp) });
/** The GM's Undo of the newest line of this kind, from the toast or from the log. */
async function undo(ctx: ScenarioContext, { campaign, hero }: Camp, type: string, door: 'toast' | 'log'): Promise<void> {
  if (door === 'log') return ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: hero.id }, type) });
  expect(await ctx.read('gm', (db, user) => undoLatest(registry, db, user, campaign.id, type, { table: 'actors', id: hero.id })), `${type}, the toast (${ctx.side})`).toMatchObject({ kind: 'undone', result: { ok: true } });
}

export const scenarios: Scenario[] = [
  {
    // Purpose: a restore brings back the status that stood at the newest archiving, not the one at an older archiving.
    says: 'a dead character archived and restored is still dead, a benched one still benched, and each time by its newest archiving',
    mirrors,
    async run(ctx) {
      for (const status of ['active', 'benched', 'retired']) {
        const camp = await sedge(ctx, { status });
        await archive(ctx, camp);
        expect(await statusOf(ctx, camp), ctx.side).toBe('archived');
        await restore(ctx, camp);
        expect(await statusOf(ctx, camp), `${status} (${ctx.side})`).toBe(status);

        await ctx.as('gm', characterDies, { character: await refOf(ctx, camp) });
        await archive(ctx, camp);
        await restore(ctx, camp);
        expect(await statusOf(ctx, camp), `${status}, then dead (${ctx.side})`).toBe('dead');
        await undo(ctx, camp, 'character.die', 'log');
        expect(await statusOf(ctx, camp), `the death undone after the restore (${ctx.side})`).toBe(status);
      }
    },
  },
  {
    // Purpose: with no line of the log that archived it, a character comes back active, as before.
    says: 'a character whose log does not say what stood before its archiving comes back active',
    mirrors,
    async run(ctx) {
      const camp = await sedge(ctx, { status: 'archived' });
      await restore(ctx, camp);
      expect(await statusOf(ctx, camp), ctx.side).toBe('active');
    },
  },
  {
    // Purpose: both doors of Undo work on the archiving and on the restore, and a restore after either reads the right line.
    says: 'Undo of the archiving and of the restore puts back what stood, from the toast as from the log, and the next restore is right too',
    mirrors,
    async run(ctx) {
      for (const door of ['toast', 'log'] as const) {
        const camp = await sedge(ctx, { status: 'dead' });
        await archive(ctx, camp);
        await undo(ctx, camp, 'character.archive', door);
        expect(await statusOf(ctx, camp), `the archiving undone, ${door} (${ctx.side})`).toBe('dead');
        await archive(ctx, camp);
        await restore(ctx, camp);
        await undo(ctx, camp, 'character.restore', door);
        expect(await statusOf(ctx, camp), `the restore undone, ${door} (${ctx.side})`).toBe('archived');
        await restore(ctx, camp);
        expect(await statusOf(ctx, camp), `restored again, ${door} (${ctx.side})`).toBe('dead');
      }
    },
  },
];
