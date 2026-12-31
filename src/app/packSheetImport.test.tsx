// @vitest-environment jsdom
// The pages of a setting's printed sheet, kept with its pack (PRS2 of spec print-sheets, #1976): the import's pictures
// step, and the Rules library and New campaign round it. The invented pack is scripts/fixtures/printed-sheet.fixture.json.
// In plain words:
//   * a .zip's pages are kept under names of their own, `sheet!<image id>`, beside art and maps that keep theirs;
//   * a page the .zip lacks stops nothing: the card says so in words of its own, and asks for the .zip with the page in it
//     (page 101, frame 101-11, approved 2026-12-23; #1979);
//   * a page the .zip holds that was lost on the way, or that can't be read, is not one it lacks: it is named in the sheet
//     with the other pictures that did not go in (page 103, 103-1A), where Try again or a file brings it;
//   * a .pack.json counts its sheet's pages as pictures left behind, and "Import the .zip" brings them;
//   * a page is always kept as a JPEG of up to 3508 px, on white.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ChangeEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FIXTURE from '../../scripts/fixtures/printed-sheet.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { loseImports } from '../testing/loseImports.ts';
import { makeZip } from '../testing/makeZip.ts';
import { watchImports } from '../testing/watchImports.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { fitWithin, SHEET_SIZE, shrinkSheet } from './image.ts';
import { onlyPictures, savePackPictures } from './importPictures.ts';
import { LibraryScreen } from './LibraryScreen.tsx';
import { NewCampaign } from './NewCampaign.tsx';
import { picturesLeftBehind, readChosenPack } from './packImport.ts';

const NAME = 'Low Marsh (test pack)';
/** The invented pack with JPEG pages, which a test's browser can keep as they came (it draws no canvas). */
const TEXT = FIXTURE.replaceAll('.png', '.jpg');
const plain = (version = '1.0') => new File([TEXT.replace('"version": "1.0"', `"version": "${version}"`)], 'low-marsh.pack.json', { type: 'application/json' });
/** A JPEG's first two bytes, then words: what the app knows a JPEG by. */
const jpegBytes = (words: string) => new Uint8Array([0xff, 0xd8, ...new TextEncoder().encode(words)]);
const zipOf = async (pages: readonly string[], text = TEXT, more: Record<string, string> = {}) =>
  new File([(await makeZip({ 'low-marsh.pack.json': text, ...Object.fromEntries(pages.map((page) => [`sheet/${page}.jpg`, jpegBytes(page)])), ...more })) as BlobPart], 'low-marsh.zip');
/** The invented pack with a map beside its sheet. */
const withMap = () => {
  const file = JSON.parse(TEXT) as { images: object[]; locations?: object[] };
  file.locations = [{ id: 'lm-weir', name: 'The weir' }];
  file.images.push({ id: 'lm-map-weir', file: 'maps/weir.jpg', type: 'map', title: 'The weir', alt: 'A weir and two locks.', locationIds: ['lm-weir'] });
  return JSON.stringify(file);
};

let world: FakeWorld;
let gm: string;

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 2480, height: SHEET_SIZE, close: () => undefined })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Every picture is small, so a map (up to 2400 px) is kept as it came too. */
const smallPictures = () => vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 800, close: () => undefined })));
const kept = () =>[...world.files.keys()].filter((key) => key.startsWith('pack-files/')).map((key) => key.split('/').pop()).sort();
const left = (count: string) => `${count} did not come with this file.`;
/** What the built sheet says of the map that the .zip lacks (#2015; 103-1A). */
const weirOut = 'Not in the .zip: maps/weir.jpg';
/** The row of a .zip that lacks one page (101-11). */
const PAGE_MISSING = '1 page of the printed sheet is not in this .zip.';

