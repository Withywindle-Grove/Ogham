// After a pack's Update, players are only shown the new version's own pictures (#2082; docs/specs/scene-build.md, SB4;
// hard rule 5). An image that was the GM's in an earlier version (a map, or a diagram in a place's text) and is a picture
// for players now can be shown once a file that came as a picture is in, whether a place, a creature or a person has it.
// An earlier version's file never counts, however late it comes. An Undo and a second import are Updates like any other,
// and a picture that was one all along asks for no new file. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { PICTURE_NOT_IN } from '../../app/showEntryPicture.ts';
import { PACK_FILES_BUCKET } from '../../core/files.ts';
import { addPictureCopy, loadPictureEye, showPicture, type PictureInput } from '../../modules/expedition/pictureShows.ts';
import { updatePack, updateWithUndo } from '../../modules/library/library.ts';
import { alts, copyOf, everything, fenPack, inTheFen, keepPicture, PNG, refusal, run, show, tapShow, type Fen } from './pictureFen.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226020407_scene_2082_new_pictures_only.sql';
const mirrors = { rule: `private.keep_pack_gm_images, private.entry_picture in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/scene-2082-new-pictures.test.ts' };

const NO_PICTURE = "There's no picture of that to show.";
const NOTHING = { read: [], stores: [[], [], []], files: [[], [], [], [], [], []] };

/** The images whose type a version may change, each with the entry that has it as a picture. */
const CHANGING = ['weir', 'eel', 'warden'] as const;
type Changing = (typeof CHANGING)[number];
const ALT: Record<Changing | 'lamps', string> = { weir: 'A weir of black stakes.', eel: 'An eel as long as a boat.', warden: 'A woman in a reed cloak.', lamps: 'Two lit lamps.' };
type Type = 'art' | 'crop' | 'map' | 'none';
type Types = Record<Changing, Type>;
const PICTURES: Types = { weir: 'art', eel: 'art', warden: 'art' };
/** What the images are while they are the GM's. */
const PLANS: Types = { weir: 'crop', eel: 'map', warden: 'crop' };

/** One version of the pack: what each image is in it, and the place whose text holds them. The lamps are always a picture. */
function version(number: string, types: Types, place = 'store') {
  const image = (id: Changing | 'lamps', type: Type): Row[] =>
    type === 'none' ? [] : [{ id, file: `art/${id}.webp`, type, title: type === 'map' ? 'The weir' : '', alt: ALT[id], visibility: type === 'art' ? 'revealable' : 'gm', ...(type === 'map' ? { locationIds: [place] } : {}) }];
  // A diagram is kept only where a place's text names it.
  const inText = CHANGING.filter((id) => types[id] === 'crop' || (id === 'weir' && types.weir === 'art'));
  return fenPack({
    version: number,
    images: [...image('lamps', 'art'), ...CHANGING.flatMap((id) => image(id, types[id]))],
    more: {
      locations: [{ id: place, name: `The ${place}`, type: 'location', gm: { text: { blocks: [{ picture: 'lamps' }, ...inText.map((picture) => ({ picture })), { p: 'Dust.' }] } } }],
      statBlocks: [{ id: 'long-eel', name: 'Long eel', imageId: 'eel' }],
      npcs: [{ id: 'warden', name: 'The warden', imageId: 'warden' }],
    },
  });
}

interface Store extends Fen {
  update: (pack: ReturnType<typeof version>) => Promise<unknown>;
  /** The files of these images as a version with those types brings them in, each holding `bytes` and its id. */
  keep: (bytes: string, types: Types, ids?: readonly Changing[]) => Promise<void>;
  of: (id: Changing | 'lamps') => PictureInput;
}

/** The campaign with a first version of those types imported, and every file of it in, each holding `old`. */
async function withPack(ctx: ScenarioContext, types: Types): Promise<Store> {
  const f = await inTheFen(ctx, version('1.0.0', types));
  const entry = { lamps: ['image', 'lamps'], weir: ['image', 'weir'], eel: ['statBlock', 'long-eel'], warden: ['npc', 'warden'] } as const;
  const store: Store = {
    ...f,
    update: (to) => ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: to }),
    keep: async (bytes, as, ids = CHANGING) => {
      for (const id of ids) if (as[id] !== 'none') await keepPicture(ctx, f.packId, id, `${bytes} ${id}`, as[id]);
    },
    of: (id) => ({ campaignId: f.campaign.id, group: 1, entry: { packId: f.packId, kind: entry[id][0], entryId: entry[id][1] } }),
  };
  await keepPicture(ctx, f.packId, 'lamps', 'old lamps');
  await store.keep('old', types);
  return store;
}

/** Neither the app nor the database shows it. */
async function notIn(ctx: ScenarioContext, f: Store, when: string, ids: readonly Changing[] = CHANGING): Promise<void> {
  const copyId = await ctx.as('gm', addPictureCopy, { campaignId: f.campaign.id, image: PNG('a copy made by hand') });
  for (const id of ids) {
    expect(await ctx.read('gm', (db) => loadPictureEye(db, f.of(id))), `${id}, ${when} (${ctx.side})`).toEqual({ picture: null, shown: false });
    expect(refusal(await tapShow(ctx, f.of(id))), `${id}, through the app, ${when} (${ctx.side})`).toBe(PICTURE_NOT_IN);
    expect(refusal(await run(ctx, 'gm', showPicture, { ...f.of(id), copyId })), `${id}, straight to the database, ${when} (${ctx.side})`).toBe(NO_PICTURE);
  }
}

/** Shows each, and gives the bytes of the file that Player A then has of it. */
async function shownBytes(ctx: ScenarioContext, f: Store, ids: readonly (Changing | 'lamps')[]): Promise<(string | undefined)[]> {
  const bytes = [];
  for (const id of ids) {
    const copyId = await copyOf(ctx, await show(ctx, f.of(id)));
    bytes.push(await ctx.read('playerA', async (db) => (await db.storage.from('campaign-files').download(`${f.campaign.id}/${copyId}`)).data?.text()));
  }
  return bytes;
}

export const scenarios: Scenario[] = [
  {
    says: "a map or a diagram that a new version makes a picture of a place, a creature or a person is not shown before the new version's file is in, also when an earlier version's file comes late; then players get the new file",
    mirrors,
    async run(ctx) {
      const f = await withPack(ctx, PLANS);
      await f.update(version('2.0.0', PICTURES));
      await notIn(ctx, f, 'after the Update');
      await f.keep('late', PLANS);
      await notIn(ctx, f, "the earlier version's files sent late");
      for (const who of ['playerA', 'outsider'] as const) {
        const seen = await everything(ctx, who, f, [...CHANGING]);
        expect({ read: seen.read, stores: seen.stores, files: seen.files }, `${who} (${ctx.side})`).toEqual(NOTHING);
        expect(leaksIn(seen.all, CHANGING.map((id) => ALT[id])), `${who}, everything (${ctx.side})`).toEqual([]);
      }

      // One file in lets that one be shown, and no other; a late one over it takes it back.
      await f.keep('new', PICTURES, ['weir']);
      await notIn(ctx, f, 'the other files not in', ['eel', 'warden']);
      await f.keep('late', PLANS, ['weir']);
      await notIn(ctx, f, 'a late file over the new one', ['weir']);
      await f.keep('new', PICTURES);
      expect(await shownBytes(ctx, f, CHANGING), `each with its file in (${ctx.side})`).toEqual(['new weir', 'new eel', 'new warden']);
      expect(await alts(ctx, 'playerA', f)).toEqual(CHANGING.map((id) => ALT[id]));
    },
  },
  {
    says: "an Update's Undo, a second import and an image left out for a version keep the rule: a picture is shown again when its file comes in again, and none is held back for good",
    mirrors,
    async run(ctx) {
      const f = await withPack(ctx, PICTURES);
      // The next version has a map and diagrams under those ids, its files in; its Undo puts the pictures back, not the files.
      const updated = await ctx.read('gm', (db, user) => updateWithUndo(createAppRegistry(), db, user, { id: f.packId, ownerUserId: user.id }, version('2.0.0', PLANS)));
      if (!updated.ok) throw new Error(updated.message);
      await f.keep('plan of', PLANS);
      const undone = await new Promise((onDone) => void updated.value({ isBusy: () => false, setBusy: () => undefined, onDone }));
      expect(undone, `the Undo (${ctx.side})`).toMatchObject({ ok: true });
      await notIn(ctx, f, 'after the Undo');
      // The first version imported again brings its files.
      await f.update(version('1.0.0', PICTURES));
      await f.keep('old', PICTURES);
      expect(await shownBytes(ctx, f, CHANGING), `after a second import (${ctx.side})`).toEqual(['old weir', 'old eel', 'old warden']);

      // Diagrams, then a version without the images, then pictures: the files are still the diagrams'.
      const g = await withPack(ctx, PLANS);
      await g.update(version('2.0.0', { weir: 'none', eel: 'none', warden: 'none' }));
      await g.update(version('3.0.0', PICTURES));
      await notIn(ctx, g, 'after a version without them');
      await g.keep('new', PICTURES);
      expect(await shownBytes(ctx, g, ['eel']), `with its file in (${ctx.side})`).toEqual(['new eel']);
    },
  },
  {
    says: "a place that the pack has dropped and the campaign still has holds no picture back: its diagram, now a picture elsewhere, is shown once the new file is in, and not before",
    mirrors,
    async run(ctx) {
      const f = await withPack(ctx, PLANS);
      await ctx.build.place(f.campaign, { name: 'The store', pack_id: f.packId, pack_entry_id: 'store' });
      await f.update(version('2.0.0', PICTURES, 'loft'));
      expect(await ctx.stored('library_entries', { pack_id: f.packId, pack_entry_id: 'store' }), `the store is kept (${ctx.side})`).toMatchObject([{ removed: true }]);
      await notIn(ctx, f, 'the store dropped');
      await f.keep('new', PICTURES);
      expect(await shownBytes(ctx, f, CHANGING), `with the files in (${ctx.side})`).toEqual(['new weir', 'new eel', 'new warden']);
    },
  },
  {
    says: "a picture that was a picture in the earlier versions too is shown after an Update with no file sent again, beside a map and a diagram of its pack",
    mirrors,
    async run(ctx) {
      const types: Types = { weir: 'crop', eel: 'art', warden: 'map' };
      const f = await withPack(ctx, types);
      await f.update(version('1.1.0', types));
      await f.update(version('1.2.0', types));
      expect(await shownBytes(ctx, f, ['lamps', 'eel']), `after two Updates (${ctx.side})`).toEqual(['old lamps', 'old eel']);
      await notIn(ctx, f, 'a diagram and a map', ['weir', 'warden']);
    },
  },
  {
    says: "a file sent before the app said what each is counts as a picture, unless its image was a map or a diagram in an earlier version",
    mirrors,
    async run(ctx) {
      const f = await withPack(ctx, { weir: 'none', eel: 'none', warden: 'none' });
      const sendBare = async (id: Changing, bytes: string) => {
        const sent = await ctx.read('gm', (db) => db.storage.from(PACK_FILES_BUCKET).upload(`${f.packId}/${id}`, PNG(bytes), { upsert: true, contentType: 'image/png' }));
        expect(sent.error, `${id} is in (${ctx.side})`).toBeNull();
      };
      await f.update(version('1.1.0', { weir: 'crop', eel: 'map', warden: 'art' }));
      for (const id of CHANGING) await sendBare(id, `bare ${id}`);
      await f.update(version('2.0.0', PICTURES));
      await notIn(ctx, f, 'a map and a diagram of before', ['weir', 'eel']);
      expect(await shownBytes(ctx, f, ['warden']), `a picture of before (${ctx.side})`).toEqual(['bare warden']);
      await f.keep('new', PICTURES);
      expect(await shownBytes(ctx, f, ['weir', 'eel']), `with their files in (${ctx.side})`).toEqual(['new weir', 'new eel']);
      // A bare file over one that said it is a picture says nothing again.
      await f.update(version('3.0.0', { ...PICTURES, weir: 'crop' }));
      await sendBare('weir', 'a bare diagram');
      await f.update(version('4.0.0', PICTURES));
      expect((await ctx.read('gm', (db) => loadPictureEye(db, f.of('weir'))))?.picture, `a bare diagram over a picture (${ctx.side})`).toBeNull();
    },
  },
];
