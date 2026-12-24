// @vitest-environment jsdom
// The party's groups on Scene (M5 step 8; ruled 2026-10-30, DG14 and DG8), clicked through against the stand-in
// database. Invented characters.
//   With no split, the GM sees the one marching order, and a player the same circles front to back (S12; no "You" tag).
//   Split the party: the GM's alone (#1688; reading 9 of the scene-build spec); it happens at once with no toast (the
//   groups show it; the log's Undo, 92-7, #1342); a character's hireling goes with them; a player's marching order then
//   shows their own group only.
//   The GM switches which group is in focus and sees that group's order, holding only its characters.
//   Join up with two groups: one tap, the party is together again, no toast (the log's Undo puts the split back).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { moveInList } from '../testing/marchingList.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { useEffect } from 'react';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => cleanup());

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  const moss = world.addCharacter(campaign, 'Moss', { ownerId: jo });
  // Sam's hireling, a lantern bearer.
  const bree = world.addCharacter(campaign, 'Bree the Lantern Bearer', { ownerId: sam });
  world.tables.actors.find((a) => a.id === bree)!.kind = 'hireling';
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    jo: { id: jo, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  return { gm, sam, jo, campaign, wren, ash, moss, bree, users };
}

function show(t: ReturnType<typeof table>, who: 'gm' | 'sam' | 'jo') {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} />
    </ToastHost>,
  );
}

