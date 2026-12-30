// @vitest-environment jsdom
// A player's Notes (scene-build SB14 "Notes", scn-3; #1692), on the stand-in database with the real command. Invented
// names only (hard rule 2). What it checks, in plain words:
//   1. What is typed is saved on a pause, once, not on each key.
//   2. The sheet shut before the pause: the page is saved all the same, and is there when it opens again.
//   3. A save that got no answer keeps the words, through a shut sheet too, and Try again saves them.
//   4. The page written on another device since: nothing is lost before the player says which one stays.
//   5. The sheet has its title, and the ⓘ after it says "Your GM can read this."
//   6. The GM reads that player's page and cannot write on it; another player's page never reaches a player.
//   7. A page that can't be read says so, with Try again.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { StickyProvider } from '../stickyState.ts';
import { NOTES_PAUSE_MS } from './notesWriter.ts';
import { PlayerNotesSheet } from './PlayerNotesSheet.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let gm: string;
let sam: string;
let jo: string;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  jo = world.addPerson('jo@lantern.example', 'Jo');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player');
  world.addMember(campaign, jo, 'player');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A page with a button that opens the Notes, as the Scene's tile does. */
function Door({ user, reads }: { user: CurrentUser; reads: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open && <PlayerNotesSheet db={world.db} user={user} campaignId={campaign} reads={reads} onClose={() => setOpen(false)} />}
    </>
  );
}

function show(who: string, reads: string | null = null) {
  world.signInAs(who);
  render(
    <StickyProvider>
      <Door user={{ id: who, roles: { [campaign]: who === gm ? 'gm' : 'player' } }} reads={reads} />
    </StickyProvider>,
  );
  open();
}
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open' }));
const shut = () => fireEvent.click(screen.getByRole('button', { name: 'Close' }));
const page = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Your notes' });
const type = async (words: string) => fireEvent.change(await page(), { target: { value: words } });
const pause = (ms = NOTES_PAUSE_MS) => act(() => vi.advanceTimersByTimeAsync(ms));
const saves = () => world.tables.events.filter((e) => e.type === 'playerNotes.write');
const kept = () => world.tables.player_notes.find((n) => n.player_user_id === sam && !n.undone);
const write = async (body: string, version?: number) => world.db.rpc('write_player_notes', { campaign, body, ...(version === undefined ? {} : { was_version: version }) });

/** The database gives no answer to a save, until `back`. */
function savesFail() {
  const real = world.db.rpc.bind(world.db);
  const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) => {
    if (name !== 'write_player_notes') return real(name as never, args as never);
    const failed = Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
    return Object.assign(failed, { setHeader: () => failed });
  }) as never);
  return { back: () => spy.mockRestore() };
}

