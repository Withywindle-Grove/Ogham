// Dies (PLT8, #1828; ptb-16): the GM marks a character dead, everyone reads that it died, and Undo puts back the status
// that stood before, from the toast as from the log. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import { undoLatest } from '../../core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../modules/characters/commands.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261229000040_ptb_1828_character_dies.sql';
const mirrors = { rule: `public.character_dies in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/ptb-1828-character-dies.test.ts' };

const registry = createAppRegistry();
const NAME = 'Brannoch of the Reedmouth';

/** Player A's Brannoch, in a campaign of his own. */
async function brannoch(ctx: ScenarioContext, values: Row = {}): Promise<{ campaign: CampaignHandle; hero: CharacterHandle }> {
  const campaign = await ctx.build.campaign();
  return { campaign, hero: await ctx.build.character(campaign, { owner: 'playerA', name: NAME, ...values }) };
}

const rowOf = async (ctx: ScenarioContext, hero: CharacterHandle): Promise<Row> => (await ctx.stored('actors', { id: hero.id }))[0]!;
const refOf = async (ctx: ScenarioContext, hero: CharacterHandle): Promise<CharacterRef> => toCharacterRef((await rowOf(ctx, hero)) as unknown as Parameters<typeof toCharacterRef>[0]);
/** His row but for its version and its time, which every write moves on. */
const kept = async (ctx: ScenarioContext, hero: CharacterHandle): Promise<Row> => ({ ...(await rowOf(ctx, hero)), version: null, updated_at: null });
const dies = async (ctx: ScenarioContext, hero: CharacterHandle) => ctx.as('gm', characterDies, { character: await refOf(ctx, hero) });

/** The newest line of the log, in the words a person reads. */
async function newestWords(ctx: ScenarioContext, who: Who, campaignId: string): Promise<string | null> {
  const { events } = await logRead(ctx, who, campaignId);
  const names = await ctx.read(who, (db, user) => loadLogNames(db, campaignId, user.id));
  const newest = groupEntries(events)[0];
  return newest && names ? describeEntry(newest, names, registry) : null;
}

export const scenarios: Scenario[] = [
  {
    // Purpose: Dies sets the status and nothing else, every member reads the one line, and the character stays readable.
    says: 'a character the GM marks dead is dead, everyone in the campaign reads that it died, and everyone still reads the character',
    mirrors,
    async run(ctx) {
      const { campaign, hero } = await brannoch(ctx);
      const rope = await ctx.build.item(hero, { name: 'Wet rope' });
      const before = await kept(ctx, hero);
      await dies(ctx, hero);
      expect(await kept(ctx, hero), `his row (${ctx.side})`).toEqual({ ...before, status: 'dead' });
      expect((await ctx.stored('inventory_lines', { id: rope.id }))[0], `his rope, until #1870 (${ctx.side})`).toMatchObject({ actor_id: hero.id });
      for (const who of ['gm', 'playerA', 'playerB'] as Who[]) {
        expect(await newestWords(ctx, who, campaign.id), `${who}'s log (${ctx.side})`).toBe(`${NAME} has died.`);
        expect(await ctx.read(who, async (db) => (await db.from('actors').select('name, status').eq('id', hero.id)).data), `${who}'s read of him (${ctx.side})`).toMatchObject([{ name: NAME, status: 'dead' }]);
      }
      expect((await logRead(ctx, 'outsider', campaign.id)).events, `an outsider's log (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: both doors of Undo leave the same row, with the status that stood before Dies, also when it was not "active".
    says: 'Undo of Dies puts back the status that stood before, the same from the toast and from the log',
    mirrors: { ...mirrors, rule: `${mirrors.rule}; private.undo_body` },
    async run(ctx) {
      for (const status of ['active', 'benched']) {
        const { campaign, hero } = await brannoch(ctx, { status });
        const before = await kept(ctx, hero);

        await dies(ctx, hero);
        const toast = await ctx.read('gm', (db, user) => undoLatest(registry, db, user, campaign.id, 'character.die', { table: 'actors', id: hero.id }));
        expect(toast, `the toast's Undo, ${status} (${ctx.side})`).toMatchObject({ kind: 'undone', result: { ok: true } });
        expect(await kept(ctx, hero), `after the toast's, ${status} (${ctx.side})`).toEqual(before);

        await dies(ctx, hero);
        await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: hero.id }, 'character.die') });
        expect(await kept(ctx, hero), `after the log's, ${status} (${ctx.side})`).toEqual(before);
      }
    },
  },
  {
    // Purpose: Dies is the GM's alone, by the command and by a direct call, and so is its Undo.
    says: "only the GM marks a character dead or takes it back: its own player, another player and an outsider can't, and a direct call is refused too",
    mirrors: { ...mirrors, rule: `${mirrors.rule}; private.guard_actor_update` },
    async run(ctx) {
      const { campaign, hero } = await brannoch(ctx);
      const character = await refOf(ctx, hero);
      for (const who of ['playerA', 'playerB', 'outsider'] as Who[]) {
        await ctx.refused(who, characterDies, { character });
        const direct = await ctx.read(who, async (db) => db.rpc('character_dies', { actor: hero.id }));
        expect(direct.error?.code, `${who}'s direct call (${ctx.side})`).toBe('42501');
      }
      expect(await rowOf(ctx, hero), `nobody marked him (${ctx.side})`).toMatchObject({ status: 'active' });

      await dies(ctx, hero);
      const eventId = await newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: hero.id }, 'character.die');
      for (const who of ['playerA', 'playerB'] as Who[]) await expect(ctx.undo(who, { campaignId: campaign.id, eventId }), `${who}'s Undo (${ctx.side})`).rejects.toThrow();
      expect(await rowOf(ctx, hero), `still dead (${ctx.side})`).toMatchObject({ status: 'dead' });
    },
  },
  {
    // Purpose: only a character that is in the campaign dies; a direct call by the GM meets the same rule as the command.
    says: "a draft, a character waiting for the GM, one sent back and an archived one can't be marked dead, not even by a direct call of the GM's",
    mirrors,
    async run(ctx) {
      for (const values of [{ approval: 'draft' }, { approval: 'pending' }, { approval: 'rejected' }, { status: 'archived' }]) {
        const { hero } = await brannoch(ctx, values);
        const said = `${JSON.stringify(values)} (${ctx.side})`;
        await ctx.refused('gm', characterDies, { character: await refOf(ctx, hero) });
        const direct = await ctx.read('gm', async (db) => db.rpc('character_dies', { actor: hero.id }));
        expect(direct.error?.code, said).toBe('42501');
        expect(await rowOf(ctx, hero), said).toMatchObject({ status: 'active', ...values });
      }
    },
  },
  {
    // Purpose: a request sent again after a lost answer changes nothing, also once the GM took Dies back; a new Dies on a
    // dead character is told why, and writes no second line.
    says: 'Dies counts once for each request, and a dead character does not die again',
    mirrors: { ...mirrors, rule: `${mirrors.rule}; private.repeated_request` },
    async run(ctx) {
      const { campaign, hero } = await brannoch(ctx);
      const character = await refOf(ctx, hero);
      const requestId = crypto.randomUUID();
      const send = (id: string) => ctx.read('gm', (db, user) => runCommand(registry, db, user, characterDies, { character }, { requestId: id }));
      const lines = async () => (await ctx.stored('events', { campaign_id: campaign.id, type: 'character.die' })).length;

      expect((await send(requestId)).ok, `sent (${ctx.side})`).toBe(true);
      expect((await send(requestId)).ok, `sent again (${ctx.side})`).toBe(true);
      expect(await send(crypto.randomUUID()), `a second death (${ctx.side})`).toMatchObject({ ok: false, reason: 'failed', message: `${NAME} is dead already.` });
      expect(await lines(), `one line (${ctx.side})`).toBe(1);

      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'actors', id: hero.id }, 'character.die') });
      expect((await send(requestId)).ok, `sent again after the Undo (${ctx.side})`).toBe(true);
      expect(await rowOf(ctx, hero), `alive after the Undo (${ctx.side})`).toMatchObject({ status: 'active' });
    },
  },
];
