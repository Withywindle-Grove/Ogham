// @vitest-environment jsdom
// Marching order on Scene (SB12, #1656; page 97, 97-G1, 97-P1, 97-P4), clicked through against the stand-in database.
// Invented characters.
//   The party is one file, front first; an order stored in rows of one to three reads as that file, and the next change
//   writes rows of one; a newly approved character joins at the back.
//   A drag moves a circle at once for the GM, and after a hold for a player's finger; no toast: the file shows it, and the
//   log's Undo puts it back (92-7; #1342).
//   "Edit marching order" is a list with up and down on each row, for everyone; the ends say why they can't move.
//   Two devices move it from the same copy: the late one is told "That's changed since. Here's the latest." and shows
//   the first device's move: nothing is lost silently.
//   A tap opens the Player tab where this viewer has one to open for them, else the character overview: HP (per "Show
//   each other's HP"; always your own), the light and its time (no Keep lit, #1132), what's at hand.
//   No lock (B11; p2p-21 and flag 5, ruled 2026-11-18): in a campaign locked before the lock went, a player still moves
//   it, logged, with Undo. "Players can reorder marching order" off still stops players and says why; the GM always may.
//   No saved orders (FB-9 #1379; Francis, 18 Dec 2026): neither the GM's card nor a player's offers Saved orders,
//   even where the campaign still holds one.
//   Circles only (#1128): each circle shows its initials alone; its label says the hit points, a player hearing
//   another's only where "Show each other's HP" is on (the GM always); no "You" tag, a ring on the player's own.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MarchingOrder } from './MarchingOrder.tsx';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { moveInList } from '../testing/marchingList.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => cleanup());

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  for (const [id, hp] of [[wren, 7], [ash, 9]] as const) Object.assign(world.tables.actors.find((a) => a.id === id)!, { hp_current: hp, hp_max: 12 });
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    jo: { id: jo, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  return { gm, sam, jo, campaign, wren, ash, users };
}
type Table = ReturnType<typeof table>;

function show(t: Table, who: 'gm' | 'sam' | 'jo', more: Partial<ComponentProps<typeof MarchingOrder>> = {}) {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <MarchingOrder db={world.db} user={t.users[who]} campaign={campaign} {...more} />
    </ToastHost>,
  );
}

/** Wren lights a rushlight. */
async function lightWren(t: Table) {
  world.tables.inventory_lines.push({ id: 'line-rush', campaign_id: t.campaign, actor_id: t.wren, location_id: null, name: 'Rushlights', category: 'light', qty: 2, stack: 10, approval: 'approved', item_data: { lightTypeId: 'rushlight' }, source_entry_id: null, version: 1 });
  world.signInAs(t.sam);
  await world.db.rpc('light_light', { actor: t.wren, line: 'line-rush', light_type: 'rushlight', light_name: 'Rushlight', burn_seconds: 3600, warn_seconds: 600, consumed: true, fuel_item: null });
}

