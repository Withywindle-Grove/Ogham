// @vitest-environment jsdom
// A pack's .zip picked on a campaign's Setting rules page brings its pictures too, on Import and on Update (#2089). The
// save, the sheet that names what did not go in, and its words are the Rules library's (#2015; page 103, 103-1A).
// Invented packs only. In plain words:
//   * Import and Update keep the .zip's pictures with the pack;
//   * a picture that is not in the .zip is named, and can be added there;
//   * the sheet waits until the pack's own steps are over (its optional rules);
//   * after an Update its Undo is on the sheet, and on the toast once the sheet has gone;
//   * pages of a printed sheet that the .zip lacks are said, with the way to the Rules library;
//   * a second tap while the pictures are on their way saves nothing twice;
//   * the GM who leaves meanwhile keeps the Update's Undo.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCurrentUser } from '../core/currentUser.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import FIXTURE from '../../scripts/fixtures/printed-sheet.fixture.json?raw';
import { packPictureName } from '../modules/library/packPictures.ts';
import { SHEET_SIZE } from './image.ts';
import { SettingRules } from './SettingRules.tsx';

const OPTION = { id: 'mud', name: 'Deep mud', text: 'Mud slows you.', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], default: 'on' };
const isle = (version: string, optional = false) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 4,
    meta: { id: 'heron-isle', name: 'Heron Isle', kind: 'setting', version },
    locations: [
      { id: 'jetty', name: 'The Jetty' },
      { id: 'tower', name: 'The Tower' },
    ],
    ...(optional ? { options: [OPTION] } : {}),
    images: [
      { id: 'map-jetty', file: 'images/jetty.png', type: 'map', title: 'The Jetty', alt: 'A jetty.', locationIds: ['jetty'] },
      { id: 'map-tower', file: 'images/tower.png', type: 'map', title: 'The Tower', alt: 'A tower.', locationIds: ['tower'] },
    ],
  });
const zipOf = async (text: string, ...names: string[]) =>
  new File([(await makeZip({ 'heron-isle.pack.json': text, ...Object.fromEntries(names.map((name) => [`images/${name}.png`, name])) })) as BlobPart], 'heron-isle.zip');
const TOWER_OUT = 'Not in the .zip: images/tower.png';

let world: FakeWorld;
let gm: string;
/** While set, no picture is answered until it ends: the line is slow. */
let held: Promise<void> | null;

beforeEach(() => {
  held = null;
  forgetCampaignSetting();
  world = createFakeDb();
  gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 800, close: () => undefined })));
  const from = world.db.storage.from.bind(world.db.storage);
  vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
    const real = from(bucket);
    const upload = real.upload.bind(real);
    return Object.assign(real, {
      upload: async (...args: Parameters<typeof upload>) => {
        await held;
        return upload(...args);
      },
    });
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  forgetCampaignSetting();
});

const kept = () => [...world.files.keys()].map((key) => key.split('/').pop()).sort();
const packs = () => world.tables.packs.filter((pack) => pack.name === 'Heron Isle');
const sheet = (over = 'Imported') => screen.findByRole('dialog', { name: `${over}: Heron Isle` });

