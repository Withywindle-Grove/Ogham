// From a character to its finished pages (makePrint.ts), with its empty pages (sheetPages.ts) and the device's copy of the
// character (printFromDevice.ts): on the stand-in database and the invented Low Marsh sheet, with the drawing itself left
// out (a canvas is the browser's: tests/layout/printSheet.spec.ts). What a page would say is what the drawing was handed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks, PACK_FILES_BUCKET } from '../core/files.ts';
import type { FilledPage } from '../modules/characters/filledPages.ts';
import { memoryPackStore, type MemoryPackStore } from '../testing/memoryPackStore.ts';
import { memoryStoreCopy, type MemoryStoreCopy } from '../testing/memoryStoreCopy.ts';
import { brannoch } from '../testing/printSheet/brannoch.ts';
import { behind, keepOnDevice, type Net } from '../testing/printSheet/device.ts';
import { lowMarshWorld, type LowMarshWorld } from '../testing/printSheet/lowMarshWorld.ts';
import type { Db } from '../core/supabase.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { makePrint, pdfName } from './makePrint.ts';
import { releaseDevice, storeSettled, useCopyStore, usePackStore } from './packCache.ts';

/** Each page handed to the drawing: its words, the empty page under them, and the portrait. */
let drawn: { words: string[]; under: string | null; portrait: string | null }[];
let drawingFails: boolean;
let lettersFail: boolean;

vi.mock('./drawFilledPages.ts', () => ({
  loadPrintedLetters: async () => {
    if (lettersFail) throw new Error('no letters');
  },
  letterMeasure: () => (text: string, size: number) => text.length * size * 0.5,
  drawFilledPage: async (page: FilledPage, sheet: { blob: Blob } | null, portrait: { blob: Blob } | null) => {
    if (drawingFails) throw new Error('no memory');
    drawn.push({ words: page.words.map(({ text }) => text), under: sheet && (await sheet.blob.text()), portrait: portrait && (await portrait.blob.text()) });
    return { jpeg: new Uint8Array([255, 216]), width: 10, height: 14, paper: page.paper };
  },
}));

let packStore: MemoryPackStore;
let copyStore: MemoryStoreCopy;
let low: LowMarshWorld;
let db: Db;
let net: (next: Net) => void;
/** The empty pages asked for from the store, by path. */
let downloads: string[];

const page = (words: string) => new Blob([words], { type: 'image/jpeg' });
const PAGES = () => ({ 'low-marsh-front': page('front 1'), 'low-marsh-back': page('back 1') });

/** One campaign with its sheet's pages, and Sam's device as it is with the campaign's tabs open. */
async function start(pages: Record<string, Blob> = PAGES(), who: 'sam' | 'gm' = 'sam') {
  low = await lowMarshWorld(brannoch, pages);
  low.world.signInAs(low[who]);
  await keepOnDevice(low.world.db, low[who], low.character.campaignId);
  await storeSettled();
  const connection = behind(low.world.db);
  net = connection.net;
  downloads = [];
  db = new Proxy(connection.db, {
    get: (target, property) =>
      property !== 'storage'
        ? (Reflect.get(target, property) as unknown)
        : {
            from: (bucket: string) => {
              const files = target.storage.from(bucket);
              const download = (path: string, options?: { cacheNonce?: string }) => {
                downloads.push(path.split('!')[1] ?? path);
                return files.download(path, options);
              };
              return new Proxy(files, { get: (all, name) => (name === 'download' ? download : (Reflect.get(all, name) as unknown)) });
            },
          },
  });
}

/** A read that the database refuses, whatever is asked of it. */
function refusal(): unknown {
  const refused: unknown = new Proxy(() => refused, { get: (_all, name) => (name === 'then' ? (done: (answer: unknown) => unknown) => Promise.resolve({ data: null, error: { message: 'permission denied' }, status: 403 }).then(done) : refused), apply: () => refused });
  return refused;
}

/** From now on this table can't be read; every other one can. */
function refuse(table: string) {
  const from = low.world.db.from.bind(low.world.db);
  vi.spyOn(low.world.db, 'from').mockImplementation(((name: string) => (name === table ? refusal() : from(name as 'campaigns'))) as never);
}

