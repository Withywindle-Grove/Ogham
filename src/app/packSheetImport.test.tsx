// @vitest-environment jsdom
// The pages of a setting's printed sheet, kept with its pack (PRS2 of spec print-sheets, #1976): the import's pictures
// step, and the Rules library and New campaign round it. The invented pack is scripts/fixtures/printed-sheet.fixture.json.
// In plain words:
//   * a .zip's pages are kept under names of their own, `sheet!<image id>`, beside art and maps that keep theirs;
//   * a page the .zip lacks stops nothing, and the built row says how many pictures did not come;
//   * a .pack.json counts its sheet's pages as pictures left behind, and "Import the .zip" brings them;
//   * a page is always kept as a JPEG of up to 3508 px, on white.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ChangeEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FIXTURE from '../../scripts/fixtures/printed-sheet.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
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

  // Purpose: a pack imported first from a .zip that lacks a page shows no row: no picture of that state is approved, and
  // the row's words are about a .pack.json. The pack comes in with the page it has.
  it('a .zip imported first shows no row, though it lacks a page', async () => {
    await importFile(await zipOf(['front']));
    expect(within(await doneCard()).queryByText(/did not come with this file/)).toBeNull();
    expect(kept()).toEqual(['sheet!lm-sheet-front']);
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
