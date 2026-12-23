// A group's number is used again (#1924). Francis ruled that the number keeps its history: a player who joins a group
// number reads what it was shown, by design (gk-1, docs/design/rulings/dec-morning-2026-11-15.md), the names of the places
// it visited too ("Keep all five", 2026-12-22, #1663). A shared section of Knowledge reaches the group it was shared for,
// not the rest of the party (ppf-3, docs/design/rulings/p4-p2-flags-2026-11-20.md). Only the rows of the book's text are
// put aside for a new group (#1657). The reads themselves: placeReads.scenario.ts. The world: heron.ts.
import { expect } from 'vitest';
import { loadKnowledgeShares } from '../../modules/expedition/placeKnowledge.ts';
import { addPiece, showPiece } from '../../modules/expedition/placePlay.ts';
import { apart, arrive, atTheHeron, beenAt, cardKinds, everything, join, KNOWLEDGE, mappedGate, mirrors, moveOn, ruleNames, share, show } from './heron.ts';
import { leaksIn, type Scenario } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    says: "a group that takes a number used before reads the Knowledge shared under it, the places it visited and what its old pieces opened, but not a row of the book's text an earlier group was shown; the party reads nothing shared with that number alone",
    mirrors: mirrors('private.group_visits, private.place_shown, public.knowledge_for_players, public.place_card_for_players, public.place_rules_for_players, public.encounter_check_for_players, public.map_for_players, public.visited_place_names'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const [gate, cellar, hut] = [await mappedGate(ctx, h), await h.place('cellar'), await h.place('hut')];

      // Ash's group is shown an old piece of the gate and told of its keeper, sees a row of the cellar, and joins the party.
      const first = await arrive(ctx, gate, { group_number: other });
      const lamp = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: gate.id, kind: 'description', text: 'A lamp swings on a nail.' });
      const opened = async (who: 'playerA' | 'playerB') => {
        const reads = await everything(ctx, who, h);
        return { card: cardKinds(reads).map(([kind]) => kind), rules: ruleNames(reads).length, check: reads.encounter_check_for_players.length, map: reads.map_for_players.length };
      };
      expect(await opened('playerB'), `nothing shown yet (${ctx.side})`).toEqual({ card: ['here'], rules: 0, check: 0, map: 0 });
      await ctx.as('gm', showPiece, { campaignId: h.campaign.id, row: { id: first.id }, piece: { id: lamp } });
      const whole = { card: ['area', 'here', 'trail', 'trail'], rules: 5, check: 1, map: 1 };
      expect(await opened('playerB'), `the old piece alone (${ctx.side})`).toEqual(whole);
      await share(ctx, h, 'gate', true, other);
      await arrive(ctx, cellar, { group_number: other });
      await show(ctx, h, cellar, 'bell', other);
      expect((await everything(ctx, 'playerB', h)).all, `its own row (${ctx.side})`).toContain('cracked bell');
      await join(ctx, h, other, 1);

      // The party at the same gate: nothing the number was shown or told.
      await arrive(ctx, gate);
      for (const who of ['playerA', 'playerB'] as const) {
        const party = await everything(ctx, who, h);
        expect(leaksIn(party.all, [...KNOWLEDGE, 'A lamp', 'cracked bell', 'Bell Cellar']), `the party, ${who} (${ctx.side})`).toEqual([]);
      }
      await arrive(ctx, hut);

      // Wren sets off, and has the number now.
      expect(await apart(ctx, h, 'wren'), `the same number (${ctx.side})`).toBe(other);
      await moveOn(ctx, h, gate, other);
      expect(await opened('playerA'), `the gate, as the number had it (${ctx.side})`).toEqual(whole);
      const at = async () => everything(ctx, 'playerA', h);
      expect((await at()).knowledge_for_players.map((r) => r.heading), `the Knowledge shared under it (${ctx.side})`).toEqual(['The gate keeper']);
      const shared = (await ctx.read('gm', (db) => loadKnowledgeShares(db, h.campaign.id)))!.filter((s) => s.shared).map((s) => [s.group, s.entryId]);
      expect(shared, `and the GM's eye says so (${ctx.side})`).toEqual([[other, 'gate']]);
      expect(beenAt(await at()), `the places visited under it (${ctx.side})`).toEqual(expect.arrayContaining(['The Bell Cellar', 'The Reed Gate']));

      // The cellar's row was the earlier group's own: the place is open again only when the GM shows it to this one.
      await moveOn(ctx, h, cellar, other);
      const below = await at();
      expect(cardKinds(below).map(([kind]) => kind), `the cellar, nothing shown to this group (${ctx.side})`).toEqual(['here']);
      expect(leaksIn(below.all, ['cracked bell', 'Peal it']), `nor a word of the row (${ctx.side})`).toEqual([]);
    },
  },
];
