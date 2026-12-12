// @vitest-environment jsdom
// Page 71's states of the campaign store on a player's own three tabs (perf P8, #731; docs/specs/performance-store.md,
// The states; rulings pst-3 to pst-7, pst-10 to pst-12; sitting B ⚑ 18). Invented names only (hard rule 2). What it
// checks, in plain words:
//   1. A refused read (no longer in the campaign) empties the screen: "You can no longer see this." and one button,
//      "See your campaigns", with focus on the line and no live region; in the same read the header's title, the
//      avatar, the tabs that led there and the browser tab's title name nothing; the button leads to the campaigns,
//      where the campaign's row is gone. The same words from the Player tab, the Scene and the Pack.
//   2. No answer keeps the content: the Error line "The server didn't answer." with Try again tops the tab, the vitals
//      stay under it; Try again reads again and the line goes. On the Scene and the Pack too.
//   3. No answer with nothing yet read: on the Pack, whose own read has never answered, the line stands alone (D2).
//   4. Offline, the words stay as built ("Check your connection", D3), never "The server didn't answer."; coming back
//      online, a read that failed while offline puts up no line while the wake's read is out.
//   5. The 1 s threshold: a read out under a second shows nothing; over it, "Catching up…" stands in the header until
//      the answer; tapped, its sentence; a tap elsewhere closes it.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let sam = '';

const STORE_READS = new Set(['scene_for_players', 'player_tab_for_players', 'pack_for_players']);
/** How the store's read functions answer from now on: as the database does, never, with no answer, or refused. */
let reads: 'live' | 'hold' | 'none' | 'refuse' = 'live';
/** The Pack's own read gets no answer, whatever `reads` says (it is read at the open, SB-4). */
let packNone = false;
/** The reads held (`hold`), each sent on as the database answers it when released. */
let held: (() => void)[] = [];
const release = () =>
  act(async () => {
    for (const send of held.splice(0)) send();
    await new Promise((done) => setTimeout(done, 50));
  });

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  document.title = 'Tome';
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@weirs.example', 'Priya');
  sam = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Eel Weirs', gm);
  const wren = world.addCharacter(campaign, 'Wren Sluicewright', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  reads = 'live';
  packNone = false;
  held = [];
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const mode = packNone && name === 'pack_for_players' ? 'none' : STORE_READS.has(name) ? reads : 'live';
    if (mode === 'hold') return new Promise((done) => held.push(() => done(rpc(name, args))));
    if (mode === 'none') return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
    if (mode === 'refuse') return Promise.resolve({ data: { refused: true }, error: null });
    return rpc(name, args);
  }) as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
});

/** Opens the campaign as Sam, on Wren's Player screen, and lets the first reads land. */
async function open() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Eel Weirs/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await act(async () => new Promise((done) => setTimeout(done, 300)));
  return user;
}

/** Coming back to the app: the store reads every shown screen again at once. */
const wake = () => act(async () => void window.dispatchEvent(new Event('focus')));
const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
const tab = (name: RegExp) => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name });

