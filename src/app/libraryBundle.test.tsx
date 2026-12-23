// @vitest-environment jsdom
// A pack arrives with its pictures in one bundled file (plan scene-point-to-point B14; p2p-27; mockup december/24,
// frames IM1 and IM1b, approved 2026-11-18 with fixes). Invented pack and places only. In plain words:
//   * every picture found: no panel; the import's card says the pack is in the library (FX2-15, 72-H2, in place of the
//     built toast), the pack's row is in the library, and each picture is kept with the pack;
//   * a picture missing: the pack is imported all the same, and a panel over the card names the missing picture with the
//     reason and its path in the bundle; "Add it" takes the file, and with none left the panel closes with the toast
//     (a picture lost on the way: picturesNotIn.test.tsx);
//   * a pack with no pictures (a plain file) imports with the card, and nothing kept;
//   * the card's Close lands on the new pack's row (B14 audits 1 and 3, now at the card's Close).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LibraryScreen } from './LibraryScreen.tsx';

const saltwick = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'saltwick-island', name: 'Saltwick Island', kind: 'adventure' },
  locations: [
    { id: 'drowned-harbour', name: 'The Drowned Harbour' },
    { id: 'shingle-beach', name: 'The Shingle Beach' },
  ],
  images: [
    { id: 'map-harbour', file: 'images/map-harbour.png', type: 'map', title: 'The Drowned Harbour', alt: 'A harbour, half under water.', locationIds: ['drowned-harbour'] },
    { id: 'map-beach', file: 'images/map-beach.png', type: 'map', title: 'The Shingle Beach', alt: 'A long beach of grey stones.', locationIds: ['shingle-beach'] },
  ],
});
const bundle = async (files: Record<string, string>) => new File([(await makeZip({ 'saltwick-island.pack.json': saltwick, ...files })) as BlobPart], 'saltwick-island.zip');

