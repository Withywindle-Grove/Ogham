// @vitest-environment jsdom
// Messaging (M5b g4), clicked through against the stand-in database. Invented people and words.
//   The GM's ✉ opens Messages; New message picks a character, Send lands it in that thread (no toast: the thread
//   shows it, table 92-T); the player's ✉ then counts "1 unread" (a number with words, never a colour alone) and their
//   Scene shows the silent card, no preview; Open shows the thread and reads the message, so the count goes; the
//   other player sees nothing.
//   The log's Undo of a send takes that message back from the player.
//   Disappears once read: the player sees it with Close; after Close it is gone from their thread; the GM's keeps it.
//   A player's composer has no Attach; the GM's has Attach → A file.
//   A picture that isn't JPEG, PNG, WebP or GIF is sent as JPEG; Send waits for it; one the device can't read is refused
//   when it is picked (#454).
//   Offline, Send keeps the message on this device ("Sends when back online") and sends it when the connection is back.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { sendMessages } from '../modules/messages/messages.ts';
import { registry } from './services.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { MessageCard, MessagesButton, Messaging } from './Messages.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    jo: { id: jo, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  return { gm, sam, jo, campaign, wren, ash, users };
}

type Table = ReturnType<typeof table>;
type Who = 'gm' | 'sam' | 'jo';

function open(t: Table, who: Who) {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <Messaging db={world.db} user={t.users[who]} campaign={campaign}>
          <MessagesButton />
          <MessageCard />
        </Messaging>
      </CampaignLog>
    </ToastHost>,
  );
}

const rows = () => world.tables.messages.filter((m) => !m.undone);

async function gmWrites(t: Table, text: string, options: { disappears?: boolean } = {}) {
  const user = userEvent.setup();
  const view = open(t, 'gm');
  await user.click(screen.getByRole('button', { name: 'Messages' }));
  await user.click(await screen.findByRole('button', { name: 'New message' }));
  await user.click(screen.getByRole('button', { name: 'Wren' }));
  await user.type(screen.getByLabelText('Message'), text);
  if (options.disappears) await user.click(screen.getByRole('switch', { name: 'Disappears once read' }));
  await user.click(screen.getByRole('button', { name: 'Send' }));
  // No toast after a send (table 92-T): wait for the message itself.
  await waitFor(() => expect(rows().map((m) => m.body)).toContain(text));
  return { user, view };
}

/** The log's Undo of the GM's send that wrote `body`: undoChange on that send's own `message.send` line. */
function logUndo(t: Table, body: string) {
  const line = world.tables.events.find((e) => e.type === 'message.send' && JSON.stringify(e.after ?? {}).includes(body))!;
  return runCommand(registry, world.db, t.users.gm, undoChange, { campaignId: t.campaign, eventId: String(line.id), authorUserId: t.gm });
}

