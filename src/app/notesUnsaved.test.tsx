// @vitest-environment jsdom
// Notes whose save fails after their sheet has closed (#1958, B10): the GM's on a place (#1677) and a player's (#1692), on
// the stand-in database with the real commands. Invented names only (hard rule 2). What it checks, in plain words, for
// each of the two sheets:
//   1. A page typed and closed inside the pause, whose save gets no answer: a toast says so, and its Try again saves it.
//   2. Try again with still no answer: the toast comes back; the words are on the sheet when it opens again.
//   3. The page written somewhere else since: the toast says it wasn't saved, with no Try again (it could not work), and
//      the sheet asks which page stays when it opens again.
//   4. A sheet closed on a failed save sends it once more, and says so when that fails too.
//   5. The sheet opened again before the save answers: the sheet says it, and no toast says it a second time.
//   6. A save that goes in after the sheet has closed says nothing.
//   7. Words not saved never reach the next person who signs in on the same device.
//   8. The GM's page only: a place renamed while its page is open leaves the page as it is.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { toPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PlaceNotesSheet } from './GmNotes.tsx';
import { PlayerNotesSheet } from './player/PlayerNotesSheet.tsx';
import { PAGE_PAUSE_MS } from './pageWriter.ts';
import { StickyProvider } from './stickyState.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let gm: string;
let sam: string;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Door({ sheet }: { sheet: (close: () => void) => ReactNode }) {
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

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open' }));
const shut = () => fireEvent.click(screen.getByRole('button', { name: 'Close' }));
const page = () => screen.findByRole<HTMLTextAreaElement>('textbox');
const type = async (words: string) => fireEvent.change(await page(), { target: { value: words } });
const pause = (ms = PAGE_PAUSE_MS) => act(() => vi.advanceTimersByTimeAsync(ms));
const tryAgain = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

interface Sheet {
  /** Opens the page for the first time, signed in as the one who writes it. */
  show: () => Shown;
  /** Another person who may write on such a page, on the same device. */
  next: () => string;
  /** What the toast says. */
  unsaved: string;
  /** The page as the database holds it. */
  kept: () => string;
  /** The page is written on another device. */
  elsewhere: () => void;
  /** No save is taken, until the function it gives back is called. Reads go on. */
  savesFail: () => () => void;
  /** What the sheet asks when the page changed somewhere else. */
  asks: RegExp;
}

const NO_ANSWER = { data: null, error: { message: 'Failed to fetch' } };
type SheetOf = (user: CurrentUser, close: () => void) => ReactNode;
interface Shown {
  /** Somebody else of the same role signs in on this device: the app's own frame stays, and the screens are theirs (App.tsx). */
  signIn: (who: string) => void;
  /** The same sheet, drawn again from what was read since. */
  draw: (sheet: SheetOf) => void;
}
const showIn = (who: string, sheet: SheetOf): Shown => {
  const frame = (person: string, draws: SheetOf) => {
    const user: CurrentUser = { id: person, roles: { [campaign]: who === gm ? 'gm' : 'player' } };
    return (
      <ToastHost>
        <StickyProvider>
          <Door key={person} sheet={(close) => draws(user, close)} />
        </StickyProvider>
      </ToastHost>
    );
  };
  world.signInAs(who);
  const { rerender } = render(frame(who, sheet));
  open();
  return {
    signIn: (person) => {
      world.signInAs(person);
      rerender(frame(person, sheet));
    },
    draw: (draws) => rerender(frame(who, draws)),
  };
};
const place = (name: string, version: number) => {
  const at = '2026-11-01T12:00:00Z';
  return { id: 'p-ford', campaign_id: campaign, name, description: '', version, undone: false, created_at: at, updated_at: at };
};
const placeSheet = (row: ReturnType<typeof place>): SheetOf => {
  const read = toPlace(row, null);
  return (user, close) => <PlaceNotesSheet db={world.db} user={user} place={read} onClose={close} />;
};
const showFord = () => {
  const row = place('Heron Ford', 1);
  world.tables.places.push(row);
  world.tables.place_notes.push({ id: 'p-ford', campaign_id: campaign, traps: '', puzzles: '', encounters: '', treasure: '', doors: '', version: 1, undone: false, updated_at: row.updated_at });
  return showIn(gm, placeSheet(row));
};

const SHEETS: [string, Sheet][] = [
  [
    "the GM's Notes on a place",
    {
      show: showFord,
      next: () => {
        const wren = world.addPerson('wren@lantern.example', 'Wren');
        world.addMember(campaign, wren, 'gm');
        return wren;
      },
      unsaved: "Notes on Heron Ford weren't saved",
      kept: () => String(world.tables.place_notes[0]!.traps),
      elsewhere: () => void Object.assign(world.tables.place_notes[0]!, { traps: 'Typed there.', version: 2 }),
      savesFail: () => {
        const real = world.db.from.bind(world.db) as (table: string) => object;
        const none: unknown = new Proxy(() => undefined, { get: (_, key) => (key === 'then' ? (done: (answer: unknown) => void) => done(NO_ANSWER) : () => none) });
        const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
          const query = real(table);
          return table === 'place_notes' ? new Proxy(query, { get: (on, key) => (key === 'update' ? () => none : (Reflect.get(on, key, on) as unknown)) }) : query;
        }) as never);
        return () => spy.mockRestore();
      },
      asks: /Which ones stay\?/,
    },
  ],
  [
    "a player's Notes",
    {
      show: () => showIn(sam, (user, close) => <PlayerNotesSheet db={world.db} user={user} campaignId={campaign} reads={null} onClose={close} />),
      next: () => {
        const wren = world.addPerson('wren@lantern.example', 'Wren');
        world.addMember(campaign, wren, 'player');
        return wren;
      },
      unsaved: "Your notes weren't saved",
      kept: () => String(world.tables.player_notes[0]?.body ?? ''),
      elsewhere: () => void world.db.rpc('write_player_notes', { campaign, body: 'Typed there.' }).then(() => undefined),
      savesFail: () => {
        const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
        const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
          if (name !== 'write_player_notes') return real(name, args);
          const none = Promise.resolve(NO_ANSWER);
          return Object.assign(none, { setHeader: () => none });
        }) as never);
        return () => spy.mockRestore();
      },
      asks: /Which page stays\?/,
    },
  ],
];

