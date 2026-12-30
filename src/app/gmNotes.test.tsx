// @vitest-environment jsdom
// The GM's Notes on a place, and GM notes in the app menu (scene-build SB6; #1677; page 97, 97-G7), on the stand-in
// database with the real command. Invented names only (hard rule 2). What it checks, in plain words:
//   1. What is typed is saved on a pause, once, into the place's own notes, not on each key; no title is drawn.
//   2. The sheet shut before the pause: the page is saved all the same, and is there when it opens again.
//   3. A save that was not taken keeps the words, through a shut sheet too, and Try again saves them.
//   4. The notes changed somewhere else since: nothing is lost before the GM says which ones stay.
//   5. GM notes lists the places with notes, the newest first, and no others; a tap opens the place's page, and Back
//      returns to the list, the place just written now first.
//   6. With no notes, or a read that fails, the list says so.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { toPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { GmNotesList, PlaceNotesSheet } from './GmNotes.tsx';
import { PAGE_PAUSE_MS } from './pageWriter.ts';
import { StickyProvider } from './stickyState.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let user: CurrentUser;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  user = { id: gm, roles: { [campaign]: 'gm' } };
  world.signInAs(gm);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A place of the campaign, its notes as given, last changed on that day of November. */
function addPlace(id: string, name: string, traps = '', day = 1) {
  const at = `2026-11-0${day}T12:00:00Z`;
  const place = { id, campaign_id: campaign, name, description: '', version: 1, undone: false, created_at: at, updated_at: at };
  world.tables.places.push(place);
  world.tables.place_notes.push({ id, campaign_id: campaign, traps, puzzles: '', encounters: '', treasure: '', doors: '', version: 1, undone: false, updated_at: at });
  return toPlace(place, null);
}

/** A page with a button that opens what is asked, as a tile and the menu do. */
function Door({ sheet }: { sheet: (close: () => void) => React.ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOn(true)}>
        Open
      </button>
      {on && sheet(() => setOn(false))}
    </>
  );
}

const show = (sheet: (close: () => void) => React.ReactNode) => {
  render(
    <StickyProvider>
      <Door sheet={sheet} />
    </StickyProvider>,
  );
  open();
};
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open' }));
const shut = () => fireEvent.click(screen.getByRole('button', { name: 'Close' }));
const page = (name = 'The Moth Gallery') => screen.findByRole<HTMLTextAreaElement>('textbox', { name: `Your notes on ${name}` });
const type = async (words: string, name?: string) => fireEvent.change(await page(name), { target: { value: words } });
const pause = (ms = PAGE_PAUSE_MS) => act(() => vi.advanceTimersByTimeAsync(ms));
const saves = () => world.tables.events.filter((e) => e.type === 'place.edit');
const kept = (id = 'p-moth') => world.tables.place_notes.find((n) => n.id === id)!;

function showPage(traps = '') {
  const place = addPlace('p-moth', 'The Moth Gallery', traps);
  show((close) => <PlaceNotesSheet db={world.db} user={user} place={place} onClose={close} />);
}

