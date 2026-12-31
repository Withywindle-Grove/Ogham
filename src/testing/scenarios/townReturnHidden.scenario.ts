// The leaks of one who stayed (#2683; twn-84; hard rule 5): while the party is away nothing new of the trip reaches that
// player, by any read, the log and an Undo with it; and after the return, nothing that was one player's own or the GM's.
// The world: returns.ts. Every name is invented.
import { expect } from 'vitest';
import { addToPartyXp, ENCOUNTER_FROM, loadPartyXpLines } from '../../modules/characters/partyXp.ts';
import { meetEncounter } from '../../modules/expedition/encounterPlay.ts';
import { moveOn } from './heron.ts';
import { leaveWithout } from './inTown.ts';
import { allRead, backTo, check, GATE, homeFromTheGate, HUT, newestTrip, NOTE, onTheWay, OPEN_CHECK, refOf, show, toTheHut, trail, undoTrip, wayRead } from './returns.ts';
import { leaksIn, logRead, newestLine, type Scenario, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2683 (…_town_2683_dawn_and_stayed.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2683-dawn-and-stayed.test.ts' });
const NOTHING = { lines: [], notes: [], noteLines: 0, results: [] };

export const scenarios: Scenario[] = [
  {
    says: 'while the party is away, the one who stayed reads nothing new of the trip: no place, no word, no line of its days and votes, no note on them and no result, by any read; the one who travels reads all of it',
    mirrors: mirrors('private.trail_until, private.trip_told, private.check_result_untold'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const before = await trail(ctx, 'playerB', m);
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      const NEW = [...HUT, NOTE, OPEN_CHECK];
      expect(leaksIn(await allRead(ctx, 'playerA', m), NEW), `the one who travels (${ctx.side})`).toEqual(NEW);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [...NEW, m.hut.id]), `the one who stays (${ctx.side})`).toEqual([]);
      expect(await wayRead(ctx, 'playerB', m), `no line, note or result (${ctx.side})`).toEqual(NOTHING);
      expect(await trail(ctx, 'playerB', m), `what they knew, and no more (${ctx.side})`).toEqual(before);

      // The party finds more at a place that both know: that is news of the trip too.
      await moveOn(ctx, m.h, m.gate, 1);
      await show(ctx, m, m.gate, 'knife');
      expect((await trail(ctx, 'playerA', m)).words, `the one who travels, at the gate again (${ctx.side})`).toHaveLength(3);
      expect(await trail(ctx, 'playerB', m), `a place they know, after the party was there again (${ctx.side})`).toEqual(before);
      expect(await trail(ctx, 'gm', m, 'playerB'), `the GM as the one who stays (${ctx.side})`).toEqual(before);
    },
  },
  {
    says: "after the return, what was one player's own or the GM's stays so: a suggestion of the one who travelled, and a secret result with its lines; and the one who stayed can undo no line of the trip",
    mirrors: mirrors('private.trip_told'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      await check(ctx, m, 'A knock below');
      await backTo(ctx, m, m.market);
      expect((await wayRead(ctx, 'playerA', m)).lines, `the one who travelled (${ctx.side})`).toEqual(['check_results', 'scene_suggestions', 'scene_votes', 'travel_groups']);
      const told = await wayRead(ctx, 'playerB', m);
      expect([told.lines, told.results], `the one who stayed: no suggestion, and the open result alone (${ctx.side})`).toEqual([['check_results', 'scene_votes', 'travel_groups'], [OPEN_CHECK]]);
      expect(leaksIn(await allRead(ctx, 'playerB', m), ['A knock below']), `the secret result (${ctx.side})`).toEqual([]);

      const campaignId = m.h.campaign.id;
      const line = (await logRead(ctx, 'playerB', campaignId)).events.find((e) => e.targetTable === 'scene_votes')!;
      await expect(ctx.undo('playerB', { campaignId, eventId: line.id }), ctx.side).rejects.toThrow();
      expect((await wayRead(ctx, 'playerA', m)).lines, `after the refused Undo (${ctx.side})`).toContain('scene_votes');
    },
  },
  {
    says: 'the Undo of a start brings nobody back from that trip: the one who stayed reads no line, note or result of it, then or after the next return; the one who went still does',
    mirrors: mirrors('private.trip_told, private.check_result_untold'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      await undoTrip(ctx, m, 'expedition.start');
      const SECRET = [NOTE, OPEN_CHECK];
      expect(leaksIn(await allRead(ctx, 'playerA', m), SECRET), `the one who went (${ctx.side})`).toEqual(SECRET);
      expect(leaksIn(await allRead(ctx, 'playerB', m), SECRET), `the start undone (${ctx.side})`).toEqual([]);
      expect(await wayRead(ctx, 'playerB', m), `no line of it (${ctx.side})`).toEqual(NOTHING);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await backTo(ctx, m, m.market);
      expect(leaksIn(await allRead(ctx, 'playerB', m), SECRET), `after the next trip (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the XP of an encounter on the way waits for the one who stayed, as the encounter's answers do, and so does the Undo of it; after the return they read the row and its line; and the XP of a trip whose start was undone stays with those who went",
    mirrors: { rule: 'private.who_reads_party_xp, private.trip_untold_to and private.trip_told in supabase/migrations/20270102001620_town_last_repairs.sql', test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2278-who-is-in-it.test.ts' },
    async run(ctx) {
      for (const undone of [false, true]) {
        const m = await homeFromTheGate(ctx);
        const campaignId = m.h.campaign.id;
        await toTheHut(ctx, m);
        const card = await ctx.as('gm', meetEncounter, { campaignId, placeId: m.hut.id, pieces: [{ statBlockId: 'dock-thief', count: 2 }] });
        const from = { kind: ENCOUNTER_FROM, ref: card.id };
        const xp = await ctx.as('gm', addToPartyXp, { campaignId, source: 'foes', amount: 871, what: '2 × Weir ghost', from });
        const wrong = await ctx.as('gm', addToPartyXp, { campaignId, source: 'foes', amount: 13, what: 'Weir ghost, again', from });
        await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'party_xp_lines', id: wrong.id }, 'xp.addToParty') });
        // The rows, the lines of the log of the one that stands, and whether the one undone is in any of them.
        const reads = async (who: Who) => {
          const rows = (await ctx.read(who, (db) => loadPartyXpLines(db, campaignId)))!;
          const log = await logRead(ctx, who, campaignId);
          return [rows.filter((l) => l.id === xp.id).length, log.events.filter((e) => e.targetId === xp.id).length, leaksIn(JSON.stringify(rows) + log.all, ['Weir ghost, again']).length];
        };
        const of = `${undone ? 'the start undone' : 'back'} (${ctx.side})`;
        expect([await reads('playerA'), await reads('playerB'), await reads('gm')], `on the way, ${of}`).toEqual([[1, 1, 1], [0, 0, 0], [1, 1, 1]]);
        if (undone) await undoTrip(ctx, m, 'expedition.start');
        else await backTo(ctx, m, m.market);
        expect([await reads('playerA'), await reads('playerB')], of).toEqual([[1, 1, 1], undone ? [0, 0, 0] : [1, 1, 1]]);
      }
    },
  },
  {
    says: 'the Undo of End expedition, and a trip that ends at another place, keep the trip from the one who stayed; a new trip without them hides only itself',
    mirrors: mirrors('private.went_without, private.trip_ends_in, private.parted_since'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const before = await trail(ctx, 'playerB', m);
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      await backTo(ctx, m, m.market);
      expect(leaksIn(await allRead(ctx, 'playerB', m), HUT), `back (${ctx.side})`).toEqual(HUT);
      await undoTrip(ctx, m, 'expedition.end');
      expect(leaksIn(await allRead(ctx, 'playerB', m), [...HUT, NOTE, OPEN_CHECK, m.hut.id]), `the end undone (${ctx.side})`).toEqual([]);
      expect([await trail(ctx, 'playerB', m), await wayRead(ctx, 'playerB', m)], `as before the return (${ctx.side})`).toEqual([before, NOTHING]);

      await backTo(ctx, m, m.hut);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [...HUT, NOTE, OPEN_CHECK]), `it ended at the hut (${ctx.side})`).toEqual([]);
      await undoTrip(ctx, m, 'expedition.end');
      await backTo(ctx, m, m.market);
      const home = await trail(ctx, 'playerB', m);
      expect(home.places, `home (${ctx.side})`).toEqual(['Stilt Market', 'The Eel Hut', 'The Reed Gate']);

      const cellar = await m.h.place('cellar');
      await leaveWithout(ctx, m, m.h.ash, cellar);
      expect(leaksIn(await allRead(ctx, 'playerB', m), ['The Bell Cellar', cellar.id]), `the next trip (${ctx.side})`).toEqual([]);
      expect(await trail(ctx, 'playerB', m), `the trip they heard of stays (${ctx.side})`).toEqual(home);
      expect((await wayRead(ctx, 'playerB', m)).lines, `its lines too (${ctx.side})`).toEqual(['check_results', 'scene_votes', 'travel_groups']);
      expect((await ctx.stored('character_settlements', { actor_id: refOf(m.h.ash).id, undone: false })).length, `Ash stays with one row (${ctx.side})`).toBe(1);
      expect(await newestTrip(ctx, m), ctx.side).toBeTruthy();
      expect(GATE.every((word) => JSON.stringify(home).includes(word)), `the gate all along (${ctx.side})`).toBe(true);
    },
  },
];
