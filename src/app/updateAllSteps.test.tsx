// @vitest-environment jsdom
// Import files with several files (#507; page 58, frames 58-1, 58-2, 58-3 and 58-10, approved 2026-12-02), on the
// rendered Rules library. Invented packs only. In plain words:
//   * the pop-up shows the order the files run in, what each does, and the skipped ones with why, before any save;
//   * each file's preview says where the run is ("1 of 2"); its button names the next file; one toast ends the run;
//   * the toast's one Undo takes back the whole run;
//   * Cancel ends the run: what is saved stays, and the toast says the rest was not saved;
//   * a save that fails stops the run, says what is done, and Try again goes on from there;
//   * leaving the library while a file saves: still one toast with one Undo, once that save has its answer;
//   * files that hold no rules: "Nothing to update";
//   * one picked file of a pack in the library is that pack's Update, not a second copy;
//   * with no connection, Import files says why it can't.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LibraryScreen } from './LibraryScreen.tsx';

const file = (fileName: string, meta: Record<string, unknown>, items = [{ id: 'reed-basket', name: 'Reed basket' }]) =>
  new File([JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta, items })], fileName, { type: 'application/json' });
const rules = () => file('b-rules.json', { id: 'fen-rules', name: 'Fen Rules', kind: 'setting', version: '2' });
const zine = () => file('a-zine.json', { id: 'reed-zine', name: 'The Reed Zine', kind: 'adventure', version: '1', requires: [{ packId: 'fen-rules' }] });
const hollow = () => file('hollow.json', { id: 'moth-hollow', name: 'Moth Hollow', kind: 'adventure', version: '1', requires: ['moth-rules'] });
const photo = (name: string) => new File(['not a pack'], name);

let world: FakeWorld;
let gm: string;

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: { id: 'fen-rules' }, updated_at: '2026-11-30T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-basket', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reed-basket', name: 'Reed basket', data: { id: 'reed-basket', name: 'Reed basket' }, removed: false });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const packs = () => world.tables.packs.map((p) => `${String(p.name)} ${String(p.version)}`).sort();

/** What `pick` drew last, so a test can leave the library and keep the toasts. */
let shown: ReturnType<typeof render> | null = null;

async function pick(...files: File[]) {
  const user = userEvent.setup();
  shown = render(
    <ToastHost>
      <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
    </ToastHost>,
  );
  await screen.findByText('Fen Rules');
  await user.upload(screen.getByLabelText('Import files'), files);
  return user;
}
const tap = async (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) => user.click(await screen.findByRole('button', { name }));