/** The database gives no answer to anything asked of the notes, until `back`. */
function notesFail() {
  const real = world.db.from.bind(world.db);
  const failed: unknown = new Proxy(() => undefined, {
    get: (_, key) => (key === 'then' ? (done: (answer: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failed),
  });
  const spy = vi.spyOn(world.db, 'from').mockImplementation(((name: string) => (name === 'place_notes' ? failed : real(name as never))) as never);
  return { back: () => spy.mockRestore() };
}

describe("the GM's Notes on a place", () => {
  // Purpose 1: three changes within one pause make one save, with the whole page, in the place's own notes; the next
  // pause makes the next one, from the version the first one answered. Nothing says "Notes" to the eye.
  it('saves what is typed on a pause, once, and goes on from there', async () => {
    showPage();
    await type('The fer');
    await pause(PAGE_PAUSE_MS / 2);
    await type('The ferryman');
    await pause(PAGE_PAUSE_MS / 2);
    expect(saves()).toHaveLength(0);
    expect(screen.getByText('Saving')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
    await type('The ferryman lied.');
    await pause();
    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());
    expect(saves()).toHaveLength(1);
    expect(kept().traps).toBe('The ferryman lied.');
    await type('The ferryman lied. Twice.');
    await pause();
    await waitFor(() => expect(kept().traps).toBe('The ferryman lied. Twice.'));
    expect(saves()).toHaveLength(2);
  });

  // Purpose 2: a GM who types a line and shuts the sheet at once keeps the line.
  it('saves a page shut before the pause, and opens on it again', async () => {
    showPage('A loose stair.');
    expect((await page()).value).toBe('A loose stair.');
    await type('A loose stair. Oiled.');
    shut();
    await waitFor(() => expect(kept().traps).toBe('A loose stair. Oiled.'));
    open();
    expect((await page()).value).toBe('A loose stair. Oiled.');
  });

  // Purpose 3: no signal at the table loses no words: they stay, the sheet shut and opened again too, and Try again
  // sends them once the signal is back.
  it('keeps the words of a save that failed, and Try again saves them', async () => {
    showPage();
    await page();
    const signal = notesFail();
    await type('Mind the third step.');
    await pause();
    expect(await screen.findByText("Couldn't save. What you typed is kept here.")).toBeTruthy();
    shut();
    open();
    expect((await page()).value).toBe('Mind the third step.');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    signal.back();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(kept().traps).toBe('Mind the third step.'));
  });

  // Purpose 4: the notes were changed on another device while this page was typed: neither is thrown away until the GM
  // picks one, and each pick keeps the one it says.
  it.each([
    ['These', 'Typed here.'],
    ['The other ones', 'Typed there.'],
  ])('asks which notes stay when they changed somewhere else; %s keeps its own', async (pick, stays) => {
    showPage();
    await type('Typed here.');
    Object.assign(kept(), { traps: 'Typed there.', version: 2 });
    await pause();
    expect(await screen.findByText('These notes changed somewhere else since. Which ones stay?')).toBeTruthy();
    expect((await page()).value).toBe('Typed here.');
    expect(kept().traps).toBe('Typed there.');
    fireEvent.click(screen.getByRole('button', { name: pick }));
    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());
    expect((await page()).value).toBe(stays);
    expect(kept().traps).toBe(stays);
  });

  // Purpose: notes that can't be read are not an empty page to write over: the sheet says so, and Try again reads them.
  it('says when the notes can’t be read, with no box to type in', async () => {
    const signal = notesFail();
    showPage('A loose stair.');
    expect(await screen.findByText("Couldn't load the notes. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    signal.back();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect((await page()).value).toBe('A loose stair.');
  });
});

describe('GM notes, in the app menu', () => {
  const rows = () => within(screen.getByRole('group', { name: 'Places with notes' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
  const showList = () => show((close) => <GmNotesList db={world.db} user={user} campaignId={campaign} onClose={close} />);

  // Purpose 5: the GM finds what was written last at the top; a place with no notes, or an undone one, is not a row; the
  // page opens from its row and Back returns to the list, where the place just written is now first.
  it('lists the places with notes, the newest first, and opens and leaves a place’s page', async () => {
    addPlace('p-moth', 'The Moth Gallery', '\nA loose stair.\nOiled.', 1);
    addPlace('p-quay', 'The Quay', 'The ferryman lied.', 3);
    addPlace('p-fen', 'The Fen', '', 4);
    addPlace('p-gone', 'The Sunk Mill', 'Never mind.', 5);
    for (const table of [world.tables.places, world.tables.place_notes]) table.find((r) => r.id === 'p-gone')!.undone = true;
    showList();
    expect(await screen.findByText('Newest first.')).toBeTruthy();
    expect(rows()).toEqual(['The Quay: The ferryman lied.', 'The Moth Gallery: A loose stair.']);
    fireEvent.click(screen.getByRole('button', { name: 'The Moth Gallery: A loose stair.' }));
    await type('Mended.', 'The Moth Gallery');
    await pause();
    await waitFor(() => expect(kept().traps).toBe('Mended.'));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(rows()).toEqual(['The Moth Gallery: Mended.', 'The Quay: The ferryman lied.']));
  });

  // Purpose 6: an empty list says where notes are written; a failed read is never shown as "no notes".
  it('says there are none yet, and tells a failed read from an empty one', async () => {
    showList();
    expect(await screen.findByText(/^No notes yet\./)).toBeTruthy();
    cleanup();
    const signal = notesFail();
    showList();
    expect(await screen.findByText("Couldn't load your notes. Check your connection and try again.")).toBeTruthy();
    signal.back();
    addPlace('p-quay', 'The Quay', 'The ferryman lied.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(rows()).toHaveLength(1));
  });
});
