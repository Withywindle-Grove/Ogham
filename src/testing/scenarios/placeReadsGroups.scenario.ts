// A group's number is used again, and what an earlier group was shown, told or saw under it stays that group's (#1924;
// docs/specs/scene-build.md, SB3, SB14; hard rule 5): the places' own names and rules, the check, the map, the list of the
// places visited, and the Knowledge the GM shared. An Undo of the move gives a group its record back, and the party keeps
// its own when everyone is in it again. The reads themselves: placeReads.scenario.ts. The world: heron.ts.
import { expect } from 'vitest';
import { loadKnowledgeShares } from '../../modules/expedition/placeKnowledge.ts';
import { addPiece, showPiece } from '../../modules/expedition/placePlay.ts';
import { apart, arrive, atTheHeron, beenAt, cardKinds, everything, join, KNOWLEDGE, mappedGate, mirrors, moveOn, READS, ruleNames, share, show } from './heron.ts';
import { leaksIn, newestLine, readText, type Scenario } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    says: "what an earlier group of the same number was shown and where it went, by a row or an old piece, open nothing for the group that has the number now: not the place's own names and rules, not the encounter check or the map, not one place it visited",
    mirrors: mirrors('private.group_visits, private.regroup_record, private.place_shown, public.place_card_for_players, public.place_rules_for_players, public.encounter_check_for_players, public.map_for_players, public.visited_place_names'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const [gate, cellar, hut, crypt] = [await mappedGate(ctx, h), await h.place('cellar'), await h.place('hut'), await h.place('crypt')];
      const opened = async () => {
        const b = await everything(ctx, 'playerB', h);
        return { rules: ruleNames(b).length, check: b.encounter_check_for_players.length, map: b.map_for_players.length, been: beenAt(b), above: b.visited_place_names.flatMap((r) => r.above as unknown[]).length };
      };
      const card = async () => cardKinds(await everything(ctx, 'playerB', h)).map(([kind]) => kind);
      const [bare, whole] = [['here'], ['area', 'here', 'trail', 'trail']];

      // Ash's group sees an old piece of the gate, a row of the cellar, and the hut; then Ash is back in the party.
      const first = await arrive(ctx, gate, { group_number: other });
      const lamp = await ctx.as('gm', addPiece, { campaignId: h.campaign.id, placeId: gate.id, kind: 'description', text: 'A lamp swings on a nail.' });
      const atGate = { rules: 0, check: 0, map: 0, been: ['The Reed Gate'], above: 0 };
      expect([await card(), await opened()], `nothing shown yet (${ctx.side})`).toEqual([bare, atGate]);
      await ctx.as('gm', showPiece, { campaignId: h.campaign.id, row: { id: first.id }, piece: { id: lamp } });
      const byPiece = { rules: 5, check: 1, map: 1, been: ['The Reed Gate'], above: 2 };
      expect([await card(), await opened()], `the old piece alone (${ctx.side})`).toEqual([whole, byPiece]);
      // Back at the gate on a visit with no old piece shown: the one of the first visit keeps it open for this group.
      // (The visit is written here: the GM's own move starts a place with the pieces its last visit ended with, whoever
      // was there, place.backAt.)
      await arrive(ctx, gate, { group_number: other });
      expect([await card(), await opened()], `the same group comes back (${ctx.side})`).toEqual([whole, byPiece]);
      await show(ctx, h, gate, 'posts', other);
      await arrive(ctx, cellar, { group_number: other });
      await show(ctx, h, cellar, 'bell', other);
      await arrive(ctx, hut, { group_number: other });
      expect((await opened()).been, `where Ash's group has been (${ctx.side})`).toEqual(['The Bell Cellar', 'The Eel Hut', 'The Reed Gate']);
      await join(ctx, h, other, 1);

      // A new group takes the number: before it goes anywhere, and at the gate for the first time.
      expect(await apart(ctx, h), `the same number (${ctx.side})`).toBe(other);
      expect(await opened(), `the new group, nowhere yet (${ctx.side})`).toEqual({ rules: 0, check: 0, map: 0, been: [], above: 0 });
      await moveOn(ctx, h, gate, other);
      expect([await card(), await opened()], `the new group at the gate (${ctx.side})`).toEqual([bare, atGate]);

      // What it is shown itself, one place on, opens that place and still nothing of the earlier group's.
      await moveOn(ctx, h, crypt, other);
      await show(ctx, h, crypt, 'salt', other);
      const own = await everything(ctx, 'playerB', h);
      expect(cardKinds(own).map(([kind]) => kind), `its own row at the crypt (${ctx.side})`).toEqual(whole);
      expect(beenAt(own), `its own two places (${ctx.side})`).toEqual(['The Reed Gate', 'The Salt Crypt']);
      // The list of all places shown still goes by the number alone: #1969.
      const parts = Object.entries(own.scene.parts ?? {}).filter(([name]) => name !== 'known_places_campaign');
      const read = readText([READS.map((name) => own[name]), parts]);
      expect(leaksIn(read, ['Bell Cellar', 'Eel Hut', 'A lamp', 'Two posts', cellar.id, hut.id]), `nothing of the earlier group's (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'Knowledge shared with an earlier group of the same number reaches nobody of the group that has the number now, and the GM reads it as not shared; shared again, it comes',
    mirrors: mirrors('private.put_group_record_aside, private.regroup_record, public.knowledge_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const [gate, cellar] = [await h.place('gate'), await h.place('cellar')];
      const early = await share(ctx, h, 'shrine', true, other);
      await share(ctx, h, 'gate', true, other);
      await arrive(ctx, gate, { group_number: other });
      expect((await everything(ctx, 'playerB', h)).knowledge_for_players.map((r) => r.heading).sort(), `Ash's group reads both (${ctx.side})`).toEqual(['The gate keeper', 'The old bell']);
      await join(ctx, h, other, 1);

      // Wren splits off, takes the number, and comes to the same Area for the first time.
      expect(await apart(ctx, h, 'wren'), `the same number (${ctx.side})`).toBe(other);
      for (const place of [gate, cellar]) {
        await moveOn(ctx, h, place, other);
        const a = await everything(ctx, 'playerA', h);
        expect(cardKinds(a).map(([kind]) => kind), `a new group's card at ${place.name} (${ctx.side})`).toEqual(['here']);
        expect(a.knowledge_for_players, `a new group's Knowledge at ${place.name} (${ctx.side})`).toEqual([]);
        expect(leaksIn(a.all, KNOWLEDGE), `not one word of it at ${place.name} (${ctx.side})`).toEqual([]);
      }
      const shared = async () => (await ctx.read('gm', (db) => loadKnowledgeShares(db, h.campaign.id)))!.filter((s) => s.group === other && s.shared).map((s) => s.entryId);
      expect(await shared(), `the GM's eyes are shut for the new group (${ctx.side})`).toEqual([]);
      const eye = await newestLine(ctx, { campaignId: h.campaign.id, table: 'knowledge_shares', id: String(early) }, 'placeKnowledge.eye');
      await expect(ctx.undo('gm', { campaignId: h.campaign.id, eventId: eye }), `the earlier group's share is past Undo (${ctx.side})`).rejects.toThrow('That was already undone.');
      await share(ctx, h, 'shrine', true, other);
      expect(await shared(), `shared with the new group itself (${ctx.side})`).toEqual(['shrine']);
      expect((await everything(ctx, 'playerA', h)).knowledge_for_players.map((r) => r.heading), `it comes (${ctx.side})`).toEqual(['The old bell']);
    },
  },
  {
    says: 'a Join up undone gives a group back where it has been and the Knowledge shared with it, nothing that others were told under its number in between and only the last of their places, where the number stands; it writes no log line of its own',
    mirrors: mirrors('private.regroup_record, private.put_group_record_aside, private.knowledge_share_rules'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const other = await apart(ctx, h);
      const [gate, cellar, hut] = [await h.place('gate'), await h.place('cellar'), await h.place('hut')];
      const now = async () => {
        const b = await everything(ctx, 'playerB', h);
        return { been: beenAt(b), known: b.knowledge_for_players.map((r) => r.heading).sort(), rules: ruleNames(b).length };
      };
      await share(ctx, h, 'gate', true, other);
      await arrive(ctx, gate, { group_number: other });
      await show(ctx, h, gate, 'posts', other);
      const own = await now();
      expect(own, `Ash's group (${ctx.side})`).toEqual({ been: ['The Reed Gate'], known: ['The gate keeper'], rules: 5 });
      await join(ctx, h, other, 1);
      const joined = await newestLine(ctx, { campaignId: h.campaign.id, table: 'party_group_members', id: h.ash.id }, 'party.joinUp');

      // Wren has the number for a while, and joins the party again.
      expect(await apart(ctx, h, 'wren'), `the same number (${ctx.side})`).toBe(other);
      await moveOn(ctx, h, hut, other);
      await moveOn(ctx, h, cellar, other);
      await share(ctx, h, 'shrine', true, other);
      await join(ctx, h, other, 1);

      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: joined });
      // The group stands where its number stood last, so that one place is named; not the hut, nor what Wren was told.
      const back = await everything(ctx, 'playerB', h);
      expect(beenAt(back), `Ash's group again (${ctx.side})`).toEqual(['The Bell Cellar', 'The Reed Gate']);
      expect(leaksIn(back.all, ['Eel Hut', hut.id, 'old bell', 'rang for']), `nothing of Wren's (${ctx.side})`).toEqual([]);
      await moveOn(ctx, h, gate, other);
      expect(await now(), `at the gate again, as it was (${ctx.side})`).toEqual({ ...own, been: ['The Bell Cellar', 'The Reed Gate'] });
      const lines = await ctx.stored('events', { campaign_id: h.campaign.id, target_table: 'knowledge_shares' });
      expect(lines.map((l) => l.type), `the GM's two taps, and nothing the moves wrote (${ctx.side})`).toEqual(['placeKnowledge.eye', 'placeKnowledge.eye']);
    },
  },
  {
    says: 'the rest of the party joins the group that split off: together again they are the party, and it has lost nothing it was shown, shared or visited',
    mirrors: mirrors('private.regroup_record'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const [hut, gate] = [await h.place('hut'), await mappedGate(ctx, h)];
      const now = async () => {
        const a = await everything(ctx, 'playerA', h);
        return { card: cardKinds(a), known: a.knowledge_for_players.map((r) => r.heading), rules: ruleNames(a), check: a.encounter_check_for_players.length, map: a.map_for_players.length, been: beenAt(a) };
      };
      await arrive(ctx, hut);
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      await share(ctx, h, 'gate');
      const party = await now();
      expect([party.known, party.rules.length, party.check, party.map, party.been], `the party at the gate (${ctx.side})`).toEqual([['The gate keeper'], 5, 1, 1, ['The Eel Hut', 'The Reed Gate']]);
      const other = await apart(ctx, h);
      await join(ctx, h, 1, other);
      const [wren] = await ctx.stored('party_group_members', { actor_id: h.wren.id });
      expect(Number(wren!.group_number), `everyone is the party again (${ctx.side})`).toBe(1);
      expect(await now(), `and it kept its record (${ctx.side})`).toEqual(party);
    },
  },
];
