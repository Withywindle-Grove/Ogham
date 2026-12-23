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
import { LibraryScreen } from './LibraryScreen.tsx';
import { NewCampaign } from './NewCampaign.tsx';
import { picturesLeftBehind, readChosenPack, savePackPictures } from './packImport.ts';

const NAME = 'Low Marsh (test pack)';
/** The invented pack with JPEG pages, which a test's browser can keep as they came (it draws no canvas). */
const TEXT = FIXTURE.replaceAll('.png', '.jpg');
const plain = (version = '1.0') => new File([TEXT.replace('"version": "1.0"', `"version": "${version}"`)], 'low-marsh.pack.json', { type: 'application/json' });
const zipOf = async (pages: readonly string[]) => new File([(await makeZip({ 'low-marsh.pack.json': TEXT, ...Object.fromEntries(pages.map((page) => [`sheet/${page}.jpg`, page])) })) as BlobPart], 'low-marsh.zip');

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

const kept = () => [...world.files.keys()].filter((key) => key.startsWith('pack-files/')).map((key) => key.split('/').pop()).sort();
const left = (count: string) => `${count} did not come with this file.`;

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
    expect(pictures).toMatchObject({ found: [], missing: [], missingSheet: [{ id: 'lm-sheet-back' }] });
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

  // Purpose: 3508 px on the long edge is A4 at 300 dots an inch; a larger page is brought down to it.
  it('fits a large page within 3508 px', () => {
    expect(fitWithin(4960, 7016, SHEET_SIZE)).toEqual({ width: 2480, height: 3508 });
  });

  // Purpose: a JPEG that fits goes exactly as it came; any other type is drawn again as a JPEG, on white, so a see-through
  // page doesn't print black.
  it('keeps a JPEG that fits, and draws any other type as a JPEG on white', async () => {
    const jpeg = page('image/jpeg');
    expect(await shrinkSheet(jpeg)).toBe(jpeg);
    const steps: string[] = [];
    const context = { fillStyle: '', fillRect: (...at: number[]) => steps.push(`${context.fillStyle} ${at.join(' ')}`), drawImage: () => steps.push('page') };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as GPUCanvasContext);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(page(type ?? '')));
    try {
      expect((await shrinkSheet(page('image/png'))).type).toBe('image/jpeg');
      expect(steps).toEqual([`white 0 0 2480 ${SHEET_SIZE}`, 'page']);
    } finally {
      vi.restoreAllMocks();
    }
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

  // Purpose: a .zip that lacks a page says so with the same row, so the owner is not told that all is well; a .zip that
  // still lacks it keeps the row, and one that holds it takes the row away.
  it('a .zip that lacks a page keeps the row until a .zip brings it', async () => {
    const user = await importFile(await zipOf(['front']));
    const card = await doneCard();
    expect(within(card).getByText(left('1 picture'))).toBeTruthy();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['front']));
    expect(await within(card).findByText(left('1 picture'))).toBeTruthy();
    expect(screen.queryByText(`${NAME} imported.`)).toBeNull();
    await user.upload(within(card).getByLabelText(chooseZip), await zipOf(['back']));
    await screen.findByText(`${NAME} imported.`);
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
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
  // Purpose: the same row stands under a pack imported there, and goes only when the .zip brought every page.
  it('keeps the row until a .zip brings every page', async () => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <NewCampaign db={world.db} user={{ id: gm, roles: {} }} onCreated={() => {}} onCancel={() => {}} />
      </ToastHost>,
    );
    await user.type(await screen.findByLabelText('Campaign name'), 'The Reed Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    await user.upload(await screen.findByLabelText('Import a file'), plain());
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    expect(await screen.findByText(left('2 pictures'))).toBeTruthy();
    await user.upload(screen.getByLabelText(`Choose ${NAME}'s .zip`), await zipOf(['front']));
    expect(await screen.findByText(left('1 picture'))).toBeTruthy();
    await user.upload(screen.getByLabelText(`Choose ${NAME}'s .zip`), await zipOf(['back']));
    await vi.waitFor(() => expect(screen.queryByText(/did not come with this file/)).toBeNull());
    expect(kept()).toEqual(['sheet!lm-sheet-back', 'sheet!lm-sheet-front']);
  });
});
