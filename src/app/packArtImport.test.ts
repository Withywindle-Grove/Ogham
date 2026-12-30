// PF6 of spec pack-format-for-the-scene (#1562; G-312): a creature's or a person's picture. The test seam (pfs-1) is the
// import, fed the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json: what the library entries
// keep, which pictures are kept with the pack, and what the one reader, pictureOf, gives back. Every name is invented.
import type { ChangeEvent } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeEntry } from '../modules/library/describe.ts';
import { packFile } from '../modules/library/exportPack.ts';
import { pictureOf, readNamedArt } from '../modules/library/packArt.ts';
import { readPackFile } from '../modules/library/packMarkdown.ts';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { ART_SIZE, fitWithin, shrinkArt } from './image.ts';
import { savePackPictures } from './importPictures.ts';
import { readChosenPack } from './packImport.ts';
// The test pack, as its words (Vite's ?raw), as bookRows.test.ts reads it.
import FIXTURE from '../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';

const asItCame = async (file: Blob) => file;

/** The test pack as the import reads it. */
function readTestPack() {
  const read = readPackFile('slate-hut.pack.json', FIXTURE);
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A file input's change for this one file, as the browser gives it. */
const chosen = (file: File) => ({ target: { files: [file], value: 'C:\\fakepath\\picked' } }) as unknown as ChangeEvent<HTMLInputElement>;

describe("the import keeps a picture's words on its stat block or person", () => {
  // Purpose: a stat block or a person whose imageId names revealable art with an alt keeps the image's alt and title
  // beside imageId; one whose imageId names nothing, a handout, GM-only art or art with no alt keeps no words.
  it('keeps alt and title beside imageId for art written right, and nothing for the rest', () => {
    const pack = readTestPack();
    const data = (id: string) => pack.entries.find((e) => e.packEntryId === id)?.data;
    expect(data('sl-heron-wight')).toMatchObject({ imageId: 'sl-art-wight', imageAlt: "A tall grey figure with a heron's head, knee-deep in black water.", imageTitle: 'The heron wight' });
    expect(data('sl-npc-osk')).toMatchObject({ imageId: 'sl-art-osk', imageAlt: 'A thin man with an eel trap on his back.', imageTitle: '' });
    for (const id of ['sl-reed-hag', 'sl-mud-crab', 'sl-npc-mott', 'sl-npc-fern', 'sl-bog-lurker', 'sl-npc-wren']) {
      expect(data(id), id).not.toHaveProperty('imageAlt');
      expect(data(id), id).not.toHaveProperty('imageTitle');
    }
  });

  // Purpose: the pack lists only the pictures a stat block, a person or a place's text names, written right: the fen at
  // dusk, named by nothing, is not among them, and neither is the GM-only face nor the art with no alt.
  it('lists only the pictures something names', () => {
    expect(readTestPack().art?.map((a) => a.id)).toEqual(['sl-art-wight', 'sl-art-osk', 'sl-art-lantern', 'sl-crop-bolt']);
  });

  // Purpose: a stat block whose picture the import kept draws the same lines as before it: no "Image alt" or "Image
  // title" row, on the stat block or in the entry's details.
  it("draws no row for the picture's words on the stat block", () => {
    const wight = readTestPack().entries.find((e) => e.packEntryId === 'sl-heron-wight')!;
    expect(wight.data).toHaveProperty('imageAlt');
    const labels = [...layOutStatBlock(wight.data, null).rest, ...describeEntry(wight, () => undefined, { gm: true }).lines].map((l) => l.label);
    expect(labels.filter((label) => /image|alt|title/i.test(label ?? ''))).toEqual([]);
  });

  // Purpose: an export leaves out the words the import added (imageAlt, imageTitle) on a stat block and a person, and
  // keeps the imageId the pack wrote.
  it('writes imageId back on export, without the words the import added', () => {
    const { file } = packFile({ name: 'The Slate Hut', version: '1', kind: 'adventure' }, readTestPack().entries);
    const written = (part: string, id: string) => (file[part] as Record<string, unknown>[]).find((e) => e.id === id)!;
    for (const [entry, imageId] of [[written('statBlocks', 'sl-heron-wight'), 'sl-art-wight'], [written('npcs', 'sl-npc-osk'), 'sl-art-osk']] as const) {
      expect(entry.imageId).toBe(imageId);
      expect(entry).not.toHaveProperty('imageAlt');
      expect(entry).not.toHaveProperty('imageTitle');
    }
  });

  // Purpose: picture words written in the file are never kept: a person whose imageId names GM-only art, and a stat block
  // whose imageId names a GM's map, get no picture from pictureOf, also in a pack that keeps no art at all (hard rule 5:
  // the map sits in the same folder of pack-files). The words the import adds are the image's own, whatever the file says.
  it('drops picture words the file wrote itself', () => {
    const file = JSON.parse(FIXTURE) as Record<'statBlocks' | 'npcs' | 'images', Record<string, unknown>[]>;
    const written = { imageAlt: 'Written by hand.', imageTitle: 'By hand' };
    const find = (part: 'statBlocks' | 'npcs', id: string) => file[part].find((e) => e.id === id)!;
    Object.assign(find('npcs', 'sl-npc-mott'), written);
    Object.assign(find('statBlocks', 'sl-heron-wight'), written);
    Object.assign(find('statBlocks', 'sl-reed-hag'), written, { imageId: 'sl-map-gm' });
    const map = { id: 'sl-map-gm', file: 'maps/hut.webp', type: 'map', title: 'The hut', alt: 'A plan of the hut.', visibility: 'gm', locationIds: ['sl-hut'] };
    const pictures = (images: Record<string, unknown>[]) => {
      const read = readPackFile('slate-hut.pack.json', JSON.stringify({ ...file, images }));
      if (!read.ok) throw new Error(read.message);
      return ['sl-npc-mott', 'sl-reed-hag', 'sl-heron-wight'].map((id) => pictureOf(read.pack.entries.find((e) => e.packEntryId === id)!, 'pack-hut')?.title ?? null);
    };
    expect(pictures([...file.images, map])).toEqual([null, null, 'The heron wight']);
    expect(pictures([map])).toEqual([null, null, null]);
  });

  // Purpose: a picture whose id isn't in the pattern of an id (one with a slash would name a file in another folder) is
  // not kept, the pack checker's note says why, and the reader gives no picture for an entry stored with such an id (#1664).
  it('keeps no picture whose id has a slash in it', () => {
    const file = JSON.parse(FIXTURE) as Record<'statBlocks' | 'images', Record<string, unknown>[]>;
    const slashed = 'art/sl-wight';
    file.statBlocks.find((e) => e.id === 'sl-heron-wight')!.imageId = slashed;
    file.images.find((i) => i.id === 'sl-art-wight')!.id = slashed;
    const read = readPackFile('slate-hut.pack.json', JSON.stringify(file));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.art?.map((a) => a.id)).toEqual(['sl-art-osk', 'sl-art-lantern', 'sl-crop-bolt']);
    expect(read.pack.entries.find((e) => e.packEntryId === 'sl-heron-wight')?.data).not.toHaveProperty('imageAlt');
    expect(readNamedArt(file).notes.filter((n) => n.includes(slashed))).toEqual([expect.stringContaining("isn't a valid id")]);
    expect(pictureOf({ kind: 'statBlock', data: { imageId: slashed, imageAlt: 'A grey figure.' } }, 'pack-hut')).toBeNull();
  });

  // Purpose: art whose id is no pack id is not kept and is named, so no art lands under a name that a printed sheet's page
  // has (`sheet!<id>`), which players are to read (hard rule 5); spaces round the id change nothing, before or after.
  it.each(['sheet!keep', ' sheet!keep ', 'Sl-Art', 'sl_art', 'sl/art'])('keeps no art with the id "%s"', (id) => {
    const file = JSON.parse(FIXTURE) as Record<'npcs' | 'images', Record<string, unknown>[]>;
    file.npcs.find((e) => e.id === 'sl-npc-osk')!.imageId = id;
    file.images.find((e) => e.id === 'sl-art-osk')!.id = id;
    const read = readPackFile('slate-hut.pack.json', JSON.stringify(file));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.art?.map((picture) => picture.id)).toEqual(['sl-art-wight', 'sl-art-lantern', 'sl-crop-bolt']);
    expect(pictureOf(read.pack.entries.find((e) => e.packEntryId === 'sl-npc-osk')!, 'pack-hut')).toBeNull();
    expect(readNamedArt(file).notes).toContain(`npcs: "sl-npc-osk": imageId names "${id.trim()}", which isn't a valid id (lowercase letters, digits and dashes); no picture is kept.`);
  });

  // Purpose: art that is named but not kept (Mott's GM-only face, Fern's with no alt) is counted among the pictures the
  // import leaves out, with the art nothing names (the fen at dusk) and the handout; the kept art is not.
  it('counts named art it does not keep among the pictures left out', () => {
    expect(readTestPack().warnings.filter((w) => w.includes('left out; the app reads maps'))).toEqual(["images: 1 handout, 3 art left out; the app reads maps, and the pictures a creature, a person or a place's text names, only so far."]);
  });

  // Purpose: the one reader gives a picture's path in pack-files (<pack id>/<image id>), its alt and its title (empty
  // when the image has none, never the entry's name, which may be the GM's), and nothing for an entry with no picture kept.
  it('pictureOf gives the path, alt and title, or nothing', () => {
    const pack = readTestPack();
    const entry = (id: string) => pack.entries.find((e) => e.packEntryId === id)!;
    expect(pictureOf(entry('sl-heron-wight'), 'pack-hut')).toEqual({ path: 'pack-hut/sl-art-wight', alt: "A tall grey figure with a heron's head, knee-deep in black water.", title: 'The heron wight' });
    expect(pictureOf(entry('sl-npc-osk'), 'pack-hut')).toEqual({ path: 'pack-hut/sl-art-osk', alt: 'A thin man with an eel trap on his back.', title: '' });
    for (const id of ['sl-reed-hag', 'sl-mud-crab', 'sl-npc-mott', 'sl-npc-fern', 'sl-bog-lurker', 'sl-tin-whistle']) expect(pictureOf(entry(id), 'pack-hut'), id).toBeNull();
  });
});