describe('Import files with several files (#507)', () => {
  // Purpose: the order comes from what each needs, not from the files; each line says what the file does; a skipped one
  // is named with why; nothing is saved yet.
  it('shows the order and the skipped ones before anything is saved', async () => {
    await pick(zine(), rules(), hollow());
    const popUp = await screen.findByRole('dialog', { name: 'Update from 3 files' });
    await within(popUp).findByText('In this order');
    const words = popUp.textContent ?? '';
    expect(words.indexOf('Fen Rules')).toBeLessThan(words.indexOf('The Reed Zine'));
    expect(within(popUp).getByText('Update.')).toBeTruthy();
    expect(within(popUp).getByText('New: added to your library. Needs Fen Rules.')).toBeTruthy();
    expect(within(popUp).getByText('Skipped: 1')).toBeTruthy();
    expect(words).toContain('Moth Hollow needs moth-rules, which is not in your library or in these files.');
    expect(within(popUp).getByRole('button', { name: 'Start with Fen Rules' })).toBeTruthy();
    expect(packs()).toEqual(['Fen Rules 1']);
  });

  // Purpose: the whole run: each preview says its place and the button names what comes next, nothing is saved before its
  // own tap, one toast sums it up, and its one Undo takes all of it back.
  it('runs each file in turn, then one toast with one Undo', async () => {
    const user = await pick(zine(), rules());
    await tap(user, 'Start with Fen Rules');
    expect(await screen.findByText('1 of 2')).toBeTruthy();
    expect(packs()).toEqual(['Fen Rules 1']);
    await tap(user, 'Update, then The Reed Zine');
    expect(await screen.findByText('2 of 2')).toBeTruthy();
    expect(packs()).toEqual(['Fen Rules 2']);
    await tap(user, 'Save to your library');
    expect(await screen.findByText('Updated 1 and added 1.')).toBeTruthy();
    expect(packs()).toEqual(['Fen Rules 2', 'The Reed Zine 1']);
    await tap(user, 'Undo');
    await waitFor(() => expect(packs()).toEqual(['Fen Rules 1']));
  });

  // Purpose: Cancel at the second file ends the run there: the first stays saved, and the toast says the rest was not.
  it('keeps what is saved when Cancel ends the run', async () => {
    const user = await pick(zine(), rules());
    await tap(user, 'Start with Fen Rules');
    await tap(user, 'Update, then The Reed Zine');
    await screen.findByText('2 of 2');
    await tap(user, 'Cancel');
    expect(await screen.findByText('Updated 1. The rest was not saved.')).toBeTruthy();
    expect(screen.queryByText('2 of 2')).toBeNull();
    expect(packs()).toEqual(['Fen Rules 2']);
  });

  // Purpose: a pack saved from a file without its .zip has places to draw and no pictures: the run's toast names it and
  // says what to do, for the run shows no card that would say it.
  it('names a pack whose pictures did not come', async () => {
    const abbey = new File([JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'drowned-abbey', name: 'The Drowned Abbey', kind: 'adventure', version: '1' }, locations: [{ id: 'gate', name: 'The river gate' }], images: [{ id: 'map-gate', file: 'images/gate.png', type: 'map', title: 'The gate', alt: 'A gate.', locationIds: ['gate'] }] })], 'abbey.json', { type: 'application/json' });
    const user = await pick(abbey, rules());
    await tap(user, 'Start with Fen Rules');
    await tap(user, 'Update, then The Drowned Abbey');
    await tap(user, 'Save to your library');
    expect(await screen.findByText('Updated 1 and added 1.')).toBeTruthy();
    expect(screen.getByText('Not all pictures came with The Drowned Abbey. Tap Update there and pick the .zip.')).toBeTruthy();
  });

  // Purpose: closing the order before the start saves nothing and says nothing.
  it('closing the order saves nothing', async () => {
    const user = await pick(zine(), rules());
    await screen.findByRole('button', { name: 'Start with Fen Rules' });
    await tap(user, 'Close');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/The rest was not saved/)).toBeNull();
    expect(packs()).toEqual(['Fen Rules 1']);
  });

  // Purpose: a save that fails stops the run with what is done and what is not; Try again saves that file and goes on.
  it('stops at a save that fails, and Try again goes on from there', async () => {
    const user = await pick(zine(), rules());
    await tap(user, 'Start with Fen Rules');
    await tap(user, 'Update, then The Reed Zine');
    await screen.findByText('2 of 2');
    const real = world.db.rpc.bind(world.db);
    const broken = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'import_pack' ? Promise.resolve({ data: null, error: { message: 'down', code: 'XX000' } }) : real(name as never, args)) as unknown as typeof world.db.rpc);
    await tap(user, 'Save to your library');
    const popUp = await screen.findByRole('dialog', { name: 'Stopped at The Reed Zine' });
    expect(popUp.textContent).toContain('Fen Rules is updated. The Reed Zine could not be saved.');
    expect(packs()).toEqual(['Fen Rules 2']);
    broken.mockRestore();
    await tap(user, 'Try again');
    expect(await screen.findByText('Updated 1 and added 1.')).toBeTruthy();
    expect(packs()).toEqual(['Fen Rules 2', 'The Reed Zine 1']);
  });

  // Purpose: the GM leaves the library while the second file saves. One toast comes, when that save has its answer: it
  // counts both files (or the first alone, when the second failed), and its one Undo takes back all that was saved.
  it.each([
    ['lands', 'Updated 1 and added 1.', ['Fen Rules 2', 'The Reed Zine 1']],
    ['fails', 'Updated 1. The rest was not saved.', ['Fen Rules 2']],
  ] as const)('leaving while a save runs that %s gives one toast with one Undo', async (how, words, kept) => {
    const user = await pick(zine(), rules());
    await tap(user, 'Start with Fen Rules');
    await tap(user, 'Update, then The Reed Zine');
    await screen.findByText('2 of 2');
    const real = world.db.rpc.bind(world.db);
    let answer = () => {};
    const held = new Promise<void>((go) => {
      answer = go;
    });
    const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) =>
      name === 'import_pack' ? held.then(async (): Promise<unknown> => (how === 'lands' ? await real(name as never, args) : { data: null, error: { message: 'down', code: 'XX000' } })) : real(name as never, args)) as unknown as typeof world.db.rpc);
    await tap(user, 'Save to your library');
    await waitFor(() => expect(rpc.mock.calls.some(([name]) => (name as string) === 'import_pack')).toBe(true));
    shown!.rerender(<ToastHost>{null}</ToastHost>);
    expect(screen.queryByText(/^Updated 1/)).toBeNull();
    answer();
    expect(await screen.findByText(words)).toBeTruthy();
    expect(packs()).toEqual(kept);
    // The Undo writes with the same call, so it works again from here.
    rpc.mockRestore();
    await tap(user, 'Undo');
    await waitFor(() => expect(packs()).toEqual(['Fen Rules 1']));
  });

  // Purpose: files that hold no rules at all leave nothing to run, and the pop-up says so instead of an empty order.
  it('says when none of the files is a rules file', async () => {
    await pick(photo('one.json'), photo('two.json'));
    const popUp = await screen.findByRole('dialog', { name: 'Nothing to update' });
    expect(within(popUp).getByText('None of these 2 files is a rules file.')).toBeTruthy();
    expect(within(popUp).getByRole('button', { name: 'Pick other files' })).toBeTruthy();
  });

  // Purpose: one picked file of a pack in the library opens that pack's Update (58-1), so no second copy is made; a file
  // of a pack that is not there is still an import.
  it("one file of a pack in the library is that pack's Update", async () => {
    const user = await pick(rules());
    expect(await screen.findByRole('heading', { name: 'Update Fen Rules' })).toBeTruthy();
    await tap(user, 'Cancel');
    await user.upload(screen.getByLabelText('Import files'), zine());
    expect(await screen.findByRole('button', { name: 'Save to your library' })).toBeTruthy();
  });

  // Purpose: with no connection a tap says why it can't go ahead (58-10), and no file picker's answer is needed.
  it("says it can't update offline", async () => {
    const user = await pick();
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(screen.getByText('Import files'));
    expect(await screen.findByText("Can't update offline")).toBeTruthy();
    expect(screen.getByText("Updating needs the connection. Try again when it's back.")).toBeTruthy();
  });
});
