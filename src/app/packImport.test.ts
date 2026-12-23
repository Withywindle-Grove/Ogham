// Choosing a pack file: the one helper the Rules library, Setting rules and New campaign share (health item 5).
import type { ChangeEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryPack } from '../modules/library/library.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { readPackFile } from '../modules/library/packMarkdown.ts';
import {
  cameInLine,
  importedWords,
  matchPicked,
  missingWords,
  oneAtATimeWords,
  readChosenPack,
  savePackPictures,
  stepWords,
  unclearHead,
  unclearNotes,
  updatePreview,
  withReplacedNotes,
} from './packImport.ts';

/** A file input's change, as the browser gives it (value is what the input shows as picked). */
function chosen(files: File[]) {
  const target = { files, value: 'C:\\fakepath\\picked' };
  return { event: { target } as unknown as ChangeEvent<HTMLInputElement>, target };
}

const fenGear = JSON.stringify({ format: 'tabletop-pack', meta: { name: 'Fen Gear' }, items: [{ id: 'rope', name: 'Rope' }, { id: 'reed-lamp', name: 'Reed lamp' }] });

describe('reading a chosen pack file', () => {
  it('nothing picked: nothing to read, and the input is cleared', async () => {
    const { event, target } = chosen([]);
    expect(await readChosenPack(event)).toBeNull();
    expect(target.value).toBe('');
  });

  it('a good file gives its pack, and the input is cleared so the same file can be picked again', async () => {
    const { event, target } = chosen([new File([fenGear], 'fen-gear.json')]);
    const read = await readChosenPack(event);
    expect(read).toMatchObject({ ok: true, pack: { meta: { name: 'Fen Gear' } } });
    expect(read?.ok && read.pack.entries.map((e) => e.name)).toEqual(['Rope', 'Reed lamp']);
    expect(target.value).toBe('');
  });

  it('a broken file gives a message in plain words, not an error', async () => {
    const read = await readChosenPack(chosen([new File(['{ not json'], 'fen-gear.json')]).event);
    expect(read?.ok).toBe(false);
    expect(read?.ok === false && read.message.length).toBeGreaterThan(0);
  });
});