/** The store loses this file at each of the next `times` tries; the app's pauses between tries pass at once. */
function loses(name: string, times: number) {
  const from = world.db.storage.from.bind(world.db.storage);
  vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
    const real = from(bucket);
    const upload = real.upload.bind(real);
    return Object.assign(real, {
      upload: async (...args: Parameters<typeof upload>) => {
        if (times === 0 || !args[0].endsWith(name)) return upload(...args);
        times -= 1;
        return { data: null, error: { message: 'Failed to fetch' } };
      },
    });
  });
  const wait = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', ((run: () => void, ms = 0, ...rest: unknown[]) => wait(run, [1000, 3000, 9000].includes(ms) ? 0 : ms, ...rest)) as typeof setTimeout);
}

describe('the pictures step', () => {
  // Purpose: the pages a .zip holds are kept under their own names; one it lacks is listed, and the maps' count, which the
  // card shows, stays the maps'.
  it('keeps each page under its own name and lists the missing one', async () => {
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: gm, campaign_id: null, name: NAME, version: '1.0', kind: 'setting', format_version: 2, source: '', notes: '' });
    const chosen = { target: { files: [await zipOf(['front'])], value: '' } } as unknown as ChangeEvent<HTMLInputElement>;
    const read = await readChosenPack(chosen);
    if (!read?.ok || !read.bundle) throw new Error('the bundle should read');
    const pictures = await savePackPictures(world.db, { id: gm, roles: {} }, { id: 'pack-marsh', ownerUserId: gm }, read.pack, read.bundle);
    expect(kept()).toEqual(['sheet!lm-sheet-front']);
    expect(pictures).toMatchObject({ found: [], out: [], missingSheet: [{ id: 'lm-sheet-back' }] });
  });

  // Purpose: a second go asks for a page only when it says it is one, so "Try again" for a map or for art never sends the
  // sheet's pages too, though one has the same id.
  it('narrows a pack to a page only when it is named as one', async () => {
    const read = await readChosenPack({ target: { files: [plain()], value: '' } } as unknown as ChangeEvent<HTMLInputElement>);
    if (!read?.ok) throw new Error('the pack should read');
    expect(onlyPictures(read.pack, [{ kind: 'picture', id: 'lm-sheet-back' }]).sheet).toEqual([]);
    expect(onlyPictures(read.pack, [{ kind: 'sheet', id: 'lm-sheet-back' }]).sheet?.map(({ id }) => id)).toEqual(['lm-sheet-back']);
  });

  // Purpose: a map kept under a page's plain id doesn't count as the page, so an Update that turned a map into a sheet
  // still asks for the page.
  it('never takes a map for a page with the same id', async () => {
    const read = await readChosenPack({ target: { files: [plain()], value: '' } } as unknown as ChangeEvent<HTMLInputElement>);
    if (!read?.ok) throw new Error('the pack should read');
    expect(picturesLeftBehind(read.pack, new Set(['lm-sheet-front', 'lm-sheet-back']), false).map((picture) => picture.id)).toEqual(['lm-sheet-front', 'lm-sheet-back']);
    expect(picturesLeftBehind(read.pack, new Set(['sheet!lm-sheet-front', 'sheet!lm-sheet-back']), false)).toEqual([]);
  });
});