const items = () => within(screen.getByRole('list', { name: 'Marching order, front to back' })).getAllByRole('listitem');
/** The file as it shows, front first: each circle's name is the start of what a screen reader hears ("Ash, 9 of 12 hit points. Details"). */
const fileShown = () => items().map((row) => within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label')?.split(/[,.]/)[0]).join(' beside '));
const storedRows = (t: Table) => world.tables.marching_orders.find((o) => o.campaign_id === t.campaign)!.rows;
const moves = () => world.tables.events.filter((e) => e.type === 'marching.set');

describe('marching order', () => {
  // Purpose: a move shows at once with no toast, is logged, and the log's Undo puts it back.
  it('shows everyone front to back, moves one at once with no toast, logs the move, and the log’s Undo puts it back', async () => {
    const t = table();
    show(t, 'sam');
    // Nothing saved yet: the party by name.
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Wren']));
    await moveInList(userEvent.setup(), 'Wren', 'forward');
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash']));
    await waitFor(() => expect(moves()).toHaveLength(1));
    expect(screen.queryByText('Moved Wren to the front')).toBeNull();
    expect((await undoNewestFromLog(world, t.users.sam, t.campaign, 'marching.set')).ok).toBe(true);
    // Back to nothing saved: the party by name again.
    expect(storedRows(t)).toEqual([]);
  });

  // Purpose (SB12): an order stored in rows of one to three reads as one file, front row first, left to right, for the GM
  // and a player alike; reading writes nothing; the next change writes rows of one.
  it('an order stored in rows of one to three reads as one file, and the next change writes rows of one', async () => {
    const t = table();
    const [tam, pell, orrin, briar] = ['Tam', 'Pell', 'Orrin', 'Briar'].map((name) => world.addCharacter(t.campaign, name, { ownerId: t.jo })) as [string, string, string, string];
    world.signInAs(t.jo);
    const old = [[t.wren, tam], [t.ash], [pell, orrin, briar]];
    await world.db.rpc('set_marching_order', { campaign: t.campaign, new_rows: old });
    const gm = show(t, 'gm');
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Tam', 'Ash', 'Pell', 'Orrin', 'Briar']));
    gm.unmount();
    show(t, 'sam');
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Tam', 'Ash', 'Pell', 'Orrin', 'Briar']));
    expect(storedRows(t)).toEqual(old);
    await moveInList(userEvent.setup(), 'Ash', 'forward');
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash', 'Tam', 'Pell', 'Orrin', 'Briar']));
    await waitFor(() => expect(storedRows(t)).toEqual([[t.wren], [t.ash], [tam], [pell], [orrin], [briar]]));
  });

  it('two devices move it from the same copy: the late one is told and shows the latest', async () => {
    const t = table();
    const pell = world.addCharacter(t.campaign, 'Pell', { ownerId: t.jo });
    show(t, 'sam');
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Pell', 'Wren']));
    // Jo's device moved it first (from the same copy, version 1).
    world.signInAs(t.jo);
    const first = await world.db.rpc('set_marching_order', { campaign: t.campaign, new_rows: [[pell], [t.wren], [t.ash]], seen_version: 1 });
    expect(first.error).toBeNull();
    world.signInAs(t.sam);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit marching order' }));
    await user.click(await screen.findByRole('button', { name: 'Move Wren forward' }));
    expect(await screen.findByText("That's changed since. Here's the latest.")).toBeTruthy();
    await waitFor(() => expect(fileShown()).toEqual(['Pell', 'Wren', 'Ash']));
  });

  // Purpose (hard rule 5; #1692): a player's tap opens the summary: hit points per "Show each other's HP", always their
  // own, and no marching moves.
  it('the summary: hit points per the setting (always your own), and no marching moves', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { playersSeeHp: false };
    show(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ash. Details' }));
    let card = await screen.findByRole('dialog', { name: 'Ash' });
    expect(within(card).queryByText('Hit points')).toBeNull();
    expect(card.textContent).not.toMatch(/\b9\b|\b12\b/);
    await user.click(within(card).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Wren, 7 of 12 hit points. Details' }));
    card = await screen.findByRole('dialog', { name: 'Wren' });
    expect(within(card).getByText('Hit points').parentElement!.textContent).toBe('Hit points7 of 12');
    // Nobody walks beside another any more (SB12).
    expect(within(card).queryByRole('button', { name: /Walk beside|A row of their own/ })).toBeNull();
  });

  // Purpose (#1132): Keep lit went from the overview too; the GM sees the lit light and its time, no switch.
  it('the overview shows the GM the lit light and its time, with no Keep lit', async () => {
    const t = table();
    await lightWren(t);
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Wren, Rushlight lit/ }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    expect(within(card).getByText(/^Rushlight, /)).toBeTruthy();
    expect(within(card).queryByRole('switch', { name: 'Keep lit' })).toBeNull();
    expect(within(card).queryByText('Keep lit')).toBeNull();
    expect(within(card).queryByRole('button', { name: 'About Keep lit' })).toBeNull();
  });

  // Purpose (B11, p2p-21; flag 5, ruled 2026-11-18): no lock switch for anyone; in a campaign locked before the lock went,
  // a player still moves the order, logged, the log's Undo puts it back, and the stored lock is left as it was.
  it('a campaign locked before the lock went: no lock shows, a player still moves it, and the stored lock stays', async () => {
    const t = table();
    // The GM's old lock function wrote it, as it did while the switch was there.
    world.signInAs(t.gm);
    expect((await world.db.rpc('lock_marching_order', { campaign: t.campaign, lock_it: true })).error).toBeNull();
    const stored = () => world.tables.marching_orders.find((m) => m.campaign_id === t.campaign)?.locked;
    expect(stored()).toBe(true);
    const gm = show(t, 'gm');
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Wren']));
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText(/lock/i)).toBeNull();
    gm.unmount();
    show(t, 'sam');
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Wren']));
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText(/lock/i)).toBeNull();
    await moveInList(userEvent.setup(), 'Wren', 'forward');
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash']));
    await waitFor(() => expect(moves()).toHaveLength(1));
    expect((await undoNewestFromLog(world, t.users.sam, t.campaign, 'marching.set')).ok).toBe(true);
    expect(storedRows(t)).toEqual([]);
    expect(stored()).toBe(true);
  });

  // Purpose (flag 5): the setting "Players can reorder marching order" still decides. Off, a player's try, by the list's
  // button or by a hold on a circle, opens a pop-up with the plain reason; nothing moves, nothing is logged, and the
  // hold's end is not a tap on the circle.
  it('"Players can reorder marching order" off: a player\'s try opens a pop-up with the plain reason, and nothing moves', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { playersReorderMarching: false };
    show(t, 'sam');
    const user = userEvent.setup();
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Wren']));
    await user.click(screen.getByRole('button', { name: 'Edit marching order' }));
    const popUp = await screen.findByRole('dialog', { name: "Can't move them now" });
    expect(within(popUp).getByText('Only the GM sets the marching order in this campaign.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Marching order' })).toBeNull();
    await user.click(within(popUp).getByRole('button', { name: 'Close' }));
    const wren = screen.getByRole('button', { name: /^Wren/ });
    fireEvent.pointerDown(wren, { clientX: 10, clientY: 10, pointerId: 1, pointerType: 'touch' });
    expect(await screen.findByRole('dialog', { name: "Can't move them now" }, { timeout: 2000 })).toBeTruthy();
    fireEvent.pointerUp(wren, { clientX: 10, clientY: 10, pointerId: 1, pointerType: 'touch' });
    fireEvent.click(wren);
    expect(screen.queryByRole('dialog', { name: 'Wren' })).toBeNull();
    await act(async () => {});
    expect(fileShown()).toEqual(['Ash', 'Wren']);
    expect(moves()).toHaveLength(0);
  });

  // Purpose (flag 5): the GM always may, with the setting off and a lock stored; the move is logged, with the log's Undo.
  it('the GM always may: with the setting off and a lock stored, the GM moves it, logged, with the log’s Undo', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { playersReorderMarching: false };
    world.signInAs(t.gm);
    expect((await world.db.rpc('lock_marching_order', { campaign: t.campaign, lock_it: true })).error).toBeNull();
    show(t, 'gm');
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Wren']));
    await moveInList(userEvent.setup(), 'Wren', 'forward');
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash']));
    await waitFor(() => expect(moves()).toHaveLength(1));
    expect(screen.queryByText('Moved Wren to the front')).toBeNull();
    expect((await undoNewestFromLog(world, t.users.gm, t.campaign, 'marching.set')).ok).toBe(true);
    expect(storedRows(t)).toEqual([]);
  });

  // FB-9 (#1379; Francis, 18 Dec 2026: saved marching orders leave the app): a campaign that still holds a saved
  // order shows no Saved orders, nor its name, on the GM's card or a player's; the order stays stored.
  it('offers no Saved orders on any card, though the campaign still holds one', async () => {
    const t = table();
    world.signInAs(t.jo);
    await world.db.rpc('set_marching_order', { campaign: t.campaign, new_rows: [[t.wren], [t.ash]] });
    await world.db.rpc('save_marching_preset', { campaign: t.campaign, preset_name: 'Ford' });
    for (const who of ['gm', 'sam'] as const) {
      const shown = show(t, who);
      await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash']));
      expect(screen.queryByRole('button', { name: 'Saved orders' })).toBeNull();
      expect(screen.queryByText(/Saved orders|Save as…|Ford/)).toBeNull();
      shown.unmount();
    }
    expect(world.tables.marching_orders.find((o) => o.campaign_id === t.campaign)?.presets).toEqual([{ name: 'Ford', rows: [[t.wren], [t.ash]] }]);
  });
});