describe('the preview of an update', () => {
  let world: FakeWorld;
  let gm: string;
  const target = (): LibraryPack => ({
    id: 'pack-fen',
    ownerUserId: gm,
    name: 'Fen Gear',
    version: '1',
    kind: 'setting',
    formatVersion: 2,
    source: '',
    importedAt: '2026-10-18T12:00:00Z',
    counts: { item: 1 },
    extraMeta: {},
    description: '',
    requires: [],
    words: {},
    usedBy: [],
  });

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Gear', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({ id: 'entry-lantern', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'lantern', name: 'Lantern', data: { id: 'lantern', name: 'Lantern' } });
    world.signInAs(gm);
  });

  it('compares the file with what the library has now', async () => {
    const read = await readChosenPack(chosen([new File([fenGear], 'fen-gear.json')]).event);
    if (!read?.ok) throw new Error('the file should read');
    const made = await updatePreview(world.db, target(), read.pack);
    if (!made.ok) throw new Error(made.message);
    expect(made.preview.mode).toBe('update');
    if (made.preview.mode !== 'update') return;
    expect(made.preview.diff.added.map((e) => e.name)).toEqual(['Rope', 'Reed lamp']);
    expect(made.preview.diff.removed.map((e) => e.name)).toEqual(['Lantern']);
  });

  // Purpose (review of #476, Important 2 and the driver's note a): the preview reads the places as the Update does. A
  // retired campaign's place is neither counted nor named; a place whose entry an earlier version removed (the library
  // kept it, marked removed) and the new file brings back is listed as taking the book's new words.
  it('reads the places as the Update does: a retired campaign’s left out, an entry brought back listed', async () => {
    const lockData = (text: string) => ({ id: 'fen-lock', name: 'The Fen Lock', playerView: { text } });
    const millData = (text: string) => ({ id: 'sunken-mill', name: 'The Sunken Mill', playerView: { text } });
    const marsh = world.addCampaign('The Marsh Road', gm);
    const winter = world.addCampaign('Winter at Reedholm', gm);
    const campaign = world.tables.campaigns.find((c) => c.id === winter);
    if (campaign) campaign.retired_at = '2026-11-30T12:00:00Z';
    for (const c of [marsh, winter]) world.tables.campaign_packs.push({ id: `link-${c}`, campaign_id: c, pack_id: 'pack-fen', pack_name: 'Fen Gear', option_choices: {}, overrides: {}, priority: 1 });
    world.tables.library_entries.push(
      { id: 'e-mill', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'sunken-mill', name: 'The Sunken Mill', data: millData('A tall mill.'), removed: false },
      { id: 'e-lock', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'fen-lock', name: 'The Fen Lock', data: lockData('A stone lock.'), removed: true },
    );
    const store = (campaignId: string, id: string, entryId: string, data: Record<string, unknown>) => {
      const name = String(data.name);
      world.tables.places.push({ id, campaign_id: campaignId, name, players_name: '', description: '', pack_id: 'pack-fen', pack_entry_id: entryId, undone: false, version: 1 });
      world.tables.place_notes.push({ id, campaign_id: campaignId, traps: '', puzzles: '', encounters: '', treasure: '', doors: '', undone: false, version: 1 });
      const body = String((data.playerView as { text: string }).text);
      world.tables.place_pieces.push({ id: `${id}-piece`, campaign_id: campaignId, place_id: id, kind: 'description', body, lead: '', position: 0, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, version: 1, created_at: '2026-12-01T10:00:00Z' });
    };
    store(marsh, 'place-mill', 'sunken-mill', millData('A tall mill.'));
    store(marsh, 'place-lock', 'fen-lock', lockData('A stone lock.'));
    store(winter, 'place-winter-mill', 'sunken-mill', millData('A tall mill.'));
    const file = JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen Gear', version: '2' }, locations: [millData('A tall mill on stilts.'), lockData('A stone lock, its gates rusted.')] });
    const read = await readChosenPack(chosen([new File([file], 'fen-gear.json')]).event);
    if (!read?.ok) throw new Error('the file should read');
    const made = await updatePreview(world.db, target(), read.pack);
    if (!made.ok || made.preview.mode !== 'update') throw new Error('the preview should load');
    expect(made.preview.places?.refreshed).toEqual([
      { placeId: 'place-lock', name: 'The Fen Lock', campaignName: 'The Marsh Road' },
      { placeId: 'place-mill', name: 'The Sunken Mill', campaignName: 'The Marsh Road' },
    ]);
    expect(made.preview.places?.refreshedIn).toEqual(['The Marsh Road']);
    expect(made.preview.places?.kept).toEqual([]);
  });

  it("says so in plain words when the library can't be read", async () => {
    const read = await readChosenPack(chosen([new File([fenGear], 'fen-gear.json')]).event);
    if (!read?.ok) throw new Error('the file should read');
    // The connection drops while the library is read.
    // Each read fails, whether it is ranged (the entries) or read whole (the campaigns using the pack, #318).
    const dropped = { data: null, error: { message: 'offline' } };
    const chain: Record<string, unknown> = { range: async () => dropped, then: (done: (value: typeof dropped) => unknown) => Promise.resolve(dropped).then(done) };
    for (const step of ['select', 'eq', 'in', 'order']) chain[step] = () => chain;
    const failing = { ...world.db, from: () => chain };
    expect(await updatePreview(failing as unknown as typeof world.db, target(), read.pack)).toEqual({ ok: false, message: "Couldn't load what's in your library now. Try again." });
  });
});

// A pack arrives with its pictures in one bundled file (B14, p2p-27; mockup december/24, IM1 and IM1b). Invented pack.
const saltwick = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'saltwick-island', name: 'Saltwick Island', kind: 'adventure' },
  locations: [
    { id: 'drowned-harbour', name: 'The Drowned Harbour' },
    { id: 'shingle-beach', name: 'The Shingle Beach' },
    { id: 'the-cove', name: 'The Cove' },
  ],
  images: [
    { id: 'map-harbour', file: 'images/map-harbour.png', type: 'map', title: 'The Drowned Harbour', alt: 'A harbour, half under water.', locationIds: ['drowned-harbour'] },
    { id: 'map-beach', file: 'images/map-beach.png', type: 'map', title: 'The Shingle Beach', alt: 'A long beach of grey stones.', locationIds: ['shingle-beach', 'the-cove'] },
  ],
});
const bundleOf = async (files: Record<string, string>) => new File([(await makeZip(files)) as BlobPart], 'saltwick-island.zip');
const asItCame = async (file: Blob) => file;

