// @vitest-environment jsdom
// The import's card (fx2-11, fx2-25; spec fixes-loop-2, FX2-15, seam 2; page 72, frames 72-H1, H2, H3 and P7, approved
// 2026-12-07): the rendered Rules library. Invented packs, places and maps only. In plain words:
//   * Save to your library takes the screen to its top, where the card stands in place of the preview;
//   * while it runs: "Importing The Sunken Mill…", the step's line read from the picture save ("Saving its maps: 1 of 2.")
//     and its bar; Import a file is not the accent, and a tap on it is answered "One import at a time: …";
//   * done: the tick, "The Sunken Mill is in your library.", one line of what came in by kind, the fold of what the pack
//     didn't say clearly (closed at first, only when there is one; each line the importer's own note), Close and Browse
//     it, the one accent; no toast;
//   * the new pack's row is first in the list, marked, and reads "New, version 1" until the card is closed;
//   * refused: the card says so with what to do, nothing is listed, and Try again saves it;
//   * no answer at all: the card says to look in the library first, and the list is read again (#2206);
//   * Browse it opens the pack.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../brand.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { loseImports } from '../testing/loseImports.ts';
import { makeZip } from '../testing/makeZip.ts';
import { watchImports } from '../testing/watchImports.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LibraryScreen } from './LibraryScreen.tsx';

const MAPS = ['wheel-room', 'grain-loft'];
const mill = (extra: object = {}) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version: '1' },
    locations: [
      { id: 'sluice', name: 'The Sluice' },
      { id: 'loft', name: 'The Grain Loft' },
    ],
    images: MAPS.map((id) => ({ id, file: `images/${id}.png`, type: 'map', title: `Map of ${id}`, alt: `A drawing of ${id}.`, locationIds: ['sluice'] })),
    ...extra,
  });
const zip = async (text = mill()) =>
  new File([(await makeZip({ 'the-sunken-mill.pack.json': text, ...Object.fromEntries(MAPS.map((id) => [`images/${id}.png`, id])) })) as BlobPart], 'the-sunken-mill.zip');
const plain = (extra: object = {}) => new File([JSON.stringify({ ...JSON.parse(mill(extra)), images: [] })], 'the-sunken-mill.pack.json');

let world: FakeWorld;
let gm: string;
let scrolled: ReturnType<typeof vi.fn>;

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  // Two packs already in the library: a setting (listed before adventures) and an adventure whose name sorts first.
  world.tables.packs.push(
    { id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Almanac', version: '3', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-05T12:00:00Z' },
    { id: 'pack-alder', owner_user_id: gm, campaign_id: null, name: 'Alder Cellar', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-11-30T12:00:00Z' },
  );
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 800, close: () => undefined })));
  scrolled = vi.fn();
  // The page's scroller, which the test's document leaves out.
  Object.defineProperty(document, 'scrollingElement', { configurable: true, get: () => ({ scrollTo: scrolled }) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (document as { scrollingElement?: unknown }).scrollingElement;
});

/** Opens the Rules library, picks the file under "Import a file" and saves the preview. */
async function importFile(file: File) {
  const user = userEvent.setup();
  render(
    <ToastHost>
      <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
    </ToastHost>,
  );
  await screen.findByText('Fen Almanac');
  await user.upload(screen.getByLabelText('Import a file'), file);
  await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
  return user;
}

const card = () => document.querySelector<HTMLElement>('.import-card')!;
const doneCard = async () => (await screen.findByRole('heading', { name: 'The Sunken Mill is in your library.' })).closest<HTMLElement>('.import-card')!;
const importButton = () => screen.getByText('Import a file', { selector: 'label' });
const rowNames = () => [...document.querySelectorAll('.pack-row .pack-row__name')].map((name) => name.textContent);