describe('dragging a circle', () => {
  /** Three in the file, laid out as the app draws it: the front at the right. */
  async function threeInAFile(t: Table) {
    world.addCharacter(t.campaign, 'Pell', { ownerId: t.jo });
    await waitFor(() => expect(screen.queryByText('Loading the marching order')).toBeNull());
  }
  const lay = () =>
    items().forEach((item, at) => {
      const left = 200 - at * 100;
      item.getBoundingClientRect = () => ({ top: 0, bottom: 60, height: 60, left, right: left + 60, width: 60, x: left, y: 0, toJSON: () => ({}) });
    });
  const finger = { pointerId: 1, pointerType: 'touch' } as const;

  // Purpose (SB12): the GM's finger moves a circle at once, with no hold; dragged to the right, it goes to the front.
  it("the GM's drag moves at once, to the right for the front", async () => {
    const t = table();
    await threeInAFile(t);
    show(t, 'gm');
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Pell', 'Wren']));
    lay();
    const wren = screen.getByRole('button', { name: /^Wren/ });
    fireEvent.pointerDown(wren, { ...finger, clientX: 30, clientY: 30 });
    fireEvent.pointerMove(wren, { ...finger, clientX: 60, clientY: 30 });
    fireEvent.pointerMove(wren, { ...finger, clientX: 230, clientY: 30 });
    fireEvent.pointerUp(wren, { ...finger, clientX: 230, clientY: 30 });
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash', 'Pell']));
    await waitFor(() => expect(moves()).toHaveLength(1));
  });

  // Purpose (SB12): a player's finger that moves before the hold scrolls the page and moves nobody; after the hold it drags.
  it("a player's drag needs a hold first", async () => {
    const t = table();
    await threeInAFile(t);
    show(t, 'sam');
    await waitFor(() => expect(fileShown()).toEqual(['Ash', 'Pell', 'Wren']));
    lay();
    const wren = screen.getByRole('button', { name: /^Wren/ });
    fireEvent.pointerDown(wren, { ...finger, clientX: 30, clientY: 30 });
    fireEvent.pointerMove(wren, { ...finger, clientX: 230, clientY: 30 });
    fireEvent.pointerUp(wren, { ...finger, clientX: 230, clientY: 30 });
    expect(fileShown()).toEqual(['Ash', 'Pell', 'Wren']);
    fireEvent.pointerDown(wren, { ...finger, clientX: 30, clientY: 30 });
    await waitFor(() => expect(items()[2]!.className).toContain('sortable__row--lifted'), { timeout: 2000 });
    fireEvent.pointerMove(wren, { ...finger, clientX: 230, clientY: 30 });
    fireEvent.pointerUp(wren, { ...finger, clientX: 230, clientY: 30 });
    await waitFor(() => expect(fileShown()).toEqual(['Wren', 'Ash', 'Pell']));
    await waitFor(() => expect(moves()).toHaveLength(1));
  });
});

