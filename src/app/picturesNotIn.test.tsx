// @vitest-environment jsdom
// The pictures of a .zip that did not go in (ticket #2015; page 103, frames 103-1A and 103-2, approved 2026-12-23), on
// the rendered screens. Invented pack, places and creature only. In plain words:
//   * a picture that fails once and then works is not listed;
//   * one that fails every time is listed with "Couldn't be saved.", a creature's too; one the .zip lacks says so;
//   * "Try again" sends the lost ones again from the .zip still held, and nothing else; with none left the sheet closes
//     with the toast, with some still lost the pop-up from it says how many; a second tap while it runs sends nothing;
//   * "Add from a file" is for the pictures no second try can bring;
//   * New campaign: the row under the pack counts them, "See them" opens the same sheet, and the row goes with the last.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { makeZip } from '../testing/makeZip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { outTitle, outWords, stillLostWords } from './importPictures.ts';
import { LibraryScreen } from './LibraryScreen.tsx';
import { NewCampaign } from './NewCampaign.tsx';

const isleNamed = (id: string, name: string) => JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id, name, kind: 'adventure', version: '1' },
  locations: [
    { id: 'jetty', name: 'The Jetty' },
    { id: 'tower', name: 'The Tower' },
  ],
  statBlocks: [{ id: 'marsh-heron', name: 'Marsh heron', imageId: 'art-heron' }],
  images: [
    { id: 'map-jetty', file: 'images/jetty.png', type: 'map', title: 'The Jetty', alt: 'A jetty.', locationIds: ['jetty'] },
    { id: 'map-tower', file: 'images/tower.png', type: 'map', title: 'The Tower', alt: 'A tower.', locationIds: ['tower'] },
    { id: 'art-heron', file: 'images/heron.png', type: 'art', visibility: 'revealable', alt: 'A tall grey bird.' },
  ],
});
const zipFor = async (id: string, name: string, names: string[]) => new File([(await makeZip({ [`${id}.pack.json`]: isleNamed(id, name), ...Object.fromEntries(names.map((file) => [`images/${file}.png`, file])) })) as BlobPart], `${id}.zip`);
const zipOf = (...names: string[]) => zipFor('heron-isle', 'Heron Isle', names);
const ALL = ['jetty', 'tower', 'heron'];

let world: FakeWorld;
let gm: string;
/** Every picture sent, by id, in order. */
let sent: string[];
/** The pictures Storage loses now: by id, how many more times. */
let losing: Map<string, number>;
/** While set, no picture is answered until it ends: the line is slow. */
let held: Promise<void> | null;

beforeEach(() => {
  held = null;
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 800, close: () => undefined })));
  sent = [];
  losing = new Map();
  const from = world.db.storage.from.bind(world.db.storage);
  vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
    const real = from(bucket);
    const upload = real.upload.bind(real);
    return Object.assign(real, {
      upload: async (...args: Parameters<typeof upload>) => {
        const id = args[0].split('/')[1]!;
        sent.push(id);
        await held;
        const left = losing.get(id) ?? 0;
        if (left > 0) losing.set(id, left - 1);
        return left > 0 ? { data: null, error: { message: 'Failed to fetch' } } : upload(...args);
      },
    });
  });
  // The pauses between two tries (1 to 9 seconds) pass at once; every other wait keeps its time.
  const wait = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', ((run: () => void, ms = 0, ...rest: unknown[]) => wait(run, [1000, 3000, 9000].includes(ms) ? 0 : ms, ...rest)) as typeof setTimeout);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const kept = () => [...world.files.keys()].map((key) => key.split('/').pop()).sort();
const lost = (...ids: string[]) => (losing = new Map(ids.map((id) => [id, 4])));

