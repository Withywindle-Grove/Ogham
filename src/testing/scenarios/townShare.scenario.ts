// Characters share a room at an inn of a town (#2270; docs/specs/town.md, TWN11; L10, L15): the set in one request, the
// beds, who may join, leaving, and the Undo of each. What nobody is told is in townShareHidden.scenario.ts; two requests at
// once are in supabase/tests/town-2270-share.test.ts. The world: inns.ts. Every name is invented.
import { expect } from 'vitest';
import { refusal } from './buying.ts';
import { ask, atTheInn, gmInn, innFor, type Inns, leaveIt, REST, shareLine, shareWith, taken, TAVERN, undoAt, undoShare } from './inns.ts';
import { go, leaveWithout } from './inTown.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2270 (…_town_2270_share_room.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2270-share.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const DENIED = "You don't have permission to do that.";
const NOT_HERE = 'You can only share with a character who is in this town now.';
const NO_BED = 'There is no free bed in that room now.';
const LONG = { id: 'long', name: 'The long room', price: { heron: 1 }, innList: 'lodging', sleeps: 3 };
/** It does not say how many beds it has. */
const BARN = { id: 'barn', name: 'The barn', price: { heron: 1 }, innList: 'lodging' };

interface Party extends Inns {
  ash: CharacterHandle;
  cy: CharacterHandle;
  moss: CharacterHandle;
}
/** Wren (Player A's) in the long room of three beds, with Ash and Cy (Player B's) and Moss (Player A's) in the town. */
async function party(ctx: ScenarioContext, room = 'The long room'): Promise<Party & { room: string }> {
  const m = await atTheInn(ctx, { rooms: [LONG, BARN] });
  const cy = await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Cy' });
  const moss = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Moss' });
  return { ...m, ash: m.h.ash, cy, moss, room: await taken(ctx, 'playerA', await ask(ctx, m, room)) };
}
/** Who shares Wren's room, as its player reads it. */
const sharers = async (ctx: ScenarioContext, m: Party): Promise<string[]> => {
  const names = new Map([m.ash, m.cy, m.moss].map((c) => [c.id, c.name.split(' ')[0]!]));
  return ((await innFor(ctx, m))?.mine?.sharerIds ?? []).map((id) => names.get(id) ?? id).sort();
};
const sharedBy = async (ctx: ScenarioContext, m: Party, who: Who, character: CharacterHandle, at = REST) => (await innFor(ctx, m, { who, character, at }))?.shared;