describe('"Edit marching order" (97-P4)', () => {
  const listed = (list: HTMLElement) => [...list.querySelectorAll('.marching-list__name')].map((n) => n.textContent);

  // Purpose: the list reads front to rear, up and down move one place at once and leave it open with the focus on the
  // button used, a screen reader hears the new place, and two quick taps by the GM both count.
  it('up and down move one place each, quickly too, and the focus stays on the button', async () => {
    const t = table();
    const pell = world.addCharacter(t.campaign, 'Pell', { ownerId: t.jo });
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit marching order' }));
    const list = await screen.findByRole('dialog', { name: 'Marching order' });
    expect(listed(list)).toEqual(['Ash', 'Pell', 'Wren']);
    fireEvent.click(within(list).getByRole('button', { name: 'Move Wren forward' }));
    fireEvent.click(within(list).getByRole('button', { name: 'Move Wren forward' }));
    expect(listed(list)).toEqual(['Wren', 'Ash', 'Pell']);
    expect(document.activeElement).toBe(within(list).getByRole('button', { name: 'Move Wren forward' }));
    expect(within(list).getByRole('status').textContent).toBe('Wren, place 1 of 3');
    await waitFor(() => expect(storedRows(t)).toEqual([[t.wren], [t.ash], [pell]]));
    expect(moves()).toHaveLength(2);
    expect(listed(list)).toEqual(['Wren', 'Ash', 'Pell']);
    await user.click(within(list).getByRole('button', { name: 'Move Wren back' }));
    await waitFor(() => expect(storedRows(t)).toEqual([[t.ash], [t.wren], [pell]]));
  });

  // Purpose (hard rule 10): the first row's up and the last row's down look unavailable, stay tappable and say why in a
  // line in the list; nothing is sent.
  it('the ends say why they cannot move, and send nothing', async () => {
    const t = table();
    show(t, 'sam');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit marching order' }));
    const list = await screen.findByRole('dialog', { name: 'Marching order' });
    const up = within(list).getByRole('button', { name: 'Move Ash forward' });
    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(up.hasAttribute('disabled')).toBe(false);
    await user.click(up);
    expect(within(list).getByText('Ash is already at the front.')).toBeTruthy();
    await user.click(within(list).getByRole('button', { name: 'Move Wren back' }));
    expect(within(list).getByText('Wren is already at the rear.')).toBeTruthy();
    expect(within(list).queryByText('Ash is already at the front.')).toBeNull();
    expect(within(list).getByRole('button', { name: 'Move Ash back' }).getAttribute('aria-disabled')).toBe('false');
    expect(moves()).toHaveLength(0);
  });
});