/** The tables read from now on, by name. */
function tablesAsked(): Set<string> {
  const asked = new Set<string>();
  const from = low.world.db.from.bind(low.world.db);
  vi.spyOn(low.world.db, 'from').mockImplementation(((name: string) => (asked.add(name), from(name as 'campaigns'))) as never);
  return asked;
}

/** Prints as this person, and waits until the device has kept what it keeps. */
async function print(who: 'sam' | 'gm' = 'sam') {
  drawn = [];
  const papers: string[][] = [];
  const made = await makePrint(db, low[who], low.character, { signal: new AbortController().signal, onSheet: (sheet) => papers.push(sheet) });
  await new Promise((done) => setTimeout(done));
  await storeSettled();
  return { made, papers, words: drawn.map(({ words }) => words.join('\n')), under: drawn.map(({ under }) => under) };
}

beforeEach(() => {
  forgetCampaignSetting();
  forgetFileLinks();
  packStore = memoryPackStore();
  copyStore = memoryStoreCopy();
  usePackStore(packStore);
  useCopyStore(copyStore);
  drawingFails = false;
  lettersFail = false;
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({ blob, close: () => {} }));
  vi.stubGlobal('fetch', async () => new Response(page('portrait')));
});
afterEach(() => {
  usePackStore(null);
  useCopyStore(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a print', () => {
  // Purpose: the character's words stand on the sheet's own pages, in one PDF with the character's name; the pop-up hears
  // the papers before the pages are there; and printing writes no event.
  it('gives the pages and a PDF, and writes no event', async () => {
    await start();
    const events = low.world.tables.events.length;
    const { made, papers, words, under } = await print();
    expect(made).toMatchObject({ kind: 'made', name: 'Brannoch', pages: [{ paper: 'a4' }, { paper: 'a4' }] });
    expect(made.kind === 'made' && [made.file.name, made.file.type]).toEqual(['Brannoch.pdf', 'application/pdf']);
    expect(papers).toEqual([['a4', 'a4']]);
    expect(under).toEqual(['front 1', 'back 1']);
    expect(words[0]).toContain('The Wardens of Low Marsh');
    expect(words[1]).toContain('Reed spear, in hand');
    expect(low.world.tables.events.length).toBe(events);
  });

  // Purpose: a pack with a sheet and none of its pictures has its own answer (101-9), and so has a drawing that fails (101-10).
  it('says that the pages are missing, or could not be made', async () => {
    await start({ 'low-marsh-front': page('front 1') });
    expect((await print()).made).toEqual({ kind: 'no-pages' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await start();
    drawingFails = true;
    expect((await print()).made).toEqual({ kind: 'not-made' });
  });

  // Purpose: a page that is lost on the way is not a missing one: the pop-up can offer Try again (101-7).
  it('says that it did not load when a page gets no answer', async () => {
    await start();
    net('lost');
    expect((await print()).made).toEqual({ kind: 'not-loaded' });
  });

  // Purpose: without the sheet's own letters nothing is drawn in other ones: the pop-up offers Try again (101-7).
  it('says that it did not load when the letters do not come', async () => {
    await start();
    lettersFail = true;
    const { made, words } = await print();
    expect([made, words]).toEqual([{ kind: 'not-loaded' }, []]);
  });

  // Purpose: with a connection, one table that can't be read never gives a sheet with another figure on it (no coin, a
  // lighter load): the print says that it did not load, or is the same as with every table read.
  it('is never made with a part quietly left out, whichever one table fails', async () => {
    await start();
    const asked = tablesAsked();
    const whole = await print();
    expect(whole.made.kind).toBe('made');
    const tables = [...asked];
    vi.restoreAllMocks();
    const changed: string[] = [];
    const stopped: string[] = [];
    for (const table of tables) {
      refuse(table);
      forgetCampaignSetting();
      const { made, words } = await print();
      if (made.kind !== 'made') stopped.push(table);
      else if (words.join('\f') !== whole.words.join('\f')) changed.push(table);
      vi.restoreAllMocks();
    }
    expect(changed).toEqual([]);
    expect(stopped).toEqual(expect.arrayContaining(['actors', 'members', 'purses', 'character_alignments', 'inventory_lines', 'character_lights']));
  });

  // Purpose: the switch for carried treasure is in the character's own row, read by itself: that read failing alone stops
  // the print too.
  it('is not made when the treasure switch can not be read', async () => {
    await start();
    const from = low.world.db.from.bind(low.world.db);
    vi.spyOn(low.world.db, 'from').mockImplementation(((table: string) => {
      const rows = from(table as 'actors');
      const select = rows.select.bind(rows) as (columns?: string) => unknown;
      return Object.assign(rows, { select: (columns?: string) => (columns === 'carrying_treasure' ? refusal() : select(columns)) });
    }) as never);
    expect((await print()).made).toEqual({ kind: 'not-loaded' });
  });

  // Purpose: the portrait is drawn from its larger copy where it has one (#2736); from the small one without it, or when
  // the larger one can't be fetched or opened; and with neither its frame is empty and the page still prints.
  it.each<[string, { kept: ('large' | 'small')[]; lost?: string; unreadable?: string }, string | null]>([
    ['the larger copy', { kept: ['large', 'small'] }, 'large'],
    ['the small copy when there is no larger one', { kept: ['small'] }, 'small'],
    ['the small copy when the larger one is gone', { kept: ['large', 'small'], lost: 'large' }, 'small'],
    ['the small copy when the larger one can not be opened', { kept: ['large', 'small'], unreadable: 'large' }, 'small'],
    ['nothing when there is neither', { kept: [] }, null],
  ])('draws the portrait from %s', async (_what, { kept, lost, unreadable }, from) => {
    await start();
    const asset = low.world.tables.assets.find((a) => a.id === low.world.tables.actors.find(({ id }) => id === low.character.id)!.portrait_asset_id)!;
    asset.kind = 'portrait';
    const small = `${low.character.campaignId}/${String(asset.id)}`;
    low.world.files.delete(small);
    for (const copy of kept) low.world.files.set(copy === 'large' ? `${small}-large` : small, page(copy));
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (address: string) => {
      const copy = address.includes('-large') ? 'large' : 'small';
      asked.push(copy);
      return copy === lost ? new Response(null, { status: 404 }) : new Response(page(copy));
    });
    vi.stubGlobal('createImageBitmap', async (blob: Blob) => {
      if ((await blob.text()) === unreadable) throw new Error('no picture');
      return { blob, close: () => {} };
    });
    const { made } = await print();
    expect([made.kind, drawn[0]!.portrait]).toEqual(['made', from]);
    // No time is spent on a copy that is not there, or on the small one once the larger is here.
    expect(asked).toEqual(from === 'large' ? ['large'] : kept);
  });

  // Purpose: a pop-up that was closed gets no more pages drawn.
  it('stops when the pop-up is closed', async () => {
    await start();
    drawn = [];
    const closed = new AbortController();
    await makePrint(db, low.sam, low.character, { signal: closed.signal, onSheet: () => closed.abort() });
    expect(drawn).toEqual([]);
  });
});

describe('the sheet’s empty pages on the device', () => {
  // Purpose: the second print asks for no page again, and an Update's new page takes the old one's place at once.
  it('are kept after the first print, and a page saved again is asked for again', async () => {
    await start();
    await print();
    expect(downloads).toEqual(['low-marsh-front', 'low-marsh-back']);
    await print();
    expect(downloads).toHaveLength(2);
    low.world.signInAs(low.gm);
    await low.world.db.storage.from(PACK_FILES_BUCKET).upload(`${low.packId}/sheet!low-marsh-back`, page('back 2'), { upsert: true });
    low.world.signInAs(low.sam);
    expect((await print()).under).toEqual(['front 1', 'back 2']);
    expect(downloads).toEqual(['low-marsh-front', 'low-marsh-back', 'low-marsh-back']);
    expect((await print()).under).toEqual(['front 1', 'back 2']);
    expect(downloads).toHaveLength(3);
  });

  // Purpose: a page that an Update took off the sheet leaves the device with the next print.
  it('go from the device when the sheet no longer has them', async () => {
    await start();
    await print();
    const [front] = packStore.state.sheetPages.values();
    await packStore.putSheetPage({ ...front!, imageId: 'low-marsh-old' });
    await print();
    expect([...packStore.state.sheetPages.values()].map(({ imageId }) => imageId)).toEqual(['low-marsh-front', 'low-marsh-back']);
  });

  // Purpose: with no connection a page kept for another version of the pack is not used: its boxes would stand elsewhere.
  it('are not used with no connection when the pack’s content is another', async () => {
    await start();
    await print();
    for (const kept of packStore.state.sheetPages.values()) kept.contentRev += 1;
    net('offline');
    expect((await print()).made).toEqual({ kind: 'not-loaded' });
  });
});

describe('a print with no connection', () => {
  // Purpose: after one print, a player's device gives the same words on the same pages with every request unanswered.
  it('is the same as the one before it', async () => {
    await start();
    const online = await print();
    net('offline');
    forgetCampaignSetting();
    const offline = await print();
    expect(offline.made.kind).toBe('made');
    expect(offline.words).toEqual(online.words);
    expect(offline.under).toEqual(online.under);
  });

  // Purpose: a device without a part of the character says so, and never prints a sheet with that part left out.
  it.each([
    ['the campaign’s settings', () => { for (const kept of packStore.state.campaigns.values()) kept.settings = null; }],
    ['the notes', () => { for (const [key] of copyStore.records) if (key.includes('printed_notes')) copyStore.records.delete(key); }],
    ['the Pack tab', () => { for (const [key] of copyStore.records) if (key.includes('pack_for_players')) copyStore.records.delete(key); }],
    ['the empty pages', () => packStore.state.sheetPages.clear()],
  ])('is not made without %s', async (_part, take) => {
    await start();
    await print();
    take();
    net('offline');
    forgetCampaignSetting();
    expect((await print()).made).toEqual({ kind: 'not-loaded' });
  });

  // Purpose: the GM's device keeps no copy of a player's character, so the GM reads that the sheet did not load; and
  // what the GM printed leaves no note of the character on that device.
  it('does not load for the GM', async () => {
    await start(PAGES(), 'gm');
    expect((await print('gm')).made.kind).toBe('made');
    expect([...copyStore.records.keys()].filter((key) => key.includes('printed_notes'))).toEqual([]);
    net('offline');
    forgetCampaignSetting();
    expect((await print('gm')).made).toEqual({ kind: 'not-loaded' });
  });

  // Purpose: a read that the database refused is an answer: the device's copy is not used in its place.
  it('is not taken from the device when the database answered with a refusal', async () => {
    await start();
    await print();
    vi.spyOn(low.world.db as unknown as { rpc: (name: string) => unknown }, 'rpc').mockImplementation(() => Promise.resolve({ data: null, error: { message: 'permission denied', code: '42501' }, status: 403 }));
    refuse('actors');
    expect((await print()).made).toEqual({ kind: 'not-loaded' });
  });

  // Purpose: at sign-out nothing of the character, its notes or the sheet stays on the device.
  it('leaves nothing on the device after sign-out', async () => {
    await start();
    await print();
    expect(packStore.state.sheetPages.size).toBe(2);
    await releaseDevice();
    expect(packStore.state.sheetPages.size).toBe(0);
    expect(copyStore.records.size).toBe(0);
  });
});

describe('the PDF’s name', () => {
  // Purpose: a file's name can't have some signs, and a name made only of them still gives a file that can be found.
  it.each([
    ['Brannoch', 'Brannoch.pdf'],
    ['Wren “Half/Moon” <of the> Reeds: 2?', 'Wren “Half Moon” of the Reeds 2.pdf'],
    ['..\\..\\ferry', 'ferry.pdf'],
    ['Odo\nof\tFenmor', 'Odo of Fenmor.pdf'],
    ['???', 'Character.pdf'],
    ['', 'Character.pdf'],
  ])('of %j is %j', (name, file) => {
    expect(pdfName(name)).toBe(file);
  });
});