describe('a page is made ready to print', () => {
  const page = (type: string) => new Blob(['a page'], { type });
  const jpeg = (type: string, size = 0) => new Blob([jpegBytes('a page'), new Uint8Array(size)], { type });
  /** The steps of one drawing on the stood-in canvas, and what came of it. */
  async function drawn(file: Blob) {
    const steps: string[] = [];
    const context = { fillStyle: '', fillRect: (...at: number[]) => steps.push(`${context.fillStyle} ${at.join(' ')}`), drawImage: () => steps.push('page') };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as GPUCanvasContext);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(page(type ?? '')));
    try {
      return { type: (await shrinkSheet(file)).type, steps };
    } finally {
      vi.restoreAllMocks();
    }
  }

  // Purpose: 3508 px on the long edge is A4 at 300 dots an inch; a larger page is brought down to it.
  it('fits a large page within 3508 px', () => {
    expect(fitWithin(4960, 7016, SHEET_SIZE)).toEqual({ width: 2480, height: 3508 });
  });

  // Purpose: a JPEG that fits goes exactly as it came, known by its first bytes: one under another type's name goes as a
  // JPEG all the same.
  it('keeps a JPEG that fits as it came', async () => {
    const file = jpeg('image/jpeg');
    expect(await shrinkSheet(file)).toBe(file);
    const misnamed = await shrinkSheet(jpeg('image/png'));
    expect([misnamed.type, new Uint8Array(await misnamed.arrayBuffer())]).toEqual(['image/jpeg', new Uint8Array(await file.arrayBuffer())]);
  });

  // Purpose: anything else is drawn again as a JPEG, on white, so a see-through page doesn't print black: a PNG, a picture
  // only named .jpg, and a JPEG over the 10 MB the store takes.
  it.each<[string, () => Blob]>([
    ['a PNG', () => page('image/png')],
    ['a picture only named as a JPEG', () => page('image/jpeg')],
    ['a JPEG over 10 MB', () => jpeg('image/jpeg', 10 * 1024 * 1024)],
  ])('draws %s as a JPEG on white', async (_what, file) => {
    expect(await drawn(file())).toEqual({ type: 'image/jpeg', steps: [`white 0 0 2480 ${SHEET_SIZE}`, 'page'] });
  });
});

