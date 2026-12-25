// A picture in a place's text, shown to a group (#2043; migration 20261226021623_scene_2043_place_pictures.sql). What a
// player and a GM meet through the app is the shared scenarios' (placePictures.scenario.ts in src/testing/scenarios, run
// on this database by scenarios.test.ts). Here: what no import writes, so only the real database can answer. A local
// stack or the TEST project; invented names.
//   Purpose:
//   1. An image that any place of the pack holds as a crop is refused, also where another place calls it art and where a
//      creature names it with words written by hand (hard rule 5).
//   2. An entry stored in an odd shape opens no file and breaks no read: `bookPictures` that is no list, a list of odd
//      things, an id with a slash, words that are blank or no words.
//   3. The kinds of a show are the three there are, on every write.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadPictureEye, type PicturedEntry } from '../../src/modules/expedition/pictureShows.ts';
import { buildWorld, must, PACK_BUCKET, tearDownWorld, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
const PNG = () => new Blob(['invented picture'], { type: 'image/png' });
const eye = async (kind: PicturedEntry['kind'], entryId: string) =>
  loadPictureEye(world.gm.db as unknown as Db, { campaignId: world.campaignId, group: 1, entry: { packId: pack, kind, entryId } });
const FILES = ['lamps', 'bins', 'plan', 'blank', 'numbered', 'deeper/lamps'];

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Salt House', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const entry = (kind: string, id: string, data: Row) => ({ pack_id: pack, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  const art = (id: unknown, alt: unknown = 'Two lit lamps.') => ({ id, type: 'art', alt, title: '' });
  must(
    await world.admin
      .from('library_entries')
      .insert([
        entry('location', 'store', { bookPictures: [art('lamps', '  Lamps, near [[npc:osk|Osk]]. '), { id: 'bins', type: 'crop', alt: 'The bins from above.', title: '' }] }),
        entry('location', 'loft', { bookPictures: [art('bins', 'Written by hand.'), art('plan'), art('blank', '   '), art('numbered', 7), art('deeper/lamps'), art(`../${pack}/lamps`)] }),
        entry('location', 'odd-words', { bookPictures: 'lamps' }),
        entry('location', 'odd-list', { bookPictures: [null, 7, 'lamps', ['lamps'], { id: ['lamps'], type: 'art' }] }),
        entry('statBlock', 'bin-thing', { imageId: 'bins', imageAlt: 'Written by hand.' }),
        entry('statBlock', 'lamp-thing', { imageId: 'lamps', imageAlt: 'A drifting lamp.' }),
        entry('map', 'plan', { file: 'maps/store.png' }),
      ])
      .select('id'),
  );
  for (const name of FILES) must(await world.admin.storage.from(PACK_BUCKET).upload(`${pack}/${name}`, PNG()));
}, 120_000);

afterAll(async () => {
  // The world's tear-down lists a pack's folder, not the folders in it.
  await world.admin.storage.from(PACK_BUCKET).remove([`${pack}/deeper/lamps`]);
  await tearDownWorld(world);
}, 60_000);

describe("a picture of a place's text, in the database", () => {
  it('refuses a crop by whatever names it', async () => {
    expect(await eye('image', 'bins')).toEqual({ picture: null, shown: false });
    expect(await eye('statBlock', 'bin-thing')).toEqual({ picture: null, shown: false });
    // The same creature's rule on a picture that is no crop: it has one.
    expect(await eye('statBlock', 'lamp-thing')).toEqual({ picture: { path: `${pack}/lamps`, alt: 'A drifting lamp.' }, shown: false });
  });

  it('opens no other file for a place stored in an odd shape, and gives link marks as plain words', async () => {
    expect(await eye('image', 'lamps')).toEqual({ picture: { path: `${pack}/lamps`, alt: 'Lamps, near Osk.' }, shown: false });
    for (const id of ['plan', 'blank', 'numbered', 'deeper/lamps', `../${pack}/lamps`, '', 'store']) expect(await eye('image', id), id).toEqual({ picture: null, shown: false });
  });

  it('takes a show of the three kinds and no other', async () => {
    const copy = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'mapView', name: '', visibility: 'gm' }).select('id').single()).id as string;
    const row = (kind: string) => ({ campaign_id: world.campaignId, group_number: 1, pack_id: pack, entry_kind: kind, entry_id: 'lamps', entry_name: 'Lamps', asset_id: copy, alt: 'Lamps.' });
    expect((await world.admin.from('picture_shows').insert(row('location')).select('id')).error?.code).toBe('23514');
    for (const kind of ['statBlock', 'npc', 'image']) must(await world.admin.from('picture_shows').insert(row(kind)).select('id'));
    must(await world.admin.from('picture_shows').delete().eq('campaign_id', world.campaignId).select('id'));
  });
});
