// A picture in a place's text shown to a group (#2043; sfm-1, docs/design/rulings/scene-folds-and-map-labels-2026-12-23.md;
// hard rule 5). The first scenario is the leak: a player never gets a diagram (a `crop`), nor a word of it, and gets a
// picture only after its eye is open for their group. Then which ids name a picture, and two pictures of one place, each
// with its own eye. The rules a creature's picture has already (groups, copies, a player's ✕) are pictureShows.scenario.ts
// and picturesPutAway.scenario.ts. Every name is invented.
import { expect } from 'vitest';
import { PICTURE_NOT_IN } from '../../app/showEntryPicture.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { addPictureCopy, hidePicture, loadPictureEye, loadPlacePictureEyes, showPicture, type PictureInput } from '../../modules/expedition/pictureShows.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { alts, copyOf, everything, fenPack, inTheFen, keepPicture, PNG, refusal, run, show, tapShow, type Fen } from './pictureFen.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021623_scene_2043_place_pictures.sql';
const mirrors = { rule: `private.entry_picture, the check of public.picture_shows.entry_kind in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/scene-2043-place-pictures.test.ts' };

const LAMPS_ALT = 'Two lit lamps under low beams.';
const DOOR_ALT = 'An oak door, a letter burnt into it.';
const BINS_ALT = 'The four bins from above, lettered A to D.';
const KEPT = ['store-art-lamps', 'store-art-door', 'store-crop-bins'];
/** What no player may read, shown or not: the place, the images' ids and titles, and all of the diagram. */
const NEVER = ['Long store', 'long-store', ...KEPT, 'What drifts there', BINS_ALT, 'The bins, from above'];
const NOTHING = { read: [], stores: [[], [], []], files: [[], [], [], [], [], []] };
const NO_PICTURE = "There's no picture of that to show.";

const IMAGES: Row[] = [
  { id: 'store-art-lamps', file: 'art/lamps.webp', type: 'art', title: 'What drifts there', alt: LAMPS_ALT, visibility: 'revealable' },
  { id: 'store-art-door', file: 'art/door.webp', type: 'art', alt: DOOR_ALT, visibility: 'revealable' },
  // Whatever a pack writes here, a crop is the GM's.
  { id: 'store-crop-bins', file: 'art/bins.webp', type: 'crop', title: 'The bins, from above', alt: BINS_ALT, visibility: 'revealable' },
];
const STORE: Row = {
  id: 'long-store',
  name: 'Long store',
  type: 'location',
  gm: { text: { blocks: [{ h: 'Drifting lamps' }, { picture: 'store-art-lamps' }, { p: 'They follow as far as the door.' }, { picture: 'store-art-door' }, { h: 'Salt bins' }, { picture: 'store-crop-bins' }, { p: 'Four long bins.' }] } },
};

/** The fen's campaign, whose pack holds the store; its files kept but those of `lost`. */
async function atTheStore(ctx: ScenarioContext, more: { images?: Row[]; places?: Row[]; lost?: string[] } = {}): Promise<Fen & { of: (imageId: string, group?: number) => PictureInput }> {
  const f = await inTheFen(ctx, fenPack({ images: [...IMAGES, ...(more.images ?? [])], more: { npcs: [], statBlocks: [], locations: [STORE, ...(more.places ?? [])] } }));
  for (const image of [...IMAGES, ...(more.images ?? [])]) if (!more.lost?.includes(String(image.id))) await keepPicture(ctx, f.packId, String(image.id), String(image.id));
  return { ...f, of: (imageId, group = 1) => ({ campaignId: f.campaign.id, group, entry: { packId: f.packId, kind: 'image', entryId: imageId } }) };
}

export const scenarios: Scenario[] = [
  {
    says: "a player never receives a diagram of a place's text, whatever the GM's device asks, and receives a picture of it only after its eye is open for their group",
    mirrors,
    async run(ctx) {
      const f = await atTheStore(ctx);
      const two = await ctx.as('playerB', chooseGroup, { character: { id: f.ash.id, campaignId: f.campaign.id, ownerUserId: f.ash.ownerId }, group: null });
      const secrets = [...NEVER, LAMPS_ALT, DOOR_ALT];

      // The GM's device asks for the diagram by its own id: through the app, and straight to the database with a copy ready.
      const spare = await ctx.as('gm', addPictureCopy, { campaignId: f.campaign.id, image: PNG('the bins') });
      expect(await ctx.read('gm', (db) => loadPictureEye(db, f.of('store-crop-bins'))), `a diagram has no eye (${ctx.side})`).toEqual({ picture: null, shown: false });
      expect(refusal(await tapShow(ctx, f.of('store-crop-bins'))), `a diagram, through the app (${ctx.side})`).toBe(PICTURE_NOT_IN);
      expect(refusal(await run(ctx, 'gm', showPicture, { ...f.of('store-crop-bins'), copyId: spare })), `a diagram, straight to the database (${ctx.side})`).toBe(NO_PICTURE);
      expect(await ctx.stored('picture_shows', { campaign_id: f.campaign.id })).toEqual([]);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        const before = await everything(ctx, who, f, KEPT);
        expect({ read: before.read, stores: before.stores, files: before.files }, `${who} before the show (${ctx.side})`).toEqual(NOTHING);
        expect(leaksIn(before.all, [...secrets, spare]), `${who} before the show, everything (${ctx.side})`).toEqual([]);
      }

      const copyId = await copyOf(ctx, await show(ctx, f.of('store-art-lamps')));
      const a = await everything(ctx, 'playerA', f, KEPT);
      expect(a.read, `the read sends the group, the copy and its words, nothing more (${ctx.side})`).toEqual([{ group_number: 1, asset_id: copyId, alt: LAMPS_ALT }]);
      expect(a.stores, `Player A reads no row of the stores (${ctx.side})`).toEqual([[], [], []]);
      const path = `${f.campaign.id}/${copyId}`;
      expect(a.files, `Player A gets the copy's file, none of the pack's (${ctx.side})`).toEqual([[copyId], [path], [path], [], [], []]);
      expect(leaksIn(a.all, [...NEVER, DOOR_ALT, spare]), `nothing names the place, the picture or the diagram (${ctx.side})`).toEqual([]);
      for (const who of ['playerB', 'outsider'] as const) {
        const other = await everything(ctx, who, f, KEPT);
        expect({ read: other.read, stores: other.stores, files: other.files }, `${who}, not in the group (${ctx.side})`).toEqual(NOTHING);
        expect(leaksIn(other.all, secrets), `${who}, everything (${ctx.side})`).toEqual([]);
      }

      // The other group's eye is its own; only the GM opens or shuts one.
      await show(ctx, f.of('store-art-door', two));
      expect([await alts(ctx, 'playerA', f), await alts(ctx, 'playerB', f)], `each group its own (${ctx.side})`).toEqual([[LAMPS_ALT], [DOOR_ALT]]);
      await ctx.refused('playerA', showPicture, { ...f.of('store-art-door'), copyId: spare });
      await ctx.refused('playerA', hidePicture, f.of('store-art-lamps'));
    },
  },
  {
    says: "only a picture that a place's text holds as art, and whose file is kept, can be shown by its id: not a creature's, not a map, not one a campaign's own change puts there",
    mirrors,
    async run(ctx) {
      const loose = { id: 'store-art-loose', file: 'art/loose.webp', type: 'art', alt: 'Art that nothing names.', visibility: 'revealable' };
      const lost = { id: 'store-art-lost', file: 'art/lost.webp', type: 'art', alt: 'A picture the import never got.', visibility: 'revealable' };
      const hidden = { id: 'store-art-face', file: 'art/true-face.webp', type: 'art', alt: 'A face with no mouth.', visibility: 'gm' };
      const map = { id: 'store-map', file: 'maps/store.webp', type: 'map', title: 'The store', alt: 'A plan of the store.', visibility: 'gm', locationIds: ['loft'] };
      // A place whose text names what may not be shown, with the words for it written into the pack by hand.
      const loft: Row = {
        id: 'loft',
        name: 'The loft',
        type: 'location',
        bookPictures: [{ id: 'store-map', type: 'art', alt: 'Written by hand.', title: '' }],
        gm: { text: { blocks: [{ picture: 'store-art-lost' }, { picture: 'store-art-face' }, { picture: 'store-map' }, { p: 'Dust.' }] } },
      };
      const f = await atTheStore(ctx, { images: [loose, lost, hidden, map], places: [loft], lost: ['store-art-lost'] });

      // A second pack changes the place in play: as stored, the place never held these.
      const change = { bookPictures: [{ id: 'store-art-loose', type: 'art', alt: 'Put there by a patch.', title: '' }, { id: 'store-crop-bins', type: 'art', alt: 'Put there by a patch.', title: '' }] };
      const patches = [{ id: 'more-pictures', match: { kind: 'location', ids: ['long-store'] }, change }];
      const over = await ctx.as('gm', importPack, { pack: fenPack({ images: [], more: { meta: { id: 'fen-changes', name: 'Fen changes', version: '1.0.0', kind: 'homebrew' }, statBlocks: [], npcs: [], patches } }) });
      await ctx.as('gm', attachPack, { campaignId: f.campaign.id, packId: over });

      expect(await ctx.read('gm', (db) => loadPictureEye(db, f.of('store-art-lamps'))), `a picture of the text (${ctx.side})`).toEqual({ picture: { path: `${f.packId}/store-art-lamps`, alt: LAMPS_ALT }, shown: false });
      const spare = await ctx.as('gm', addPictureCopy, { campaignId: f.campaign.id, image: PNG('anything') });
      for (const id of ['store-art-loose', 'store-art-lost', 'store-art-face', 'store-map', 'store-crop-bins', 'long-store', '../store-art-lamps', 'nothing']) {
        expect((await ctx.read('gm', (db) => loadPictureEye(db, f.of(id))))?.picture, `${id} has no eye (${ctx.side})`).toBeNull();
        expect(refusal(await run(ctx, 'gm', showPicture, { ...f.of(id), copyId: spare })), `${id}, straight to the database (${ctx.side})`).toBe(NO_PICTURE);
      }
      // The place itself is no kind of picture, and a picture's id names no creature.
      for (const kind of ['location', 'statBlock'] as const) {
        const asked = { ...f.of('store-art-lamps'), entry: { packId: f.packId, kind: kind as 'statBlock', entryId: kind === 'location' ? 'long-store' : 'store-art-lamps' } };
        expect(refusal(await run(ctx, 'gm', showPicture, { ...asked, copyId: spare })), `asked as a ${kind} (${ctx.side})`).toBe(NO_PICTURE);
      }
      expect(await ctx.stored('picture_shows', { campaign_id: f.campaign.id })).toEqual([]);
    },
  },
  {
    says: "two pictures of one place have an eye each: one read tells the GM which are open, a hide shuts its own alone, and the GM's log names the picture, or its place where it has no title",
    mirrors,
    async run(ctx) {
      const f = await atTheStore(ctx);
      const open = (group = 1) => ctx.read('gm', async (db) => (await loadPlacePictureEyes(db, { campaignId: f.campaign.id, group, packId: f.packId }))?.sort());
      expect(await open(), `none yet (${ctx.side})`).toEqual([]);
      await show(ctx, f.of('store-art-lamps'));
      await show(ctx, f.of('store-art-door'));
      expect(await open(), `both (${ctx.side})`).toEqual(['store-art-door', 'store-art-lamps']);
      expect(await open(2), `another group's eyes (${ctx.side})`).toEqual([]);
      expect(await ctx.read('playerA', (db) => loadPlacePictureEyes(db, { campaignId: f.campaign.id, group: 1, packId: f.packId })), `the read is the GM's (${ctx.side})`).toEqual([]);

      await ctx.as('gm', hidePicture, f.of('store-art-lamps'));
      expect([await open(), await alts(ctx, 'playerA', f)], `the lamps hidden (${ctx.side})`).toEqual([['store-art-door'], [DOOR_ALT]]);

      const lines = (await logRead(ctx, 'gm', f.campaign.id)).events.filter((e) => e.type === 'picture.show' && e.before === null && e.targetTable === 'picture_shows');
      expect(lines.map((e) => e.after?.entry_name).sort(), `the GM's lines (${ctx.side})`).toEqual(['Long store', 'What drifts there']);
    },
  },
];
