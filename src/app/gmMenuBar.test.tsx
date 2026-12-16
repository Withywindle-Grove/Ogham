// @vitest-environment jsdom
// The GM's Menu bar (#1169; rulings mpd-1, mpd-2, mpd-3, mpd-5, mpd-7), against the stand-in database. jsdom has no
// media queries, so these screens are a tablet's. Purposes, each a plain sentence:
//   1. The GM's bar has no tab row and no heading row; ≡'s drawer starts with Sections (Scene marked, Players, Rules,
//      Log) and has Reference then Parties under As the GM.
//   2. Notices names what waits for the GM, and a tap opens Players.
//   3. The name in the bar opens "Edit the campaign"; Save shows the new name in the bar and says "Campaign saved.".
//   4. In the GM's view of a player, the drawer's Your campaigns goes back to Your campaigns, not to Players.
//   5. With nothing waiting, Notices opens "Nothing waits for you." and the GM stays on Scene; ✕ closes it (#1257).
//   6. When the players can't be read, the count is unknown: Notices opens Players, which says it couldn't load them
//      (review of PR 1262, Important 1).
//   7. Something arriving behind the pop-up closes it, and once the count is back to 0 it does not come back unasked
//      (delta review 1 of PR 1262, nit 1).
//   8. When the other waiting reads fail (inventory, requests, or sheet changes), the count shown as 0 is unknown:
//      Notices opens Players and no pop-up shows (the automatic review of PR 1262).
//   9. When only the requests read fails, the one-off waiting in the inventory still counts: "Notices, 1 waiting", as on
//      main (delta review 3 of PR 1262, nit 1).
//  10. With only a caller's ask waiting, Notices opens Scene (here from Players), where Waiting for you answers it (sc-1).
//  11. With an ask and something else waiting, Notices opens Players (sc-1's "only").
//  12. With an ask waiting but the players unread, Notices opens Players, as case 6 (sc-1, unknown counts).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { findRenameTap } from '../testing/gmBar.ts';
import { openSections, openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => cleanup());

/** The GM's table: Sam plays Wren, and (unless `pending` is false) Hollis waits for the GM's approval. */
function table({ pending = true } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  if (pending) world.addCharacter(campaign, 'Hollis', { ownerId: sam, approval: 'pending' });
  world.signInAs(gm);
  return { gm, sam, campaign };
}

async function openCampaign() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await findRenameTap('The Ash Barrows');
  return user;
}