describe('page 71’s states on the campaign store (P8)', () => {
  // Purpose 1, from the Player tab.
  it('empties the screen on a refused read: one line, one button, nothing that named the campaign or the character', async () => {
    await open();
    reads = 'refuse';
    // Removed from the campaign: the campaigns list no longer holds it either.
    world.tables.members.splice(world.tables.members.findIndex((m) => m.user_id === sam && m.campaign_id === campaign), 1);
    await wake();
    const line = await screen.findByText('You can no longer see this.');
    // pst-11: focus on the line, the one announcement; no live region as well.
    await waitFor(() => expect(document.activeElement).toBe(line));
    expect(line.closest('[role="alert"], [role="status"], [aria-live]')).toBeNull();
    // pst-5: one secondary button naming where it goes; nothing else names the thing.
    const go = screen.getByRole('button', { name: 'See your campaigns' });
    expect(go.className).toContain('button-secondary');
    expect(document.querySelector('.top-row__title')).toBeNull();
    expect(screen.queryByText(/Wren Sluicewright/)).toBeNull();
    expect(screen.queryByText(/The Eel Weirs/)).toBeNull();
    expect(document.querySelector('.portrait')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
    expect(document.title).not.toMatch(/Wren|Eel Weirs/);
    // The rows that led there: the button lands on the campaigns, where the campaign's row is gone.
    await userEvent.setup().click(go);
    expect(await screen.findByRole('heading', { name: /Your campaigns/ })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /The Eel Weirs/ })).toBeNull());
  });

  // Purpose 1, the same words from the Scene and the Pack.
  it.each([[/^Scene\b/], [/^Pack\b/]])('says the same on the %s tab', async (name) => {
    const user = await open();
    await user.click(tab(name));
    await wait(300);
    reads = 'refuse';
    await wake();
    expect(await screen.findByText('You can no longer see this.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'See your campaigns' })).toBeTruthy();
    expect(document.querySelector('.top-row__title')).toBeNull();
    expect(screen.queryByText(/Wren Sluicewright|The Eel Weirs/)).toBeNull();
  });

  // Purpose 2, the Player tab.
  it('keeps the content under the Error line when the server does not answer, and Try again reads again', async () => {
    const user = await open();
    reads = 'none';
    await wake();
    const line = await screen.findByText('The server didn’t answer.');
    expect(line.getAttribute('role')).toBe('alert');
    expect(screen.queryByText(/Check your connection/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Vitals' })).toBeTruthy();
    // At the top: before the vitals in the page's order.
    expect(line.compareDocumentPosition(screen.getByRole('region', { name: 'Vitals' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    reads = 'live';
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('The server didn’t answer.')).toBeNull());
    expect(screen.getByRole('region', { name: 'Vitals' })).toBeTruthy();
  });

  // Purpose 2, the Scene and the Pack.
  it.each([
    [/^Scene\b/, () => screen.getByRole('region', { name: 'Time' })],
    [/^Pack\b/, () => screen.getByRole('heading', { name: /Wren Sluicewright’s pack/ })],
  ])('keeps the %s tab’s content under the Error line', async (name, content) => {
    const user = await open();
    await user.click(tab(name));
    await waitFor(() => expect(content()).toBeTruthy());
    reads = 'none';
    await wake();
    expect(await screen.findByText('The server didn’t answer.')).toBeTruthy();
    expect(content()).toBeTruthy();
  });

  // Purpose 3: nothing read yet, the line alone (D2).
  it('shows the line alone on the Pack with nothing read yet', async () => {
    // The Pack's own read has never answered on this device: not at the open, where it is read ahead (SB-4), nor when
    // the Pack is shown.
    packNone = true;
    const user = await open();
    reads = 'none';
    await user.click(tab(/^Pack\b/));
    expect(await screen.findByText('The server didn’t answer.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText(/Couldn.t open the pack/)).toBeNull();
    expect(screen.queryByRole('heading', { name: /Wren Sluicewright’s pack/ })).toBeNull();
  });

  // Purpose 4: offline, as built.
  it('keeps the offline words, never "The server didn’t answer.", while the device is offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    reads = 'none';
    world.signInAs(sam);
    render(<Root db={world.db} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: /The Eel Weirs/ }));
    expect(await screen.findByText('Couldn’t open this character. Check your connection and try again.')).toBeTruthy();
    expect(screen.queryByText('The server didn’t answer.')).toBeNull();
  });

  // Purpose 4, coming back: a read that failed while offline does not put up the line once the device is back online
  // while the wake's read is out; a read that gets no answer after it does.
  it('does not flash the Error line on coming back online, and shows it for a no answer after', async () => {
    const user = await open();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    await act(async () => void window.dispatchEvent(new Event('offline')));
    reads = 'none';
    await wake();
    await wait(100);
    expect(screen.queryByText('The server didn’t answer.')).toBeNull();
    expect(screen.getByRole('region', { name: 'Vitals' })).toBeTruthy();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    reads = 'hold';
    await act(async () => void window.dispatchEvent(new Event('online')));
    await wait(300);
    expect(screen.queryByText('The server didn’t answer.')).toBeNull();
    reads = 'live';
    await release();
    expect(screen.queryByText('The server didn’t answer.')).toBeNull();
    reads = 'none';
    await user.click(tab(/^Scene\b/));
    await wake();
    expect(await screen.findByText('The server didn’t answer.')).toBeTruthy();
  });

  // Purpose 1, the Pack's own read refused: the emptied screen's ⋯ holds the app's menu only, no campaign's items.
  it('keeps the campaign’s items and characters out of the emptied screen’s ⋯', async () => {
    const user = await open();
    await user.click(tab(/^Pack\b/));
    await wait(300);
    // The set-up's spy already wraps rpc: keep its body, not the spy, or another call (the settlement read) recurses.
    const rpc = vi.mocked(world.db.rpc).getMockImplementation() as unknown as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'pack_for_players' ? Promise.resolve({ data: { refused: true }, error: null }) : rpc(name, args)) as never);
    await wake();
    expect(await screen.findByText('You can no longer see this.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    expect(screen.queryByRole('button', { name: /Your characters|Setting rules|Full character sheet|Wren Sluicewright/ })).toBeNull();
  });

  // Purpose 5: the 1 s threshold, the pill and its sentence.
  it('shows "Catching up…" only after a read has been out for a second, with its sentence on a tap', async () => {
    const user = await open();
    reads = 'hold';
    await wake();
    await wait(700);
    expect(screen.queryByRole('button', { name: /Catching up/ })).toBeNull();
    await wait(500);
    const pill = await screen.findByRole('button', { name: /Catching up…/ });
    // In the header, before its icons (pst-3).
    const row = pill.closest('.top-row')!;
    expect(row).toBeTruthy();
    expect(pill.compareDocumentPosition(within(row as HTMLElement).getByRole('button', { name: /More|Character options/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The last content shows at full strength, still there.
    expect(screen.getByRole('region', { name: 'Vitals' })).toBeTruthy();
    await user.click(pill);
    expect(await screen.findByText('Showing the last values read. Fresh ones are on the way.')).toBeTruthy();
    await user.click(screen.getByRole('region', { name: 'Vitals' }));
    await waitFor(() => expect(screen.queryByText('Showing the last values read. Fresh ones are on the way.')).toBeNull());
    // The fresh data comes: the pill goes.
    reads = 'live';
    await release();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Catching up/ })).toBeNull());
  });
});
