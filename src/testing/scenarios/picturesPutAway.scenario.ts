// A shown picture as the group changes, and a player's ✕ on its tile (M3 of the Scene build, #1664;
// docs/specs/scene-build.md, SB4 "Pictures"; hard rule 5). The first scenario is the leak: a group number used again
// never gets what the earlier group of that number was shown. Every name is invented (pictureFen.ts).
import { expect } from 'vitest';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { hidePicture, putPictureAway } from '../../modules/expedition/pictureShows.ts';
import { alts, copyOf, hasLink, inTheFen, LURKER_ALT, OSK_ALT, refusal, run, show, undoShow, type Fen } from './pictureFen.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223145000_m3_1664_shown_picture.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m3-1664-shown-picture.test.ts' });

const whoOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });
const undoMove = async (ctx: ScenarioContext, f: Fen, of: CharacterHandle, type: string) => {
  const [member] = await ctx.stored('party_group_members', { actor_id: of.id });
  await ctx.undo('gm', { campaignId: f.campaign.id, eventId: await newestLine(ctx, { campaignId: f.campaign.id, table: 'party_group_members', id: String(member!.id) }, type) });
};

export const scenarios: Scenario[] = [
  {
    says: "a group made by a split keeps the pictures its old group had, on the same copies; a group number used again gives its new players nothing of the earlier group's; an Undo of a move gives each its own back",
    mirrors: mirrors('private.carry_picture_shows, private.clear_picture_shows, private.can_read_shown_picture'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const both = async () => [await alts(ctx, 'playerA', f), await alts(ctx, 'playerB', f)];
      const lurker = await copyOf(ctx, await show(ctx, f.picture()));
      const two = await ctx.as('playerB', chooseGroup, { character: whoOf(f.ash), group: null });
      expect(await both(), `split: each group has it (${ctx.side})`).toEqual([[LURKER_ALT], [LURKER_ALT]]);
      expect(await hasLink(ctx, 'playerB', f, lurker), `on the same copy (${ctx.side})`).toBe(true);

      // From here each group's eye is its own.
      const osk = await copyOf(ctx, await show(ctx, f.picture('osk', two)));
      await ctx.as('gm', hidePicture, f.picture());
      expect(await both(), `hidden from the party alone (${ctx.side})`).toEqual([[], [LURKER_ALT, OSK_ALT]]);
      expect([await hasLink(ctx, 'playerA', f, lurker), await hasLink(ctx, 'playerA', f, osk), await hasLink(ctx, 'playerB', f, lurker)]).toEqual([false, false, true]);

      // Joined up, Ash reads the party's. Wren is the next group of that number: nothing of Ash's.
      await ctx.as('gm', joinUp, { campaignId: f.campaign.id, together: true, from: two, into: 1 });
      expect(await both(), `joined up (${ctx.side})`).toEqual([[], []]);
      expect(await ctx.as('playerA', chooseGroup, { character: whoOf(f.wren), group: null }), `the number is used again (${ctx.side})`).toBe(two);
      expect(await both()).toEqual([[], []]);
      expect([await hasLink(ctx, 'playerA', f, lurker), await hasLink(ctx, 'playerA', f, osk)], `nor the files (${ctx.side})`).toEqual([false, false]);

      // Both moves undone: Ash's group has its own record back.
      await undoMove(ctx, f, f.wren, 'party.chooseGroup');
      await undoMove(ctx, f, f.ash, 'party.joinUp');
      expect(await both(), `the moves undone (${ctx.side})`).toEqual([[], [LURKER_ALT, OSK_ALT]]);

      // Everyone leaves the party's number; a newcomer to it reads nothing shown there before.
      await ctx.as('gm', hidePicture, f.picture('osk', two));
      await show(ctx, f.picture('osk'));
      await ctx.as('playerA', chooseGroup, { character: whoOf(f.wren), group: null });
      await ctx.build.character(f.campaign, { owner: 'playerB', name: 'Moss of the Eel Weir' });
      expect(await alts(ctx, 'playerB', f), `a newcomer to an emptied number has Ash's alone (${ctx.side})`).toEqual([LURKER_ALT]);
    },
  },
  {
    says: "a picture put away is gone for that player alone, on every device, and Undo brings it back; the GM reads who put it away, no other player does; it is back for them once it is hidden and shown again",
    mirrors: mirrors('public.put_picture_away, public.shown_pictures, the policies of public.picture_put_aways'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const both = async () => [await alts(ctx, 'playerA', f), await alts(ctx, 'playerB', f)];
      const id = await show(ctx, f.picture());
      const copyId = await copyOf(ctx, id);
      const mine = { campaignId: f.campaign.id, copyId };
      const away = await ctx.as('playerA', putPictureAway, mine);
      // Each read signs in anew, as another of the player's devices does.
      expect(await both(), `put away by Player A (${ctx.side})`).toEqual([[], [LURKER_ALT]]);
      expect([await alts(ctx, 'gm', f, 'playerA'), await alts(ctx, 'gm', f, 'playerB')], `the GM's view as each (${ctx.side})`).toEqual([[], [LURKER_ALT]]);
      expect(await ctx.as('playerA', putPictureAway, mine), `twice is once (${ctx.side})`).toBe(away);
      expect(await ctx.stored('picture_put_aways', { campaign_id: f.campaign.id })).toHaveLength(1);

      // Who reads it: the player and the GM, in the store and the log.
      const seenBy = async (who: Who) => [
        (await ctx.read(who, async (db) => (await db.from('picture_put_aways').select('player_user_id').eq('campaign_id', f.campaign.id)).data ?? [])).length,
        (await logRead(ctx, who, f.campaign.id)).events.filter((e) => e.type === 'picture.putAway').length,
      ];
      expect([await seenBy('playerA'), await seenBy('gm'), await seenBy('playerB'), await seenBy('outsider')], `(${ctx.side})`).toEqual([[1, 1], [1, 1], [0, 0], [0, 0]]);

      // Undo is the player's alone.
      const line = { campaignId: f.campaign.id, eventId: await newestLine(ctx, { campaignId: f.campaign.id, table: 'picture_put_aways', id: away }, 'picture.putAway') };
      await expect(ctx.undo('gm', line), `the GM's Undo of it (${ctx.side})`).rejects.toThrow();
      await ctx.undo('playerA', line);
      expect(await both(), `undone (${ctx.side})`).toEqual([[LURKER_ALT], [LURKER_ALT]]);

      // Put away again; a hide and its Undo leave it away, a hide and a new show bring it back.
      await ctx.as('playerA', putPictureAway, mine);
      await ctx.as('gm', hidePicture, f.picture());
      await undoShow(ctx, f, id, 'picture.hide');
      expect(await both(), `the same copy, back by Undo (${ctx.side})`).toEqual([[], [LURKER_ALT]]);
      await ctx.as('gm', hidePicture, f.picture());
      await show(ctx, f.picture());
      expect(await both(), `shown anew (${ctx.side})`).toEqual([[LURKER_ALT], [LURKER_ALT]]);
    },
  },
  {
    says: "a player puts away only a picture shown to them now: a hidden one, another group's and one that isn't there are refused in the same words; the GM and someone outside the campaign may not",
    mirrors: mirrors('public.put_picture_away'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const two = await ctx.as('playerB', chooseGroup, { character: whoOf(f.ash), group: null });
      const lurker = await copyOf(ctx, await show(ctx, f.picture()));
      const osk = await copyOf(ctx, await show(ctx, f.picture('osk', two)));
      await ctx.as('gm', hidePicture, f.picture());
      const put = (who: Who, copyId: string) => run(ctx, who, putPictureAway, { campaignId: f.campaign.id, copyId });
      for (const [what, copyId] of [['hidden', lurker], ["the other group's", osk], ['not there', crypto.randomUUID()]] as const) {
        expect(refusal(await put('playerA', copyId)), `${what} (${ctx.side})`).toBe("That picture isn't shown to you now.");
      }
      for (const who of ['gm', 'outsider'] as const) await ctx.refused(who, putPictureAway, { campaignId: f.campaign.id, copyId: osk });
      expect(await ctx.stored('picture_put_aways', { campaign_id: f.campaign.id }), `nothing kept (${ctx.side})`).toEqual([]);
      expect((await put('playerB', osk)).ok, `their own group's (${ctx.side})`).toBe(true);
    },
  },
];