const rowsShown = () =>
  within(screen.getByRole('list', { name: 'Marching order, front to back' }))
    .getAllByRole('listitem')
    // Each circle's name: the start of what a screen reader hears (S12: circles for the GM and the players alike).
    .map((row) => within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label')?.split(/[,.]/)[0]));
const groupOf = (id: string) => world.tables.party_group_members.find((m) => m.actor_id === id)?.group_number;

describe('party groups on Scene', () => {
  it('with no split: the GM sees the one order; a player sees the same circles front to back, with no "You" tag', async () => {
    const t = table();
    const gmView = show(t, 'gm');
    await waitFor(() => expect(rowsShown()).toEqual([['Ash'], ['Bree the Lantern Bearer'], ['Moss'], ['Wren']]));
    expect(screen.queryByRole('group', { name: 'Group in focus' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Marching order' })).toBeTruthy();
    gmView.unmount();
    show(t, 'sam');
    await waitFor(() => expect(rowsShown()).toEqual([['Ash'], ['Bree the Lantern Bearer'], ['Moss'], ['Wren']]));
    expect(screen.getByRole('region', { name: 'Marching order' })).toBeTruthy();
    expect(screen.queryByText(/\byou\b/i)).toBeNull();
  });

  // Purpose (#1688, SB14 reading 9): splitting the party is the GM's: the players' page has no "Split party".
  it('a player’s page has no "Split party"', async () => {
    show(table(), 'sam');
    expect(await screen.findByRole('region', { name: 'Marching order' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Split party|Change groups|Join up/ })).toBeNull();
  });

  // Purpose: the GM splits a character off in the dialog; their hireling follows, with no toast and the log's Undo; the
  // player's own marching order then shows their own group alone, with who is elsewhere (PL6).
  it('Split the party: the GM splits a character off (their hireling follows), with no toast and the log’s Undo', async () => {
    const t = table();
    const gmView = show(t, 'gm');
    const user = userEvent.setup();
    // ic-4 (S17): the button reads "Split party" with the parting arrows, as a stacked button.
    const splitButton = await screen.findByRole('button', { name: 'Split party' });
    expect(splitButton.className).toContain('stacked-button');
    expect(splitButton.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['split-arrows'].d);
    await user.click(splitButton);
    const dialog = await screen.findByRole('dialog', { name: 'Split the party' });
    const wrens = within(dialog).getByRole('group', { name: "Wren’s group" });
    expect(within(wrens).getByRole('button', { name: '✓ Group 1' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(wrens).getByRole('button', { name: 'New group' }));
    await waitFor(() => expect(groupOf(t.wren)).toBe(2));
    expect(screen.queryByText('Wren is in Group 2')).toBeNull();
    expect(groupOf(t.bree)).toBe(2);
    expect(groupOf(t.ash)).toBe(1);
    expect(world.tables.events.some((e) => e.type === 'party.chooseGroup')).toBe(true);
    // The log's Undo; then the split again.
    expect((await undoNewestFromLog(world, t.users.gm, t.campaign, 'party.chooseGroup')).ok).toBe(true);
    await waitFor(() => expect(groupOf(t.wren)).toBe(1));
    expect(groupOf(t.bree)).toBe(1);
    await user.click(within(wrens).getByRole('button', { name: 'New group' }));
    await waitFor(() => expect(groupOf(t.wren)).toBe(2));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    gmView.unmount();
    show(t, 'sam');
    // Sam's marching order now shows their own group only, with who is elsewhere (PL6).
    expect(await screen.findByText('Your group. Ash and Moss are elsewhere.')).toBeTruthy();
    await waitFor(() => expect(rowsShown()).toEqual([['Bree the Lantern Bearer'], ['Wren']]));
  });

  it("the GM switches which group is in focus and sees only that group's order; Join up brings them together, with no toast and the log's Undo", async () => {
    const t = table();
    world.signInAs(t.jo);
    await world.db.rpc('choose_party_group', { actor: t.ash });
    show(t, 'gm');
    const user = userEvent.setup();
    const focus = await screen.findByRole('group', { name: 'Group in focus' });
    await waitFor(() => expect(rowsShown()).toEqual([['Bree the Lantern Bearer'], ['Moss'], ['Wren']]));
    await user.click(within(focus).getByRole('button', { name: 'Group 2, 1' }));
    await waitFor(() => expect(rowsShown()).toEqual([['Ash']]));
    expect(screen.getByRole('region', { name: 'Marching order: Group 2' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Join up' }));
    await waitFor(() => expect(groupOf(t.ash)).toBe(1));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Group in focus' })).toBeNull());
    expect(screen.queryByText('Joined up: the party is together again')).toBeNull();
    expect((await undoNewestFromLog(world, t.users.gm, t.campaign, 'party.joinUp')).ok).toBe(true);
    await waitFor(() => expect(groupOf(t.ash)).toBe(2));
  });

  // Purpose (S17; la-4, #1121 held for the level-up loop, #1330): once the party is split, "Change groups" with the
  // parting arrows and "Join up" with its icon are one button group, each icon at the left of its word; both are there to tap.
  it('split: Change groups and Join up are one button group, each with its icon', async () => {
    const t = table();
    world.signInAs(t.jo);
    await world.db.rpc('choose_party_group', { actor: t.ash });
    show(t, 'gm');
    const change = await screen.findByRole('button', { name: 'Change groups' });
    expect(screen.queryByRole('button', { name: 'Split party' })).toBeNull();
    expect(change.parentElement!.className).toContain('button-group');
    expect(change.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['split-arrows'].d);
    const join = screen.getByRole('button', { name: 'Join up' });
    expect(join.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.campfire.d);
    expect(join.hasAttribute('disabled')).toBe(false);
    expect(change.hasAttribute('disabled')).toBe(false);
    expect(change.parentElement).toBe(join.parentElement);
    await userEvent.setup().click(change);
    expect(await screen.findByRole('dialog', { name: 'Split the party' })).toBeTruthy();
  });

  // Purpose (92-7; #1342): the move shows in the rows, with no toast.
  it('moving a group order holds only its own characters, with no toast, and a split-off order keeps its own moves', async () => {
    const t = table();
    world.signInAs(t.jo);
    await world.db.rpc('choose_party_group', { actor: t.ash });
    await world.db.rpc('choose_party_group', { actor: t.moss, to_group: 2 });
    show(t, 'jo');
    const user = userEvent.setup();
    expect(await screen.findByText(/^Your group\. .*Wren.* elsewhere\.$/)).toBeTruthy();
    await moveInList(user, 'Moss', 'forward');
    await waitFor(() => expect(world.tables.marching_orders.find((m) => m.campaign_id === t.campaign && m.group_number === 2)?.rows).toEqual([[t.moss], [t.ash]]));
    expect(screen.queryByText('Moved Moss to the front')).toBeNull();
    // The party's own order is untouched.
    expect(world.tables.marching_orders.find((m) => m.campaign_id === t.campaign && m.group_number === 1)?.rows).toEqual([]);
  });
});

describe('the lead above the groups (nfg-depart-closes)', () => {
  // Purpose: the GM's lead (Scene's time part, with its open Depart sheet) is drawn while the groups load and stays
  // the same part once they arrive, so a sheet opened during the read is not closed by the read landing (Home One's
  // WebKit run of departGrid on notices-for-the-gm: the sheet closed on a slow machine).
  it('keeps the lead mounted across the groups loading and arriving', async () => {
    const t = table();
    world.signInAs(t.gm);
    const mounts: string[] = [];
    function Lead() {
      useEffect(() => {
        mounts.push('mounted');
      }, []);
      return <p>The time part</p>;
    }
    const campaign = { id: t.campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
    render(
      <ToastHost>
        <PartyGroups db={world.db} user={t.users.gm} campaign={campaign} lead={<Lead />} />
      </ToastHost>,
    );
    // Drawn while the groups still load.
    expect(screen.getByText('The time part')).toBeTruthy();
    expect(screen.getByLabelText('Loading the marching order')).toBeTruthy();
    await waitFor(() => expect(rowsShown()).toEqual([['Ash'], ['Bree the Lantern Bearer'], ['Moss'], ['Wren']]));
    expect(screen.getByText('The time part')).toBeTruthy();
    expect(mounts).toEqual(['mounted']);
  });
});