describe("a player's own Notes", () => {
  // Purpose 1: three changes within one pause make one save, with the whole page; the next pause makes the next one,
  // from the version the first one answered.
  it('saves what is typed on a pause, once, and goes on from there', async () => {
    show(sam);
    await type('The fer');
    await pause(NOTES_PAUSE_MS / 2);
    await type('The ferryman');
    await pause(NOTES_PAUSE_MS / 2);
    expect(saves()).toHaveLength(0);
    expect(screen.getByText('Saving')).toBeTruthy();
    await type('The ferryman lied.');
    await pause();
    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());
    expect(saves()).toHaveLength(1);
    expect(kept()?.body).toBe('The ferryman lied.');
    await type('The ferryman lied. Twice.');
    await pause();
    await waitFor(() => expect(kept()?.body).toBe('The ferryman lied. Twice.'));
    expect(saves()).toHaveLength(2);
  });

  // Purpose 1: words typed while a save is on its way are saved after it, from the version it answers.
  it('saves what was typed while a save was on its way', async () => {
    show(sam);
    await type('One');
    await pause(NOTES_PAUSE_MS - 1);
    act(() => void vi.advanceTimersByTime(1));
    await type('One, two');
    await pause();
    await waitFor(() => expect(kept()?.body).toBe('One, two'));
    expect(saves()).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Purpose 2: shutting the sheet is a pause too.
  it('saves as the sheet shuts, and shows the page when it opens again', async () => {
    show(sam);
    await type('Bram owes me 5.');
    shut();
    await waitFor(() => expect(kept()?.body).toBe('Bram owes me 5.'));
    open();
    await waitFor(async () => expect((await page()).value).toBe('Bram owes me 5.'));
    await pause();
    expect(saves()).toHaveLength(1);
  });

  // Purpose 3: with no answer the words stay, on the sheet and past a shut one, and Try again sends them.
  it('keeps the words a save could not send, and Try again saves them', async () => {
    show(sam);
    await type('The well is dry.');
    const net = savesFail();
    await pause();
    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't save. What you typed is kept here.");
    shut();
    await pause();
    open();
    expect((await page()).value).toBe('The well is dry.');
    await screen.findByRole('alert');
    expect(kept()).toBeUndefined();
    net.back();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(kept()?.body).toBe('The well is dry.'));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  // Purpose 4: the page changed elsewhere between the read and the save. Each answer keeps the page it names.
  it.each([
    ['This one', 'Typed here.'],
    ['The other one', 'Typed on the tablet.'],
  ])('asks which page stays when it changed on another device: %s', async (answer, stays) => {
    world.signInAs(sam);
    await write('At first.');
    show(sam);
    await waitFor(async () => expect((await page()).value).toBe('At first.'));
    await write('Typed on the tablet.', 1);
    await type('Typed here.');
    await pause();
    expect((await screen.findByRole('alert')).textContent).toContain('Which page stays?');
    // Neither page is lost while the player has not said.
    expect((await page()).value).toBe('Typed here.');
    expect(kept()?.body).toBe('Typed on the tablet.');
    fireEvent.click(screen.getByRole('button', { name: answer }));
    await waitFor(() => expect(kept()?.body).toBe(stays));
    expect((await page()).value).toBe(stays);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  // Purpose 5 (scn-3; #2456, Francis, 29 Dec 2026): the title "Notes" stands, so that the ⓘ has words to stand after
  // (std-34); it is the page's one name, and the ⓘ is beside the title, not in it.
  it('has the title Notes, and says on the ⓘ after it that the GM can read it', async () => {
    show(sam);
    await page();
    expect(screen.getByRole('dialog', { name: 'Notes' })).toBeTruthy();
    const title = screen.getByRole('heading', { name: 'Notes' });
    expect(title.closest('.with-info')?.contains(screen.getByRole('button', { name: 'About Notes' }))).toBe(true);
    expect(title.contains(screen.getByRole('button', { name: 'About Notes' }))).toBe(false);
    expect(screen.queryByText('Your GM can read this.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'About Notes' }));
    expect(await screen.findByText('Your GM can read this.')).toBeTruthy();
  });

  // Purpose 6 (hard rule 5): each player has their own page.
  it("never holds another player's words", async () => {
    world.signInAs(jo);
    await write('Sam cheats at dice.');
    show(sam);
    expect((await page()).value).toBe('');
  });

  // Purpose 7.
  it('says when the page cannot be read, and reads it again', async () => {
    const from = vi.spyOn(world.db, 'from').mockImplementation((() => {
      const none = Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      const query: Record<string, unknown> = { maybeSingle: () => none };
      for (const step of ['select', 'eq']) query[step] = () => query;
      return query;
    }) as never);
    show(sam);
    expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load the notes.");
    expect(screen.queryByRole('textbox')).toBeNull();
    from.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await page()).toBeTruthy();
  });
});

describe('the GM, in the view of a player', () => {
  // Purpose 6 (scn-3): the GM reads the page the player wrote, with nothing to write on.
  it("reads that player's page, and cannot write on it", async () => {
    world.signInAs(sam);
    await write('The ferryman lied.\nAsk Mother Tallow.');
    show(gm, sam);
    expect((await screen.findByText(/The ferryman lied\./)).textContent).toBe('The ferryman lied.\nAsk Mother Tallow.');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  // Purpose 6: a player who wrote nothing.
  it('says when nothing is written', async () => {
    show(gm, jo);
    expect(await screen.findByText('Nothing written yet.')).toBeTruthy();
  });
});