describe.each(SHEETS)('%s, closed before the save fails', (_name, sheet) => {
  // Purpose 1: the words live in memory only, so the writer hears at once that they are not kept, and one tap keeps them.
  it('says so in a toast, whose Try again saves the words', async () => {
    sheet.show();
    await page();
    const back = sheet.savesFail();
    await type('Mind the third step.');
    shut();
    expect(await screen.findByText(sheet.unsaved)).toBeTruthy();
    expect(sheet.kept()).toBe('');
    back();
    tryAgain();
    await waitFor(() => expect(sheet.kept()).toBe('Mind the third step.'));
    await pause();
    expect(screen.queryByText(sheet.unsaved)).toBeNull();
  });

  // Purpose 2: a Try again that fails too is not silent, and the words are still there to read.
  it('says it again when Try again fails too, and keeps the words', async () => {
    sheet.show();
    await page();
    sheet.savesFail();
    await type('Mind the third step.');
    shut();
    await screen.findByText(sheet.unsaved);
    const first = screen.getByRole('alert');
    tryAgain();
    await waitFor(() => expect(screen.getByRole('alert')).not.toBe(first));
    expect(screen.getByText(sheet.unsaved)).toBeTruthy();
    open();
    expect((await page()).value).toBe('Mind the third step.');
  });

  // Purpose 3: neither page is thrown away unseen. A second try could only be refused again, so none is offered: the
  // choice is on the sheet.
  it('says so when the page changed somewhere else, and the sheet asks which stays', async () => {
    sheet.show();
    await page();
    sheet.elsewhere();
    await type('Typed here.');
    shut();
    expect(await screen.findByText(sheet.unsaved)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(sheet.kept()).toBe('Typed there.');
    open();
    expect(await screen.findByText(sheet.asks)).toBeTruthy();
    expect((await page()).value).toBe('Typed here.');
  });

  // Purpose 3 (final review of the Scene, C5): the sheet closed on its question unanswered saves neither page, so the toast
  // says it as it closes; opened again, the typed words and the question are there.
  it('says so when the sheet closes on the question of which page stays', async () => {
    sheet.show();
    await page();
    sheet.elsewhere();
    await type('Typed here.');
    await pause();
    await screen.findByText(sheet.asks);
    expect(screen.queryByText(sheet.unsaved)).toBeNull();
    shut();
    expect(await screen.findByText(sheet.unsaved)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    open();
    expect(await screen.findByText(sheet.asks)).toBeTruthy();
    expect((await page()).value).toBe('Typed here.');
  });

  // Purpose 4: closing the sheet on "Couldn't save" is one more try, and its failure is heard too.
  it('says so when a sheet closed on a failed save fails once more', async () => {
    sheet.show();
    await page();
    sheet.savesFail();
    await type('Mind the third step.');
    await pause();
    await screen.findByText("Couldn't save. What you typed is kept here.");
    expect(screen.queryByText(sheet.unsaved)).toBeNull();
    shut();
    expect(await screen.findByText(sheet.unsaved)).toBeTruthy();
  });

  // Purpose 5: one failure is said once, where the writer looks.
  it('leaves it to the sheet when it is open again before the save answers', async () => {
    sheet.show();
    await page();
    sheet.savesFail();
    await type('Mind the third step.');
    shut();
    open();
    expect(await screen.findByText("Couldn't save. What you typed is kept here.")).toBeTruthy();
    await pause(100);
    expect(screen.queryByText(sheet.unsaved)).toBeNull();
  });

  // Purpose 6: a page saved after its sheet has closed needs no word.
  it('says nothing when the save goes in', async () => {
    sheet.show();
    await type('Mind the third step.');
    shut();
    await waitFor(() => expect(sheet.kept()).toBe('Mind the third step.'));
    await pause(100);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Purpose 7 (hard rule 5): words not yet saved are the writer's own. The next person to sign in on the same device
  // opens a page read for them, and nothing of the first one's is sent in their name.
  it('keeps the words from the next person who signs in on the device', async () => {
    const shown = sheet.show();
    await page();
    const back = sheet.savesFail();
    await type('Mind the third step.');
    await pause();
    shut();
    await pause(100);
    back();
    shown.signIn(sheet.next());
    open();
    expect((await page()).value).toBe('');
    await pause();
    expect(sheet.kept()).toBe('');
  });
});

describe("the GM's Notes on a place", () => {
  // Purpose 8: a new name for the place changes the words around the page, not the page being typed on.
  it('keeps the page on screen when the place is renamed', async () => {
    const shown = showFord();
    await type('Mind the third step.');
    await pause();
    await screen.findByText('Saved');
    const typedOn = await page();
    shown.draw(placeSheet(place('Otter Ford', 2)));
    expect(screen.getByRole('textbox', { name: 'Your notes on Otter Ford' })).toBe(typedOn);
    await pause(100);
    expect(screen.getByRole('textbox')).toBe(typedOn);
  });
});
