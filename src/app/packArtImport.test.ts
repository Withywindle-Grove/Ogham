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

  // Purpose: the pack lists only the art a stat block or a person names, written right: the fen at dusk, named by
  // nothing, is not among them, and neither is the GM-only face nor the art with no alt.
  it('lists only the art something names', () => {
    expect(readTestPack().art?.map((a) => a.id)).toEqual(['sl-art-wight', 'sl-art-osk']);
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
    expect(read.pack.art?.map((a) => a.id)).toEqual(['sl-art-osk']);
    expect(read.pack.entries.find((e) => e.packEntryId === 'sl-heron-wight')?.data).not.toHaveProperty('imageAlt');
    expect(readNamedArt(file).notes.filter((n) => n.includes(slashed))).toEqual([expect.stringContaining("isn't a valid id")]);
    expect(pictureOf({ kind: 'statBlock', data: { imageId: slashed, imageAlt: 'A grey figure.' } }, 'pack-hut')).toBeNull();
  });

  // Purpose: art that is named but not kept (Mott's GM-only face, Fern's with no alt) is counted among the pictures the
  // import leaves out, with the art nothing names (the fen at dusk) and the handout; the kept art is not.
  it('counts named art it does not keep among the pictures left out', () => {
    expect(readTestPack().warnings.filter((w) => w.includes('left out; the app reads maps'))).toEqual(['images: 1 handout, 3 art left out; the app reads maps, and art a creature or a person names, only so far.']);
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
    expect(pictures.out).toEqual([{ id: 'sl-art-wight', file: 'art/heron-wight.webp', name: 'Heron wight', kind: 'picture', why: 'absent' }]);
    expect([...world.files.keys()]).toEqual(['pack-files/pack-hut/sl-art-osk']);
    expect(await world.files.get('pack-files/pack-hut/sl-art-osk')?.text()).toBe('osk');
    // The card's count stays the maps': the test pack has none, so nothing is counted.
    expect(pictures.found).toEqual([]);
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
