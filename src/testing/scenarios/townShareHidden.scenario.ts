// What a shared room tells, and whom (#2270; docs/specs/town.md, L9, L10): one who shares a room reads the circles of that
// one alone, and the one who pays never learns that a character has a room of their own or shares another. The world:
// inns.ts. Every name is invented.
import { expect } from 'vitest';
import { buyerOf, sentences } from './buying.ts';
import { allOf, ask, atTheInn, gmInn, innFor, type Inns, leaveIt, REST, shareWith, taken, TOAD, TOAD_WORDS, undoAt, undoShare } from './inns.ts';
import { go } from './inTown.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2270 (…_town_2270_share_room.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2270-share.test.ts' });
const room = (id: string, name: string, sleeps: number) => ({ id, name, price: { heron: 1 }, innList: 'lodging', sleeps });
const ROOMS = [room('long', 'The long room', 3), room('pair', 'The pair', 2), room('nook', 'The nook', 2)];

interface Party extends Inns {
  cy: CharacterHandle;
  moss: CharacterHandle;
}
async function party(ctx: ScenarioContext): Promise<Party> {
  const m = await atTheInn(ctx, { rooms: ROOMS });
  const cy = await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Cy' });
  const moss = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Moss' });
  await go(ctx, 'playerA', m, [moss], REST);
  await go(ctx, 'playerB', m, [m.h.ash, cy], REST);
  return { ...m, cy, moss };
}
/** A room by the day for one of these characters, by their player. */
const roomFor = async (ctx: ScenarioContext, m: Party, who: Who, character: CharacterHandle, name: string) => taken(ctx, who, { ...(await ask(ctx, m, name)), buyer: buyerOf(character) });
/** A read cut at every bracket, without the brackets and commas that end a part: some lists of a read have no order. */
const parts = (read: string) =>
  read
    .split(/(?=[{[])|(?<=[\]}])/)
    .map((part) => part.replace(/^[\]},\s]+|[\]},\s]+$/g, ''))
    .filter(Boolean);
/** What a person reads, in parts, so two worlds can be compared: a character's id is their name; every other id, time and
 *  count of a line is taken out; and the parts are sorted, as rows made at one time have no order of their own. */
