// A group split from another keeps what its old group was shown at every place, not only where it split (#1956; Francis:
// "a split group keeps old shows"). The visits at the gate are the old group's own; nothing here makes one there for the
// new group. The rows themselves: bookRowShows.scenario.ts; the reads of a place: placeReads.scenario.ts. The world: heron.ts.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { apart, arrive, atTheHeron, beenAt, cardKinds, everything, type Heron, hide, join, moveOn, type Reads, show } from './heron.ts';
import type { PlaceHandle } from './sceneBuilder.ts';
import { leaksIn, newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20261226010125_fix_1956_split_shows.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fix-1956-split-shows.test.ts' });

const POSTS = 'Two posts lean together.';
const KNIFE = 'A knife is stuck in the mud.';
const wordsAt = (reads: Reads, place: PlaceHandle) => reads.scene_place_rows.filter((r) => r.place_id === place.id).map((r) => (r.words as { blocks: { p: string }[] }).blocks[0]!.p);
/** The other places the card names. */
const others = (reads: Reads) => cardKinds(reads).filter(([kind]) => kind === 'known').map(([, name]) => name);

/** The party has been at the gate, was shown its posts, and is at the cellar with a row of it shown; Ash splits off there. */
async function splitAtTheCellar(ctx: ScenarioContext) {
  const h: Heron = await atTheHeron(ctx);
  const [gate, cellar, crypt] = [await h.place('gate'), await h.place('cellar'), await h.place('crypt')];
  await arrive(ctx, await h.place('hut'));
  const came = await moveOn(ctx, h, gate, 1);
  const posts = await show(ctx, h, gate, 'posts');
  await moveOn(ctx, h, cellar, 1);
  await show(ctx, h, cellar, 'bell');
  const two = await apart(ctx, h);
  await moveOn(ctx, h, cellar, two);
  return { h, gate, crypt, came, posts, two };
}

/** The GM undoes the move that made this visit and, first, the move on from it: that one wrote on the visit too, so it has both lines. */
async function undoTheMoves(ctx: ScenarioContext, h: Heron, visit: string, moves = 2) {
  const lines = (await ctx.stored('events', { campaign_id: h.campaign.id, target_table: 'group_places', target_id: visit, type: 'place.set' })).sort((x, y) => Number(y.seq) - Number(x.seq));
  expect(lines, `the moves written on the visit (${ctx.side})`).toHaveLength(moves);
  for (const line of lines) await ctx.undo('gm', { campaignId: h.campaign.id, eventId: String(line.id) });
}

export const scenarios: Scenario[] = [
  {
    says: "a group split from another still reads what that group was shown at the places before, and the place's name with it; the GM can show it more there, for it alone; and a place neither has been to stays closed",
    mirrors: mirrors('private.record_visits, public.scene_place_rows, public.show_place_row, private.place_shown'),
    async run(ctx) {
      const { h, gate, crypt, two } = await splitAtTheCellar(ctx);
      const [a, b] = [await everything(ctx, 'playerA', h), await everything(ctx, 'playerB', h)];
      expect([wordsAt(a, gate), wordsAt(b, gate)], `the gate's row (${ctx.side})`).toEqual([[POSTS], [POSTS]]);
      expect([others(a), others(b)], `the gate among the places known (${ctx.side})`).toEqual([['The Reed Gate'], ['The Reed Gate']]);
      expect(leaksIn(b.all, ['knife', 'Salt Crypt', crypt.id, 'stands_on']), `nothing not shown (${ctx.side})`).toEqual([]);
      expect(beenAt(b), `no visit is told as the new group's own (${ctx.side})`).toEqual(['The Bell Cellar']);

      // From here each group's eyes are its own.
      await show(ctx, h, gate, 'knife', two);
      await hide(ctx, h, gate, 'posts');
      expect(wordsAt(await everything(ctx, 'playerB', h), gate), `more for the new group (${ctx.side})`).toEqual([POSTS, KNIFE]);
      expect(wordsAt(await everything(ctx, 'playerA', h), gate), `none of it for the party (${ctx.side})`).toEqual([]);
      const salt = { campaignId: h.campaign.id, placeId: crypt.id, group: two, rowId: 'salt' };
      await expect(ctx.as('gm', showBookRow, salt), `a place nobody has been to (${ctx.side})`).rejects.toThrow("That group hasn't been there.");
    },
  },
  {
    says: 'a group split from a split group still reads what the first was shown',
    mirrors: mirrors('private.carry_place_rows, private.record_visits'),
    async run(ctx) {
      const { h, gate, two } = await splitAtTheCellar(ctx);
      // Moss, Player A's second character, goes to Ash's group, and Ash splits off from there: that group stays in play.
      const moss = await ctx.build.character(h.campaign, { owner: 'playerA', name: 'Moss of the Eel Weir' });
      await ctx.as('playerA', chooseGroup, { character: { id: moss.id, campaignId: moss.campaignId, ownerUserId: moss.ownerId }, group: two });
      const three = await apart(ctx, h);
      expect(three, `a third number (${ctx.side})`).toBe(two + 1);
      expect(wordsAt(await everything(ctx, 'playerB', h), gate), `the third group (${ctx.side})`).toEqual([POSTS]);
      await show(ctx, h, gate, 'knife', three);
      expect(wordsAt(await everything(ctx, 'playerB', h), gate), `more for the third group (${ctx.side})`).toEqual([POSTS, KNIFE]);
      expect(wordsAt(await everything(ctx, 'playerA', h), gate), `none of it for the first and the second (${ctx.side})`).toEqual([POSTS, POSTS]);
    },
  },
  {
    says: 'an arrival undone closes the place for the group that was there and for one split from it since, its name among the places known too',
    mirrors: mirrors('private.record_visits, public.scene_place_rows, private.place_shown'),
    async run(ctx) {
      const { h, gate, came } = await splitAtTheCellar(ctx);
      const GATE = ['Reed Gate', 'Two posts', gate.id];
      await undoTheMoves(ctx, h, came.id);
      expect((await ctx.stored('place_row_shows', { campaign_id: h.campaign.id, place_id: gate.id })).map((s) => s.shown), `both records stand (${ctx.side})`).toEqual([true, true]);
      for (const who of ['playerA', 'playerB'] as const) {
        const reads = await everything(ctx, who, h);
        expect(leaksIn(reads.all, GATE), `${who} (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: "a later arrival of the old group opens nothing for a group split from it: not a row it brought along whose arrival was undone since, nor one brought along after that Undo",
    mirrors: mirrors('private.carry_place_rows, private.record_visits, public.scene_place_rows, private.place_shown'),
    async run(ctx) {
      const { h, gate, came, two } = await splitAtTheCellar(ctx);
      const GATE = ['Reed Gate', 'Two posts', gate.id];
      await undoTheMoves(ctx, h, came.id);

      // The party goes to the gate again, by a visit of its own: its row is back, and Ash was not there.
      const back = await moveOn(ctx, h, gate, 1);
      expect(wordsAt(await everything(ctx, 'playerA', h), gate), `the party, there again (${ctx.side})`).toEqual([POSTS]);
      expect(leaksIn((await everything(ctx, 'playerB', h)).all, GATE), `a row brought along before (${ctx.side})`).toEqual([]);

      // Undone too. Ash joins the party and splits off again: the row comes along with no visit to stand on.
      await undoTheMoves(ctx, h, back.id, 1);
      await join(ctx, h, two, 1);
      expect(leaksIn((await everything(ctx, 'playerB', h)).all, GATE), `in the party, the place closed (${ctx.side})`).toEqual([]);
      await apart(ctx, h);
      await moveOn(ctx, h, gate, 1);
      expect(wordsAt(await everything(ctx, 'playerA', h), gate), `the party, there once more (${ctx.side})`).toEqual([POSTS]);
      expect(leaksIn((await everything(ctx, 'playerB', h)).all, GATE), `a row brought along after (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "an Undo of the Join up gives the split group its old places back; and when others take its number, neither its rows nor the visits they stood on count for them",
    mirrors: mirrors('private.carry_place_rows, private.record_visits'),
    async run(ctx) {
      const { h, gate, posts, two } = await splitAtTheCellar(ctx);
      await show(ctx, h, gate, 'knife', two);
      await join(ctx, h, two, 1);
      expect(wordsAt(await everything(ctx, 'playerB', h), gate), `joined up, the party's (${ctx.side})`).toEqual([POSTS]);
      const [member] = await ctx.stored('party_group_members', { actor_id: h.ash.id });
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'party_group_members', id: String(member!.id) }, 'party.joinUp') });
      expect(wordsAt(await everything(ctx, 'playerB', h), gate), `the Join up undone (${ctx.side})`).toEqual([POSTS, KNIFE]);

      // The party's own show of the gate is undone, so it has nothing of the gate to bring along when Wren takes the number.
      await join(ctx, h, two, 1);
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'place_row_shows', id: String(posts) }, 'place.showRow') });
      expect(await apart(ctx, h, 'wren'), `the number is used again (${ctx.side})`).toBe(two);
      expect(leaksIn((await everything(ctx, 'playerA', h)).all, ['Two posts', 'knife', gate.id]), `nothing of the earlier group's (${ctx.side})`).toEqual([]);
      await expect(ctx.as('gm', showBookRow, { campaignId: h.campaign.id, placeId: gate.id, group: two, rowId: 'knife' }), `the visits it stood on count no more (${ctx.side})`).rejects.toThrow("That group hasn't been there.");
    },
  },
];
