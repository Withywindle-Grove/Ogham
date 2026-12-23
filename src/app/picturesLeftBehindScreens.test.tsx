// @vitest-environment jsdom
// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5, seam 2; page 67, frames 67-9 and 67-12 E,
// approved 2026-12-05): the rendered screens. Invented pack, places and maps only. In plain words:
//   * the Rules library: since FX2-15 (B3; 72-H2's added part) the row stands at the import's card's top, today's look:
//     the warning row "4 pictures did not come with this file." with its quiet line, and the one accent "Import the
//     .zip…" (Browse it steps down); "1 picture…" for one; after an Update, counting only the maps with no picture kept;
//     a pack with no map, or an Update whose pictures are all kept, has no row;
//   * "Import the .zip": every picture in it, the row goes with the built toast and the pictures are kept with the
//     pack, its words not imported again; one missing, IM1b opens; another pack's .zip, or a file that is not a .zip,
//     is refused in plain words with the row kept; a pack file gets its own words naming the pack's .zip (fxl-11), a
//     photo the damaged-zip words (⚑ C-2);
//   * Undo after an Update (fxl-12; kept by B3 at the card's top): a small plain button at the start, the accent after
//     it; tapped, the Update is undone, the card closes and the toast says so with no Undo; one that can't be made gives
//     the built words and the card stays; a first import's card has none; the .zip read from the card leaves the Undo
//     on it; IM1b after an Update has the same Undo (⚑ C-3);
//   * New campaign: the same row under the pack with "Import the .zip" a small secondary; Next keeps the accent and
//     Create campaign now works with the row showing; a .zip of the pack read there takes the row away; a pack file
//     picked there gets fxl-11's words.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LibraryScreen } from './LibraryScreen.tsx';
import { NewCampaign } from './NewCampaign.tsx';

const MAPS = ['wheel-room', 'grain-loft', 'sluice-gate', 'cellar'];
const mill = (maps: readonly string[], meta: object = {}) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version: '1', ...meta },
    locations: [{ id: 'sluice', name: 'The Sluice' }],
    images: maps.map((id) => ({ id, file: `images/${id}.png`, type: 'map', title: `Map of ${id}`, alt: `A drawing of ${id}.`, locationIds: ['sluice'] })),
  });
const packFile = (maps: readonly string[] = MAPS) => new File([mill(maps)], 'the-sunken-mill.pack.json', { type: 'application/json' });
const zipOf = async (pictures: readonly string[], text = mill(MAPS), name = 'the-sunken-mill.zip') =>
  new File([(await makeZip({ 'the-sunken-mill.pack.json': text, ...Object.fromEntries(pictures.map((id) => [`images/${id}.png`, id])) })) as BlobPart], name);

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

const packId = () => String(world.tables.packs.find((p) => p.name === 'The Sunken Mill')?.id);
const kept = () => [...world.files.keys()].filter((key) => key.startsWith('pack-files/')).map((key) => key.split('/').pop()).sort();

/** The import's card once done (FX2-15; 72-H2), found by its heading. */
const doneCard = async (heading = 'The Sunken Mill is in your library.') => (await screen.findByRole('heading', { name: heading })).closest<HTMLElement>('.import-card')!;

