// What the review of #2683 found beside the first leak tests (twn-84; hard rule 5): what is written about a trip later, or by
// another way than its own lines: a note on an old line, the words shown for a check, a result after the trip ended somewhere
// else, a new name, a group's number used again, and a player with one character on each side. The world: returns.ts. Every
// name is invented.
import { expect } from 'vitest';
import { addNote } from '../../core/notes.ts';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { editPlace, type Place } from '../../modules/expedition/placePlay.ts';
import { recordCheck, showCheckWords } from '../../modules/expedition/reminderPlay.ts';
import { startTravelDay } from '../../modules/expedition/travelPlay.ts';
import { leaveWith, leaveWithout } from './inTown.ts';
import { allRead, backTo, check, clockTo, homeFromTheGate, NOTE, onTheWay, refOf, toTheHut, trail, undoTrip, wayRead } from './returns.ts';
import { leaksIn, logRead, newestLine, type Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2683 (…_town_2683_dawn_and_stayed.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2683-dawn-and-stayed.test.ts' });
const HOUR = 3600;

export const scenarios: Scenario[] = [
  {
    says: 'a note written on a later trip, on a line that the one who stayed has heard of, waits for the next return as the trip does',
    mirrors: mirrors('private.trip_note_told'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const campaignId = m.h.campaign.id;
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      await backTo(ctx, m, m.market);
      const [days] = await ctx.stored('travel_groups', { campaign_id: campaignId, group_number: 1 });
      const dayLine = await newestLine(ctx, { campaignId, table: 'travel_groups', id: String(days!.id) }, 'travel.dayStart');
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      const LATER = 'The weir path ends at the cellar.';
      await ctx.as('gm', addNote, { campaignId, text: LATER, annotatesEventId: dayLine });
      expect(leaksIn(await allRead(ctx, 'playerA', m), [NOTE, LATER]), `the one who travels (${ctx.side})`).toEqual([NOTE, LATER]);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [NOTE, LATER]), `the one who stays: the old note alone (${ctx.side})`).toEqual([NOTE]);
      await backTo(ctx, m, m.market);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [NOTE, LATER]), `after the return (${ctx.side})`).toEqual([NOTE, LATER]);
    },
  },
  {
    says: 'the words that the GM shows for a check of the trip reach the one who stayed with the return, by no read before it, and go again with the Undo of the end',
    mirrors: mirrors('public.revealed_words, private.event_readable'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const campaignId = m.h.campaign.id;
      await toTheHut(ctx, m);
      const WORDS = 'Something heavy turns over under the hut.';
      const { id } = await ctx.as('gm', recordCheck, { campaignId, record: { checkKey: 'gm:listen', name: 'A turning', source: 'gm', outcome: 'hit', modifiers: [], secret: true } });
      await ctx.as('gm', showCheckWords, { campaignId, resultId: id, words: WORDS });
      const reads = async (who: 'playerA' | 'playerB') => leaksIn(await allRead(ctx, who, m), [WORDS]);
      expect([await reads('playerA'), await reads('playerB')], `on the way (${ctx.side})`).toEqual([[WORDS], []]);
      await backTo(ctx, m, m.market);
      expect(await reads('playerB'), `after the return (${ctx.side})`).toEqual([WORDS]);
      await undoTrip(ctx, m, 'expedition.end');
      expect(await reads('playerB'), `the end undone (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'after a trip that ended in another town, a check there reaches the one who stayed neither at once nor by the dawn that opens it for the others',
    mirrors: mirrors('private.check_result_untold_to, private.dawn_results'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const den = await m.h.place('shrine', { settlement: { size: 'Village' } });
      await leaveWithout(ctx, m, m.h.ash, den);
      await backTo(ctx, m, den);
      const results = async () => [(await wayRead(ctx, 'playerA', m)).results, (await wayRead(ctx, 'playerB', m)).results];
      await check(ctx, m, 'Bells at the den', { secret: false });
      await check(ctx, m, 'A knock below');
      expect(await results(), `at once (${ctx.side})`).toEqual([['Bells at the den'], []]);
      await clockTo(ctx, m, 7 * HOUR);
      expect(await results(), `after the dawn (${ctx.side})`).toEqual([['A knock below', 'Bells at the den'], []]);
      expect(leaksIn(await allRead(ctx, 'playerB', m), ['A knock below', 'Bells at the den']), `by any read (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a place that both know and that gets another name on the trip keeps its old one for the one who stays, until the return',
    mirrors: mirrors('private.place_called'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const before = await trail(ctx, 'playerB', m);
      await toTheHut(ctx, m);
      const [row] = await ctx.stored('places', { id: m.gate.id });
      const NEW = 'The gate of the drowned';
      await ctx.as('gm', editPlace, { campaignId: m.h.campaign.id, place: { id: m.gate.id, version: Number(row!.version), playersName: '', description: String(row!.description ?? '') } as Place, playersName: NEW });
      expect((await trail(ctx, 'playerA', m)).places, `the one who travels (${ctx.side})`).toContain(NEW);
      expect(await trail(ctx, 'playerB', m), `the one who stays (${ctx.side})`).toEqual(before);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [NEW]), `by any read (${ctx.side})`).toEqual([]);
      await backTo(ctx, m, m.market);
      expect((await trail(ctx, 'playerB', m)).places, `after the return (${ctx.side})`).toContain(NEW);
    },
  },
  {
    says: 'the one who stayed hears of the group that came back, whatever group they are in later: never the lines of others who split off on the way, also when their number is used again',
    mirrors: mirrors('private.trip_group'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const campaignId = m.h.campaign.id;
      const sedge = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Sedge of the Sluice' });
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      const who = (c: typeof sedge) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });
      const two = Number(await ctx.as('playerA', chooseGroup, { character: who(sedge), group: null }));
      await ctx.as('gm', startTravelDay, { campaignId, group: two, day: 1, total: 2, pace: 'foot', gmPerDay: null });
      const days = await ctx.stored('travel_groups', { campaign_id: campaignId });
      const heard = async (reader: 'playerA' | 'playerB') => {
        const { events } = await logRead(ctx, reader, campaignId);
        return [1, two].map((n) => events.some((e) => days.some((d) => Number(d.group_number) === n && d.id === e.targetId)));
      };
      await ctx.as('gm', joinUp, { campaignId, together: true, from: two, into: 1 });
      expect([await heard('playerA'), await heard('playerB')], `on the way (${ctx.side})`).toEqual([[true, true], [false, false]]);
      await backTo(ctx, m, m.market);
      expect(await heard('playerB'), `after the return: the group that came back (${ctx.side})`).toEqual([true, false]);
      expect(await ctx.as('playerB', chooseGroup, { character: who(m.h.ash), group: null }), `the number is used again (${ctx.side})`).toBe(two);
      expect(await heard('playerB'), `under that number (${ctx.side})`).toEqual([true, false]);
    },
  },
  {
    says: 'a player with one character on the trip and one in the town reads the trip; a player whose characters all stay reads none of it, a hireling among them or not',
    mirrors: mirrors('private.trail_until, private.check_result_untold_to'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      const before = await trail(ctx, 'playerB', m);
      await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Tansy the porter', kind: 'hireling' });
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      expect(await trail(ctx, 'playerB', m), `with a hireling (${ctx.side})`).toEqual(before);
      expect((await wayRead(ctx, 'playerB', m)).results, `and no result (${ctx.side})`).toEqual([]);
      await backTo(ctx, m, m.market);

      const rook = await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Rook of the Sluice' });
      await leaveWith(ctx, m, [m.h.wren, rook], m.hut);
      await check(ctx, m, 'Owls at noon', { secret: false });
      expect((await wayRead(ctx, 'playerB', m)).results, `one of theirs is there (${ctx.side})`).toContain('Owls at noon');
      expect(refOf(rook).ownerUserId, ctx.side).toBe(refOf(m.h.ash).ownerUserId);
    },
  },
];