/** The campaign's Setting rules; with `version`, Heron Isle is in it already, with no picture. */
async function opened(version?: string) {
  const campaignId = world.addCampaign('The Mire Road', gm);
  if (version) {
    world.tables.packs.push({ id: 'pack-isle', owner_user_id: gm, campaign_id: null, name: 'Heron Isle', version, kind: 'setting', format_version: 4, source: '', notes: '', extra_meta: { id: 'heron-isle' }, updated_at: '2026-11-01T12:00:00Z' });
    world.tables.library_entries.push({ id: 'e-rope', pack_id: 'pack-isle', kind: 'item', pack_entry_id: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope', slots: 1 }, removed: false });
    world.tables.campaign_packs.push({ id: 'link-isle', campaign_id: campaignId, pack_id: 'pack-isle', pack_name: 'Heron Isle', option_choices: {}, overrides: {}, priority: 1 });
  }
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  const campaign: OpenCampaign = { id: campaignId, name: 'The Mire Road', role: 'gm', line: null, retiredAt: null };
  const shown = (open: boolean) => (
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        {open && <SettingRules db={world.db} user={user} campaign={campaign} />}
      </CampaignLog>
    </ToastHost>
  );
  const { rerender } = render(shown(true));
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  return { tap: userEvent.setup(), leave: () => rerender(shown(false)) };
}
type Tap = ReturnType<typeof userEvent.setup>;

async function importFile(tap: Tap, file: File) {
  await tap.upload(screen.getByLabelText('Import a file'), file);
  await tap.click(await screen.findByRole('button', { name: 'Save to your library' }));
}
async function update(tap: Tap, file: File) {
  await tap.upload(screen.getByLabelText('Update Heron Isle from a new file'), file);
  await screen.findByRole('heading', { name: 'Update Heron Isle' });
  await tap.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
}

describe('Import on the Setting rules page', () => {
  it("keeps the .zip's pictures with the pack", async () => {
    // Purpose: the pictures were dropped here without a word; now they are kept, and with all of them in nothing opens.
    const { tap } = await opened();
    await importFile(tap, await zipOf(isle('1'), 'jetty', 'tower'));
    await screen.findByText('Heron Isle was added to your library and this campaign.');
    expect(kept()).toEqual(['map-jetty', 'map-tower']);
    expect(world.files.has(`pack-files/${String(packs()[0]!.id)}/map-jetty`)).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('names a picture that is not in the .zip, and "Add it" brings it', async () => {
    // Purpose: the GM learns which picture is missing, as in the Rules library, with the pack in the campaign all the same.
    const { tap } = await opened();
    await importFile(tap, await zipOf(isle('1'), 'jetty'));
    const missing = await sheet();
    expect(within(missing).getByText('The Tower: map')).toBeTruthy();
    expect(within(missing).getByText(TOWER_OUT)).toBeTruthy();
    expect(world.tables.campaign_packs).toHaveLength(1);
    await tap.upload(within(missing).getByLabelText('Choose the missing picture: images/tower.png'), new File(['tower'], 'IMG_7.png', { type: 'image/png' }));
    await screen.findByText('Heron Isle imported, with 2 maps.');
    expect(kept()).toEqual(['map-jetty', 'map-tower']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the sheet only after the optional rules are picked', async () => {
    // Purpose: the sheet never covers a step of the pack's own, nor is it lost on the way through it.
    const { tap } = await opened();
    await importFile(tap, await zipOf(isle('1', true), 'jetty'));
    await screen.findByText('Optional rules for Heron Isle');
    expect(screen.queryByRole('dialog')).toBeNull();
    await tap.click(screen.getByRole('button', { name: 'Add to this campaign' }));
    expect(within(await sheet()).getByText(TOWER_OUT)).toBeTruthy();
  });

  it('stays on the preview, saving, until the pictures are in, and a second tap saves nothing twice', async () => {
    // Purpose: the pictures take a while: the buttons stay busy meanwhile (the app's busy guard takes their taps), so a
    // second Save puts no second pack in the library and Cancel leaves nothing half done.
    const { tap } = await opened();
    let answer = () => {};
    held = new Promise((done) => (answer = done));
    await importFile(tap, await zipOf(isle('1'), 'jetty', 'tower'));
    await waitFor(() => expect(packs()).toHaveLength(1));
    await tap.click(screen.getByRole('button', { name: 'Saving…' }));
    await tap.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy();
    answer();
    await screen.findByText('Heron Isle was added to your library and this campaign.');
    expect(packs()).toHaveLength(1);
    expect(kept()).toEqual(['map-jetty', 'map-tower']);
  });

  it('a file that is not a .zip keeps no picture of the .zip read before it', async () => {
    // Purpose: a .zip read and then cancelled is let go: its pictures never go in with the next file's pack.
    const { tap } = await opened();
    await tap.upload(screen.getByLabelText('Import a file'), await zipOf(isle('1'), 'jetty', 'tower'));
    await tap.click(await screen.findByRole('button', { name: 'Cancel' }));
    await importFile(tap, new File([isle('2')], 'heron-isle.pack.json', { type: 'application/json' }));
    await screen.findByText('Heron Isle was added to your library and this campaign.');
    expect(kept()).toEqual([]);
  });

  it('a GM who leaves before the sheet can open hears what is out, and where to mend it', async () => {
    // Purpose: with no sheet to name it, the toast must; while the pictures are saved, and on the pack's optional rules.
    const words = '1 picture did not go in. Update Heron Isle from its .zip in the Rules library.';
    const first = await opened();
    let answer = () => {};
    held = new Promise((done) => (answer = done));
    await importFile(first.tap, await zipOf(isle('1'), 'jetty'));
    await waitFor(() => expect(packs()).toHaveLength(1));
    first.leave();
    answer();
    await screen.findByText(words);
    cleanup();
    held = null;
    const second = await opened();
    await importFile(second.tap, await zipOf(isle('1', true), 'jetty'));
    await screen.findByText('Optional rules for Heron Isle');
    second.leave();
    await screen.findByText(words);
  });

  it("says the pages of a printed sheet that the .zip lacks, and the way to the Rules library", async () => {
    // Purpose: the sheet does not list these pages, so their number is said, with a way that makes no second copy of the pack.
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 2480, height: SHEET_SIZE, close: () => undefined })));
    const { tap } = await opened();
    const jpeg = new Uint8Array([0xff, 0xd8, ...new TextEncoder().encode('front')]);
    const file = new File([(await makeZip({ 'low-marsh.pack.json': FIXTURE.replaceAll('.png', '.jpg'), 'sheet/front.jpg': jpeg })) as BlobPart], 'low-marsh.zip');
    await importFile(tap, file);
    await tap.click(await screen.findByRole('button', { name: 'Add to this campaign' }));
    const said = await screen.findByRole('dialog', { name: '1 page of the printed sheet is not in this .zip.' });
    expect(said.textContent).toContain('Characters can be printed when it is there. Add the page to the .zip, then update Low Marsh (test pack) from it in the Rules library.');
    await tap.click(within(said).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Update on the Setting rules page', () => {
  it("keeps the .zip's pictures with the pack, and the toast has Undo", async () => {
    // Purpose: an Update brings the pictures as an Import does, and its way back stays where it was.
    const { tap } = await opened('1');
    await update(tap, await zipOf(isle('2'), 'jetty', 'tower'));
    await screen.findByText('Heron Isle was updated.');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect([...world.files.keys()].sort()).toEqual(['pack-files/pack-isle/map-jetty', 'pack-files/pack-isle/map-tower']);
  });

  it("names a picture that is not in the .zip, with the Update's Undo on the sheet", async () => {
    // Purpose: Undo stays one tap away while the sheet is open, and the sheet of the undone version goes with it.
    const { tap } = await opened('1');
    await update(tap, await zipOf(isle('2'), 'jetty'));
    const missing = await sheet('Updated');
    expect(within(missing).getByText(TOWER_OUT)).toBeTruthy();
    expect(screen.queryByText('Heron Isle was updated.')).toBeNull();
    await tap.click(within(missing).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(packs()[0]!.version).toBe('1'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Heron Isle was updated.')).toBeNull();
  });

  it('hands the Undo to the toast when the sheet closes, and when its last picture is in', async () => {
    // Purpose: closing the sheet, or ending it, never takes the way back with it.
    const { tap } = await opened('1');
    await update(tap, await zipOf(isle('2'), 'jetty'));
    await tap.click(within(await sheet('Updated')).getByRole('button', { name: 'Close' }));
    await screen.findByText('Heron Isle was updated.');
    await tap.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(packs()[0]!.version).toBe('1'));

    await update(tap, await zipOf(isle('3'), 'jetty'));
    await tap.upload(within(await sheet('Updated')).getByLabelText('Choose the missing picture: images/tower.png'), new File(['tower'], 'IMG_7.png', { type: 'image/png' }));
    await screen.findByText('Heron Isle updated, with 2 maps.');
    await tap.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(packs()[0]!.version).toBe('1'));
  });

  it('a GM who leaves before the pictures are in still gets the Undo, and hears that one is missing', async () => {
    // Purpose: the sheet can't open on a screen that is gone: the toast says both.
    const { tap, leave } = await opened('1');
    let answer = () => {};
    held = new Promise((done) => (answer = done));
    await update(tap, await zipOf(isle('2'), 'jetty'));
    await waitFor(() => expect(packs()[0]!.version).toBe('2'));
    leave();
    answer();
    await screen.findByText('Heron Isle was updated. 1 picture did not go in. Update Heron Isle from its .zip in the Rules library.');
    await tap.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(packs()[0]!.version).toBe('1'));
  });

  it('says nothing of a printed sheet page that the pack keeps from before', async () => {
    // Purpose: an Update's .zip may leave out a page that is in already: a warning would send the GM after nothing.
    const sheetPack = (version: string) => JSON.stringify({ ...JSON.parse(FIXTURE), meta: { id: 'heron-isle', name: 'Heron Isle', kind: 'setting', version } });
    const { tap } = await opened('1');
    for (const page of ['lm-sheet-front', 'lm-sheet-back']) world.files.set(`pack-files/pack-isle/${packPictureName({ kind: 'sheet', id: page })}`,new Blob(['page']) as never);
    await update(tap, new File([(await makeZip({ 'heron-isle.pack.json': sheetPack('2') })) as BlobPart], 'heron-isle.zip'));
    await screen.findByText('Heron Isle was updated.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
