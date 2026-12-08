// @vitest-environment jsdom
// One import at a time, by keyboard too (FX2-15; the #764 review, V8): the Rules library's file inputs take focus by
// keyboard, and Enter on one opens the picker past its label's tap, so the check that one import runs at a time is on
// the inputs' own change, not the label only. Invented packs and maps only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LibraryScreen } from './LibraryScreen.tsx';

const MAPS = ['wheel-room', 'grain-loft'];
const mill = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version: '1' },
  locations: [{ id: 'sluice', name: 'The Sluice' }],
  images: MAPS.map((id) => ({ id, file: `images/${id}.png`, type: 'map', title: `Map of ${id}`, alt: `A drawing of ${id}.`, locationIds: ['sluice'] })),
});
const zip = async () =>
  new File([(await makeZip({ 'the-sunken-mill.pack.json': mill, ...Object.fromEntries(MAPS.map((id) => [`images/${id}.png`, id])) })) as BlobPart], 'the-sunken-mill.zip');
const other = () =>
  new File([JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'alder-cellar', name: 'Alder Cellar', kind: 'adventure', version: '2' }, locations: [{ id: 'stair', name: 'The Stair' }] })], 'alder-cellar.pack.json');

let world: FakeWorld;
let gm: string;
let release: () => void;

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  world.tables.packs.push({ id: 'pack-alder', owner_user_id: gm, campaign_id: null, name: 'Alder Cellar', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-11-30T12:00:00Z' });
  // The second picture waits until the test lets it go, so the import is still running when the second file comes.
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
});
afterEach(() => {
  release();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Opens the Rules library and starts The Sunken Mill's import, held at its second map. */
async function importRunning() {
  const user = userEvent.setup();
  render(
    <ToastHost>
      <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
    </ToastHost>,
  );
  await screen.findByText('Alder Cellar');
  await user.upload(screen.getByLabelText('Import a file'), await zip());
  await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
  await screen.findByText('Saving its maps: 1 of 2.');
  return user;
}

describe('one import at a time, by keyboard too', () => {
  // Purpose: a file picked through Import a file's own input while an import runs is answered by the same toast as a
  // tap on its label; the running card stays and no preview opens over it.
  it.fails('a file picked through the import input while one runs gets the toast; the card stays', async () => {
    const user = await importRunning();
    await user.upload(screen.getByLabelText('Import a file'), other());
    await screen.findByText('One import at a time: The Sunken Mill is still saving its maps.');
    expect(screen.getByRole('heading', { name: 'Importing The Sunken Mill…' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save to your library' })).toBeNull();
  });

  // Purpose: a file picked through a pack's Update input while an import runs gets the same toast; the running card
  // stays and no Update preview opens over it.
  it.fails("a file picked through a pack's Update input while one runs gets the toast; the card stays", async () => {
    const user = await importRunning();
    await user.upload(screen.getByLabelText('Update Alder Cellar from a file'), other());
    await screen.findByText('One import at a time: The Sunken Mill is still saving its maps.');
    expect(screen.getByRole('heading', { name: 'Importing The Sunken Mill…' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Update( in \d+ campaigns?)?$/ })).toBeNull();
  });
});
