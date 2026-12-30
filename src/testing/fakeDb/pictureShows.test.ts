// The stand-in's rule for a picture that is a diagram somewhere else in its pack (#2043; hard rule 5). No import writes
// this, so no shared scenario can reach it: the real database's answer is supabase/tests/scene-2043-place-pictures.test.ts,
// on the same cases. Invented names only.
import { expect, it } from 'vitest';
import { entryPicture, type PictureTables } from './pictureShows.ts';

const picture = (id: string, type: 'art' | 'crop') => ({ id, type, alt: 'Four bins from above.', title: '' });
const place = (id: string, pictures: object[]) => ({ pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name: id, data: { bookPictures: pictures } });
const lurker = { pack_id: 'pack-fen', kind: 'statBlock', pack_entry_id: 'lurker', name: 'Lurker', data: { imageId: 'fen-bins', imageAlt: 'By hand.' } };
const tables = (...library_entries: PictureTables['library_entries']): PictureTables => ({
  assets: [],
  campaign_packs: [{ campaign_id: 'fen', pack_id: 'pack-fen' }],
  library_entries,
  picture_shows: [],
  picture_put_aways: [],
});
const asked = (the_kind: string, the_entry: string) => ({ campaign: 'fen', party_group: 1, pack: 'pack-fen', the_kind, the_entry });
const answer = (at: PictureTables, kind: string, entry: string) => entryPicture(at, asked(kind, entry), () => true, (text) => text);

// Purpose: an image that one place holds as a picture and another as a diagram is the GM's, and so is one that a creature
// names by hand; without the diagram each is found, so it is the diagram that refuses it.
it('refuses a picture that another place of the pack holds as a diagram, whoever names it', () => {
  const [store, loft] = [place('store', [picture('fen-bins', 'art')]), place('loft', [picture('fen-bins', 'crop')])];
  expect(answer(tables(store, lurker), 'image', 'fen-bins')).toMatchObject({ path: 'pack-fen/fen-bins', name: 'store' });
  expect(answer(tables(store, lurker), 'statBlock', 'lurker')).toMatchObject({ path: 'pack-fen/fen-bins' });
  expect(answer(tables(store, loft, lurker), 'image', 'fen-bins')).toBeNull();
  expect(answer(tables(store, loft, lurker), 'statBlock', 'lurker')).toBeNull();
});