describe('a tap on a circle', () => {
  // Purpose (SB12, SB17): where this viewer has a Player tab to open for a marcher the tap opens it, with no pop-up, and
  // the label says so; anyone else's opens their summary.
  it('opens the Player tab where there is one to open, else the summary', async () => {
    const t = table();
    const opened = vi.fn();
    show(t, 'sam', { openTab: (m) => (m.id === t.wren ? () => opened(m.id) : null) });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, 7 of 12 hit points. Open your character' }));
    expect(opened).toHaveBeenCalledExactlyOnceWith(t.wren);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ash, 9 of 12 hit points. Details' }));
    expect(await screen.findByRole('dialog', { name: 'Ash' })).toBeTruthy();
    expect(opened).toHaveBeenCalledOnce();
    cleanup();
    show(t, 'gm', { openTab: (m) => () => opened(m.id) });
    await user.click(await screen.findByRole('button', { name: 'Ash, 9 of 12 hit points. Open their character' }));
    expect(opened).toHaveBeenLastCalledWith(t.ash);
  });
});

describe('the circles', () => {
  // Circles only (#1128): each circle's label says its hit points by "Show each other's HP"; the circle shows its initials alone.
  it("says each character's hit points in their circle's label; with Show each other's HP off a player hears only their own", async () => {
    const t = table();
    const first = show(t, 'sam');
    expect(await screen.findByRole('button', { name: 'Ash, 9 of 12 hit points. Details' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wren, 7 of 12 hit points. Details' })).toBeTruthy();
    first.unmount();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { playersSeeHp: false };
    const second = show(t, 'sam');
    const ash = await screen.findByRole('button', { name: 'Ash. Details' });
    expect(ash.textContent).toBe('A');
    expect(screen.getByRole('button', { name: 'Wren, 7 of 12 hit points. Details' }).textContent).toBe('W');
    second.unmount();
    // The GM always sees them.
    show(t, 'gm');
    expect(await screen.findByRole('button', { name: 'Ash, 9 of 12 hit points. Details' })).toBeTruthy();
  });

  /** Each circle's mark by its letter: the mark's class, or null with none. */
  const marks = () =>
    Object.fromEntries(
      [...document.querySelectorAll('.party-circle')].map((c) => [c.textContent, /party-circle__hurt--(\w+)/.exec(c.querySelector('.party-circle__hurt')?.className ?? '')?.[1] ?? null]),
    );
  /** Invented rules that mark Down at 0, Wren at exactly half, Ash at 0. */
  const hurtTable = () => {
    const t = table();
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: t.gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
    world.tables.library_entries.push({ id: 'entry-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', death: { at: 0 } } });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: t.campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
    Object.assign(world.tables.actors.find((a) => a.id === t.wren)!, { hp_current: 6 });
    Object.assign(world.tables.actors.find((a) => a.id === t.ash)!, { hp_current: 0 });
    return t;
  };

  // Purpose (#1284; mmo-1, mmo-2, mmo-5): a skull on who is down by the rules, a drop on who is at half or less, and the
  // words after the name for a screen reader; for the GM, and for a player who sees each other's hit points.
  it('marks who is down and who is at half or less, for those who see the hit points', async () => {
    const t = hurtTable();
    for (const who of ['gm', 'sam'] as const) {
      const page = show(t, who);
      expect(await screen.findByRole('button', { name: 'Ash, down, 0 of 12 hit points. Details' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Wren, half or less, 6 of 12 hit points. Details' })).toBeTruthy();
      expect(marks()).toEqual({ A: 'down', W: 'half' });
      page.unmount();
    }
  });

  // Purpose (#1284; mmo-3; hard rule 5): with Show each other's HP off, a player's screen has no mark and no word of
  // another's, not even out of sight, in every part of the page; their own mark stays, and the GM keeps both.
  it("with Show each other's HP off, a player's screen holds no mark and no word of another's hit points", async () => {
    const t = hurtTable();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { playersSeeHp: false };
    const sams = show(t, 'sam');
    await screen.findByRole('button', { name: 'Wren, half or less, 6 of 12 hit points. Details' });
    const ash = screen.getByRole('button', { name: 'Ash. Details' });
    expect(ash.outerHTML).not.toMatch(/hurt|down|half|skull|hit points/i);
    expect(document.body.innerHTML).not.toMatch(/\bdown\b|skull/i);
    expect(marks()).toEqual({ A: null, W: 'half' });
    sams.unmount();
    const jos = show(t, 'jo');
    await screen.findByRole('button', { name: 'Ash, down, 0 of 12 hit points. Details' });
    expect(screen.getByRole('button', { name: 'Wren. Details' })).toBeTruthy();
    expect(marks()).toEqual({ A: 'down', W: null });
    jos.unmount();
    show(t, 'gm');
    await screen.findByRole('button', { name: 'Ash, down, 0 of 12 hit points. Details' });
    expect(marks()).toEqual({ A: 'down', W: 'half' });
  });

  // Purpose (mmo-6): rules that name no mark for down put a skull on nobody; the drop still shows, at 0 too.
  it('with no mark for down in the rules, no skull: the drop alone', async () => {
    const t = hurtTable();
    world.tables.library_entries.find((e) => e.id === 'entry-rules')!.data = { id: 'fen-rules', name: 'Fen rules' };
    show(t, 'gm');
    await screen.findByRole('button', { name: 'Ash, half or less, 0 of 12 hit points. Details' });
    expect(marks()).toEqual({ A: 'half', W: 'half' });
  });

  // "Show each other's HP" hides on screen only until M6's HP table (docs/03, docs/04): the documented state, not a new gap.
  it.todo("the database sends a player another character's hit points only where Show each other's HP is on (needs M6's own HP table: today every member reads them)");

  // Purpose (97-P1; ds-12): the player's own circle has the ring, no "You" tag; the GM's Scene rings nobody, and his view
  // as a player rings that player's.
  it('rings the player\'s own circle, with no "You" tag, and none on the GM\'s Scene', async () => {
    const t = table();
    const ringed = () => screen.getAllByRole('button', { name: /hit points/ }).filter((b) => b.classList.contains('party-circle--you')).map((b) => b.textContent);
    show(t, 'sam');
    const wren = await screen.findByRole('button', { name: /^Wren/ });
    expect(wren.textContent).toBe('W');
    expect(ringed()).toEqual(['W']);
    cleanup();
    show(t, 'gm');
    await screen.findByRole('button', { name: /^Wren/ });
    expect(ringed()).toEqual([]);
    cleanup();
    show(t, 'gm', { player: t.jo });
    await screen.findByRole('button', { name: /^Wren/ });
    expect(ringed()).toEqual(['A']);
  });

  // Circles only (#1128, point 1): the lit circle keeps its ring and flame; the light's words are in its label, nowhere on the card (97-G1).
  it("says a lit light in its circle's label, with the ring and flame, and no line on the card", async () => {
    const t = table();
    await lightWren(t);
    show(t, 'gm');
    const wren = await screen.findByRole('button', { name: /^Wren, Rushlight lit/ });
    expect(wren.textContent).toBe('W');
    expect(wren.querySelector('.party-circle__ring')).not.toBeNull();
    expect(wren.querySelector('.party-circle__badge')).not.toBeNull();
    expect(screen.queryByText(/light lit/)).toBeNull();
    expect(screen.queryByText(/^No light$/)).toBeNull();
  });

  it('a character whose hit points are not set: the label says "not set", and the overview shows "—" of the most, not 0', async () => {
    const t = table();
    Object.assign(world.tables.actors.find((a) => a.id === t.ash)!, { hp_current: null, hp_max: 12 });
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ash, not set of 12 hit points. Details' }));
    let card = await screen.findByRole('dialog', { name: 'Ash' });
    expect(within(card).getByText('— / 12')).toBeTruthy();
    expect(within(card).queryByText('0 / 12')).toBeNull();
    cleanup();
    // The summary, a player's, the same way.
    show(t, 'sam');
    await user.click(await screen.findByRole('button', { name: 'Ash, not set of 12 hit points. Details' }));
    card = await screen.findByRole('dialog', { name: 'Ash' });
    expect(within(card).getByText('Hit points').parentElement!.textContent).toBe('Hit points— of 12');
  });

  // Purpose (#1128, points 2 and 3): the GM's overview has the hit points and their bar, whatever "Show each other's HP"
  // says to the players.
  it("the GM's tap opens the overview with the bar, whatever the players may see", async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { playersSeeHp: false };
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Wren, 7 of 12 hit points. Details' }));
    const card = await screen.findByRole('dialog', { name: 'Wren' });
    expect(within(card).getByText('7 / 12')).toBeTruthy();
    expect(card.querySelectorAll('.hp-bar__segment')).toHaveLength(12);
  });
});

describe("the caller's banner on today's card", () => {
  // The caller's banner (mc-76; page 04 C3, C5, C8), kept in the campaign's settings (the lead, 2026-11-14). The banner
  // shows the caller, so no toast; the log's Undo puts the one before back (92-7; #1342).
  it('the GM presses the banner, picks the caller from the circles at once with no toast, and the log’s Undo puts the one before back', async () => {
    const t = table();
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Caller: No caller. Change the caller' }));
    const choose = screen.getByRole('group', { name: 'Choose the caller' });
    expect(within(choose).getByRole('button', { name: 'No caller, the caller now' })).toBeTruthy();
    await user.click(within(choose).getByRole('button', { name: 'Wren' }));
    expect(await screen.findByRole('button', { name: 'Caller: Wren. Change the caller' })).toBeTruthy();
    expect(screen.queryByText('Wren is the caller')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull();
    expect((world.tables.campaigns.find((c) => c.id === t.campaign)!.settings as { caller?: string }).caller).toBe(t.wren);
    expect(world.tables.events.some((e) => e.type === 'campaign.update')).toBe(true);
    expect((await undoNewestFromLog(world, t.users.gm, t.campaign, 'campaign.update')).ok).toBe(true);
    expect((world.tables.campaigns.find((c) => c.id === t.campaign)!.settings as { caller?: string } | null)?.caller).toBeUndefined();
  });

  // Purpose (92-7; #1342): "No caller" clears it with no toast; the banner says it.
  it('the pop-up marks the caller now, "No caller" clears it with no toast, and ✕ closes it with nothing changed', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.ash };
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Caller: Ash. Change the caller' }));
    let choose = screen.getByRole('group', { name: 'Choose the caller' });
    expect(within(choose).getByRole('button', { name: 'Ash, the caller now' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull();
    expect((world.tables.campaigns.find((c) => c.id === t.campaign)!.settings as { caller?: string }).caller).toBe(t.ash);
    await user.click(screen.getByRole('button', { name: 'Caller: Ash. Change the caller' }));
    choose = screen.getByRole('group', { name: 'Choose the caller' });
    await user.click(within(choose).getByRole('button', { name: 'No caller' }));
    expect(await screen.findByRole('button', { name: 'Caller: No caller. Change the caller' })).toBeTruthy();
    expect(screen.queryByText('No caller now')).toBeNull();
    await waitFor(() => expect((world.tables.campaigns.find((c) => c.id === t.campaign)!.settings as { caller?: string | null }).caller).toBeNull());
  });

  it('picking the caller who is already the caller writes nothing', async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.wren };
    show(t, 'gm');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Caller: Wren. Change the caller' }));
    await user.click(within(screen.getByRole('group', { name: 'Choose the caller' })).getByRole('button', { name: 'Wren, the caller now' }));
    expect(screen.queryByRole('group', { name: 'Choose the caller' })).toBeNull();
    expect(world.tables.events.some((e) => e.type === 'campaign.update')).toBe(false);
  });

  // Purpose (pp93-2; GP4 #1388; 97-G1): on the GM's place page the card has no caller banner (the Caller tile heads the
  // column); nowhere has it a heading, numbers or direction words; a player's keeps its banner.
  it("the GM's place page card has no caller banner; a player's keeps it; neither has words of its own", async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.wren };
    show(t, 'gm', { callerApart: true });
    await screen.findByRole('button', { name: /^Wren/ });
    const card = screen.getByRole('region', { name: 'Marching order' });
    expect(within(card).getByRole('heading', { name: 'Marching order' }).className).toBe('visually-hidden');
    expect(within(card).queryByText(/^\d$|Front|Rear/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Caller:/ })).toBeNull();
    cleanup();
    show(t, 'sam');
    expect(await screen.findByRole('button', { name: 'Caller: Wren. Change the caller' })).toBeTruthy();
  });

  it("a player sees the same banner; their press says the GM changes the caller, and nothing is written", async () => {
    const t = table();
    world.tables.campaigns.find((c) => c.id === t.campaign)!.settings = { caller: t.wren };
    show(t, 'jo');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Caller: Wren. Change the caller' }));
    expect(await screen.findByText('The GM chooses the caller in this campaign.')).toBeTruthy();
    expect(world.tables.events.some((e) => e.type === 'campaign.update')).toBe(false);
  });
});