const masked = async (ctx: ScenarioContext, who: Who, m: Party): Promise<string[]> =>
  parts([m.h.wren, m.h.ash, m.cy, m.moss].reduce((all, c) => all.replaceAll(c.id, `the id of ${c.name}`), (await allOf(ctx, who, m, [m.cy, m.moss])).join('\n'))
    .replace(/(?:\b[a-z]+(?:-[a-z]+)*-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[a-z]+(?:-[a-z]+)*-\d+\b/g, '#')
    .replace(/\d{4}-\d\d-\d\d[T ][\d:.]+(?:Z|[+-]\d\d(?::?\d\d)?)?/g, '@')
    .replace(/"(seq|version|tick)":\d+/g, '"$1":0')
    // A hash of the read beside it, ids included; that read is compared itself.
    .replace(/"mark":"[^"]*"/g, '"mark":"#"')).sort();

export const scenarios: Scenario[] = [
  {
    says: 'three rooms are taken and two are shared: a player who shares one reads the circles of that one, and nothing of the others, in any read or line; a player with two characters reads the shared room for the one who shares it alone (L10)',
    mirrors: mirrors('private.log_audience_town_room_shares, the access rule of public.town_room_shares'),
    async run(ctx) {
      const m = await party(ctx);
      const long = await roomFor(ctx, m, 'playerA', m.h.wren, 'The long room');
      const mark = await shareWith(ctx, 'playerA', m.h.wren, long, [m.h.ash]);
      const before = (await allOf(ctx, 'playerB', m, [m.cy, m.moss])).map(parts);
      const same = async (when: string) => {
        for (const [at, read] of (await allOf(ctx, 'playerB', m, [m.cy, m.moss])).entries()) expect(parts(read).filter((part) => !before[at]!.includes(part)), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      // The other two are Player A's and the GM's business: Moss's, shared with a character of the GM's, and that one's own.
      const rook = await ctx.build.character(m.h.campaign, { owner: 'gm', name: 'Rook' });
      const joined = (await allOf(ctx, 'playerB', m, [m.cy, m.moss])).map(parts);
      for (const [at, read] of joined.entries()) before[at]!.push(...read);
      const pair = await roomFor(ctx, m, 'playerA', m.moss, 'The pair');
      await same('a room of another');
      const share = await shareWith(ctx, 'playerA', m.moss, pair, [rook]);
      await same('another room, shared');
      expect(await undoShare(ctx, 'playerA', m, share), ctx.side).toBeNull();
      await same('another share, undone');
      await shareWith(ctx, 'gm', m.moss, pair, [rook]);
      await leaveIt(ctx, 'gm', rook, pair);
      await same('another share, left');

      const [ash, cy] = [await innFor(ctx, m, { who: 'playerB', character: m.h.ash }), await innFor(ctx, m, { who: 'playerB', character: m.cy })];
      expect([ash!.shared?.id, cy!.shared, cy!.mine], ctx.side).toEqual([long, null, null]);
      expect(cy!.rooms, `a room that others share looks like any room (${ctx.side})`).toEqual(ash!.rooms);
      expect((await gmInn(ctx, m))!.sleepers.map((s) => [s.actorId, s.sharerIds]), ctx.side).toEqual([[m.h.wren.id, [m.h.ash.id]], [m.moss.id, []]]);
      // The line, for the two and the GM; how the room is paid is in none of the player's reads who shares it.
      const line = "shared Wren of the Lantern Wardens's room with Ash of the Reedmouth.";
      for (const who of ['playerA', 'playerB', 'gm'] as const) expect((await sentences(ctx, who, m)).filter((s) => s.endsWith(line)).length, `${who} (${ctx.side})`).toBe(1);
      expect(leaksIn((await allOf(ctx, 'playerB', m, [m.cy, m.moss])).join(''), ['nights_ahead":0,"', 'took a room']), ctx.side).toEqual([]);
      expect(await undoShare(ctx, 'playerB', m, mark), ctx.side).toBe("You don't have permission to do that.");
    },
  },
  {
    says: 'the one who pays reads the same, word for word, whether the character they share with has nothing, has a room of their own, or shares another room: at the share, after its Undo, and once the character is gone from it',
    mirrors: mirrors('private.end_share_of, private.end_undone_reopens'),
    async run(ctx) {
      const world = async (has: 'nothing' | 'a room' | 'a share', goes: 'leaves' | 'takes a room' | 'shares another') => {
        const m = await party(ctx);
        const { ash, wren } = m.h;
        const nook = has === 'a share' || goes === 'shares another' ? await roomFor(ctx, m, 'playerB', m.cy, 'The nook') : null;
        const own = has === 'a room' ? await roomFor(ctx, m, 'playerB', ash, 'The pair') : null;
        if (has === 'a share') await shareWith(ctx, 'playerB', m.cy, nook!, [ash]);
        const long = await roomFor(ctx, m, 'playerA', wren, 'The long room');
        const reads = [await masked(ctx, 'playerA', m)];
        const share = await shareWith(ctx, 'playerA', wren, long, [ash]);
        reads.push(await masked(ctx, 'playerA', m));
        // What the character had: their own room stays beside the share, and the older share is over.
        const [at, cy] = [await innFor(ctx, m, { who: 'playerB', character: ash }), await innFor(ctx, m, { who: 'playerB', character: m.cy })];
        expect([at!.shared?.id, at!.mine?.id ?? null, cy!.mine?.sharerIds ?? []], `${has} (${ctx.side})`).toEqual([long, own, []]);
        expect(await undoShare(ctx, 'playerA', m, share), `${has} (${ctx.side})`).toBeNull();
        reads.push(await masked(ctx, 'playerA', m));
        if (has === 'a share') expect((await innFor(ctx, m, { who: 'playerB', character: m.cy }))!.mine!.sharerIds, `back in the other (${ctx.side})`).toEqual([ash.id]);

        await shareWith(ctx, 'playerA', wren, long, [ash]);
        if (goes === 'leaves') await leaveIt(ctx, 'playerB', ash, long);
        else if (goes === 'takes a room') await roomFor(ctx, m, 'playerB', ash, 'Reed bed');
        else await shareWith(ctx, 'playerB', m.cy, nook!, [ash]);
        expect((await innFor(ctx, m))!.mine!.sharerIds, `${goes} (${ctx.side})`).toEqual([]);
        reads.push(await masked(ctx, 'playerA', m));
        return reads;
      };
      const plain = await world('nothing', 'leaves');
      expect(await world('a room', 'takes a room'), ctx.side).toEqual(plain);
      expect(await world('a share', 'shares another'), ctx.side).toEqual(plain);
    },
  },
  {
    says: 'the Undo of what ended a share opens that share again while there is a bed; with none left it goes through all the same, coins back, and says nothing of it',
    mirrors: mirrors('private.end_undone_reopens'),
    async run(ctx) {
      const m = await party(ctx);
      const { ash, wren } = m.h;
      const pair = await roomFor(ctx, m, 'playerB', m.cy, 'The pair');
      const inPair = async () => (await innFor(ctx, m, { who: 'playerB', character: m.cy }))!.mine!.sharerIds;
      const takeAhead = async (who: Who) => taken(ctx, who, { ...(await ask(ctx, m, 'Reed bed')), buyer: buyerOf(wren) }, { pay: 'inAdvance', nights: 2 });
      await shareWith(ctx, 'playerB', m.cy, pair, [wren]);
      for (const who of ['playerA', 'gm'] as const) {
        const own = await takeAhead(who);
        expect(await inPair(), `${who} (${ctx.side})`).toEqual([]);
        expect(await undoAt(ctx, who, m, 'lodging.takeRoom', own), `${who} (${ctx.side})`).toBeNull();
        expect(await inPair(), `${who} (${ctx.side})`).toEqual([wren.id]);
      }
      const own = await takeAhead('playerA');
      const purse = async () => (await ctx.stored('purses', { actor_id: wren.id }))[0]!.coins;
      expect(await purse(), ctx.side).toEqual({ crown: 2, heron: 3 });
      await shareWith(ctx, 'playerB', m.cy, pair, [ash]);
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', own), ctx.side).toBeNull();
      expect([await inPair(), await purse()], ctx.side).toEqual([[ash.id], { crown: 2, heron: 5 }]);
      expect((await innFor(ctx, m))!.shared, ctx.side).toBeNull();

      // The same for a newer share, and for one who is put back by the Undo of leaving: the newest counts.
      const long = await roomFor(ctx, m, 'playerA', wren, 'The long room');
      const newer = await shareWith(ctx, 'playerA', wren, long, [ash]);
      await shareWith(ctx, 'playerB', m.cy, pair, [m.moss]);
      expect(await undoShare(ctx, 'playerA', m, newer), ctx.side).toBeNull();
      expect([await inPair(), (await innFor(ctx, m, { who: 'playerB', character: ash }))!.shared], ctx.side).toEqual([[m.moss.id], null]);
      const left = await leaveIt(ctx, 'playerA', m.moss, pair);
      await shareWith(ctx, 'playerA', wren, long, [m.moss]);
      expect(await undoShare(ctx, 'playerA', m, left, 'lodging.leaveRoom'), ctx.side).toBeNull();
      expect([await inPair(), (await innFor(ctx, m))!.mine!.sharerIds], ctx.side).toEqual([[m.moss.id], []]);
    },
  },
  {
    says: 'one who shares a room of an inn that is not named to them reads that they stay with someone, and no word of the inn or the room',
    mirrors: mirrors('public.town_inn_for_players'),
    async run(ctx) {
      const m = await atTheInn(ctx);
      await go(ctx, 'gm', m, [m.h.wren], TOAD);
      const toad = (await innFor(ctx, m, { at: TOAD }))!;
      const room = await taken(ctx, 'playerA', { buyer: buyerOf(m.h.wren), key: TOAD.key, ref: toad.rooms[0]!.ref, price: toad.rooms[0]!.price! });
      await shareWith(ctx, 'gm', m.h.wren, room, [m.h.ash]);
      await go(ctx, 'playerB', m, [m.h.ash], REST);
      expect((await innFor(ctx, m, { who: 'playerB', character: m.h.ash }))!.shared, ctx.side).toEqual({ id: room, here: false, ref: null, name: null, payerId: m.h.wren.id, sharerIds: [] });
      expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), TOAD_WORDS), ctx.side).toEqual([]);
    },
  },
];