export const scenarios: Scenario[] = [
  {
    says: 'one request sends the whole set: the new ones join and those who are gone leave; the one who shares reads the room, who pays and who else is there, and never how it is paid; the GM reads all by room; one Undo takes the set back',
    mirrors: mirrors('public.share_town_room, public.town_inn_for_players, public.town_inn_for_gm'),
    async run(ctx) {
      const m = await party(ctx);
      const first = await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.ash, m.moss]);
      const line = await shareLine(ctx, m, first);
      expect(await sharers(ctx, m), ctx.side).toEqual(['Ash', 'Moss']);
      await go(ctx, 'playerB', m, [m.ash], REST);
      const shared = { id: m.room, here: true, ref: 'service:rest-host:long', name: 'The long room', payerId: m.h.wren.id, sharerIds: [m.moss.id] };
      const read = (await innFor(ctx, m, { who: 'playerB', character: m.ash }))!;
      expect([read.shared, read.mine], ctx.side).toEqual([shared, null]);
      expect(await innFor(ctx, m, { who: 'gm', asPlayer: 'playerB', character: m.ash }), ctx.side).toEqual(read);
      const [sleeper] = (await gmInn(ctx, m))!.sleepers;
      expect([sleeper!.id, sleeper!.actorId, [...sleeper!.sharerIds].sort()], ctx.side).toEqual([m.room, m.h.wren.id, [m.ash.id, m.moss.id].sort()]);

      // By the GM: Moss out and Cy in, in one step.
      const second = await shareWith(ctx, 'gm', m.h.wren, m.room, [m.ash, m.cy, m.ash]);
      expect(await sharers(ctx, m), ctx.side).toEqual(['Ash', 'Cy']);
      expect(await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.cy, m.ash]), `the same set (${ctx.side})`).toBeNull();
      expect(await undoShare(ctx, 'gm', m, second), ctx.side).toBeNull();
      expect(await sharers(ctx, m), ctx.side).toEqual(['Ash', 'Moss']);
      const undoFirst = () => undoShare(ctx, 'playerA', m, first, 'lodging.shareRoom', line);
      expect(await undoFirst(), ctx.side).toBeNull();
      expect(await sharers(ctx, m), ctx.side).toEqual([]);
      expect(await undoFirst(), `again (${ctx.side})`).not.toBeNull();
      await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.cy]);
      await shareWith(ctx, 'playerA', m.h.wren, m.room, []);
      expect(await sharers(ctx, m), ctx.side).toEqual([]);
      expect((await ctx.stored('town_room_shares', { room_id: m.room })).length, `every row stays (${ctx.side})`).toBe(4);
    },
  },
  {
    says: "never more than the room's beds, with the one who pays counted; a room that does not say its beds is not shared; only the one who pays, or the GM, shares it, and only the one who shares, or the GM, leaves it",
    mirrors: mirrors('private.room_beds, public.share_town_room, public.leave_town_room'),
    async run(ctx) {
      const m = await party(ctx);
      // The app says no first where it can, with its own code before the same words.
      const said = async (run: Promise<unknown>) => (await refusal(run))?.replace(/^not-allowed, /, '') ?? null;
      const by = (who: Who, set: readonly { id: string }[], room = m.room) => said(shareWith(ctx, who, m.h.wren, room, set));
      expect(await by('playerA', [m.ash, m.cy, m.moss]), ctx.side).toBe("There aren't enough beds in that room: it has 3.");
      expect(await sharers(ctx, m), ctx.side).toEqual([]);
      await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.ash, m.cy]);
      expect(await by('playerA', [m.ash, m.cy, m.moss]), ctx.side).toBe("There aren't enough beds in that room: it has 3.");
      expect(await by('playerB', []), ctx.side).toBe(DENIED);
      expect(await said(leaveIt(ctx, 'playerA', m.ash, m.room)), ctx.side).toBe(DENIED);
      expect(await said(leaveIt(ctx, 'playerA', m.moss, m.room)), ctx.side).toBe("Moss doesn't share that room now.");
      expect(await sharers(ctx, m), ctx.side).toEqual(['Ash', 'Cy']);
      await leaveIt(ctx, 'playerB', m.ash, m.room);
      await leaveIt(ctx, 'gm', m.cy, m.room);
      expect(await sharers(ctx, m), ctx.side).toEqual([]);

      const barn = await taken(ctx, 'playerA', await ask(ctx, m, 'The barn'));
      expect(await by('playerA', [m.ash], barn), ctx.side).toBe("Nobody can share this room: it doesn't say how many beds it has.");
      expect(await by('playerA', [m.ash]), `a room that is over (${ctx.side})`).toBe("That room isn't taken now. Nothing changed.");
      expect(await by('playerA', [m.ash], crypto.randomUUID()), ctx.side).toBe(DENIED);
    },
  },
  {
    says: 'a character in another town, one not in play, the one who pays, and one who does not exist get the same answer (L15); one elsewhere in the town can join, and then reads the room from there with no words of an inn that is not named to them',
    mirrors: mirrors('public.share_town_room, private.town_where'),
    async run(ctx) {
      const m = await party(ctx);
      const gone = await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Rook', status: 'retired' });
      const set = (who: { id: string }) => refusal(shareWith(ctx, 'playerA', m.h.wren, m.room, [m.moss, who]));
      for (const who of [gone, m.h.wren, { id: crypto.randomUUID() }]) expect(await set(who), ctx.side).toBe(NOT_HERE);
      expect(await sharers(ctx, m), `nobody joined (${ctx.side})`).toEqual([]);
      await go(ctx, 'playerB', m, [m.ash], TAVERN);
      await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.ash]);
      expect(await sharedBy(ctx, m, 'playerB', m.ash, TAVERN), ctx.side).toEqual({ id: m.room, here: false, ref: 'service:rest-host:long', name: 'The long room', payerId: m.h.wren.id, sharerIds: [] });
      // The party leaves without Wren, so the others are not in this town.
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      expect(await set(m.cy), ctx.side).toBe(NOT_HERE);
    },
  },
  {
    says: 'one who leaves is put back by Undo while there is a bed, and not after; a share changed since is not undone; a player never undoes what the GM did',
    mirrors: mirrors('private.town_room_share_rules'),
    async run(ctx) {
      const m = await party(ctx, 'The attic');
      const share = await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.ash]);
      const left = await leaveIt(ctx, 'playerB', m.ash, m.room);
      for (const who of ['playerA', 'gm'] as const) expect(await undoShare(ctx, who, m, share), `${who} (${ctx.side})`).toBe(CHANGED);
      expect(await undoShare(ctx, 'playerB', m, left, 'lodging.leaveRoom'), ctx.side).toBeNull();
      expect(await sharers(ctx, m), ctx.side).toEqual(['Ash']);
      await leaveIt(ctx, 'playerB', m.ash, m.room);
      const cy = await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.cy]);
      for (const who of ['playerB', 'gm'] as const) expect(await undoShare(ctx, who, m, left, 'lodging.leaveRoom'), `${who} (${ctx.side})`).toBe(NO_BED);
      expect(await undoShare(ctx, 'playerA', m, cy), ctx.side).toBeNull();
      const byGm = await shareWith(ctx, 'gm', m.h.wren, m.room, [m.cy]);
      for (const who of ['playerA', 'playerB'] as const) expect(await undoShare(ctx, who, m, byGm), `${who} (${ctx.side})`).toBe(DENIED);
      expect(await sharers(ctx, m), ctx.side).toEqual(['Cy']);
    },
  },
  {
    says: 'a share counts only while its room is live: another room, or the Undo of the room, ends it with no write, and the Undo that opens the room again opens it too',
    mirrors: mirrors('private.room_sharers'),
    async run(ctx) {
      const m = await party(ctx);
      await go(ctx, 'playerB', m, [m.ash], REST);
      await shareWith(ctx, 'playerA', m.h.wren, m.room, [m.ash]);
      const rows = () => ctx.stored('town_room_shares', { room_id: m.room });
      const before = await rows();
      const bed = await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'inAdvance', nights: 2 });
      expect([await sharers(ctx, m), await sharedBy(ctx, m, 'playerB', m.ash)], ctx.side).toEqual([[], null]);
      expect(await refusal(leaveIt(ctx, 'playerB', m.ash, m.room)), ctx.side).toBe("Ash of the Reedmouth doesn't share that room now.");
      expect(await rows(), ctx.side).toEqual(before);
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', bed), ctx.side).toBeNull();
      expect([await sharers(ctx, m), (await sharedBy(ctx, m, 'playerB', m.ash))?.payerId], ctx.side).toEqual([['Ash'], m.h.wren.id]);
      expect(await undoAt(ctx, 'playerA', m, 'lodging.takeRoom', m.room), ctx.side).toBeNull();
      expect(await sharedBy(ctx, m, 'playerB', m.ash), ctx.side).toBeNull();
    },
  },
];