describe('the Rules library', () => {
  const importFile = async (file: File) => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
      </ToastHost>,
    );
    await user.upload(await screen.findByLabelText('Import a file'), file);
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    return user;
  };
  const doneCard = async (heading = `${NAME} is in your library.`) => (await screen.findByRole('heading', { name: heading })).closest<HTMLElement>('.import-card')!;
  const chooseZip = `Choose ${NAME}'s .zip`;

  // Purpose: a .pack.json that names a sheet of two pages says two pictures did not come; its .zip brings them, the row
  // goes, and the toast counts no maps, as there are none.
  it('counts the pages left behind, and its .zip brings them', async () => {
    const user = await importFile(plain());
    const card = await doneCard();
    expect(within(card).getByText(left('2 pictures'))).toBeTruthy();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front', 'back']));
    await screen.findByText(`${NAME} imported.`);
    expect(within(card).queryByText(/did not come with this file/)).toBeNull();
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: after a .pack.json, a .zip that lacks a page keeps the row, with the pages still to come, and no toast says
  // that all is in; the .zip that holds the page takes the row away.
  it('a .zip that lacks a page keeps the row until a .zip brings it', async () => {
    const user = await importFile(plain());
    const card = await doneCard();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front']));
    expect(await within(card).findByText(left('1 picture'))).toBeTruthy();
    expect(screen.queryByText(`${NAME} imported.`)).toBeNull();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['back']));
    await screen.findByText(`${NAME} imported.`);
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: a .zip that lacks a map and a page opens the built panel for the map and keeps the row for the page; the
  // next .zip, which holds both, brings both, and the toast counts the map.
  it('a .zip that lacks a map and a page is made good by one that holds both', async () => {
    smallPictures();
    const user = await importFile(new File([withMap()], 'low-marsh.pack.json', { type: 'application/json' }));
    const card = await doneCard();
    expect(within(card).getByText(left('3 pictures'))).toBeTruthy();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front'], withMap()));
    expect(await screen.findByText(weirOut)).toBeTruthy();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front', 'back'], withMap(), { 'maps/weir.jpg': 'a weir' }));
    await screen.findByText(`${NAME} imported, with 1 map.`);
    expect(within(card).queryByText(/did not come with this file/)).toBeNull();
    expect(screen.queryByText(weirOut)).toBeNull();
    expect(kept()).toEqual(['lm-map-weir', 'sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: the same map added by hand in the panel closes it, and says nothing is all in while a page is still to come.
  it('the map added by hand leaves the row for the page, with no toast', async () => {
    smallPictures();
    const user = await importFile(new File([withMap()], 'low-marsh.pack.json', { type: 'application/json' }));
    const card = await doneCard();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front'], withMap()));
    await user.upload(await screen.findByLabelText('Choose the missing picture: maps/weir.jpg'), new File(['a weir'], 'weir.jpg', { type: 'image/jpeg' }));
    await vi.waitFor(() => expect(screen.queryByText(weirOut)).toBeNull());
    expect(within(card).getByText(left('1 picture'))).toBeTruthy();
    expect(screen.queryByText(/imported, with/)).toBeNull();
  });

  // Purpose (101-11): a .zip that lacks a page comes in with the page it has, and the card says which kind of thing is
  // missing and what to do, not the words about a .pack.json; the same .zip again changes nothing, and the one with the
  // page in it takes the row away.
  it('a .zip that lacks a page says so on the card, until a .zip brings it', async () => {
    const user = await importFile(await zipOf(['front']));
    const card = await doneCard();
    expect(within(card).getByText(PAGE_MISSING)).toBeTruthy();
    expect(within(card).getByText('Characters can be printed when it is there. Add the page to the .zip, then import it again.')).toBeTruthy();
    expect(within(card).queryByText(/did not come with this file/)).toBeNull();
    expect(within(card).getByRole('button', { name: 'Import the .zip' }).className).toContain('button-primary');
    expect(kept()).toEqual(['sheet!lm-sheet-front']);
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front']));
    expect(await within(card).findByText(PAGE_MISSING)).toBeTruthy();
    expect(screen.queryByText(`${NAME} imported.`)).toBeNull();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front', 'back']));
    await screen.findByText(`${NAME} imported.`);
    expect(within(card).queryByText(/of the printed sheet/)).toBeNull();
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: a .zip with no page at all counts both, in the plural.
  it('counts two missing pages', async () => {
    await importFile(await zipOf([]));
    const card = await doneCard();
    expect(within(card).getByText('2 pages of the printed sheet are not in this .zip.')).toBeTruthy();
    expect(within(card).getByText('Characters can be printed when they are there. Add the pages to the .zip, then import it again.')).toBeTruthy();
  });

  // Purpose: a page the .zip holds that was lost on the way is not missing from the .zip, so the card doesn't ask for the
  // page to be added: the sheet names it, and Try again brings it from the .zip still held.
  it('a page lost on the way is named in the sheet, and Try again brings it', async () => {
    loses('sheet!lm-sheet-back', 4);
    const user = await importFile(await zipOf(['front', 'back']));
    const card = await doneCard();
    const sheet = within(await screen.findByRole('dialog', { name: `Imported: ${NAME}` }));
    expect(sheet.getByText('Page 2 of the printed sheet')).toBeTruthy();
    expect(sheet.getByText("Couldn't be saved.")).toBeTruthy();
    expect(within(card).queryByText(/of the printed sheet/)).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    await screen.findByText(`${NAME} imported.`);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: with one page lost and the other not in the .zip, each is said in its own place; Try again brings the lost
  // one, and no toast says that all is in while the row still asks for the other.
  it('a lost page and a missing one are told apart', async () => {
    loses('sheet!lm-sheet-back', 4);
    const user = await importFile(await zipOf(['back']));
    const card = await doneCard();
    expect(within(card).getByText(PAGE_MISSING)).toBeTruthy();
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('Page 2 of the printed sheet')).toBeTruthy();
    expect(sheet.queryByText('Page 1 of the printed sheet')).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(kept()).toEqual(['sheet!lm-sheet-back']);
    expect(within(card).getByText(PAGE_MISSING)).toBeTruthy();
    expect(screen.queryByText(`${NAME} imported.`)).toBeNull();
  });

  // Purpose: a page in the .zip that is no readable picture is named with its file, and a good file picked for it is kept
  // as the page, not as a creature's picture.
  it('a page that can not be read is made good by a file', async () => {
    const read = vi.fn<() => Promise<{ width: number; height: number; close: () => void }>>(async () => ({ width: 2480, height: SHEET_SIZE, close: () => undefined }));
    read.mockResolvedValueOnce({ width: 2480, height: SHEET_SIZE, close: () => undefined }).mockRejectedValueOnce(new Error('no picture'));
    vi.stubGlobal('createImageBitmap', read);
    const user = await importFile(await zipOf(['front', 'back']));
    await doneCard();
    expect(await screen.findByText("Couldn't be read: sheet/back.jpg")).toBeTruthy();
    await user.upload(screen.getByLabelText('Choose the missing picture: sheet/back.jpg'), new File([jpegBytes('back')], 'IMG_2.jpg', { type: 'image/jpeg' }));
    await screen.findByText(`${NAME} imported.`);
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: a map the .zip lacks and a page it holds that can't be read have the same file name. The map's file, picked by
  // hand, is kept as neither: players read the page, so a GM's map must never become it. The words say what to do.
  it('a map picked by hand never becomes the page with its file name', async () => {
    const sameName = withMap().replace('maps/weir.jpg', 'maps/front.jpg');
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('no picture'); }));
    const user = await importFile(await zipOf(['front', 'back'], sameName));
    await doneCard();
    smallPictures();
    await user.upload(await screen.findByLabelText(/^Choose the missing pictures: /), new File([jpegBytes('a secret weir')], 'front.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('More than one missing picture is named front.jpg. Give each its own name in the pack, then import its .zip again.')).toBeTruthy();
    expect(kept()).toEqual([]);
  });

  // Purpose: the sheet's pages are sent before the maps and the art, so the time in which a print has an Update's new
  // boxes on the old pages is short.
  it('sends the pages first', async () => {
    smallPictures();
    await importFile(await zipOf(['front', 'back'], withMap(), { 'maps/weir.jpg': 'a weir' }));
    await doneCard();
    const sent = [...world.files.keys()].filter((key) => key.startsWith('pack-files/')).map((key) => key.split('/').pop());
    expect(sent).toEqual(['sheet!lm-sheet-front', 'sheet!lm-sheet-back', 'lm-map-weir']);
  });

  // Purpose: an Update from a .zip that lacks a page the pack already has says nothing: its characters print as before.
  it('an Update from a .zip that lacks a kept page says nothing', async () => {
    const user = await importFile(await zipOf(['front', 'back']));
    await user.click(within(await doneCard()).getByRole('button', { name: 'Close' }));
    await user.upload(await screen.findByLabelText(`Update ${NAME} from a file`), await zipOf(['front'], TEXT.replace('"version": "1.0"', '"version": "2"')));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    expect(within(await doneCard(`${NAME} was updated.`)).queryByText(/of the printed sheet/)).toBeNull();
  });

  // Purpose: an Update from a .pack.json keeps the pages already with the pack and says nothing of them.
  it('an Update keeps the pages, and says nothing when all are kept', async () => {
    const user = await importFile(await zipOf(['front', 'back']));
    await user.click(within(await doneCard()).getByRole('button', { name: 'Close' }));
    await user.upload(await screen.findByLabelText(`Update ${NAME} from a file`), plain('2'));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    expect(within(await doneCard(`${NAME} was updated.`)).queryByText(/did not come with this file/)).toBeNull();
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });
});

describe('New campaign', () => {
  const importFile = async (file: File) => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <NewCampaign db={world.db} user={{ id: gm, roles: {} }} onCreated={() => {}} onCancel={() => {}} />
      </ToastHost>,
    );
    await user.type(await screen.findByLabelText('Campaign name'), 'The Reed Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    await user.upload(await screen.findByLabelText('Import a file'), file);
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    return user;
  };

  // Purpose: the same import tapped again after a save that got no answer is the same request (#2758), so the database
  // makes one pack.
  it('an import tapped again after no answer is the same request', async () => {
    const line = loseImports(world.db);
    const saves = watchImports(world.db);
    const user = await importFile(plain());
    await vi.waitFor(() => expect(screen.getByText("Couldn't save the setting rules. Check your connection and try again.")).toBeTruthy());
    line.back();
    // The first tap only closes the pop-up that said so.
    await user.click(screen.getByRole('button', { name: 'Save to your library' }));
    await user.click(screen.getByRole('button', { name: 'Save to your library' }));
    await vi.waitFor(() => expect(world.tables.packs).toHaveLength(1));
    expect(saves).toHaveLength(2);
    expect(saves[1]!.requestId).toBe(saves[0]!.requestId);
  });

  // Purpose: a .zip that lacks a map and a page leaves a row for each; the next .zip is asked for both, so the map's row
  // stays while that .zip lacks the map too, and goes with the page's when one holds both.
  it('asks the next .zip for the map and the page that the last one lacked', async () => {
    smallPictures();
    const user = await importFile(new File([withMap()], 'low-marsh.pack.json', { type: 'application/json' }));
    expect(await screen.findByText(left('3 pictures'))).toBeTruthy();
    const choose = async (file: File) => user.upload(screen.getByLabelText(`Choose ${NAME}'s .zip`), file);
    await choose(await zipOf(['front'], withMap()));
    expect(await screen.findByText(left('1 picture'))).toBeTruthy();
    expect(screen.getByText('1 picture did not go in.')).toBeTruthy();
    await choose(await zipOf([], withMap()));
    await vi.waitFor(() => expect(screen.getByText('1 picture did not go in.')).toBeTruthy());
    expect(screen.getByText(left('1 picture'))).toBeTruthy();
    await choose(await zipOf(['back'], withMap(), { 'maps/weir.jpg': 'a weir' }));
    await vi.waitFor(() => expect(screen.queryByText(/did not (come with this file|go in)/)).toBeNull());
    expect(kept()).toEqual(['lm-map-weir', 'sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: a pack imported there from a .zip that lacks a page has the row in the card's words (101-11), and the .zip
  // with the page in it takes it away.
  it('says which page a .zip lacks, until a .zip brings it', async () => {
    const user = await importFile(await zipOf(['front']));
    expect(await screen.findByText(PAGE_MISSING)).toBeTruthy();
    expect(screen.queryByText(/did not (come with this file|go in)/)).toBeNull();
    await user.upload(screen.getByLabelText(`Choose ${NAME}'s .zip`), await zipOf(['front', 'back']));
    await vi.waitFor(() => expect(screen.queryByText(PAGE_MISSING)).toBeNull());
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });

  // Purpose: a lost page and a missing one have a row each; Try again brings the first, and no toast says that all is in
  // while the second is still to come.
  it('a lost page and a missing one have a row each', async () => {
    loses('sheet!lm-sheet-back', 4);
    const user = await importFile(await zipOf(['back']));
    expect(await screen.findByText(PAGE_MISSING)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^See it/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(screen.queryByText('1 picture did not go in.')).toBeNull());
    expect(kept()).toEqual(['sheet!lm-sheet-back']);
    expect(screen.getByText(PAGE_MISSING)).toBeTruthy();
    expect(screen.queryByText(`${NAME} imported.`)).toBeNull();
  });

  // Purpose: the same row stands under a pack imported there, and goes only when the .zip brought every page.
  it('keeps the row until a .zip brings every page', async () => {
    const user = await importFile(plain());
    expect(await screen.findByText(left('2 pictures'))).toBeTruthy();
    await user.upload(screen.getByLabelText(`Choose ${NAME}'s .zip`), await zipOf(['front']));
    expect(await screen.findByText(left('1 picture'))).toBeTruthy();
    await user.upload(screen.getByLabelText(`Choose ${NAME}'s .zip`), await zipOf(['back']));
    await vi.waitFor(() => expect(screen.queryByText(/did not come with this file/)).toBeNull());
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });
});