describe("the GM's Menu bar", () => {
  it('1. has no tab row or heading row; the drawer starts with Sections, then Reference and Parties as the GM', async () => {
    table();
    const user = await openCampaign();
    expect(screen.queryByRole('navigation', { name: 'Campaign sections' })).toBeNull();
    expect(document.querySelector('.campaign-heading')).toBeNull();
    const sections = await openSections(user);
    expect(sections.getAllByRole('button').map((b) => b.textContent)).toEqual(['Scene', 'Players, 1 waiting', 'Rules', 'Log']);
    expect(sections.getByRole('button', { name: 'Scene' }).getAttribute('aria-current')).toBe('page');
    const drawer = within(screen.getAllByRole('dialog').at(-1)!);
    expect(within(drawer.getByRole('region', { name: 'As the GM' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Reference', 'Parties']);
  });

  it('2. Notices names what waits and opens Players', async () => {
    table();
    const user = await openCampaign();
    await user.click(screen.getByRole('button', { name: 'Notices, 1 waiting' }));
    expect(await screen.findByRole('heading', { name: 'Players and characters' })).toBeTruthy();
  });

  it('3. the name in the bar renames the campaign', async () => {
    const { campaign } = table();
    const user = await openCampaign();
    await user.click(await findRenameTap('The Ash Barrows'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit the campaign' }));
    await user.clear(dialog.getByLabelText('Campaign name'));
    await user.type(dialog.getByLabelText('Campaign name'), 'The Reedmouth Delve');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await findRenameTap('The Reedmouth Delve')).toBeTruthy();
    expect(await screen.findByText('Campaign saved.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit the campaign' })).toBeNull());
    expect(world.tables.campaigns.find((c) => c.id === campaign)?.name).toBe('The Reedmouth Delve');
  });

  it("4. in the GM's view of a player, the drawer's Your campaigns goes to Your campaigns", async () => {
    table();
    const user = await openCampaign();
    await user.click(screen.getByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'View Wren’s sheet' }));
    await screen.findByRole('button', { name: '‹ Players' });
    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    await user.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Your campaigns' }));
    expect(await screen.findByRole('heading', { name: 'Your campaigns' })).toBeTruthy();
  });

  it('5. with nothing waiting, Notices says "Nothing waits for you." and the GM stays on Scene', async () => {
    table({ pending: false });
    const user = await openCampaign();
    await playersRead(user);
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    const popUp = await screen.findByRole('dialog', { name: 'Nothing waits for you.' });
    // Title alone: no why, and not the "To read" variant's Got it.
    expect(within(popUp).queryByRole('button', { name: 'Got it' })).toBeNull();
    expect(popUp.querySelector('.blocked-sheet__why')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Players and characters' })).toBeNull();
    await user.click(within(popUp).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nothing waits for you.' })).toBeNull());
    const sections = await openSections(user);
    expect(sections.getByRole('button', { name: 'Scene' }).getAttribute('aria-current')).toBe('page');
  });

  it("6. when the players can't be read, Notices opens Players and its \"Couldn't load\" line", async () => {
    table({ pending: false });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    const open = await screen.findByRole('button', { name: /The Ash Barrows/ });
    world.failTable('actors', 'The connection dropped.');
    await user.click(open);
    await findRenameTap('The Ash Barrows');
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    expect(await screen.findByRole('heading', { name: 'Players and characters' })).toBeTruthy();
    expect(await screen.findByText(/^Couldn't load the players and invites\./)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Nothing waits for you.' })).toBeNull();
  });

  it('7. something arriving closes the pop-up, and it does not come back when the count is 0 again', async () => {
    const { campaign, sam } = table({ pending: false });
    const user = await openCampaign();
    await playersRead(user);
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    await screen.findByRole('dialog', { name: 'Nothing waits for you.' });
    // A character arrives for approval; the GM's device reads again (here, coming back to the screen).
    const hollis = world.addCharacter(campaign, 'Hollis', { ownerId: sam, approval: 'pending' });
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByRole('button', { name: 'Notices, 1 waiting' });
    expect(screen.queryByRole('dialog', { name: 'Nothing waits for you.' })).toBeNull();
    // Approved elsewhere: the count is back to 0, and the pop-up stays shut.
    world.tables.actors.find((a) => a.id === hollis)!.approval = 'approved';
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByRole('button', { name: 'Notices' });
    expect(screen.queryByRole('dialog', { name: 'Nothing waits for you.' })).toBeNull();
  });

  it.each(['inventory_lines', 'requests', 'sheet_changes'] as const)('8. when the %s read fails, Notices shows no count but opens Players, with no pop-up', async (failing) => {
    table({ pending: false });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    const open = await screen.findByRole('button', { name: /The Ash Barrows/ });
    world.failTable(failing, 'The connection dropped.');
    await user.click(open);
    await findRenameTap('The Ash Barrows');
    await playersRead(user);
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    expect(await screen.findByRole('heading', { name: 'Players and characters' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Nothing waits for you.' })).toBeNull();
  });

  // Purpose (sitting C of the scene loop, sc-1): a caller's ask waiting on the GM is something waiting, and only Scene's
  // Waiting for you answers it, so with only an ask waiting Notices opens Scene, from another section too, and never says
  // "Nothing waits for you.".
  it('10. with only a caller’s ask waiting, Notices opens Scene', async () => {
    const { campaign, sam } = table({ pending: false });
    addAsk(campaign, sam);
    const user = await openCampaign();
    await playersRead(user);
    await openTab(user, /^Players/);
    await screen.findByRole('heading', { name: 'Players and characters' });
    await user.click(screen.getByRole('button', { name: /^Notices/ }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Players and characters' })).toBeNull());
    expect(screen.queryByRole('dialog', { name: 'Nothing waits for you.' })).toBeNull();
    const sections = await openSections(user);
    expect(sections.getByRole('button', { name: 'Scene' }).getAttribute('aria-current')).toBe('page');
  });

  // Purpose (sc-1, its "only"): an ask with something else waiting is not only an ask, so Notices opens Players, where
  // the other thing waits.
  it('11. with an ask and a character waiting, Notices opens Players', async () => {
    const { campaign, sam } = table();
    addAsk(campaign, sam);
    const user = await openCampaign();
    await playersRead(user);
    await user.click(screen.getByRole('button', { name: 'Notices, 1 waiting' }));
    expect(await screen.findByRole('heading', { name: 'Players and characters' })).toBeTruthy();
  });

  // Purpose (sc-1, unknown counts): with an ask waiting but the players unread, what else waits is unknown, so Notices
  // opens Players and its "Couldn't load" line, as with nothing known to wait (case 6).
  it("12. with an ask waiting and the players unread, Notices opens Players", async () => {
    const { campaign, sam } = table({ pending: false });
    addAsk(campaign, sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    const open = await screen.findByRole('button', { name: /The Ash Barrows/ });
    world.failTable('actors', 'The connection dropped.');
    await user.click(open);
    await findRenameTap('The Ash Barrows');
    await user.click(screen.getByRole('button', { name: /^Notices/ }));
    expect(await screen.findByRole('heading', { name: 'Players and characters' })).toBeTruthy();
    expect(await screen.findByText(/^Couldn't load the players and invites\./)).toBeTruthy();
  });

  it('9. when only the requests read fails, the waiting one-off still counts on Notices', async () => {
    const { campaign } = table({ pending: false });
    const wren = world.tables.actors.find((a) => a.name === 'Wren')!.id;
    world.tables.inventory_lines.push({
      id: 'line-mossy-idol', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: 'Mossy idol',
      category: 'gear', weight_coin: null, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found',
      cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false,
      charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'pending', per_units: 1,
      version: 1, created_at: '2026-10-23T10:00:00Z',
    });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    const open = await screen.findByRole('button', { name: /The Ash Barrows/ });
    world.failTable('requests', 'The connection dropped.');
    await user.click(open);
    await findRenameTap('The Ash Barrows');
    expect(await screen.findByRole('button', { name: 'Notices, 1 waiting' })).toBeTruthy();
  });
});

/** Sam's caller's ask for Wren, waiting on the GM: a `moveOn` request of group 1. */
function addAsk(campaign: string, sam: string) {
  const wren = world.tables.actors.find((a) => a.name === 'Wren')!.id;
  world.tables.requests.push({
    id: 'ask-1', campaign_id: campaign, expedition_id: null, group_number: 1, requester_id: sam, actor_id: wren, kind: 'moveOn', direction: 'playerAsks',
    text: 'The wreck', cost_text: '', prompt: { to: 'x', place: 'The wreck', way: 'w', word: 'Rowing', time: '1 turn', by: 'row' }, entry: null, status: 'waiting',
    answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, created_at: '2026-12-16T10:00:00Z', version: 1, undone: false, created_by: sam,
  } as never);
}

/** Waits for the players read to land: Players shows Wren's row, then the GM goes back to Scene. */
async function playersRead(user: ReturnType<typeof userEvent.setup>) {
  await openTab(user, /^Players/);
  await screen.findByRole('button', { name: 'View Wren’s sheet' });
  await openTab(user, 'Scene');
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Players and characters' })).toBeNull());
}