describe('messaging', () => {
  it('the GM writes to Wren; Sam gets the count, the silent card and the thread (read on opening); Jo sees nothing', async () => {
    const t = table();
    const { view } = await gmWrites(t, 'You alone notice the lectern has been moved.');
    expect(rows().map((m) => [m.actor_id, m.from_gm, m.body])).toEqual([[t.wren, true, 'You alone notice the lectern has been moved.']]);
    view.unmount();

    open(t, 'sam');
    const button = await screen.findByRole('button', { name: 'Messages, 1 unread' });
    expect(within(button).getByText('1')).toBeTruthy();
    const card = screen.getByRole('article', { name: 'Message from the GM' });
    expect(within(card).getByText('✉ Message from the GM')).toBeTruthy();
    // No preview of the text on Scene.
    expect(within(card).queryByText(/lectern/)).toBeNull();
    const user = userEvent.setup();
    await user.click(within(card).getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('You alone notice the lectern has been moved.')).toBeTruthy();
    // The thread's field never takes focus by itself (A4).
    expect(document.activeElement?.tagName).not.toBe('TEXTAREA');
    await waitFor(() => expect(rows()[0]!.read_at).not.toBeNull());
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await screen.findByRole('button', { name: 'Messages' });
    expect(screen.queryByRole('article', { name: 'Message from the GM' })).toBeNull();
    cleanup();

    open(t, 'jo');
    expect(await screen.findByRole('button', { name: 'Messages' })).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Message from the GM' })).toBeNull();
  });

  // Purpose (table 92-T): Send leaves no toast; the log's Undo of the send takes the message back from the player.
  it("the log's Undo of a send takes the message back from the player", async () => {
    const t = table();
    const { view } = await gmWrites(t, 'You hear chanting.');
    expect(document.querySelector('.toast')).toBeNull();
    expect((await logUndo(t, 'You hear chanting.')).ok).toBe(true);
    await waitFor(() => expect(rows()).toEqual([]));
    view.unmount();
    open(t, 'sam');
    expect(await screen.findByRole('button', { name: 'Messages' })).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Message from the GM' })).toBeNull();
  });

  // Purpose (review of #414; table 92-T): the log's Undo of one send takes back that send only; a message the GM sent
  // after it from another tab stays sent.
  it("the log's Undo of a send takes back that send, not a newer one the GM sent from another tab", async () => {
    const t = table();
    await gmWrites(t, 'You hear chanting.');
    // Another tab: the same GM sends again.
    const otherTab = await runCommand(registry, world.db, t.users.gm, sendMessages, {
      campaignId: t.campaign,
      to: [{ id: t.wren, ownerUserId: t.sam }],
      draft: { body: 'Meet at the ford.', disappears: false, attachment: null },
    });
    expect(otherTab.ok).toBe(true);
    expect((await logUndo(t, 'You hear chanting.')).ok).toBe(true);
    await waitFor(() => expect(rows().map((m) => m.body)).toEqual(['Meet at the ford.']));
  });

  it("Disappears once read: Sam sees it with Close; after Close it is gone from Sam's thread and stays in the GM's", async () => {
    const t = table();
    const { view } = await gmWrites(t, 'The idol is hollow.', { disappears: true });
    expect(rows()[0]!.disappears).toBe(true);
    view.unmount();

    open(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open' }));
    expect(await screen.findByText('The idol is hollow.')).toBeTruthy();
    expect(screen.getByText('Gone from this device once you close it.')).toBeTruthy();
    // Opening alone doesn't read a disappearing one.
    expect(rows()[0]!.read_at).toBeNull();
    const bubble = screen.getByText('The idol is hollow.').closest('li') as HTMLElement;
    await user.click(within(bubble).getByRole('button', { name: 'Close the message' }));
    await waitFor(() => expect(screen.queryByText('The idol is hollow.')).toBeNull());
    expect(rows()[0]!.read_at).not.toBeNull();
    cleanup();

    open(t, 'gm');
    await user.click(screen.getByRole('button', { name: 'Messages' }));
    await user.click(await screen.findByRole('button', { name: /^Wren/ }));
    expect(await screen.findByText('The idol is hollow.')).toBeTruthy();
    expect(screen.getByText('Disappears once read, read')).toBeTruthy();
  });

  it("a player's composer has no Attach and writes to the GM; the GM's has Attach → A file", async () => {
    const t = table();
    open(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Messages' }));
    expect(await screen.findByRole('heading', { name: 'The GM' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Attach' })).toBeNull();
    await user.type(screen.getByLabelText('Message'), 'Is the figure moving at all?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(rows().map((m) => [m.actor_id, m.from_gm, m.player_user_id])).toEqual([[t.wren, false, t.sam]]));
    cleanup();

    open(t, 'gm');
    expect(await screen.findByRole('button', { name: 'Messages, 1 unread' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Messages, 1 unread' }));
    await user.click(await screen.findByRole('button', { name: /^Wren/ }));
    expect(await screen.findByText('Is the figure moving at all?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Attach' }));
    expect(await screen.findByRole('button', { name: 'A file' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Handouts' })).toBeTruthy();
  });

  // Purpose (#2507): the list has New message and no title; a row shows "You:" before the GM's own message, and no name
  // before a character's, whose name stands over it.
  it("the list names the GM's own message only", async () => {
    const t = table();
    const { user } = await gmWrites(t, 'The lectern has moved.');
    cleanup();
    open(t, 'gm');
    await user.click(screen.getByRole('button', { name: 'Messages' }));
    const panel = await screen.findByRole('dialog', { name: 'Messages' });
    expect((await within(panel).findByRole('button', { name: /^Wren/ })).textContent).toContain('You: The lectern has moved.');
    expect(within(panel).queryByRole('heading')).toBeNull();
    expect(within(panel).queryByText('The Ash Barrows')).toBeNull();
    cleanup();

    open(t, 'sam');
    await user.click(await screen.findByRole('button', { name: /^Messages/ }));
    await user.type(await screen.findByLabelText('Message'), 'Who moved it?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(rows()).toHaveLength(2));
    // The two are sent in one millisecond in a test: the player's is the newer.
    rows()[1]!.created_at = new Date(Date.now() + 60_000).toISOString();
    cleanup();

    open(t, 'gm');
    await user.click(await screen.findByRole('button', { name: /^Messages/ }));
    const row = await screen.findByRole('button', { name: /^Wren/ });
    expect(within(row).getByText('Who moved it?').textContent).toBe('Who moved it?');
  });

  // Purpose (#2507): Back goes from a thread, and from a new message, to the list; a player, who has one thread, has none.
  it('Back goes to the list; a player has none', async () => {
    const t = table();
    open(t, 'gm');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Messages' }));
    await user.click(await screen.findByRole('button', { name: /^Wren/ }));
    expect(screen.getByRole('heading', { name: 'Wren' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Back to Messages' }));
    await user.click(await screen.findByRole('button', { name: 'New message' }));
    await user.click(screen.getByRole('button', { name: 'Back to Messages' }));
    expect(await screen.findByRole('button', { name: 'New message' })).toBeTruthy();
    cleanup();

    open(t, 'sam');
    await user.click(await screen.findByRole('button', { name: 'Messages' }));
    expect(await screen.findByRole('heading', { name: 'The GM' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull();
  });

  // Purpose (#2507): what a message to several does is said by the ⓘ after "To", not on the page.
  it("New message's ⓘ after To says what a message to several does", async () => {
    const t = table();
    open(t, 'gm');
    const user = userEvent.setup();
    const words = "Pick one or more characters: a message to several lands in each one's thread. What everyone hears, say aloud.";
    await user.click(screen.getByRole('button', { name: 'Messages' }));
    await user.click(await screen.findByRole('button', { name: 'New message' }));
    expect(screen.queryByText(words)).toBeNull();
    await user.click(screen.getByRole('button', { name: words }));
    expect(within(await screen.findByRole('dialog', { name: 'To' })).getByText(words)).toBeTruthy();
  });

  // Purpose (#2507): when the messages, or the messages and the characters, cannot be read, the GM and a player read the
  // error, not "Loading…" for ever.
  it.each([
    { who: 'gm' as const, tables: ['messages'] as const },
    { who: 'gm' as const, tables: ['messages', 'actors'] as const },
    { who: 'sam' as const, tables: ['messages'] as const },
  ])('says so when $tables cannot be read ($who)', async ({ who, tables }) => {
    const t = table();
    for (const name of tables) world.failTable(name, 'Failed to fetch');
    open(t, who);
    await userEvent.click(await screen.findByRole('button', { name: 'Messages' }));
    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't load the messages. Check your connection.");
    expect(screen.queryByText('Loading…')).toBeNull();
  });

  /** The GM's thread with Wren open, and its Attach pop-up. */
  async function gmAttach() {
    const t = table();
    open(t, 'gm');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Messages' }));
    await user.click(await screen.findByRole('button', { name: /^Wren/ }));
    await user.click(await screen.findByRole('button', { name: 'Attach' }));
    return { user, attach: await screen.findByRole('dialog', { name: 'Attach' }) };
  }

  // Purpose (#1430, line 1): the GM's Attach pop-up names no plan or later work: its note reads only "A picture from
  // this device, up to 10 MB."
  it('Attach reads "A picture from this device, up to 10 MB." and names no plan', async () => {
    const { attach } = await gmAttach();
    expect(within(attach).getByText('A picture from this device, up to 10 MB.')).toBeTruthy();
    expect(within(attach).queryByText(/M8b|From the adventure/)).toBeNull();
  });

  // Purpose (#1430, line 2): Handouts refuses with "No handouts yet. Attach a file for now.", naming no plan.
  it('Handouts says "No handouts yet. Attach a file for now." and names no plan', async () => {
    const { user, attach } = await gmAttach();
    await user.click(within(attach).getByRole('button', { name: 'Handouts' }));
    expect(await screen.findByText('No handouts yet. Attach a file for now.')).toBeTruthy();
    expect(screen.queryByText(/M8b/)).toBeNull();
  });

  /** The GM's thread with Wren open, and its file picker (the picker takes a HEIC from a device whose browser names it one). */
  async function gmPicker() {
    const t = table();
    open(t, 'gm');
    const user = userEvent.setup({ applyAccept: false });
    await user.click(screen.getByRole('button', { name: 'Messages' }));
    await user.click(await screen.findByRole('button', { name: /^Wren/ }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: () => undefined } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(new Blob(['redrawn'], { type })));
    return { user, picker: document.querySelector('input[type="file"]') as HTMLInputElement };
  }
  /** The browser's picture reader, which opens each picture only when the test says so. */
  function slowReader() {
    const waiting: ((bitmap: unknown) => void)[] = [];
    vi.stubGlobal('createImageBitmap', () => new Promise((resolve) => waiting.push(resolve)));
    return () => waiting.shift()!({ width: 400, height: 300, close: () => undefined });
  }

  // Purpose (#454): a picture neither the device's picture reader nor an <img> can open is refused in plain words when
  // it is picked, and never attached.
  it("refuses a picture the device can't read", async () => {
    const { user, picker } = await gmPicker();
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('InvalidStateError')));
    vi.stubGlobal('Image', class { src = ''; decode = () => Promise.reject(new Error('EncodingError')); });
    await user.upload(picker, new File(['a scan'], 'scan.tiff', { type: 'image/tiff' }));
    expect(await screen.findByText("Couldn't read that picture. Try a JPEG or PNG.")).toBeTruthy();
    expect(screen.queryByText(/scan\.tiff/)).toBeNull();
  });

  // Purpose (#454; review of #475, findings 3 and 5): the picture the GM picks is the one sent, as JPEG. A HEIC over
  // 10 MB is taken, since the JPEG sent is what must fit; a Send while it is still being made ready waits for it.
  it('sends another type of picture as JPEG, waiting for it when Send is tapped first', async () => {
    const { user, picker } = await gmPicker();
    const open = slowReader();
    await user.upload(picker, new File([new Uint8Array(12 * 1024 * 1024)], 'ledger.heic', { type: 'image/heic' }));
    expect(screen.queryByText(/too large/)).toBeNull();
    await user.type(screen.getByLabelText('Message'), 'The ledger.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(rows()).toEqual([]);
    open();
    await waitFor(() => expect(rows().map((m) => [m.body, m.attachment_name, m.attachment_type])).toEqual([['The ledger.', 'ledger.heic', 'image/jpeg']]));
  });

  // Purpose (review of #475, finding 2): a pick refused for its size takes the place of one still being made ready, so
  // the earlier picture never lands as the attachment.
  it('a refused pick drops the picture still being made ready', async () => {
    const { user, picker } = await gmPicker();
    const open = slowReader();
    await user.upload(picker, new File(['a photo'], 'ledger.heic', { type: 'image/heic' }));
    await user.upload(picker, new File([new Uint8Array(12 * 1024 * 1024)], 'chart.png', { type: 'image/png' }));
    expect(await screen.findByText('That picture is too large. Choose one under 10 MB.')).toBeTruthy();
    await act(async () => open());
    expect(screen.queryByText(/ledger\.heic/)).toBeNull();
    expect(screen.queryByText(/chart\.png/)).toBeNull();
  });

  // Purpose (review of #475 round 2, nit 3): a picture of another type too large for a tablet to open safely (over
  // 25 MB) is refused before it is opened, in the composer's own "too large" words.
  it('refuses a very large picture of another type before opening it', async () => {
    const { user, picker } = await gmPicker();
    const reader = vi.fn(() => Promise.reject(new Error('should not be opened')));
    vi.stubGlobal('createImageBitmap', reader);
    await user.upload(picker, new File([new Uint8Array(26 * 1024 * 1024)], 'survey.tiff', { type: 'image/tiff' }));
    expect(await screen.findByText('That picture is too large. Choose one under 10 MB.')).toBeTruthy();
    expect(reader).not.toHaveBeenCalled();
    expect(screen.queryByText(/survey\.tiff/)).toBeNull();
  });

  // Purpose (review of #475 round 2, nits 1 and 2): while Send waits for the picture it shows the busy state, and words
  // typed during the wait are sent with the rest; the field is then emptied of what was sent.
  it('a Send that waits for the picture shows it is busy and sends what was typed meanwhile', async () => {
    const { user, picker } = await gmPicker();
    const open = slowReader();
    await user.upload(picker, new File(['a photo'], 'ledger.heic', { type: 'image/heic' }));
    await user.type(screen.getByLabelText('Message'), 'The ledger.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('button', { name: 'Send' }).getAttribute('aria-busy')).toBe('true');
    await user.type(screen.getByLabelText('Message'), ' Burn it.');
    open();
    await waitFor(() => expect(rows().map((m) => m.body)).toEqual(['The ledger. Burn it.']));
    await waitFor(() => expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toBe(''));
    expect(screen.getByRole('button', { name: 'Send' }).getAttribute('aria-busy')).toBe('false');
  });

  // Purpose (table 92-T): offline, the thread's own line says "Sends when back online" (no toast says it again); the
  // message goes when the connection is back, with no "Sent" toast.
  it('offline, Send keeps the message on this device, says so once in the thread, and sends it when the connection is back', async () => {
    const t = table();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    open(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Messages' }));
    await user.type(await screen.findByLabelText('Message'), 'We wait by the stair.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findAllByText('Sends when back online')).toHaveLength(1);
    expect(document.querySelector('.toast')).toBeNull();
    expect(rows()).toEqual([]);
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    act(() => {
      fireEvent(window, new Event('online'));
    });
    await waitFor(() => expect(rows().map((m) => m.body)).toEqual(['We wait by the stair.']));
    expect(screen.queryByText('Sent to the GM')).toBeNull();
  });
});
