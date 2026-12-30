// A section of a place's Knowledge the GM shares is everyone's in the campaign (Francis, 2026-12-23: "Everyone in the
// campaign"; it replaces ppf-3 for these sections): one share opens it for every player, also in a group that is
// elsewhere, and taking it back closes it for all. A player who does not know the place it belongs to reads its heading
// and words, never that place's name, nor a sign of it in any other read (hard rule 5). The world: heron.ts.
import { expect } from 'vitest';
import { loadKnowledgeShares, shareOf } from '../../modules/expedition/placeKnowledge.ts';
import { apart, arrive, atTheHeron, everything, KNOWLEDGE, mirrors, share, show, type Heron } from './heron.ts';
import { leaksIn, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const BELL = ['The old bell', 'It rang for the drowned.'];
/** What a person reads of the Knowledge shared: whose place it is told as, its heading, its words. */
const told = async (ctx: ScenarioContext, h: Heron, who: Who, asPlayer?: Who) => (await everything(ctx, who, h, asPlayer)).knowledge_for_players.map((r) => [r.place_name, r.heading, r.body]);

export const scenarios: Scenario[] = [
  {
    says: "a section shared on one group's page is read by every player, in a group elsewhere or nowhere yet, who gets its words and nothing that tells of a place they do not know; taken back on any group's page it is gone for all, and Undo opens it for all",
    mirrors: mirrors('public.knowledge_for_players, public.set_knowledge_share'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const [gate, hut] = [await h.place('gate'), await h.place('hut')];
      await arrive(ctx, gate);
      const eye = async () => {
        const shares = (await ctx.read('gm', (db) => loadKnowledgeShares(db, h.campaign.id)))!;
        return shareOf(shares, { packId: h.packId, entryId: 'shrine', sectionAt: 0 }) !== null;
      };
      expect(await eye(), `the GM's eye, shut (${ctx.side})`).toBe(false);
      const shareId = String(await share(ctx, h, 'shrine'));
      expect(await eye(), `the GM's eye, open (${ctx.side})`).toBe(true);
      expect(await told(ctx, h, 'playerA'), `the group there (${ctx.side})`).toEqual([['The Reed Gate', ...BELL]]);

      // Ash's group is nowhere yet, then at a hut that has nothing to do with the shrine: the words, and no place's name.
      const unknown = ['Reed Gate', 'Drowned Shrine', 'sunken roof', 'Grey Fen', '"shrine"', '"gate"', '"fen"', gate.id];
      for (const where of ['nowhere', 'at the hut']) {
        if (where === 'at the hut') await arrive(ctx, hut, { group_number: other });
        const b = await everything(ctx, 'playerB', h);
        expect(b.knowledge_for_players, `the other group, ${where} (${ctx.side})`).toMatchObject([{ group_number: other, place_name: '', heading: BELL[0], body: BELL[1] }]);
        expect(leaksIn(b.all, unknown), `and no place they do not know, ${where} (${ctx.side})`).toEqual([]);
      }
      expect(await told(ctx, h, 'gm', 'playerB'), `the GM as Player B (${ctx.side})`).toEqual([['', ...BELL]]);
      expect(await told(ctx, h, 'outsider'), `an outsider (${ctx.side})`).toEqual([]);

      // One eye for the campaign: shared again on the other group's page it is the same share; taken back there, all lose it.
      expect(await share(ctx, h, 'shrine', true, other), `the same share (${ctx.side})`).toBe(shareId);
      expect(await ctx.stored('knowledge_shares', { campaign_id: h.campaign.id }), `one row (${ctx.side})`).toHaveLength(1);
      await share(ctx, h, 'shrine', false, other);
      expect(await eye(), `the GM's eye, shut again (${ctx.side})`).toBe(false);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await everything(ctx, who, h)).all, KNOWLEDGE), `taken back, ${who} (${ctx.side})`).toEqual([]);
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'knowledge_shares', id: shareId }, 'placeKnowledge.share') });
      expect([await told(ctx, h, 'playerA'), await told(ctx, h, 'playerB')], `Undo (${ctx.side})`).toEqual([[['The Reed Gate', ...BELL]], [['', ...BELL]]]);

      // Once Ash's group knows the shrine by what players call it, the section comes under that name, at the hut too.
      await arrive(ctx, gate, { group_number: other });
      await show(ctx, h, gate, 'posts', other);
      await arrive(ctx, hut, { group_number: other });
      expect(await told(ctx, h, 'playerB'), `a place they know (${ctx.side})`).toEqual([['A sunken roof', ...BELL]]);

      // With no group left at a place that holds it, nobody reads it, as before.
      await arrive(ctx, hut);
      expect([await told(ctx, h, 'playerA'), await told(ctx, h, 'playerB')], `everyone has left (${ctx.side})`).toEqual([[], []]);
    },
  },
];