describe("the import keeps a creature's or a person's picture with the pack", () => {
  let world: FakeWorld;
  let gm: string;

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    world.tables.packs.push({ id: 'pack-hut', owner_user_id: gm, campaign_id: null, name: 'The Slate Hut (test pack)', version: '1.0', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-21T12:00:00Z' });
    world.signInAs(gm);
  });

  // Purpose: each named picture the bundle holds is kept at pack-files/<pack id>/<image id>; one it lacks is named as
  // missing; art that nothing names (the fen at dusk) and art not kept (GM-only, no alt) are never stored, though the
  // bundle holds them.
  it('keeps each named picture, names a missing one, and never keeps art nothing names', async () => {
    const zip = await makeZip({ 'slate-hut.pack.json': FIXTURE, 'art/osk.webp': 'osk', 'art/fen-at-dusk.webp': 'dusk', 'art/mott.webp': 'mott', 'art/fern.webp': 'fern' });
    const read = await readChosenPack(chosen(new File([zip as BlobPart], 'slate-hut.zip')));
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    const pictures = await savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-hut', ownerUserId: gm }, read.pack, read.bundle, asItCame);
    expect(pictures.out).toEqual([
      { id: 'sl-map-cellar', file: 'maps/cellar-labelled.webp', name: 'The cellar, with its labels', kind: 'map', type: 'map', why: 'absent' },
      { id: 'sl-map-cellar-blank', file: 'maps/cellar-blank.webp', name: 'The cellar, blank', kind: 'map', type: 'map', why: 'absent' },
      { id: 'sl-art-wight', file: 'art/heron-wight.webp', name: 'Heron wight', kind: 'picture', type: 'art', why: 'absent' },
      { id: 'sl-art-lantern', file: 'art/lantern.webp', name: 'The swinging lantern', kind: 'picture', type: 'art', why: 'absent' },
      { id: 'sl-crop-bolt', file: 'crops/bolt.webp', name: 'How the bolt works', kind: 'picture', type: 'crop', why: 'absent' },
    ]);
    expect([...world.files.keys()]).toEqual(['pack-files/pack-hut/sl-art-osk']);
    expect(await world.files.get('pack-files/pack-hut/sl-art-osk')?.text()).toBe('osk');
    // The card's count stays the maps': the cellar's two pictures, which this bundle lacks.
    expect(pictures.found).toEqual([]);
  });

  // Purpose (#2046): a picture that a place's text names is kept with the pack like any other, the GM's diagram too, and
  // so are both pictures of a level. Each file goes with what the pack says it is, which is what lets the database keep a
  // map and a diagram from players in every later version (#2082; hard rule 5).
  it("keeps the pictures of a place's text and of a level, each sent with what it is", async () => {
    const sent: Record<string, unknown> = {};
    const from = world.db.storage.from.bind(world.db.storage);
    vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
      const files = from(bucket);
      const upload = files.upload.bind(files);
      files.upload = (path, file, options) => {
        sent[path.replace('pack-hut/', '')] = options?.metadata;
        return upload(path, file, options);
      };
      return files;
    });
    const zip = await makeZip({ 'slate-hut.pack.json': FIXTURE, 'art/lantern.webp': 'lantern', 'crops/bolt.webp': 'bolt', 'maps/cellar-labelled.webp': 'labels', 'maps/cellar-blank.webp': 'blank' });
    const read = await readChosenPack(chosen(new File([zip as BlobPart], 'slate-hut.zip')));
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    await savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-hut', ownerUserId: gm }, read.pack, read.bundle, asItCame);
    expect([...world.files.keys()].sort()).toEqual(['sl-art-lantern', 'sl-crop-bolt', 'sl-map-cellar', 'sl-map-cellar-blank'].map((id) => `pack-files/pack-hut/${id}`));
    expect(sent).toEqual({ 'sl-art-lantern': { imageType: 'art' }, 'sl-crop-bolt': { imageType: 'crop' }, 'sl-map-cellar': { imageType: 'map' }, 'sl-map-cellar-blank': { imageType: 'map' } });
  });
});

