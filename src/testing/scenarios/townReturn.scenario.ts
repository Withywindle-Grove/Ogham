// One who stayed in a town, when the party comes back (#2683; twn-84): with the group again as soon as its expedition has
// ended there, reading what the group reads of the trip; and the trail over a place's name, which works all along with what
// they knew. The leaks: townReturnHidden.scenario.ts. The world: returns.ts. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow } from '../../modules/expedition/bookRowShows.ts';
import { moveOn } from './heron.ts';
import { go, leaveWithout, seen } from './inTown.ts';
import { allRead, backTo, GATE, homeFromTheGate, HUT, NOTE, onTheWay, OPEN_CHECK, show, toTheHut, trail, undoTrip, wayRead } from './returns.ts';
import { leaksIn, type Scenario } from './scenario.ts';
import { eye, inMarket, SMITHY, TOWN } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2683 (…_town_2683_dawn_and_stayed.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2683-dawn-and-stayed.test.ts' });

export const scenarios: Scenario[] = [
  {
    says: "the party comes back and its expedition ends in the town: the one who stayed reads its places, its words, its days and votes, the note on them and the open result, as the one who travelled does",
    mirrors: mirrors('private.went_without, private.trip_told'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      await toTheHut(ctx, m);
      await onTheWay(ctx, m);
      // In the town, and not ended yet: still the party's own.
      await moveOn(ctx, m.h, m.market, 1);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [...HUT, NOTE, OPEN_CHECK]), `there, before the end (${ctx.side})`).toEqual([]);
      await backTo(ctx, m, m.market);
      expect(await trail(ctx, 'playerB', m), `the trail (${ctx.side})`).toEqual(await trail(ctx, 'playerA', m));
      expect(leaksIn(await allRead(ctx, 'playerB', m), [...HUT, NOTE, OPEN_CHECK]), `the trip (${ctx.side})`).toEqual([...HUT, NOTE, OPEN_CHECK]);
      const [mine, theirs] = [await wayRead(ctx, 'playerB', m), await wayRead(ctx, 'playerA', m)];
      expect(mine, `its lines (${ctx.side})`).toEqual({ ...theirs, lines: theirs.lines.filter((t) => t !== 'scene_suggestions') });
      expect(await seen(ctx, 'playerB', m), `both are in the town (${ctx.side})`).toEqual({ wren: null, ash: null });

      // The next trip goes with everyone.
      await leaveWithout(ctx, m, { ...m.h.ash, id: 'nobody' }, m.gate);
      expect((await trail(ctx, 'playerB', m)).places, `on the way together (${ctx.side})`).toEqual([TOWN, HUT[0], GATE[0]].sort());
      expect((await wayRead(ctx, 'playerB', m)).lines, `the lines of the trip before (${ctx.side})`).toEqual(mine.lines);
    },
  },
  {
    says: "the trail works for the one who stays, at the town's own page and at a place in it: the places the party knew when it left, with the words that were open there, and a place of the town once",
    mirrors: mirrors('private.visited_places, public.scene_place_rows, private.place_shown_before'),
    async run(ctx) {
      const lamps = { id: 'lamps', p: 'Lamps hang from every stilt.' };
      const locations = inMarket().map((l) => (l.id === 'reed-smithy' ? { ...l, gm: { text: { blocks: [{ id: 'coals', p: 'The coals are banked.' }] } } } : l));
      const m = await homeFromTheGate(ctx, { text: [lamps], locations });
      const smithy = await m.h.place('reed-smithy');
      await show(ctx, m, m.market, 'lamps');
      await show(ctx, m, smithy, 'coals');
      await eye(ctx, m, SMITHY, true);
      const before = await trail(ctx, 'playerB', m);
      expect(before, `at home (${ctx.side})`).toEqual({ places: [TOWN, GATE[0]].sort(), words: [lamps.p, GATE[1]].sort() });
      await toTheHut(ctx, m);
      const { places, words } = await trail(ctx, 'playerB', m);
      expect(places, `the places (${ctx.side})`).toEqual(before.places);
      // The town's own words come with the town for one who is there (private.town_rows), so not a second time here.
      expect(words, `the words of the road (${ctx.side})`).toEqual([GATE[1]]);
      expect(leaksIn(await allRead(ctx, 'playerB', m), [lamps.p]), `the town's words, still read (${ctx.side})`).toEqual([lamps.p]);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      const there = await trail(ctx, 'playerB', m);
      expect([there.places, there.words], `from the smithy (${ctx.side})`).toEqual([[GATE[0], SMITHY.name, TOWN].sort(), [GATE[1]]]);

      // What the GM closes is closed for them too.
      await ctx.as('gm', hideBookRow, { campaignId: m.h.campaign.id, placeId: m.gate.id, group: 1, rowId: 'posts' });
      expect((await trail(ctx, 'playerB', m)).words, `closed since (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'the Undo of the start brings the one who stayed back to the group, and a start undone after the return leaves the trip before it told',
    mirrors: mirrors('private.parted_since'),
    async run(ctx) {
      const m = await homeFromTheGate(ctx);
      await toTheHut(ctx, m);
      await backTo(ctx, m, m.market);
      const home = await trail(ctx, 'playerB', m);
      await leaveWithout(ctx, m, m.h.ash, m.gate);
      await undoTrip(ctx, m, 'expedition.start');
      expect(await trail(ctx, 'playerB', m), `the second start undone (${ctx.side})`).toEqual(home);
      expect(home, `as the one who travelled (${ctx.side})`).toEqual(await trail(ctx, 'playerA', m));
    },
  },
];
