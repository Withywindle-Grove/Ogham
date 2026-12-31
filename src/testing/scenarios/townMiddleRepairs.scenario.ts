// What the middle review of the town found beside those who stay behind (stayersInGroup.scenario.ts): the pack's id of a place
// that its reader is not told, the places above for one who stays, and a rest whose room is lost.
// What needs one transaction, or a fault made by hand, is in supabase/tests/town-middle-repairs.test.ts. Every name is invented.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { clockTo, dawn, dusk, nightsOf } from './dawns.ts';
import { arrive, everything } from './heron.ts';
import { ask, leaveIt, shareWith, taken } from './inns.ts';
import { endTrip, go, leaveWithout } from './inTown.ts';
import { atTheMender, left, MEND, waiting } from './leftItems.ts';
import { ATTIC } from './living.ts';
import { atBed, gainsOf, rests, standingOf } from './rests.ts';
import type { Scenario } from './scenario.ts';
import type { Row } from './sceneBuilder.ts';
import { QUILL } from './services.ts';
import { eye, HEALER, inMarket, inTheMarket, TOWN } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of the middle repairs (…_town_middle_repairs.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const night = (n: number) => [dawn(n), 'night', 1];
const fullDay = (n: number) => [dawn(n), 'day', '1d4'];

export const scenarios: Scenario[] = [
  {
    says: "an item left at a place gives its owner the pack's id of that place, and of the service there, only while the place is named to them; the item is read all the same",
    mirrors: { rule: 'public.left_items_for_players in supabase/migrations/20270102001620_town_last_repairs.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const m = await atTheMender(ctx);
      const map = await ctx.build.item(m.h.wren, { name: 'Torn map' });
      await left(ctx, 'playerA', m, map.id);
      const read = async () => (await waiting(ctx, m))!.map((t) => [t.item, t.key, t.ref]);
      expect(await read(), ctx.side).toEqual([['Torn map', QUILL.key, MEND]]);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      await eye(ctx, m, QUILL, false);
      // The app reads no id as ''.
      expect(await read(), `its name is shut (${ctx.side})`).toEqual([['Torn map', '', '']]);
      await eye(ctx, m, QUILL, true);
      expect(await read(), `and open again (${ctx.side})`).toEqual([['Torn map', QUILL.key, MEND]]);
    },
  },
  {
    says: "the places visited by one who stays name above them what the party knew before it left (twn-84), as the player who travels reads it",
    mirrors: mirrors('private.visited_places'),
    async run(ctx) {
      const locations = inMarket().map((l): Row => (l.id === 'leech-house' ? { ...l, gm: { text: { blocks: [{ id: 'jars', p: 'Jars of leeches line the wall.' }] } } } : l));
      const m = await inTheMarket(ctx, { locations });
      const house = await m.h.place('leech-house');
      // The party was at the house and in the town, so it knows both.
      await arrive(ctx, house);
      await arrive(ctx, m.market);
      await endTrip(ctx, m);
      await eye(ctx, m, HEALER, true);
      await ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: house.id, group: 1, rowId: 'jars' });
      await go(ctx, 'gm', m, [m.h.wren, m.h.ash], HEALER);
      const aboveIt = async (who: 'playerA' | 'playerB') =>
        (await everything(ctx, who, m.h)).visited_place_names.filter((r) => r.place_id === house.id).map((r) => (r.above as Row[]).map((a) => a.name));
      expect([await aboveIt('playerA'), await aboveIt('playerB')], `in the town together (${ctx.side})`).toEqual([[[TOWN]], [[TOWN]]]);
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      expect(await aboveIt('playerA'), `Wren stays (${ctx.side})`).toEqual([[TOWN]]);
      expect(await aboveIt('playerB'), `Ash travels (${ctx.side})`).toEqual([[TOWN]]);
    },
  },
  {
    says: 'a rest whose room is lost at dusk goes on, but the nights after it give nothing until there is a room again; the full day still gives what its end gives',
    mirrors: mirrors('private.dawn_rest'),
    async run(ctx) {
      const m = await atBed(ctx, { coins: {} });
      const id = await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(1));
      expect(await gainsOf(ctx, m), `the night is due, and was slept (${ctx.side})`).toEqual([night(1)]);
      await clockTo(ctx, m, dawn(2));
      expect((await nightsOf(ctx, m)).map((n) => (n as unknown[])[2]), ctx.side).toEqual(['due', 'lost']);
      expect([await gainsOf(ctx, m), await standingOf(ctx, id)], ctx.side).toEqual([[night(1), fullDay(2)], [dawn(2), 'over', dawn(2)]]);

      // The nights paid ahead run out in the same way, and a new room gives a bed again.
      const next = await atBed(ctx, { room: false });
      await taken(ctx, 'playerA', await ask(ctx, next, ATTIC), { pay: 'inAdvance', nights: 1 });
      await clockTo(ctx, next, dawn(0) + 12 * 3600);
      const long = await rests(ctx, next, 'day');
      await clockTo(ctx, next, dusk(1));
      expect(await gainsOf(ctx, next), `the last night paid for (${ctx.side})`).toEqual([night(1)]);
      await taken(ctx, 'playerA', await ask(ctx, next, ATTIC));
      await clockTo(ctx, next, dawn(2));
      expect([await gainsOf(ctx, next), (await standingOf(ctx, long))[1]], ctx.side).toEqual([[night(1), night(2), fullDay(2)], 'over']);
    },
  },
  {
    says: "one who shares a room that is lost has no bed either; one who leaves the room by their own choice rests on",
    mirrors: mirrors('private.dawn_rest'),
    async run(ctx) {
      const m = await atBed(ctx, { coins: {} });
      const [attic] = await ctx.stored('town_rooms', { actor_id: m.h.wren.id });
      await shareWith(ctx, 'playerA', m.h.wren, String(attic!.id), [m.h.ash]);
      await clockTo(ctx, m, dawn(1));
      await rests(ctx, m, 'sleep', 'playerB', m.h.ash);
      await clockTo(ctx, m, dawn(2));
      expect(await gainsOf(ctx, m, m.h.ash), `the room was lost at dusk (${ctx.side})`).toEqual([]);

      const other = await atBed(ctx);
      const [room] = await ctx.stored('town_rooms', { actor_id: other.h.wren.id });
      await shareWith(ctx, 'playerA', other.h.wren, String(room!.id), [other.h.ash]);
      await rests(ctx, other, 'sleep', 'playerB', other.h.ash);
      await leaveIt(ctx, 'playerB', other.h.ash, String(room!.id));
      await clockTo(ctx, other, dawn(1));
      expect(await gainsOf(ctx, other, other.h.ash), `they left by choice (${ctx.side})`).toEqual([night(1)]);
    },
  },
];