describe('a pack that arrives with its pictures in one bundled file (B14)', () => {
  let world: FakeWorld;
  let gm: string;
  let sam: string;

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    world.tables.packs.push({ id: 'pack-salt', owner_user_id: gm, campaign_id: null, name: 'Saltwick Island', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '', updated_at: '2026-11-22T12:00:00Z' });
    world.signInAs(gm);
  });
  afterEach(() => vi.useRealTimers());

  // Purpose: a .zip is read by the app itself: the pack file inside gives the pack, as a plain pack file would.
  it('a bundle gives its pack, read from the pack file inside, and the bundle with its name', async () => {
    const read = await readChosenPack(chosen([await bundleOf({ 'saltwick-island/saltwick-island.pack.json': saltwick, 'saltwick-island/images/map-harbour.png': 'harbour' })]).event);
    if (!read?.ok) throw new Error('the bundle should read');
    expect(read.pack.meta.name).toBe('Saltwick Island');
    expect(read.pack.entries.filter((e) => e.kind === 'map').map((e) => e.name)).toEqual(['The Drowned Harbour', 'The Shingle Beach']);
    expect(read.bundle?.name).toBe('saltwick-island.zip');
    expect(read.bundle?.picture('images/map-harbour.png')).not.toBeNull();
    expect(read.bundle?.picture('images/map-beach.png')).toBeNull();
  });

  // Purpose: a plain pack file has no bundle (it imports as before), and a .zip that is no bundle says why.
  it('a plain file has no bundle; a .zip with no pack file says so in plain words', async () => {
    const plain = await readChosenPack(chosen([new File([saltwick], 'saltwick-island.pack.json')]).event);
    expect(plain?.ok && plain.bundle).toBeUndefined();
    const empty = await readChosenPack(chosen([await bundleOf({ 'images/map-harbour.png': 'harbour' })]).event);
    expect(empty).toEqual({ ok: false, message: 'That .zip holds no pack file (a .json or .md file). Nothing was read.' });
  });

  // Purpose: once the pack is saved, each picture found is kept with the pack; a missing one is named and nothing is
  // refused for it.
  it('keeps each picture found with the pack and names the missing one', async () => {
    const read = await readChosenPack(chosen([await bundleOf({ 'saltwick-island.pack.json': saltwick, 'images/map-harbour.png': 'harbour' })]).event);
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    const pictures = await savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-salt', ownerUserId: gm }, read.pack, read.bundle, asItCame);
    expect(pictures.found.map((m) => m.title)).toEqual(['The Drowned Harbour']);
    expect(pictures.missing.map((m) => m.file)).toEqual(['images/map-beach.png']);
    const kept = world.files.get('pack-files/pack-salt/map-harbour');
    expect(kept?.type).toBe('image/png');
    expect(await kept?.text()).toBe('harbour');
    expect([...world.files.keys()]).toEqual(['pack-files/pack-salt/map-harbour']);
  });

  // Purpose: only the pack's owner keeps a picture with it: someone else's attempt stores nothing.
  it("someone who doesn't own the pack keeps nothing with it", async () => {
    const read = await readChosenPack(chosen([await bundleOf({ 'saltwick-island.pack.json': saltwick, 'images/map-harbour.png': 'harbour' })]).event);
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    world.signInAs(sam);
    const pictures = await savePackPictures(world.db, { id: sam, roles: {} }, { id: 'pack-salt', ownerUserId: gm }, read.pack, read.bundle, asItCame);
    expect(pictures.found).toEqual([]);
    expect(world.files.size).toBe(0);
  });

  // Purpose: a picture the device can't read as a picture is named as missing, and the others are still kept.
  it('a picture that cannot be read is named as missing', async () => {
    const read = await readChosenPack(chosen([await bundleOf({ 'saltwick-island.pack.json': saltwick, 'images/map-harbour.png': 'harbour', 'images/map-beach.png': 'not a picture' })]).event);
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    const shrink = async (file: Blob) => {
      if ((await file.text()) === 'not a picture') throw new Error('unreadable');
      return file;
    };
    const pictures = await savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-salt', ownerUserId: gm }, read.pack, read.bundle, shrink);
    expect(pictures.found.map((m) => m.id)).toEqual(['map-harbour']);
    expect(pictures.missing.map((m) => m.id)).toEqual(['map-beach']);
  });

  /** Imports both maps while Storage loses the sends `isLost` names (by count, from 1); the pauses pass at once. */
  async function importWhile(isLost: (nth: number) => boolean, files: Record<string, string> = { 'images/map-harbour.png': 'harbour', 'images/map-beach.png': 'beach' }, text = saltwick) {
    const read = await readChosenPack(chosen([await bundleOf({ 'saltwick-island.pack.json': text, ...files })]).event);
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    const from = world.db.storage.from.bind(world.db.storage);
    const sent: string[] = [];
    vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
      const real = from(bucket);
      const upload = real.upload.bind(real);
      return Object.assign(real, {
        upload: (...args: Parameters<typeof upload>) => {
          sent.push(args[0].split('/')[1]!);
          return isLost(sent.length) ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : upload(...args);
        },
      });
    });
    const realTimeout = globalThis.setTimeout;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let over = false;
    const saving = savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-salt', ownerUserId: gm }, read.pack, read.bundle, asItCame).finally(() => (over = true));
    // Unpacking the .zip runs on real time, so the pauses are passed as they come up.
    while (!over) {
      await vi.advanceTimersByTimeAsync(1000);
      await new Promise((done) => realTimeout(done, 0));
    }
    return { pictures: await saving, sent };
  }

  // Purpose (#2015): a map lost once on the way is sent again by itself and counts as in; nothing is missing.
  it('a map lost once on the way still goes in', async () => {
    const { pictures, sent } = await importWhile((nth) => nth === 1);
    expect(sent).toEqual(['map-harbour', 'map-harbour', 'map-beach']);
    expect(pictures.found.map((m) => m.id)).toEqual(['map-harbour', 'map-beach']);
    expect(pictures.missing).toEqual([]);
  });

  // Purpose (#2015): a map lost at every try is missing, and the next one is still sent.
  it('a map lost at every try is missing, and the next still goes in', async () => {
    const { pictures } = await importWhile((nth) => nth <= 4);
    expect(pictures.missing.map((m) => m.id)).toEqual(['map-harbour']);
    expect(pictures.found.map((m) => m.id)).toEqual(['map-beach']);
  });

  // Purpose (#2015): a picture the bundle doesn't hold is never sent, so never tried again.
  it('a map absent from the .zip is never sent', async () => {
    const { pictures, sent } = await importWhile(() => false, { 'images/map-beach.png': 'beach' });
    expect(sent).toEqual(['map-beach']);
    expect(pictures.missing.map((m) => m.id)).toEqual(['map-harbour']);
  });

  // Purpose (#2015): with the line down, two maps lost in a row end the sending: the third is missing without a wait.
  it('after two maps lost in a row the rest are not sent', async () => {
    const three = JSON.parse(saltwick) as { images: { id: string; file: string }[] };
    three.images.push({ ...three.images[0]!, id: 'map-cove', file: 'images/map-cove.png' });
    const { pictures, sent } = await importWhile(() => true, { 'images/map-harbour.png': 'harbour', 'images/map-beach.png': 'beach', 'images/map-cove.png': 'cove' }, JSON.stringify(three));
    expect(sent).toHaveLength(8);
    expect(sent).not.toContain('map-cove');
    expect(pictures.missing.map((m) => m.id)).toEqual(['map-harbour', 'map-beach', 'map-cove']);
  });

  // Purpose (B11; FX2-15): the picture save reports after each picture how many are done, of how many, a missing one
  // counted too, so the import's card can say "Saving its maps: 1 of 2." and fill its bar.
  it('reports after each picture how many are done, of how many', async () => {
    const read = await readChosenPack(chosen([await bundleOf({ 'saltwick-island.pack.json': saltwick, 'images/map-harbour.png': 'harbour' })]).event);
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    const heard: string[] = [];
    await savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-salt', ownerUserId: gm }, read.pack, read.bundle, asItCame, (done, of) => heard.push(`${done} of ${of}`));
    expect(heard).toEqual(['1 of 2', '2 of 2']);
  });
});

