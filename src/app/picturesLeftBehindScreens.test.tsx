// @vitest-environment jsdom
// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5, seam 2; page 67, frames 67-9 and 67-12 E,
// approved 2026-12-05): the rendered screens. Invented pack, places and maps only. In plain words:
//   * the Rules library's Imported panel opens after a .pack.json that names maps: the ticked row for the file, the
//     warning row "4 pictures did not come with this file." with its quiet line, and the one accent "Import the .zip…";
//     "1 picture…" for one; "Updated" after an Update, counting only the maps with no picture kept; a pack with no map,
//     or an Update whose pictures are all kept, opens no panel;
//   * "Import the .zip…": every picture in it, the panel closes with the built toast and the pictures are kept with the
//     pack, its words not imported again; one missing, the panel becomes IM1b; another pack's .zip, or a file that is
//     not a .zip, is refused in plain words with the panel open;
//   * New campaign: the same row under the pack with "Import the .zip…" a small secondary; Next keeps the accent and
//     Create campaign now works with the row showing; a .zip of the pack read there takes the row away.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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

describe("the Rules library's Imported panel: Pictures left behind", () => {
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

  // Purpose (67-9): after a .pack.json that names four maps, the panel says four pictures did not come, where they are,
  // and offers "Import the .zip…" as its one accent, a plain accent button with no mark (FX5 ⚑ 2), in place of the
  // import's toast.
  it('names the pictures left behind, with "Import the .zip…" as its accent', async () => {
    await importFile(packFile());
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    expect(within(panel).getByText('the-sunken-mill.pack.json')).toBeTruthy();
    expect(within(panel).getByText('The pack: 1 place, 4 maps.')).toBeTruthy();
    expect(within(panel).getByText('4 pictures did not come with this file.')).toBeTruthy();
    expect(within(panel).getByText("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.")).toBeTruthy();
    const zip = within(panel).getByRole('button', { name: 'Import the .zip…' });
    expect(zip.className).toContain('button-primary');
    expect(panel.querySelectorAll('.button-primary')).toHaveLength(1);
    // A plain accent button as 67-9 draws it (FX5 ⚑ 2): no Stacked button, so no mark over its word.
    expect(zip.className).not.toContain('stacked-button');
    expect(zip.querySelector('svg')).toBeNull();
    expect(zip.textContent).toBe('Import the .zip…');
    expect(screen.queryByText('The Sunken Mill was added to your library.')).toBeNull();
    expect(world.tables.packs.some((p) => p.name === 'The Sunken Mill')).toBe(true);
  });

  // Purpose: one map left behind reads "1 picture…".
  it('says "1 picture…" for one', async () => {
    await importFile(packFile(['cellar']));
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    expect(within(panel).getByText('1 picture did not come with this file.')).toBeTruthy();
  });

  // Purpose: a pack that names no map imports as quietly as before: no panel, the built words.
  it('a pack with no map opens no panel', async () => {
    await importFile(packFile([]));
    await screen.findByText('The Sunken Mill was added to your library.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (SB-3): the pack's own .zip brings every picture to the pack already imported: the panel closes with the
  // built toast, the pictures are kept, and the words are not imported a second time.
  it("the pack's .zip, every picture in it: the toast, the panel closed, the pictures kept", async () => {
    const user = await importFile(packFile());
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    await user.upload(within(panel).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(MAPS));
    await screen.findByText('The Sunken Mill imported, with 4 maps.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kept()).toEqual([...MAPS].sort());
    expect(world.tables.packs.filter((p) => p.name === 'The Sunken Mill')).toHaveLength(1);
    expect(world.files.has(`pack-files/${packId()}/cellar`)).toBe(true);
  });

  // Purpose (SB-3): a .zip with one picture missing turns the panel into IM1b as built: the picture named, "Add it…".
  it('the .zip with a picture missing: the panel becomes IM1b', async () => {
    const user = await importFile(packFile());
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    await user.upload(within(panel).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['wheel-room', 'grain-loft', 'sluice-gate']));
    await within(panel).findByText('1 picture missing: images/cellar.png');
    expect(within(panel).getByText('the-sunken-mill.zip')).toBeTruthy();
    expect(within(panel).getByText('3 maps: Map of wheel-room, Map of grain-loft, Map of sluice-gate.')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Add it…' })).toBeTruthy();
    expect(within(panel).queryByText(/did not come with this file/)).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Import the .zip…' })).toBeNull();
  });

  // Purpose (SB-3): another pack's .zip is refused in plain words and the panel stays, so another can be picked.
  it("another pack's .zip is refused, the panel open", async () => {
    const user = await importFile(packFile());
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    const beach = JSON.stringify({ format: 'tabletop-pack', meta: { id: 'the-shingle-beach', name: 'The Shingle Beach', kind: 'adventure' }, locations: [{ id: 'beach', name: 'The Beach' }] });
    await user.upload(within(panel).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf([], beach, 'beach.zip'));
    await screen.findByText("That .zip holds another pack. Pick The Sunken Mill's .zip.");
    expect(screen.getByRole('dialog', { name: 'Imported: The Sunken Mill' })).toBeTruthy();
    expect(kept()).toEqual([]);
  });

  // Purpose: a file that is not a .zip gets the built message for it, and the panel stays.
  it('a file that is not a .zip: the built message, the panel open', async () => {
    const user = await importFile(packFile());
    const panel = await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' });
    await user.upload(within(panel).getByLabelText("Choose The Sunken Mill's .zip"), packFile());
    await screen.findByText("That .zip couldn't be read: it looks damaged. Make it again and try once more.");
    expect(screen.getByRole('dialog', { name: 'Imported: The Sunken Mill' })).toBeTruthy();
  });

  // Purpose (SB-2): an Update from a .pack.json counts only the maps with no picture kept: "Updated", "1 picture…"; with
  // every picture kept it says nothing new.
  it('an Update counts only the maps with no picture kept', async () => {
    const user = await importFile(await zipOf(['wheel-room', 'grain-loft', 'sluice-gate']));
    await user.click(within(await screen.findByRole('dialog', { name: 'Imported: The Sunken Mill' })).getByRole('button', { name: 'Close' }));
    await user.upload(await screen.findByLabelText('Update The Sunken Mill from a file'), new File([mill(MAPS, { version: '2' })], 'the-sunken-mill.pack.json'));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    const panel = await screen.findByRole('dialog', { name: 'Updated: The Sunken Mill' });
    expect(within(panel).getByText('1 picture did not come with this file.')).toBeTruthy();
    // The .zip brings the one left behind, and the panel closes with the built toast.
    await user.upload(within(panel).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['cellar']));
    await screen.findByText('The Sunken Mill updated, with 1 map.');
    expect(screen.queryByRole('dialog')).toBeNull();
    // Every picture kept now: a second Update from the file says nothing new.
    await user.upload(await screen.findByLabelText('Update The Sunken Mill from a file'), new File([mill(MAPS, { version: '3' })], 'the-sunken-mill.pack.json'));
    await user.click(await screen.findByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
    await screen.findByText('The Sunken Mill was updated.');
    expect(screen.queryByRole('dialog')).toBeNull();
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
    await user.upload(await screen.findByLabelText('Import a file…'), file);
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('checkbox', { name: 'Pick The Sunken Mill' });
    return user;
  };
  const row = () => screen.getByRole('checkbox', { name: 'Pick The Sunken Mill' }).closest('li')!;

  // Purpose (67-9): the same row stands under the pack, "Import the .zip…" small and plain; Next keeps the accent, and
  // Create campaign now makes the campaign with the row showing.
  it('shows the row with a small "Import the .zip…", and never blocks Create campaign', async () => {
    const user = await importThere(packFile());
    expect(within(row()).getByText('4 pictures did not come with this file.')).toBeTruthy();
    expect(within(row()).getByText("A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.")).toBeTruthy();
    const zip = within(row()).getByText('Import the .zip…');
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

  // Purpose (SB-3): a .zip of the pack read there keeps its pictures with the pack and takes the row away; a picture it
  // lacks is left for its place, as a bundle's is on this screen.
  it('a .zip of the pack read there takes the row away', async () => {
    const user = await importThere(packFile());
    await user.upload(within(row()).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf(['wheel-room', 'cellar']));
    await waitFor(() => expect(screen.queryByText(/did not come with this file/)).toBeNull());
    expect(kept()).toEqual(['cellar', 'wheel-room']);
    expect(world.tables.packs.filter((p) => p.name === 'The Sunken Mill')).toHaveLength(1);
  });

  // Purpose: another pack's .zip is refused in plain words, and the row stays.
  it("another pack's .zip is refused, the row stays", async () => {
    const user = await importThere(packFile());
    const beach = JSON.stringify({ format: 'tabletop-pack', meta: { id: 'the-shingle-beach', name: 'The Shingle Beach', kind: 'adventure' }, locations: [{ id: 'beach', name: 'The Beach' }] });
    await user.upload(within(row()).getByLabelText("Choose The Sunken Mill's .zip"), await zipOf([], beach, 'beach.zip'));
    await screen.findByText("That .zip holds another pack. Pick The Sunken Mill's .zip.");
    expect(within(row()).getByText('4 pictures did not come with this file.')).toBeTruthy();
  });
});