describe("the pictures of a place's text (#2046)", () => {
  type Fields = Record<string, unknown>;
  const entriesOf = (file: unknown) => {
    const read = readPackFile('slate-hut.pack.json', JSON.stringify(file));
    if (!read.ok) throw new Error(read.message);
    return read.pack.entries;
  };
  const place = (entries: ReturnType<typeof entriesOf>, id: string) => entries.find((e) => e.kind === 'location' && e.packEntryId === id)!;
  const parsed = () => JSON.parse(FIXTURE) as Record<'locations' | 'images' | 'statBlocks', Fields[]>;
  const LANTERN = { id: 'sl-art-lantern', type: 'art', alt: 'A lantern swings over a bolted door in the rain.', title: 'The swinging lantern' };
  const BOLT = { id: 'sl-crop-bolt', type: 'crop', alt: 'A diagram of a bolt, its parts lettered A to C.', title: 'How the bolt works' };

  // Purpose: the place's entry holds each picture's id, type, alt and title, in the text's order, and its text stays as
  // written; a place whose text names none has no such list.
  it('keeps their words on the place’s entry, in the text’s order', () => {
    const entries = entriesOf(parsed());
    const cellar = place(entries, 'sl-cellar').data;
    expect(cellar.bookPictures).toEqual([LANTERN, BOLT]);
    expect((cellar.gm as { text: { blocks: Fields[] } }).text.blocks[2]).toEqual({ picture: 'sl-art-lantern' });
    expect(place(entries, 'sl-arrival').data).not.toHaveProperty('bookPictures');
  });

  // Purpose (hard rule 5): the list is the import's own. One written in the file, which could name a GM's map as art, is
  // dropped, on a place with pictures and on one without; and an export writes none.
  it('drops a list the file wrote itself, and writes none back', () => {
    const file = parsed();
    for (const location of file.locations) location.bookPictures = [{ id: 'sl-map-cellar', type: 'art', alt: 'Written by hand.', title: '' }];
    const entries = entriesOf(file);
    expect(place(entries, 'sl-cellar').data.bookPictures).toEqual([LANTERN, BOLT]);
    expect(place(entries, 'sl-loft').data).not.toHaveProperty('bookPictures');
    const { file: exported } = packFile({ name: 'The Slate Hut', version: '1', kind: 'adventure' }, entries);
    for (const location of exported.locations as Fields[]) expect(location, String(location.id)).not.toHaveProperty('bookPictures');
  });

  // Purpose (hard rule 5): a crop is the GM's alone. A creature whose imageId names a crop that a place's text keeps
  // gets no picture, so nothing can show it to the players.
  it('never gives a creature the crop that a place’s text keeps', () => {
    const file = parsed();
    file.statBlocks.find((e) => e.id === 'sl-heron-wight')!.imageId = 'sl-crop-bolt';
    const wight = entriesOf(file).find((e) => e.packEntryId === 'sl-heron-wight')!;
    expect(wight.data).not.toHaveProperty('imageAlt');
    expect(pictureOf(wight, 'pack-hut')).toBeNull();
  });

  // Purpose (hard rule 5): the checker doesn't run at import, so the import itself leaves out a players' picture that is
  // the GM's of another level, and says so; both pictures of a level written right stay as they are.
  it('leaves out a level’s players’ picture that is the GM’s', () => {
    const vttOf = (file: unknown, id: string) => place(entriesOf(file), id).data.vtt as Fields;
    const file = parsed();
    const written = file.locations.find((l) => l.id === 'sl-cellar')!.vtt as Fields;
    expect(vttOf(file, 'sl-cellar')).toEqual(written);
    file.locations.push({ id: 'sl-upstairs', name: 'Upstairs', type: 'floor', vtt: { columns: 4, playersPicture: written.gmPicture } });
    expect(vttOf(file, 'sl-upstairs')).toEqual({ columns: 4 });
    expect(vttOf(file, 'sl-cellar')).toEqual(written);
    const read = readPackFile('slate-hut.pack.json', JSON.stringify(file));
    expect(read.ok && read.pack.warnings.filter((w) => w.includes('playersPicture'))).toEqual([`locations: "sl-upstairs" vtt: playersPicture names "sl-map-cellar", which is the GM's picture (gmPicture) of a level; left out.`]);
  });

  // Purpose: only a picture the GM can use is kept: a handout, a map, art that isn't revealable, and an image with no
  // file or no alt are not, and neither is one that the text names inside a box or beside words in one block.
  it('keeps no picture of another type, none that is hidden art, and none inside a box', () => {
    const file = parsed();
    file.images.push({ id: 'sl-crop-nofile', type: 'crop', alt: 'A crop.' }, { id: 'sl-crop-noalt', type: 'crop', file: 'crops/x.webp' });
    const ids = ['sl-handout-note', 'sl-map-cellar', 'sl-art-secret', 'sl-crop-nofile', 'sl-crop-noalt', 'sl-nowhere'];
    const cellar = file.locations.find((l) => l.id === 'sl-cellar')!;
    cellar.gm = { text: { blocks: [...ids.map((picture) => ({ picture })), { box: [{ p: 'A hatch.' }, { picture: 'sl-art-lantern' }] }, { p: 'A bolt.', picture: 'sl-crop-bolt' }] } };
    expect(place(entriesOf(file), 'sl-cellar').data).not.toHaveProperty('bookPictures');
  });
});

describe("a pack's art is made smaller (07 §9: art up to 1600 px)", () => {
  // Purpose: art is held to 1600 px on its longest side, keeping the shape.
  it('fits large art within 1600 px', () => {
    expect(ART_SIZE).toBe(1600);
    expect(fitWithin(4800, 3200, ART_SIZE)).toEqual({ width: 1600, height: 1067 });
  });

  // Purpose: art already within 1600 px goes exactly as it came, never redrawn, as a map does.
  it('sends art that already fits as it came', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: ART_SIZE, height: 900, close: () => undefined })));
    try {
      const file = new Blob(['a wight'], { type: 'image/webp' });
      expect(await shrinkArt(file)).toBe(file);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