describe("the import's card's words (FX2-15; 72-H1 to H3)", () => {
  const pack = (kind: string, parts: Record<string, unknown>, meta: Record<string, unknown> = {}) => {
    const read = readPackFile('mill.pack.json', JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'The Sunken Mill', kind, ...meta }, ...parts }));
    if (!read.ok) throw new Error(read.message);
    return read.pack;
  };

  // Purpose (B11): the step's line counts the maps; the pack's own save is one step, in words with no count.
  it('says the step: the pack with no count, its maps counted', () => {
    expect(stepWords({ kind: 'pack' })).toBe('Saving the pack.');
    expect(stepWords({ kind: 'maps', done: 3, of: 5 })).toBe('Saving its maps: 3 of 5.');
    expect(stepWords({ kind: 'pack' })).not.toMatch(/\d/);
  });

  // Purpose (72-H1): a second import while one runs is refused in the frame's words.
  it('refuses a second import in the frame\'s words', () => {
    expect(oneAtATimeWords('The Sunken Mill', { kind: 'maps', done: 3, of: 5 })).toBe('One import at a time: The Sunken Mill is still saving its maps.');
    expect(oneAtATimeWords('The Sunken Mill', { kind: 'pack' })).toBe('One import at a time: The Sunken Mill is still being saved.');
  });

  // Purpose (B30; 72-H2): what came in is one line, by kind, the last joined with "and".
  it('says what came in as one line by kind', () => {
    const mill = pack('adventure', { locations: [{ id: 'sluice', name: 'The Sluice' }, { id: 'loft', name: 'The Loft' }], tables: [{ id: 'sounds', name: 'Mill sounds', rows: [] }] });
    expect(cameInLine(mill)).toMatch(/^An adventure: [^.]+ and [^.]+\.$/);
    expect(cameInLine(mill)).toContain('2 places');
    expect(cameInLine(pack('setting', { items: [{ id: 'rope', name: 'Rope' }] }))).toBe('Setting rules: 1 item.');
    const rope = pack('homebrew', { items: [{ id: 'rope', name: 'Rope' }] });
    expect(cameInLine(rope)).toBe('Homebrew: 1 item.');
    expect(cameInLine({ ...rope, counts: {} })).toBe('Homebrew, with nothing in it yet.');
    // 999 of a kind reads as a number, never cut.
    const many = pack('adventure', { locations: Array.from({ length: 999 }, (_, i) => ({ id: `place-${i}`, name: `Place ${i}` })) });
    expect(cameInLine(many)).toBe('An adventure: 999 places.');
  });

  // Purpose (72-H2, H3): the fold's head counts the importer's own notes, and an expected note (no fault) is left out.
  it("the fold's head and lines: the importer's notes, the expected ones left out", () => {
    expect(unclearHead(1)).toBe("1 thing the pack didn't say clearly");
    expect(unclearHead(3)).toBe("3 things the pack didn't say clearly");
    const odd = pack('setting', { items: [{ id: 'rope', name: 'Rope' }], gizmos: [], sheetFields: [] });
    const notes = unclearNotes(odd);
    expect(notes.some((note) => note.includes('"gizmos"'))).toBe(true);
    expect(notes.some((note) => note.includes('"sheetFields"'))).toBe(false);
    expect(unclearNotes(pack('setting', { items: [{ id: 'rope', name: 'Rope' }] }))).toEqual([]);
  });

  // Purpose: the words are the approved ones (IM1's toast; IM1b's one consequence), for one and for several.
  it('says what was imported and what a missing picture costs, in the approved words', async () => {
    expect(importedWords('Saltwick Island', 2)).toBe('Saltwick Island imported, with 2 maps.');
    expect(importedWords('Saltwick Island', 1)).toBe('Saltwick Island imported, with 1 map.');
    expect(importedWords('Saltwick Island', 2, true)).toBe('Saltwick Island updated, with 2 maps.');
    const read = await readChosenPack(chosen([new File([saltwick], 'saltwick-island.pack.json')]).event);
    if (!read?.ok) throw new Error('the file should read');
    const map = (locationIds: string[]) => ({ id: 'map-beach', file: 'images/map-beach.png', title: 'The beach chart', alt: '', locationIds, source: '' });
    expect(missingWords(map(['shingle-beach']), read.pack)).toBe('The Shingle Beach has no map until this picture is added.');
    expect(missingWords(map(['shingle-beach', 'the-cove']), read.pack)).toBe('The Shingle Beach and The Cove have no map until this picture is added.');
    expect(missingWords(map([]), read.pack)).toBe('The beach chart has no picture until this one is added.');
    // A map of many places names the first three and counts the rest.
    const many = { entries: Array.from({ length: 12 }, (_, i) => ({ kind: 'location' as const, packEntryId: `room-${i + 1}`, name: `Room ${i + 1}`, data: {} })) };
    expect(missingWords(map(many.entries.map((e) => e.packEntryId)), many)).toBe('Room 1, Room 2, Room 3 and 9 more have no map until this picture is added.');
  });

  // Purpose (KG-8, #967): a map naming a place by an id the place's `replaces` lists names the place, not the map.
  it('names a place a map lists by its old id', () => {
    const map = { id: 'map-beach', file: 'images/map-beach.png', title: 'The beach chart', alt: '', locationIds: ['old-beach'], source: '' };
    const pack = { entries: [{ kind: 'location' as const, packEntryId: 'shingle-beach', name: 'The Shingle Beach', data: { replaces: ['old-beach'] } }] };
    expect(missingWords(map, pack)).toBe('The Shingle Beach has no map until this picture is added.');
  });

  // Purpose: "Add it…" with one picture missing takes the file picked whatever its name; with several, each file goes
  // to the map that names it, and a file no map names is left out.
  it('matches the files picked to the missing pictures', () => {
    const beach = { id: 'map-beach', file: 'images/map-beach.png', title: 'The Shingle Beach', alt: '', locationIds: [], source: '' };
    const cove = { id: 'map-cove', file: 'images/Map-Cove.png', title: 'The Cove', alt: '', locationIds: [], source: '' };
    expect(matchPicked([beach], [{ name: 'IMG_0042.jpeg' }])).toEqual([{ map: beach, file: { name: 'IMG_0042.jpeg' } }]);
    expect(matchPicked([beach, cove], [{ name: 'map-cove.PNG' }, { name: 'holiday.png' }])).toEqual([{ map: cove, file: { name: 'map-cove.PNG' } }]);
    expect(matchPicked([beach, cove], [{ name: 'holiday.png' }])).toEqual([]);
  });
});