describe("the import's card while it runs (72-H1, B11)", () => {
  // Purpose (B11, 10a): the card stands at the top in place of the preview; its step line and bar read the picture save,
  // picture by picture; Import a file is not the accent; a second import is refused with the frame's toast.
  it('says what it is doing, picture by picture, and refuses a second import', async () => {
    // The second picture waits until the test lets it go, so the card can be read mid-run.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let calls = 0;
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        calls += 1;
        if (calls === 2) await held;
        return { width: 1200, height: 800, close: () => undefined };
      }),
    );
    const user = await importFile(await zip());
    await screen.findByText('Saving its maps: 1 of 2.');
    expect(screen.getByRole('heading', { name: 'Importing The Sunken Mill…' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Preview' })).toBeNull();
    const bar = within(card()).getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('2');
    // The screen went to its top as the card took the preview's place.
    expect(scrolled).toHaveBeenCalledWith({ top: 0 });
    // One accent at most: Import a file has stepped down, and the running card has none.
    expect(importButton().className).toContain('button-secondary');
    expect(card().querySelectorAll('.button-primary')).toHaveLength(0);
    await user.click(importButton());
    await screen.findByText('One import at a time: The Sunken Mill is still saving its maps.');
    release();
    await doneCard();
    expect(importButton().className).toContain('button-secondary');
  });

  // Purpose (B11): the pack's own save is one step, said in words with no count and no number on its bar.
  it("the pack's own save: one step, no count", async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: unknown) => {
      if (name === 'import_pack') await held;
      return rpc(name as never, args as never);
    }) as never);
    await importFile(plain());
    await screen.findByText('Saving the pack.');
    const bar = within(card()).getByRole('progressbar');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(card().textContent).not.toMatch(/\d/);
    release();
    await doneCard();
  });
});

