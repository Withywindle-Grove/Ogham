// What a room and a meal at an inn tell, and whom (#2269; docs/specs/town.md, L9 and L15; twn-35): the character's player
// and the GM alone; and what players never learn of an inn: one that nobody named, a special line whose eye is shut, a
// thing whose name is kept. The world: inns.ts. Every name is invented.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { buyerOf } from './buying.ts';
import { ask, atTheInn, CELLAR_ROOM, eat, gmInn, innFor, innLines, type Inns, NO_ITEM_DISH, NO_ITEM_ROOM, NO_ITEM_WORDS, REST, SPECIAL_WORDS, taken, TAVERN, TOAD, TOAD_WORDS, undoAt } from './inns.ts';
import { everything } from './heron.ts';
import { everyTownRead, go } from './inTown.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2269 (…_town_2269_rooms.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2269-rooms.test.ts' });

const withoutTick = (read: string): string => JSON.stringify(JSON.parse(read, (key, value: unknown) => (key === 'tick' ? undefined : value)));
/** Everything a person's device can ask for: the Scene, the town, the log, the tables, and each inn for each character. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Inns): Promise<string[]> => [
  withoutTick((await everything(ctx, who, m.h)).all),
  withoutTick(`[${(await everyTownRead(ctx, who, m)).replace(/([}\]])(?=[[{])/, '$1,')}]`),
  (await logRead(ctx, who, m.h.campaign.id)).all,
  await ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const tables = await Promise.all((['town_rooms', 'events', 'purses', 'messages', 'requests', 'place_row_shows', 'campaign_clocks'] as const).map(async (table) => (await db.from(table as 'events').select('*').eq('campaign_id', campaign)).data));
    const inns: unknown[] = [];
    for (const at of [REST, TAVERN, TOAD]) {
      for (const c of [m.h.wren, m.h.ash]) inns.push((await db.rpc('town_inn_for_players', { campaign, who: c.id, entry_key: at.key })).data);
      inns.push((await db.rpc('town_inn_for_gm', { campaign, town: m.market.id, entry_key: at.key })).data);
    }
    return readText([tables, inns]);
  }),
];

export const scenarios: Scenario[] = [
  {
    says: "nothing another player reads changes when a player takes a room, takes another, eats, and undoes each, or when the GM does it for them: no room, no inn, no sum, no line and no count; the player in the same inn reads the same inn (L9)",
    mirrors: mirrors('private.log_audience_town_rooms, private.own_room_undone, the access rule of public.town_rooms'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], REST);
      const before = await allOf(ctx, 'playerB', m);
      const same = async (when: string) => {
        for (const [at, text] of (await allOf(ctx, 'playerB', m)).entries()) expect(text.split(/(?=[{[])/).filter((part) => !before[at]!.includes(part)), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      const attic = await ask(ctx, m, 'The attic');
      const byDay = await taken(ctx, 'playerA', attic);
      await same('by the day');
      const ahead = await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'inAdvance', nights: 3 });
      await same('in advance');
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', ahead), ctx.side).toBeNull();
      await same('in advance, undone');
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', byDay), ctx.side).toBeNull();
      await same('by the day, undone');
      const ate = await eat(ctx, 'playerA', await ask(ctx, m, 'Eel stew'), 2);
      await same('a meal');
      expect(await undoAt(ctx, 'playerA', m, 'lodging.buy', String(ate.bought && ate.purseId)), ctx.side).toBeNull();
      await same('a meal, undone');
      const byGm = await taken(ctx, 'gm', attic, { pay: 'afterwards' });
      await same('by the GM');
      expect(await undoAt(ctx, 'gm', m, 'lodging.takeRoom', byGm), ctx.side).toBeNull();
      await same('undone by the GM');
      for (const who of ['playerA', 'gm'] as const) expect((await innLines(ctx, who, m)).length, `${who} (${ctx.side})`).toBe(8);
      expect(await innLines(ctx, 'playerB', m), ctx.side).toEqual([]);
    },
  },
  {
    says: 'an inn that nobody was told of is in no read, with its room and its price; one who stands there by the GM alone learns it, and nobody else does',
    mirrors: mirrors('public.town_inn_for_players'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await allOf(ctx, who, m)).join(''), TOAD_WORDS), `${who} (${ctx.side})`).toEqual([]);
      expect((await gmInn(ctx, m, TOAD))!.rooms.map((r) => [r.name, r.price]), ctx.side).toEqual([['Toad room', { bit: 737 }]]);
      await go(ctx, 'gm', m, [m.h.wren], TOAD);
      const toad = await innFor(ctx, m, { at: TOAD });
      expect(toad?.rooms.map((r) => r.name), ctx.side).toEqual(['Toad room']);
      await taken(ctx, 'playerA', { buyer: buyerOf(m.h.wren), key: TOAD.key, ref: toad!.rooms[0]!.ref, price: toad!.rooms[0]!.price! });
      expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), TOAD_WORDS), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a special room or dish that names an item is on the list once its eye is open, and until then no word, count or answer says that one is missing; one that names no item has no eye (#2264); a dish whose name is kept is not on the list, by its face either',
    mirrors: mirrors('private.inn_row_open'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await allOf(ctx, who, m)).join(''), [...SPECIAL_WORDS, 'far fens', 'odd-broth', 'Grey broth']), `${who} (${ctx.side})`).toEqual([]);
      const inn = await m.h.place('heron-rest', {});
      const open = (rowId: string) => ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: inn.id, group: 1, rowId });
      await open(CELLAR_ROOM);
      for (const none of [NO_ITEM_ROOM, NO_ITEM_DISH]) await expect(open(none), `${none} (${ctx.side})`).rejects.toThrow("That row isn't in the book's text any more.");
      expect((await innFor(ctx, m))!.rooms.map((r) => r.name), ctx.side).toEqual(['The attic', 'The loft', 'Eel cellar', 'Reed bed']);
      expect(JSON.stringify(await innFor(ctx, m)), ctx.side).not.toContain('special');
      await taken(ctx, 'playerA', await ask(ctx, m, 'Eel cellar'));
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), ['Black pie', 'black-pie', ...NO_ITEM_WORDS, 'far fens', 'Grey broth']), ctx.side).toEqual([]);
    },
  },
];