describe("the preview's note on an old id (A-D12, #364)", () => {
  // Purpose: importing a zine that names the setting it requires, with that setting in the library, the preview
  // notes the zine's kit line naming the setting's old item id, once; alone it says nothing new; the entries are
  // what the file held.
  const zine = JSON.stringify({
    format: 'tabletop-pack',
    meta: { name: 'Reed zine', id: 'reed-zine', kind: 'adventure', requires: ['fen-setting'] },
    startingKits: [{ id: 'reed-cutters-pack', name: "Reed-cutter's pack", items: [{ itemId: 'lantern-of-the-drowned', qty: 1 }] }],
  });
  const setting = (gm: string): LibraryPack => ({ id: 'pack-fen', ownerUserId: gm, name: 'Fen Setting', version: '1', kind: 'setting', formatVersion: 2, source: '', importedAt: '2026-10-18T12:00:00Z', counts: { item: 1 }, extraMeta: { id: 'fen-setting' }, description: '', requires: [], words: {}, usedBy: [] });

  it('notes each reference resolved by an old id, and nothing without the setting', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Setting', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { id: 'fen-setting' } });
    world.tables.library_entries.push({ id: 'entry-lantern', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'lantern-07', name: 'Drowned lantern', data: { id: 'lantern-07', name: 'Drowned lantern', replaces: ['lantern-of-the-drowned'] } });
    world.signInAs(gm);
    const read = await readChosenPack(chosen([new File([zine], 'reed-zine.json')]).event);
    if (!read?.ok) throw new Error('the file should read');
    const entries = JSON.stringify(read.pack.entries);
    const noted = await withReplacedNotes(world.db, [setting(gm)], read.pack);
    expect(noted.warnings.filter((w) => w.includes('now calls'))).toEqual([`startingKits: "reed-cutters-pack", line 1 names "lantern-of-the-drowned", which Fen Setting now calls "lantern-07".`]);
    expect(JSON.stringify(noted.entries)).toBe(entries);
    expect((await withReplacedNotes(world.db, [], read.pack)).warnings.filter((w) => w.includes('now calls'))).toEqual([]);
  });
});
