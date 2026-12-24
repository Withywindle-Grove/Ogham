// A creature's or a person's picture shown to a group (M3 of the Scene build, #1664; docs/specs/scene-build.md, SB4
// "Pictures"; hard rule 5). The first scenario is the leak: before the show a player finds no image, path, name or
// alternative text, though the GM's device has already uploaded the copy; after it, only that group's players do. The
// rest: which pictures may be shown, what the eye does twice, and Undo. Every name is invented (pictureFen.ts).
import { expect } from 'vitest';
import { PICTURE_NOT_IN } from '../../app/showEntryPicture.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { addPictureCopy, hidePicture, loadPictureEye, putPictureAway, showPicture } from '../../modules/expedition/pictureShows.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { alts, copyOf, everything, fenPack, hasLink, inTheFen, keepPicture, LURKER_ALT, lurkerImages, NEVER, OSK_ALT, PNG, refusal, run, show, tapShow, undoShow } from './pictureFen.ts';
import { leaksIn, logRead, type Scenario } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223145000_m3_1664_shown_picture.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m3-1664-shown-picture.test.ts' });

const NOTHING = { read: [], stores: [[], [], []], files: [[], [], [], [], [], []] };
const NO_PICTURE = "There's no picture of that to show.";

export const scenarios: Scenario[] = [
  {
    says: "before a picture is shown a player finds nothing of it, its uploaded copy included; after, that group's players get the copy and its alternative text alone, and nobody else gets anything",
    mirrors: mirrors('private.can_read_shown_picture, public.shown_pictures, the policies of public.picture_shows'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const two = await ctx.as('playerB', chooseGroup, { character: { id: f.ash.id, campaignId: f.campaign.id, ownerUserId: f.ash.ownerId }, group: null });

      // The GM's device has uploaded the copy and not shown it.
      const copyId = await ctx.as('gm', addPictureCopy, { campaignId: f.campaign.id, image: PNG('the lurker') });
      const secrets = [...NEVER, LURKER_ALT, OSK_ALT, copyId];
      expect(await hasLink(ctx, 'gm', f, copyId), `the GM reads the copy (${ctx.side})`).toBe(true);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        const before = await everything(ctx, who, f);
        expect({ read: before.read, stores: before.stores, files: before.files }, `${who} before the show (${ctx.side})`).toEqual(NOTHING);
        expect(leaksIn(before.all, secrets), `${who} before the show, everything (${ctx.side})`).toEqual([]);
        // A refusal tells nothing either: the words are the same for a copy that is there and one that never was.
        const said = await Promise.all([copyId, crypto.randomUUID()].map(async (id) => refusal(await run(ctx, who, putPictureAway, { campaignId: f.campaign.id, copyId: id }))));
        expect(new Set(said).size, `${who}'s refusals: ${said.join(' / ')} (${ctx.side})`).toBe(1);
        expect(leaksIn(said.join(), secrets)).toEqual([]);
      }

      await ctx.as('gm', showPicture, { ...f.picture(), copyId });
      const a = await everything(ctx, 'playerA', f);
      expect(a.read, `the read sends the group, the copy and its words, nothing more (${ctx.side})`).toEqual([{ group_number: 1, asset_id: copyId, alt: LURKER_ALT }]);
      expect(a.stores, `Player A reads no row of the stores (${ctx.side})`).toEqual([[], [], []]);
      const path = `${f.campaign.id}/${copyId}`;
      expect(a.files, `Player A gets the copy's file, none of the pack's (${ctx.side})`).toEqual([[copyId], [path], [path], [], [], []]);
      expect(leaksIn(a.all, [...NEVER, OSK_ALT]), `nothing names whose picture it is (${ctx.side})`).toEqual([]);
      expect((await logRead(ctx, 'playerA', f.campaign.id)).events.filter((e) => e.type.startsWith('picture.')), `no log line of a show (${ctx.side})`).toEqual([]);

      for (const who of ['playerB', 'outsider'] as const) {
        const other = await everything(ctx, who, f);
        expect({ read: other.read, stores: other.stores, files: other.files }, `${who}, not in the group (${ctx.side})`).toEqual(NOTHING);
        expect(leaksIn(other.all, secrets), `${who}, everything (${ctx.side})`).toEqual([]);
      }
      // The GM's view as a player is that player's; a player asking as another reads nothing.
      expect(await alts(ctx, 'gm', f, 'playerA')).toEqual([LURKER_ALT]);
      expect(await alts(ctx, 'gm', f, 'playerB')).toEqual([]);
      expect(await alts(ctx, 'playerB', f, 'playerA')).toEqual([]);
      // The other group's own show gives them their own picture alone.
      await show(ctx, f.picture('osk', two));
      expect([await alts(ctx, 'playerA', f), await alts(ctx, 'playerB', f)], `each group its own (${ctx.side})`).toEqual([[LURKER_ALT], [OSK_ALT]]);

      // Only the GM shows, hides and readies a copy.
      for (const who of ['playerA', 'outsider'] as const) {
        await ctx.refused(who, showPicture, { ...f.picture(), copyId });
        await ctx.refused(who, hidePicture, f.picture());
        await ctx.refused(who, addPictureCopy, { campaignId: f.campaign.id, image: PNG('mine') });
      }
    },
  },
  {
    says: "only a picture the pack keeps as art of a creature or a person can be shown: not GM-only art with words written by hand, not a map, not one whose file was never kept, and not one an option or a patch put in play",
    mirrors: mirrors('private.entry_picture, public.picture_eye'),
    async run(ctx) {
      const map = { id: 'fen-map', file: 'maps/fen.webp', type: 'map', title: 'The fen', alt: 'A plan of the fen.', visibility: 'gm', locationIds: ['fen'] };
      const lost = { id: 'fen-art-lost', file: 'art/lost.webp', type: 'art', alt: 'A picture the import never got.', visibility: 'revealable' };
      const images = [...lurkerImages(LURKER_ALT), map, lost];
      const f = await inTheFen(
        ctx,
        fenPack({
          images,
          more: {
            locations: [{ id: 'fen', name: 'The Black Fen', type: 'location' }],
            statBlocks: [
              { id: 'bog-lurker', name: 'Bog lurker', imageId: 'fen-art-lurker' },
              { id: 'reed-hag', name: 'Reed hag' },
              { id: 'map-eater', name: 'Map eater', imageId: 'fen-map', imageAlt: 'Written by hand.' },
              { id: 'lost-one', name: 'The lost one', imageId: 'fen-art-lost' },
            ],
          },
        }),
      );
      await keepPicture(ctx, f.packId, 'fen-map', 'the map');
      const eye = (entryId: string) => ctx.read('gm', (db) => loadPictureEye(db, f.picture(entryId)));

      // The creature's and the person's: the words are the image's own.
      expect(await eye('bog-lurker'), `a creature (${ctx.side})`).toEqual({ picture: { path: `${f.packId}/fen-art-lurker`, alt: LURKER_ALT }, shown: false });
      expect(await eye('osk'), `a person (${ctx.side})`).toEqual({ picture: { path: `${f.packId}/fen-art-osk`, alt: OSK_ALT }, shown: false });

      // A second pack puts words and an image on the Reed hag by a patch: in play she has a picture, as stored she has none.
      const patches = [{ id: 'hag-face', match: { kind: 'statBlock', ids: ['reed-hag'] }, change: { imageId: 'fen-map', imageAlt: 'Put there by a patch.' } }];
      const over = await ctx.as('gm', importPack, { pack: fenPack({ more: { meta: { id: 'fen-changes', name: 'Fen changes', version: '1.0.0', kind: 'homebrew' }, statBlocks: [], npcs: [], images: [], patches } }) });
      await ctx.as('gm', attachPack, { campaignId: f.campaign.id, packId: over });

      const spare = await ctx.as('gm', addPictureCopy, { campaignId: f.campaign.id, image: PNG('anything') });
      for (const id of ['reed-hag', 'mott', 'map-eater', 'lost-one', 'nobody']) {
        expect((await eye(id))?.picture, `${id} has no eye (${ctx.side})`).toBeNull();
        expect(refusal(await tapShow(ctx, f.picture(id))), `${id}, through the app (${ctx.side})`).toBe(PICTURE_NOT_IN);
        expect(refusal(await run(ctx, 'gm', showPicture, { ...f.picture(id), copyId: spare })), `${id}, straight to the database (${ctx.side})`).toBe(NO_PICTURE);
      }
      expect(await ctx.stored('picture_shows', { campaign_id: f.campaign.id })).toEqual([]);
      // A campaign that doesn't use the pack shows nothing of it.
      const elsewhere = await ctx.build.campaign({ name: 'The Dry Delve' });
      await ctx.build.character(elsewhere, { owner: 'playerA' });
      expect(refusal(await tapShow(ctx, { ...f.picture(), campaignId: elsewhere.id })), `a pack not in the campaign (${ctx.side})`).toBe(PICTURE_NOT_IN);
    },
  },
  {
    says: "a hide takes the picture from every player of the group, tile and file; Undo of a hide and of a show, from the log, each put back what was; a show after a hide brings a new copy",
    mirrors: mirrors('public.show_picture, public.hide_picture, private.picture_show_rules'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const both = async (copyId: string) => {
        const seen = [];
        for (const who of ['playerA', 'playerB'] as const) seen.push([await alts(ctx, who, f), await hasLink(ctx, who, f, copyId)]);
        return seen;
      };
      const HAS = [[LURKER_ALT], true];
      const NONE = [[], false];
      const id = await show(ctx, f.picture());
      const first = await copyOf(ctx, id);
      expect(await both(first), `shown (${ctx.side})`).toEqual([HAS, HAS]);

      // One player put it away; the hide takes the file from both.
      await ctx.as('playerA', putPictureAway, { campaignId: f.campaign.id, copyId: first });
      expect(await ctx.as('gm', hidePicture, f.picture())).toBe(id);
      expect(await both(first), `hidden (${ctx.side})`).toEqual([NONE, NONE]);
      await undoShow(ctx, f, id, 'picture.hide');
      expect(await both(first), `the hide undone: the same copy, still put away by Player A (${ctx.side})`).toEqual([[[], true], HAS]);

      // Hidden, then shown again: a new copy, which reaches Player A too; the old copy's file stays closed.
      await ctx.as('gm', hidePicture, f.picture());
      expect(await show(ctx, f.picture()), `one record for the picture and the group (${ctx.side})`).toBe(id);
      const second = await copyOf(ctx, id);
      expect(second).not.toBe(first);
      expect(await both(second), `shown again (${ctx.side})`).toEqual([HAS, HAS]);
      expect(await hasLink(ctx, 'playerB', f, first), `the earlier copy (${ctx.side})`).toBe(false);
      await undoShow(ctx, f, id, 'picture.show');
      expect(await both(second), `the second show undone: hidden, as it was (${ctx.side})`).toEqual([NONE, NONE]);

      // A first show undone leaves nothing shown; the record is kept, marked undone, and the next show makes its own.
      const osk = await show(ctx, f.picture('osk'));
      await undoShow(ctx, f, osk, 'picture.show');
      expect(await alts(ctx, 'playerB', f), `a first show undone (${ctx.side})`).toEqual([]);
      expect(await ctx.stored('picture_shows', { id: osk })).toMatchObject([{ undone: true }]);
      expect(await show(ctx, f.picture('osk'))).not.toBe(osk);
      expect(await alts(ctx, 'playerB', f)).toEqual([OSK_ALT]);

      // The GM's log names whose picture it was.
      const lines = (await logRead(ctx, 'gm', f.campaign.id)).events.filter((e) => e.type === 'picture.show' && e.before === null && e.targetTable === 'picture_shows');
      expect(lines.map((e) => e.after?.entry_name), `the GM's lines (${ctx.side})`).toEqual(expect.arrayContaining(['Bog lurker', 'Osk the Eeler']));
    },
  },
  {
    says: 'showing what is shown and hiding what is hidden change nothing; a show with nobody to see it, or with a copy that never arrived or was used before, is refused in plain words and shows nothing',
    mirrors: mirrors('public.show_picture, public.hide_picture'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const copy = () => ctx.as('gm', addPictureCopy, { campaignId: f.campaign.id, image: PNG('the lurker') });
      const lines = async () => (await ctx.stored('events', { campaign_id: f.campaign.id, target_table: 'picture_shows' })).length;
      const shows = () => ctx.stored('picture_shows', { campaign_id: f.campaign.id });

      // Hidden before it was ever shown: nothing, and no record.
      expect(await ctx.as('gm', hidePicture, f.picture()), `never shown (${ctx.side})`).toBeNull();
      const NOT_ARRIVED = "The picture didn't arrive. Try again.";
      // An asset whose upload was lost, one that is not a players' copy, and one that is not there.
      const map = await ctx.build.file(f.campaign, { visibility: 'gm', kind: 'map', name: '' });
      const elsewhere = await inTheFen(ctx);
      const theirs = await ctx.as('gm', addPictureCopy, { campaignId: elsewhere.campaign.id, image: PNG('x') });
      for (const bad of [map.id, theirs, crypto.randomUUID()]) expect(refusal(await run(ctx, 'gm', showPicture, { ...f.picture(), copyId: bad })), `a copy that isn't one (${ctx.side})`).toBe(NOT_ARRIVED);
      expect(refusal(await run(ctx, 'gm', showPicture, { ...f.picture('bog-lurker', 7), copyId: await copy() })), `an empty group (${ctx.side})`).toBe("There's nobody in that group.");
      expect(await shows()).toEqual([]);

      const id = await show(ctx, f.picture());
      const first = await copyOf(ctx, id);
      const once = await lines();
      // Shown again: from the app nothing at all; from a second device with its own copy, the show as it is.
      expect(await tapShow(ctx, f.picture()), `shown already (${ctx.side})`).toEqual({ ok: true, value: null });
      const late = await copy();
      expect(await ctx.as('gm', showPicture, { ...f.picture(), copyId: late })).toBe(id);
      expect([await copyOf(ctx, id), await lines(), (await shows()).length], `one live show, no new line (${ctx.side})`).toEqual([first, once, 1]);
      expect(await hasLink(ctx, 'playerA', f, late), `the second device's copy is read by no player (${ctx.side})`).toBe(false);
      // A copy that was shown once is not shown as another's.
      expect(refusal(await run(ctx, 'gm', showPicture, { ...f.picture('osk'), copyId: first }))).toBe(NOT_ARRIVED);

      await ctx.as('gm', hidePicture, f.picture());
      const hidden = await lines();
      expect(await ctx.as('gm', hidePicture, f.picture()), `hidden already (${ctx.side})`).toBe(id);
      expect(await lines()).toBe(hidden);
    },
  },
  {
    says: "a pack updated after a show changes nothing the players have; the next show brings the pack's new words, and a picture the pack has lost can still be hidden",
    mirrors: mirrors('public.show_picture, public.picture_eye'),
    async run(ctx) {
      const f = await inTheFen(ctx);
      const update = (pack: ReturnType<typeof fenPack>) => ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack });
      const id = await show(ctx, f.picture());
      const osk = await show(ctx, f.picture('osk'));
      const copyId = await copyOf(ctx, id);
      await update(fenPack({ version: '1.1.0', images: lurkerImages('A new picture of it.').filter((image) => image.id !== 'fen-art-osk') }));
      await keepPicture(ctx, f.packId, 'fen-art-lurker', 'the new lurker');
      expect(await alts(ctx, 'playerA', f), `after the update (${ctx.side})`).toEqual([LURKER_ALT, OSK_ALT]);
      expect(await copyOf(ctx, id)).toBe(copyId);
      const bytes = await ctx.read('playerA', async (db) => (await db.storage.from('campaign-files').download(`${f.campaign.id}/${copyId}`)).data?.text());
      expect(bytes, `the players' file (${ctx.side})`).toBe('the lurker');

      expect(await ctx.read('gm', (db) => loadPictureEye(db, f.picture('osk'))), `the pack has lost it: still shown (${ctx.side})`).toEqual({ picture: null, shown: true });
      expect(await ctx.as('gm', hidePicture, f.picture('osk'))).toBe(osk);
      await ctx.as('gm', hidePicture, f.picture());
      await show(ctx, f.picture());
      expect(await alts(ctx, 'playerA', f), `shown again, in the pack's new words (${ctx.side})`).toEqual(['A new picture of it.']);
    },
  },
];