describe('importing a pack with its pictures in one bundled file (B14)', () => {
  let world: FakeWorld;
  let gm: string;

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    world.signInAs(gm);
    // The browser's picture reader: every picture here already fits, so it goes as it came.
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 800, close: () => undefined })));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  /** Picks the file under "Import a file" and saves the preview. */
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
  const kept = () => [...world.files.keys()].sort();
  const packId = () => String(world.tables.packs.find((p) => p.name === 'Saltwick Island')?.id);

  // Purpose (IM1 with its fix; FX2-15): with every picture found there is no panel, only the card and the pack's row.
  it('every picture found: the card says so, no panel, and each picture is kept with the pack', async () => {
    await importFile(await bundle({ 'images/map-harbour.png': 'harbour', 'images/map-beach.png': 'beach' }));
    await screen.findByRole('heading', { name: 'Saltwick Island is in your library.' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kept()).toEqual([`pack-files/${packId()}/map-beach`, `pack-files/${packId()}/map-harbour`]);
    await waitFor(() => expect(document.querySelector('.pack-row')?.textContent).toContain('Saltwick Island'));
  });

  // Purpose (IM1b; 103-1): a missing picture is named with the reason and its path; the pack is still imported; "Add
  // it…" takes the file, and the panel gives way to the toast.
  it('a picture missing: the panel names it, the pack is imported, and "Add it" adds it', async () => {
    // The panel stands over the card (FX2-15); "Add it" closes it with the toast, the card stays.
    const user = await importFile(await bundle({ 'images/map-harbour.png': 'harbour' }));
    const panel = await screen.findByRole('dialog', { name: 'Imported: Saltwick Island' });
    expect(within(panel).getByText('Imported')).toBeTruthy();
    expect(within(panel).getByText('saltwick-island.zip')).toBeTruthy();
    expect(within(panel).getByText('The pack: 2 places, 2 maps.')).toBeTruthy();
    expect(within(panel).getByText('1 map: The Drowned Harbour.')).toBeTruthy();
    expect(within(panel).getByText('The Shingle Beach: map')).toBeTruthy();
    expect(within(panel).getByText('Not in the .zip: images/map-beach.png')).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(world.tables.packs.some((p) => p.name === 'Saltwick Island')).toBe(true);
    expect(kept()).toEqual([`pack-files/${packId()}/map-harbour`]);
    // One accent in the sheet, never disabled.
    expect(within(panel).getByRole('button', { name: 'Add it' }).className).toContain('button-primary');
    await user.upload(within(panel).getByLabelText('Choose the missing picture: images/map-beach.png'), new File(['beach'], 'IMG_0042.png', { type: 'image/png' }));
    await screen.findByText('Saltwick Island imported, with 2 maps.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kept()).toEqual([`pack-files/${packId()}/map-beach`, `pack-files/${packId()}/map-harbour`]);
  });

  // Purpose: the ✕ closes the panel; the pack stays imported, and the picture can still be picked by hand at its place.
  it('the ✕ closes the panel and the pack stays', async () => {
    const user = await importFile(await bundle({}));
    const panel = await screen.findByRole('dialog', { name: 'Imported: Saltwick Island' });
    expect(within(panel).getByRole('button', { name: 'Add them' })).toBeTruthy();
    expect(within(panel).getByText('Not in the .zip: images/map-harbour.png')).toBeTruthy();
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.packs.some((p) => p.name === 'Saltwick Island')).toBe(true);
  });

  // The new pack's row, where focus lands (its first control, Browse).
  const landed = () => (document.activeElement as HTMLElement | null)?.getAttribute('aria-label');

  /** The card's Close. */
  const closeCard = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(within((await screen.findByRole('heading', { name: 'Saltwick Island is in your library.' })).closest<HTMLElement>('.import-card')!).getByRole('button', { name: 'Close' }));

  // Purpose (audit 1 and 3, Francis's picks 24 Nov; now at the card's Close, FX2-15): with every picture found, the card's
  // Close brings the new pack's row into view, and focus lands on it.
  it("every picture found: the card's Close brings the new pack's row into view and gives it focus", async () => {
    const seen: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this);
    };
    try {
      const user = await importFile(await bundle({ 'images/map-harbour.png': 'harbour', 'images/map-beach.png': 'beach' }));
      await closeCard(user);
      await waitFor(() => expect(landed()).toBe('Browse Saltwick Island'));
      expect(seen).toContain(document.activeElement);
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  // Purpose: closing the panel by its ✕ leaves the card, and the card's Close returns focus to the new pack's row.
  it("closing the panel by its ✕ leaves the card; its Close returns focus to the new pack's row", async () => {
    const user = await importFile(await bundle({}));
    await user.click(within(await screen.findByRole('dialog', { name: 'Imported: Saltwick Island' })).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await closeCard(user);
    await waitFor(() => expect(landed()).toBe('Browse Saltwick Island'));
  });

  // Purpose: closing the panel by Escape does the same.
  it('closing the panel by Escape leaves the card', async () => {
    const user = await importFile(await bundle({}));
    await screen.findByRole('dialog', { name: 'Imported: Saltwick Island' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await closeCard(user);
    await waitFor(() => expect(landed()).toBe('Browse Saltwick Island'));
  });

  // Purpose: when "Add it" finds the last picture, the panel closes with the toast, and the card stays.
  it('the panel closing with the toast leaves the card', async () => {
    const user = await importFile(await bundle({ 'images/map-harbour.png': 'harbour' }));
    const panel = await screen.findByRole('dialog', { name: 'Imported: Saltwick Island' });
    await user.upload(within(panel).getByLabelText('Choose the missing picture: images/map-beach.png'), new File(['beach'], 'IMG_0042.png', { type: 'image/png' }));
    await screen.findByText('Saltwick Island imported, with 2 maps.');
    await closeCard(user);
    await waitFor(() => expect(landed()).toBe('Browse Saltwick Island'));
  });

  // Purpose: a pack that names no picture imports with the card, no panel, nothing kept. (A plain file that names maps
  // shows the Pictures left behind row at the card's top since B3: picturesLeftBehindScreens.test.tsx.)
  it('a plain pack file imports with the card and keeps nothing', async () => {
    await importFile(new File([JSON.stringify({ ...JSON.parse(saltwick), images: [] })], 'saltwick-island.pack.json'));
    await screen.findByRole('heading', { name: 'Saltwick Island is in your library.' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kept()).toEqual([]);
  });
});