describe('the Rules library: the pictures that did not go in', () => {
  const importFile = async (file: File) => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <LibraryScreen db={world.db} user={{ id: gm, roles: {} }} onBack={() => {}} />
      </ToastHost>,
    );
    await user.upload(await screen.findByLabelText('Import a file'), file);
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('heading', { name: 'Heron Isle is in your library.' });
    return user;
  };
  const sheet = () => screen.getByRole('dialog', { name: 'Imported: Heron Isle' });

  // Purpose: a picture lost once and then in is no news: no sheet.
  it('a picture lost once is not listed', async () => {
    losing = new Map([['art-heron', 1]]);
    await importFile(await zipOf(...ALL));
    expect(sent.filter((id) => id === 'art-heron')).toHaveLength(2);
    expect(kept()).toEqual(['art-heron', 'map-jetty', 'map-tower']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: a creature's picture lost at every try is listed by the creature's name: before, the app said nothing.
  it("a creature's lost picture is listed by the creature's name, and Try again brings it", async () => {
    lost('art-heron');
    const user = await importFile(await zipOf(...ALL));
    expect(within(sheet()).getByText('Marsh heron: picture')).toBeTruthy();
    expect(within(sheet()).getByText("Couldn't be saved.")).toBeTruthy();
    expect(within(sheet()).getByText('2 maps: The Jetty, The Tower.')).toBeTruthy();
    // Nothing here waits for a file, so the one button is Try again, the accent.
    expect(within(sheet()).queryByRole('button', { name: 'Add from a file' })).toBeNull();
    expect(within(sheet()).getByRole('button', { name: 'Try again' }).className).toContain('button-primary');
    sent = [];
    await user.click(within(sheet()).getByRole('button', { name: 'Try again' }));
    await screen.findByText('Heron Isle imported, with 2 maps.');
    expect(screen.queryByRole('dialog')).toBeNull();
    // Only the lost one is sent again.
    expect(sent).toEqual(['art-heron']);
    expect(kept()).toEqual(['art-heron', 'map-jetty', 'map-tower']);
  });

  // Purpose: a lost picture and one the .zip lacks each say their own reason; Try again leaves the second, whose accent
  // is then "Add it", and the picked file brings it.
  it('a lost picture and an absent one: Try again, then Add it', async () => {
    lost('map-jetty');
    const user = await importFile(await zipOf('jetty', 'heron'));
    const rows = [...sheet().querySelectorAll('.list-row')].map((row) => row.textContent);
    expect(rows.slice(-2)).toEqual(["The Jetty: mapCouldn't be saved.", 'The Tower: mapNot in the .zip: images/tower.png']);
    expect(within(sheet()).getByRole('button', { name: 'Add from a file' }).className).toContain('button-secondary');
    await user.click(within(sheet()).getByRole('button', { name: 'Try again' }));
    const add = await within(sheet()).findByRole('button', { name: 'Add it' });
    expect(add.className).toContain('button-primary');
    expect(within(sheet()).queryByText('The Jetty: map')).toBeNull();
    expect(within(sheet()).getByText('1 map: The Jetty.')).toBeTruthy();
    await user.upload(within(sheet()).getByLabelText('Choose the missing picture: images/tower.png'), new File(['tower'], 'IMG_7.png', { type: 'image/png' }));
    await screen.findByText('Heron Isle imported, with 2 maps.');
    expect(kept()).toEqual(['art-heron', 'map-jetty', 'map-tower']);
  });

  // Purpose: "Add from a file" while a picture is lost brings the absent one only, and the lost one stays listed.
  it('Add from a file brings the absent one, the lost one stays', async () => {
    lost('map-jetty');
    const user = await importFile(await zipOf('jetty', 'heron'));
    await user.upload(within(sheet()).getByLabelText('Choose the missing picture: images/tower.png'), new File(['tower'], 'IMG_7.png', { type: 'image/png' }));
    await within(sheet()).findByText('1 map: The Tower.');
    expect(within(sheet()).getByText('The Jetty: map')).toBeTruthy();
    expect(within(sheet()).queryByRole('button', { name: 'Add from a file' })).toBeNull();
    expect(kept()).toEqual(['art-heron', 'map-tower']);
  });

  // Purpose: still lost after Try again: the pop-up from the button counts them (92-T) and the sheet stays, ready for
  // another go.
  it('still lost: the pop-up from the button counts them, the sheet stays', async () => {
    lost('map-jetty', 'map-tower');
    const user = await importFile(await zipOf(...ALL));
    // Two in a row were lost, so the line was taken as down and the third was not sent.
    expect(sent).not.toContain('art-heron');
    lost('map-jetty', 'map-tower');
    await user.click(within(sheet()).getByRole('button', { name: 'Try again' }));
    expect((await screen.findByText("Couldn't save 3 pictures. Check your connection and try again.")).closest('.button-tip')).not.toBeNull();
    expect(within(sheet()).getAllByText("Couldn't be saved.")).toHaveLength(3);
    expect(within(sheet()).getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  // Purpose: while Try again runs its rows say so, also after a second tap, which says one moment and sends nothing twice.
  it('a second tap while it runs sends nothing twice, and the rows still say so', async () => {
    lost('art-heron');
    await importFile(await zipOf(...ALL));
    sent = [];
    let answer = () => {};
    held = new Promise((done) => (answer = done));
    const again = within(sheet()).getByRole('button', { name: 'Try again' });
    fireEvent.click(again);
    expect(within(sheet()).getByText('Saving it now.')).toBeTruthy();
    fireEvent.click(again);
    expect(await screen.findByText('One moment: the last change is still being saved.')).toBeTruthy();
    // A turn later, with the picture still on its way.
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(within(sheet()).getByText('Saving it now.')).toBeTruthy();
    answer();
    await screen.findByText('Heron Isle imported, with 2 maps.');
    expect(sent).toEqual(['art-heron']);
  });
});

describe('New campaign: the pictures that did not go in', () => {
  const importThere = async (file: File) => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <NewCampaign db={world.db} user={{ id: gm, roles: {} }} onCreated={() => {}} onCancel={() => {}} />
      </ToastHost>,
    );
    await user.type(screen.getByLabelText('Campaign name'), 'The Mill Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    await user.upload(await screen.findByLabelText('Import a file'), file);
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await screen.findByRole('checkbox', { name: 'Pick Heron Isle' });
    return user;
  };
  const row = () => screen.getByRole('checkbox', { name: 'Pick Heron Isle' }).closest('li')!;

  // Purpose: every picture in shows no row.
  it('every picture in: no row', async () => {
    await importThere(await zipOf(...ALL));
    expect(screen.queryByText(/did not go in/)).toBeNull();
  });

  // Purpose (103-2): the row counts them, "See them" opens the same sheet, and Try again there takes the row away.
  it('the row counts them, See them opens the sheet, and Try again takes the row away', async () => {
    lost('map-jetty', 'art-heron');
    const user = await importThere(await zipOf(...ALL));
    expect(within(row()).getByText('2 pictures did not go in.')).toBeTruthy();
    const see = within(row()).getByRole('button', { name: /^See them/ });
    expect(see.className).toContain('button-secondary--small');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(see);
    const sheet = screen.getByRole('dialog', { name: 'Imported: Heron Isle' });
    expect(within(sheet).getByText('Marsh heron: picture')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText(/did not go in/)).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(kept()).toEqual(['art-heron', 'map-jetty', 'map-tower']);
  });

  // Purpose: the first pack's picture is still on its way when its sheet is closed: opened again it says so, a second
  // pack's sheet does not, and the first one's end leaves that second sheet open.
  it('two packs: the sending is said on its own sheet only, and its end closes no other', async () => {
    lost('art-heron');
    const user = await importThere(await zipOf(...ALL));
    lost('art-heron');
    await user.upload(screen.getByLabelText('Import a file'), await zipFor('gull-rock', 'Gull Rock', ALL));
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    const other = (await screen.findByRole('checkbox', { name: 'Pick Gull Rock' })).closest('li')!;
    const see = (at: HTMLElement) => user.click(within(at).getByRole('button', { name: /^See it/ }));
    const close = () => user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    let answer = () => {};
    held = new Promise((done) => (answer = done));
    await see(row());
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Try again' }));
    await close();
    await see(row());
    expect(within(screen.getByRole('dialog', { name: 'Imported: Heron Isle' })).getByText('Saving it now.')).toBeTruthy();
    await close();
    await see(other);
    const gull = () => screen.getByRole('dialog', { name: 'Imported: Gull Rock' });
    expect(within(gull()).getByText("Couldn't be saved.")).toBeTruthy();
    answer();
    await screen.findByText('Heron Isle imported, with 2 maps.');
    expect(within(gull()).getByText('Marsh heron: picture')).toBeTruthy();
    expect(within(row()).queryByText(/did not go in/)).toBeNull();
  });

  // Purpose: the sheet closed keeps the row, with one picture in the singular; "Add it" there brings it.
  it('closed, the row stays; the picture added there takes it away', async () => {
    const user = await importThere(await zipOf('jetty', 'heron'));
    expect(within(row()).getByText('1 picture did not go in.')).toBeTruthy();
    await user.click(within(row()).getByRole('button', { name: /^See it/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    await user.click(within(row()).getByRole('button', { name: /^See it/ }));
    await user.upload(screen.getByLabelText('Choose the missing picture: images/tower.png'), new File(['tower'], 'IMG_7.png', { type: 'image/png' }));
    await waitFor(() => expect(screen.queryByText(/did not go in/)).toBeNull());
    expect(kept()).toEqual(['art-heron', 'map-jetty', 'map-tower']);
  });
});

describe('the words of a picture that did not go in', () => {
  // Purpose: each reason has its own words, with the file where the GM must find one.
  it('says why, with the file where one is needed', () => {
    const file = 'images/jetty.png';
    expect(outWords({ why: 'lost', file })).toBe("Couldn't be saved.");
    expect(outWords({ why: 'absent', file })).toBe('Not in the .zip: images/jetty.png');
    expect(outWords({ why: 'unreadable', file })).toBe("Couldn't be read: images/jetty.png");
    expect(outWords({ why: 'tooLarge', file })).toBe('Too large: images/jetty.png');
  });

  // Purpose: the row says what the picture is once: a title that already says map gets no second one.
  it('says what the picture is once', () => {
    expect(outTitle({ name: 'The Jetty', kind: 'map' })).toBe('The Jetty: map');
    expect(outTitle({ name: 'Map of the jetty', kind: 'map' })).toBe('Map of the jetty');
    expect(outTitle({ name: 'The Mapmaker', kind: 'map' })).toBe('The Mapmaker: map');
    expect(outTitle({ name: 'Marsh heron', kind: 'picture' })).toBe('Marsh heron: picture');
  });

  // Purpose: one still lost and several read right.
  it('counts those still lost', () => {
    expect(stillLostWords(1)).toBe("Couldn't save the picture. Check your connection and try again.");
    expect(stillLostWords(3)).toBe("Couldn't save 3 pictures. Check your connection and try again.");
  });
});