describe("the import's card once done (72-H2, H3, B30)", () => {
  // Purpose (72-H2, B30): the card says the pack is in the library with the tick, what came in as one line by kind, and
  // Close beside Browse it, the one accent; no toast in its place.
  it('says what came in, with Browse it the one accent', async () => {
    await importFile(await zip());
    const done = await doneCard();
    expect(done.querySelector('svg')).not.toBeNull();
    expect(within(done).getByText('An adventure: 2 places and 2 maps.')).toBeTruthy();
    expect(within(done).getByRole('button', { name: 'Browse it' }).className).toContain('button-primary');
    // One Close, the ✕ part at the card's top right, beside its heading (tf-8; ⚑ 3 ruled A, 7 Dec 2026).
    const close = within(done).getByRole('button', { name: 'Close' });
    expect(close.className).toContain('close-button');
    expect(close.textContent).toBe('✕');
    expect(close.parentElement!.querySelector('h2')).not.toBeNull();
    expect(done.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(screen.queryByText('The Sunken Mill imported, with 2 maps.')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (72-H2, H3, B30): the fold is there only when the pack left something unclear, closed at first; opened, each
  // line is the importer's own note, saying what is wrong and what to do.
  it("the fold: closed at first, the importer's notes inside", async () => {
    await importFile(plain({ gizmos: [], machinery: [] }));
    const done = await doneCard();
    const fold = within(done).getByText("2 things the pack didn't say clearly").closest('details')!;
    expect(fold.open).toBe(false);
    await userEvent.setup().click(within(done).getByText("2 things the pack didn't say clearly"));
    expect(fold.open).toBe(true);
    const lines = [...fold.querySelectorAll('li')].map((li) => li.textContent);
    expect(lines).toEqual([`"gizmos" isn't a part ${BRAND.appName} knows; it was left out.`, `"machinery" isn't a part ${BRAND.appName} knows; it was left out.`]);
  });

  // Purpose (72-H2): with nothing unclear there is no fold at all.
  it('no fold when the pack was clear', async () => {
    await importFile(plain());
    expect((await doneCard()).querySelector('details')).toBeNull();
  });

  // Purpose (72-H2, P7, B30): the new pack's row is first in the list, marked, and reads "New, version 1" until the card
  // is closed; then it takes its place by kind and name, with its built line.
  it('the new row is first, marked and "New, version 1" until the card closes', async () => {
    const user = await importFile(plain());
    await doneCard();
    await waitFor(() => expect(rowNames()[0]).toBe('The Sunken Mill'));
    const row = document.querySelector('.pack-row')!;
    expect(row.className).toContain('pack-row--new');
    expect(row.querySelector('.pack-row__use')?.textContent).toBe('New, version 1');
    expect(document.querySelectorAll('.pack-row--new')).toHaveLength(1);
    await user.click(within(card()).getByRole('button', { name: 'Close' }));
    expect(document.querySelector('.import-card')).toBeNull();
    expect(rowNames()).toEqual(['Fen Almanac', 'Alder Cellar', 'The Sunken Mill']);
    expect(document.querySelector('.pack-row--new')).toBeNull();
    expect(screen.queryByText('New, version 1')).toBeNull();
    // The accent is back on Import a file.
    expect(importButton().className).toContain('button-primary');
  });

  // Purpose: Browse it opens the pack just imported.
  it('Browse it opens the pack', async () => {
    const user = await importFile(plain());
    await waitFor(() => expect(rowNames()).toContain('The Sunken Mill'));
    await user.click(within(await doneCard()).getByRole('button', { name: 'Browse it' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'The Sunken Mill' })).toBeTruthy();
  });
});

describe('a failed import (FX2-15)', () => {
  /** The device is offline: the app then sends a save once, without its three tries after 1, 3 and 9 seconds (uploadTries.ts). */
  const offline = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

  // Purpose: a save that the database refused says that nothing was saved, because its answer came and that is known.
  it('refused: says that nothing was saved', async () => {
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: unknown) =>
      name === 'import_pack' ? { data: null, error: { message: 'refused' }, status: 400 } : rpc(name as never, args as never)) as never);
    await importFile(plain());
    const refused = (await screen.findByRole('heading', { name: "The Sunken Mill wasn't imported." })).closest<HTMLElement>('.import-card')!;
    expect(within(refused).getByText("Couldn't save the setting rules. Nothing was saved; try again.")).toBeTruthy();
    expect(within(refused).getByText('Nothing was saved. Check your connection, then try again.')).toBeTruthy();
    expect(within(refused).queryByText(/Look in your library/)).toBeNull();
  });

  // Purpose: a save with no answer may be in all the same (#2206), so the card never says that it isn't, and sends its
  // owner to the library first; nothing half-saved is listed; Try again saves it.
  it('no answer: says to look in the library first, lists nothing, and Try again saves it', async () => {
    offline();
    const rpc = world.db.rpc.bind(world.db);
    let refuse = true;
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: unknown) => {
      if (name === 'import_pack' && refuse) return { data: null, error: { message: 'offline' }, status: 0 }; // 0: no answer came
      return rpc(name as never, args as never);
    }) as never);
    const user = await importFile(plain());
    const failed =(await screen.findByRole('heading', { name: 'The Sunken Mill may not have been imported.' })).closest<HTMLElement>('.import-card')!;
    expect(within(failed).getByText('Check your connection. Look in your library before you try again.')).toBeTruthy();
    expect(failed.textContent).not.toMatch(/Nothing was saved|wasn't imported|Couldn't save/);
    expect(within(failed).getByRole('button', { name: 'Try again' }).className).toContain('button-primary');
    expect(world.tables.packs.some((p) => p.name === 'The Sunken Mill')).toBe(false);
    expect(rowNames()).not.toContain('The Sunken Mill');
    refuse = false;
    await user.click(within(failed).getByRole('button', { name: 'Try again' }));
    await doneCard();
    expect(world.tables.packs.filter((p) => p.name === 'The Sunken Mill')).toHaveLength(1);
  });

  // Purpose: a save whose answers were all lost may have been saved, so the card says only that it may have failed, and to
  // look in the library first, and the pack that was saved stands in the list under it.
  it('with no answer, says to look in the library first, and lists the pack that was saved', async () => {
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: unknown) => {
      const answer = await rpc(name as never, args as never);
      return name === 'import_pack' ? { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 } : answer;
    }) as never);
    // The app sends it four times, 13 seconds in all.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      await importFile(plain());
      await vi.advanceTimersByTimeAsync(14_000);
      const failed = (await screen.findByRole('heading', { name: 'The Sunken Mill may not have been imported.' })).closest<HTMLElement>('.import-card')!;
      expect(within(failed).getByText('Check your connection. Look in your library before you try again.')).toBeTruthy();
      expect(failed.textContent).not.toContain('Nothing was saved');
      expect(failed.textContent).not.toContain("Couldn't save");
      expect(within(failed).getByRole('button', { name: 'Try again' })).toBeTruthy();
      await waitFor(() => expect(rowNames()).toContain('The Sunken Mill'));
    } finally {
      vi.useRealTimers();
    }
  });

  // Purpose: Try again after no answer sends the same request; the same file picked again is a new one (#2758).
  it('Try again after no answer is the same request, and the file picked again a new one', async () => {
    const line = loseImports(world.db);
    const saves = watchImports(world.db);
    const user = await importFile(plain());
    const unsure = () => screen.findByRole('heading', { name: 'The Sunken Mill may not have been imported.' });
    await unsure();
    await user.click(within(card()).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(saves).toHaveLength(2));
    await unsure();
    expect(saves[1]!.requestId).toBe(saves[0]!.requestId);
    // Picked again while the first is still not known.
    line.back();
    await user.upload(screen.getByLabelText('Import a file'), plain());
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await doneCard();
    expect(saves).toHaveLength(3);
    expect(saves[2]!.requestId).not.toBe(saves[0]!.requestId);
  });

  // Purpose: an Update with no answer says the same; while the line is still down the list stays on the screen, and it is
  // read again when the device is back online, so the version that was saved can be seen.
  it('an Update with no answer keeps the list while the line is down, and reads it again when it is back', async () => {
    const rpc = world.db.rpc.bind(world.db);
    const from = world.db.from.bind(world.db);
    let down = false;
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: unknown) => {
      if (name !== 'import_pack') return rpc(name as never, args as never);
      if (!down) await rpc(name as never, args as never);
      down = true;
      return { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
    }) as never);
    const reads = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (down) throw new TypeError('Failed to fetch');
      return from(table as never);
    }) as never);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      const user = userEvent.setup();
      render(
        <ToastHost>
          <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
        </ToastHost>,
      );
      const alder = JSON.stringify({ ...JSON.parse(mill()), meta: { id: 'alder-cellar', name: 'Alder Cellar', kind: 'adventure', version: '2' }, images: [] });
      await user.upload(await screen.findByLabelText('Update Alder Cellar from a file'), new File([alder], 'alder-cellar.pack.json'));
      await waitFor(() => expect(screen.getAllByRole('button', { name: 'Update' }).length).toBeGreaterThan(0));
      await user.click(screen.getAllByRole('button', { name: 'Update' }).at(-1)!);
      await vi.advanceTimersByTimeAsync(14_000);
      const failed = (await screen.findByRole('heading', { name: 'Alder Cellar may not have been updated.' })).closest<HTMLElement>('.import-card')!;
      expect(within(failed).getByText('Check your connection. Look in your library before you try again.')).toBeTruthy();
      await waitFor(() => expect(reads.mock.results.at(-1)?.type).toBe('throw'));
      expect(rowNames()).toEqual(['Fen Almanac', 'Alder Cellar']);
      expect(screen.queryByText("Couldn't load your library. Check your connection and try again.")).toBeNull();
      expect(screen.queryByText(/version 2/)).toBeNull();
      down = false;
      window.dispatchEvent(new Event('online'));
      expect(await screen.findByText(/version 2/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // Purpose: with the connection gone the list can't be read again either, and the card sends its owner to the list: so
  // the list that was there stays, with no "Couldn't load your library.".
  it('no answer and no connection: the list stays', async () => {
    offline();
    const from = world.db.from.bind(world.db);
    const rpc = world.db.rpc.bind(world.db);
    let gone = false;
    let readsAfter = 0;
    vi.spyOn(world.db, 'rpc').mockImplementation((async (name: string, args: unknown) => {
      if (name !== 'import_pack') return rpc(name as never, args as never);
      gone = true;
      return { data: null, error: { message: 'offline' }, status: 0 };
    }) as never);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (!gone) return from(table as never);
      readsAfter += 1;
      throw new Error('offline');
    }) as never);
    await importFile(plain());
    await screen.findByRole('heading', { name: 'The Sunken Mill may not have been imported.' });
    await waitFor(() => expect(readsAfter).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 20)); // the failed read has come back
    expect(screen.queryByText(/Couldn't load your library/)).toBeNull();
    expect(rowNames()).toEqual(['Fen Almanac', 'Alder Cellar']);
  });
});