describe("the Rules library: Pictures left behind, at the import's card's top (B3)", () => {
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

  // Purpose (67-9, kept by B3 at the card's top): after a .pack.json that names four maps, the card says four pictures
  // did not come and where they are, and "Import the .zip" is its one accent, a plain accent button with no mark (FX5
  // ⚑ 2); Browse it steps down. No side sheet, no toast.
  it('names the pictures left behind, with "Import the .zip" as its accent', async () => {
    await importFile(packFile());
    const card = await doneCard();
    expect(within(card).getByText('4 pictures did not come with this file.')).toBeTruthy();
    expect(within(card).getByText("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.")).toBeTruthy();
    const zip = within(card).getByRole('button', { name: 'Import the .zip' });
    expect(zip.className).toContain('button-primary');
    expect(card.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(within(card).getByRole('button', { name: 'Browse it' }).className).toContain('button-secondary');
    // A plain accent button as 67-9 draws it (FX5 ⚑ 2): no Stacked button, so no mark over its word.
    expect(zip.className).not.toContain('stacked-button');
    expect(zip.querySelector('svg')).toBeNull();
    expect(zip.textContent).toBe('Import the .zip');
    // The row heads the card, over what came in.
    expect(within(card).getByText('4 pictures did not come with this file.').compareDocumentPosition(within(card).getByText(/^An adventure:/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.packs.some((p) => p.name === 'The Sunken Mill')).toBe(true);
  });

  // Purpose: one map left behind reads "1 picture…".
  it('says "1 picture…" for one', async () => {
    await importFile(packFile(['cellar']));
    expect(within(await doneCard()).getByText('1 picture did not come with this file.')).toBeTruthy();
  });

  // Purpose: a pack that names no map has no row at the card's top, and Browse it keeps the accent.
  it('a pack with no map has no row', async () => {
    await importFile(packFile([]));
    const card = await doneCard();
    expect(within(card).queryByText(/did not come with this file/)).toBeNull();
    expect(within(card).getByRole('button', { name: 'Browse it' }).className).toContain('button-primary');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (SB-3): the pack's own .zip brings every picture to the pack already imported: the row leaves the card, the
  // built toast says so, the pictures are kept, and the words are not imported a second time.
  it("the pack's .zip, every picture in it: the toast, the row gone, the pictures kept", async () => {
    const user = await importFile(packFile());
    const card = await doneCard();
    await user.upload(within(card).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(MAPS));
    await screen.findByText('The Sunken Mill imported, with 4 maps.');
    expect(within(card).queryByText(/did not come with this file/)).toBeNull();
    expect(within(card).getByRole('button', { name: 'Browse it' }).className).toContain('button-primary');
    expect(kept()).toEqual([...MAPS].sort());
    expect(world.tables.packs.filter((p) => p.name === 'The Sunken Mill')).toHaveLength(1);
    expect(world.files.has(`pack-files/${packId()}/cellar`)).toBe(true);
  });

  // Purpose (SB-3): a .zip with one picture missing opens IM1b as built: the picture named, "Add it".
  it('the .zip with a picture missing: IM1b opens', async () => {
    const user = await importFile(packFile());
    await user.upload(within(await doneCard()).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['wheel-room', 'grain-loft', 'sluice-gate']));
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    await within(panel).findByText('Not in the .zip: images/cellar.png');
    expect(within(panel).getByText('Map of cellar')).toBeTruthy();
    expect(within(panel).getByText('the-sunken-mill.zip')).toBeTruthy();
    expect(within(panel).getByText('3 maps: Map of wheel-room, Map of grain-loft, Map of sluice-gate.')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Add it' })).toBeTruthy();
    expect(within(panel).queryByText(/did not come with this file/)).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Import the .zip' })).toBeNull();
  });

  // Purpose (SB-3): another pack's .zip is refused in plain words and the row stays, so another can be picked.
  it("another pack's .zip is refused, the row kept", async () => {
    const user = await importFile(packFile());
    const card = await doneCard();
    const beach = JSON.stringify({ format: 'tabletop-pack', meta: { id: 'the-shingle-beach', name: 'The Shingle Beach', kind: 'adventure' }, locations: [{ id: 'beach', name: 'The Beach' }] });
    await user.upload(within(card).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf([], beach, 'beach.zip'));
    await screen.findByText("That .zip holds another pack. Pick The Sunken Mill's .zip.");
    expect(within(card).getByText('4 pictures did not come with this file.')).toBeTruthy();
    expect(kept()).toEqual([]);
  });

  // Purpose (fxl-11, ⚑ C-1 B; 67-17): a pack file picked under "Import the .zip" gets its own words in the error toast,
  // naming the pack whose .zip the button wants, and the row stays for another pick.
  it("a pack file: its own words, naming the pack's .zip, the row kept", async () => {
    const user = await importFile(packFile());
    const card = await doneCard();
    await user.upload(within(card).getByLabelText("Choose The Sunken Mill's .zip"), packFile());
    await screen.findByText("That's a pack file, not a .zip. Pick The Sunken Mill's .zip here.");
    expect(screen.queryByText(/looks damaged/)).toBeNull();
    expect(within(card).getByText('4 pictures did not come with this file.')).toBeTruthy();
  });

  // Purpose (⚑ C-2): any other file that is not a .zip, a photo, keeps the built damaged-zip words, and the row stays.
  it('a photo: the built message, the row kept', async () => {
    const user = await importFile(packFile());
    const card = await doneCard();
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46])], 'mill-at-dusk.jpg', { type: 'image/jpeg' });
    await user.upload(within(card).getByLabelText("Choose The Sunken Mill's .zip"), photo);
    await screen.findByText("That .zip couldn't be read: it looks damaged. Make it again and try once more.");
    expect(within(card).getByText('4 pictures did not come with this file.')).toBeTruthy();
  });

  // Purpose (SB-2): an Update from a .pack.json counts only the maps with no picture kept: "1 picture…"; with every
  // picture kept it says nothing of pictures.
  it('an Update counts only the maps with no picture kept', async () => {
    const user = await importFile(await zipOf(['wheel-room', 'grain-loft', 'sluice-gate']));
    await user.click(within(await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' })).getByRole('button', { name: 'Close' }));
    await user.click(within(await doneCard()).getByRole('button', { name: 'Close' }));
    await user.upload(await screen.findByLabelText('Update The Sunken Mill from a file'), new File([mill(MAPS, { version: '2' })], 'the-sunken-mill.pack.json'));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    const card = await doneCard('The Sunken Mill was updated.');
    expect(within(card).getByText('1 picture did not come with this file.')).toBeTruthy();
    // The .zip brings the one left behind, and the built toast says so.
    await user.upload(within(card).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['cellar']));
    await screen.findByText('The Sunken Mill updated, with 1 map.');
    expect(within(card).queryByText(/did not come with this file/)).toBeNull();
    // Every picture kept now: a second Update from the file says nothing of pictures.
    await user.click(within(card).getByRole('button', { name: 'Close' }));
    await user.upload(await screen.findByLabelText('Update The Sunken Mill from a file'), new File([mill(MAPS, { version: '3' })], 'the-sunken-mill.pack.json'));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    expect(within(await doneCard('The Sunken Mill was updated.')).queryByText(/did not come with this file/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe("the Update's Undo at the import's card's top (fxl-12, B3)", () => {
  const version = () => world.tables.packs.find((p) => p.name === 'The Sunken Mill')?.version;
  const UPDATE = /^Update( in \d+ campaigns?)?$/;

  /** Imports the .zip with these pictures and closes its card (and IM1b's panel), then updates the pack from this file. */
  const updateFrom = async (pictures: readonly string[], file: File) => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
      </ToastHost>,
    );
    await user.upload(await screen.findByLabelText('Import a file'), await zipOf(pictures));
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' })).getByRole('button', { name: 'Close' }));
    await user.click(within(await doneCard()).getByRole('button', { name: 'Close' }));
    await user.upload(await screen.findByLabelText('Update The Sunken Mill from a file'), file);
    await user.click(await screen.findByRole('button', { name: UPDATE }));
    return user;
  };
  const newer = () => new File([mill(MAPS, { version: '2' })], 'the-sunken-mill.pack.json');

  // Purpose (67-18 B, kept by B3): the card after an Update carries Undo at its top's start, a small plain button with
  // the turned-back arrow, never the toast's underlined word; "Import the .zip" keeps the one accent after it.
  it("carries Undo at its top's start, the accent kept after it", async () => {
    await updateFrom(['wheel-room', 'grain-loft', 'sluice-gate'], newer());
    const card = await doneCard('The Sunken Mill was updated.');
    const undo = within(card).getByRole('button', { name: 'Undo' });
    expect(undo.className).toContain('button-secondary--small');
    expect(undo.className).not.toContain('toast__undo');
    expect(undo.querySelector('svg')).not.toBeNull();
    const zip = within(card).getByRole('button', { name: 'Import the .zip' });
    expect(undo.compareDocumentPosition(zip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(version()).toBe('2');
  });

  // Purpose (67-18 C): Undo tapped undoes the Update by its own Undo: the pack is back at its version and the card
  // closes, with no toast (a confirmation, page 92 part 2) and no Undo of its own.
  it('undoes the Update and closes the card, with no toast', async () => {
    const user = await updateFrom(['wheel-room', 'grain-loft', 'sluice-gate'], newer());
    await user.click(within(await doneCard('The Sunken Mill was updated.')).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(version()).toBe('1'));
    await waitFor(() => expect(document.querySelector('.import-card')).toBeNull());
    expect(screen.queryByText("The Sunken Mill's update was undone.")).toBeNull();
    expect(document.querySelector('.import-card')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose: two taps on Undo before the first is done undo the Update once: the second says the last change is still
  // being saved, in a pop-up (centred: the card's Undo gives no button), never a toast, and never ends in "That's
  // changed since".
  it('a second tap while the first runs says so in a pop-up, and undoes nothing twice', async () => {
    await updateFrom(['wheel-room', 'grain-loft', 'sluice-gate'], newer());
    const undo = within(await doneCard('The Sunken Mill was updated.')).getByRole('button', { name: 'Undo' });
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(screen.getByRole('dialog', { name: 'One moment: the last change is still being saved.' })).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    await waitFor(() => expect(version()).toBe('1'));
    expect(screen.queryByText("That's changed since. Here's the latest.")).toBeNull();
    expect(world.tables.packs.filter((p) => p.name === 'The Sunken Mill')).toHaveLength(1);
  });

  // Purpose: an Undo that can't be made (the pack saved again since) gives the built words, and the card stays.
  it("an Undo that can't be made: the built words, the card kept", async () => {
    const user = await updateFrom(['wheel-room', 'grain-loft', 'sluice-gate'], newer());
    const card = await doneCard('The Sunken Mill was updated.');
    world.tables.packs.find((p) => p.name === 'The Sunken Mill')!.updated_at = '2031-01-01T00:00:00Z';
    await user.click(within(card).getByRole('button', { name: 'Undo' }));
    await screen.findByText("That's changed since. Here's the latest.");
    expect(version()).toBe('2');
    expect(card.isConnected).toBe(true);
  });

  // Purpose: a first import's card has no Undo, as its toast had none.
  it("a first import's card has no Undo", async () => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
      </ToastHost>,
    );
    await user.upload(await screen.findByLabelText('Import a file'), packFile());
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    expect(within(await doneCard()).queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose (67-18 D, B3): the pack's .zip read from the card leaves the Update's Undo on the card; its tap undoes the
  // Update (keeping the pictures does not stamp the pack, so the Undo is not stale).
  it("the .zip read from the card: the Update's Undo stays", async () => {
    const user = await updateFrom(['wheel-room', 'grain-loft', 'sluice-gate'], newer());
    const card = await doneCard('The Sunken Mill was updated.');
    await user.upload(within(card).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['cellar']));
    await screen.findByText('The Sunken Mill updated, with 1 map.');
    await user.click(within(card).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(version()).toBe('1'));
  });

  // Purpose (FX3-3, #813; fx3-7): an imported pack's card opens as the centred card on a tablet and the PC, never the
  // Side panel at the right; it is the Sheet, so on a phone it rises from the foot and its foot asks for the toast above
  // it, as every sheet's does.
  it('IM1b opens as the centred card, the sheet from the foot on a phone', async () => {
    await updateFrom(['wheel-room'], await zipOf(['wheel-room', 'grain-loft', 'sluice-gate'], mill(MAPS, { version: '2' })));
    const panel = await screen.findByRole('dialog', { name: 'Updated: The Sunken Mill' });
    expect(panel.className).toContain('dialog--centred');
    expect(panel.className).toContain('dialog--sheet');
    expect(panel.className).not.toContain('dialog--side');
    expect(within(panel).getByRole('button', { name: 'Undo' }).parentElement!.getAttribute('data-toast-above')).toBe('');
  });

  // Purpose (⚑ C-3): IM1b after an Update carries the same Undo at its foot's start; tapped, the Update is undone and
  // the panel closes, with no toast (a confirmation, page 92 part 2).
  it('IM1b after an Update has the same Undo, no toast after it', async () => {
    const user = await updateFrom(['wheel-room'], await zipOf(['wheel-room', 'grain-loft', 'sluice-gate'], mill(MAPS, { version: '2' })));
    const panel = await screen.findByRole('dialog', { name: 'Updated: The Sunken Mill' });
    expect(within(panel).getByText('Not in the .zip: images/cellar.png')).toBeTruthy();
    const undo = within(panel).getByRole('button', { name: 'Undo' });
    expect(undo.className).toContain('button-secondary--small');
    expect(undo.parentElement!.className).toContain('sheet-foot--split');
    // On a phone the sheet asks for a toast above its top edge (67-19 A), as every sheet's foot does (FX3-3).
    expect(undo.parentElement!.getAttribute('data-toast-above')).toBe('');
    expect(undo.compareDocumentPosition(within(panel).getByRole('button', { name: 'Add it' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(version()).toBe('2');
    await user.click(undo);
    await waitFor(() => expect(version()).toBe('1'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText("The Sunken Mill's update was undone.")).toBeNull();
  });

  // Purpose (⚑ C-3): the missing picture added with "Add it" closes IM1b with the built toast; the card keeps the
  // Update's Undo, and its tap undoes the Update.
  it("IM1b after an Update: the picture added, the card keeps the Update's Undo", async () => {
    const user = await updateFrom(['wheel-room'], await zipOf(['wheel-room', 'grain-loft', 'sluice-gate'], mill(MAPS, { version: '2' })));
    const panel = await screen.findByRole('dialog', { name: 'Updated: The Sunken Mill' });
    await user.upload(within(panel).getByLabelText('Choose the missing picture: images/cellar.png'), new File(['cellar'], 'cellar.png', { type: 'image/png' }));
    await screen.findByText('The Sunken Mill updated, with 4 maps.');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(within(await doneCard('The Sunken Mill was updated.')).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(version()).toBe('1'));
  });
});

describe('New campaign: the row under the pack', () => {
  const onCreated = vi.fn();

  /** Opens New campaign's Setting rules step and imports this file there. */
  const importThere = async (file: File) => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <NewCampaign db={world.db} user={{ id: gm, roles: {} }} onCreated={onCreated} onCancel={() => {}} />
      </ToastHost>,
    );
    await user.type(screen.getByLabelText('Campaign name'), 'The Mill Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    await user.upload(await screen.findByLabelText('Import a file'), file);
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('checkbox', { name: 'Pick The Sunken Mill' });
    return user;
  };
  const row = () => screen.getByRole('checkbox', { name: 'Pick The Sunken Mill' }).closest('li')!;

  // Purpose (67-9): the same row stands under the pack, "Import the .zip" small and plain; Next keeps the accent, and
  // Create campaign now makes the campaign with the row showing.
  it('shows the row with a small "Import the .zip", and never blocks Create campaign', async () => {
    const user = await importThere(packFile());
    expect(within(row()).getByText('4 pictures did not come with this file.')).toBeTruthy();
    expect(within(row()).getByText("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.")).toBeTruthy();
    const zip = within(row()).getByText('Import the .zip');
    expect(zip.className).toContain('button-secondary--small');
    expect(screen.getByRole('button', { name: /^Next/ }).className).toContain('button-primary');
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Create campaign now' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(world.tables.campaigns.some((c) => c.name === 'The Mill Road')).toBe(true);
  });

  // Purpose: a pack that names no map shows no row.
  it('a pack with no map shows no row', async () => {
    await importThere(packFile([]));
    expect(screen.queryByText(/did not come with this file/)).toBeNull();
  });

  // Purpose (SB-3): a .zip of the pack read there keeps its pictures with the pack and takes the row away; the pictures
  // it lacks are counted in the row of those that did not go in (#2015).
  it('a .zip of the pack read there takes the row away', async () => {
    const user = await importThere(packFile());
    await user.upload(within(row()).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['wheel-room', 'cellar']));
    await waitFor(() => expect(screen.queryByText(/did not come with this file/)).toBeNull());
    expect(kept()).toEqual(['cellar', 'wheel-room']);
    expect(world.tables.packs.filter((p) => p.name === 'The Sunken Mill')).toHaveLength(1);
    expect(within(row()).getByText('2 pictures did not go in.')).toBeTruthy();
  });

  // Purpose: another pack's .zip is refused in plain words, and the row stays.
  it("another pack's .zip is refused, the row stays", async () => {
    const user = await importThere(packFile());
    const beach = JSON.stringify({ format: 'tabletop-pack', meta: { id: 'the-shingle-beach', name: 'The Shingle Beach', kind: 'adventure' }, locations: [{ id: 'beach', name: 'The Beach' }] });
    await user.upload(within(row()).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf([], beach, 'beach.zip'));
    await screen.findByText("That .zip holds another pack. Pick The Sunken Mill's .zip.");
    expect(within(row()).getByText('4 pictures did not come with this file.')).toBeTruthy();
  });

  // Purpose (fxl-11): a pack file picked under the row's "Import the .zip" gets the same words as on the library's
  // panel, and the row stays.
  it("a pack file picked there: fxl-11's words, the row stays", async () => {
    const user = await importThere(packFile());
    await user.upload(within(row()).getByLabelText("Choose The Sunken Mill's .zip"), packFile());
    await screen.findByText("That's a pack file, not a .zip. Pick The Sunken Mill's .zip here.");
    expect(within(row()).getByText('4 pictures did not come with this file.')).toBeTruthy();
  });
});
