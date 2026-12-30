// @vitest-environment jsdom
// The GM removes a player on the Players page (#2453; the pictures remove-player-1-tablet and remove-player-2-no-character,
// approved 2026-12-29), on the stand-in database. Invented names.
//   Purpose:
//   1. "Remove player" ends the ⋯ of each of a player's rows: a character's, one with no character yet, and one that was
//      sent back. The GM's own character has none, and a retired campaign has none.
//   2. The question says what happens: who goes, which characters stay (one, or several in the plural), and the toggle
//      only while an invite link is open. Cancel changes nothing.
//   3. Remove player ends the membership, the character's row says "Yours", the link closes (or stays open with the
//      toggle off), and the toast says so. Its Undo and the log's Undo leave the same: the player, their character and
//      the link are back.
//      A removal with no toggle shown counts as one that closes the links: Joe's keeps the link that Sam's closed shut.
//      The character stays in its party under Parties, where the GM can move it.
//   4. A refusal stands in the pop-up, which stays open.
//   5. A removed player's archived character is under Archived characters as the GM's own, and Restore works there.
//   6. A removed player's waiting and sent-back characters are not on the page, nor in the count on the Players tab.
//   7. The removed player's own open page empties without a reload ("You can no longer see this."), on the Player, Scene
//      and Pack tabs, with the log open, and while making a character; the device's copy of the campaign goes.
//   8. While making a character, the page stays when somebody else is removed.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { removePlayer } from '../core/campaignCommands.ts';
import { runCommand } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { registerStoreCopy } from '../core/storeCopy.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { memoryStoreCopy, type MemoryStoreCopy } from '../testing/memoryStoreCopy.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let joe: string;
let campaign: string;
let wren: string;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@heron.example', 'Priya');
  sam = world.addPerson('sam@heron.example', 'Sam');
  joe = world.addPerson('joe@heron.example', 'Joe');
  campaign = world.addCampaign('The Heron Road', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, joe, 'player');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;
const actor = (id: string) => world.tables.actors.find((a) => a.id === id)!;
const isIn = (person: string) => world.tables.members.some((m) => m.campaign_id === campaign && m.user_id === person);
const link = () => world.tables.invites.find((i) => i.code === 'HERON-1')!;

async function openPlayers(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Heron Road/ }));
  await openTab(user, /^Players/);
  await screen.findByRole('heading', { name: 'Players' });
  return user;
}

/** Opens the ⋯ of this row and gives its items' words. */
async function menuOf(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: `More for ${name}` }));
  const menu = document.querySelector('.more-menu__panel') as HTMLElement;
  return within(menu).getAllByRole('button').map((b) => b.textContent);
}

/** Taps Remove player in the ⋯ of this row, and gives the pop-up. */
async function ask(user: User, row: string, player: string) {
  await menuOf(user, row);
  await user.click(screen.getByRole('button', { name: 'Remove player' }));
  return within(await screen.findByRole('dialog', { name: `Remove ${player}?` }));
}

describe('the GM removes a player', () => {
  it('Remove player ends the ⋯ of each of a player’s rows, and never of the GM’s own character', async () => {
    world.addCharacter(campaign, 'Moss', { ownerId: joe, approval: 'rejected' });
    const robin = world.addPerson('robin@heron.example', 'Robin');
    world.addMember(campaign, robin, 'player');
    world.addCharacter(campaign, 'Ash');
    const user = await openPlayers();
    expect(await menuOf(user, 'Wren')).toEqual(['Edit', 'Give to a player', 'Remove character', 'Remove player']);
    await user.keyboard('{Escape}');
    expect(await menuOf(user, 'Moss')).toEqual(['Remove player']);
    await user.keyboard('{Escape}');
    expect(await menuOf(user, 'Robin')).toEqual(['Remove player']);
    await user.keyboard('{Escape}');
    expect(await menuOf(user, 'Ash')).toEqual(['Edit', 'Give to a player', 'Remove character']);
  });

  it('a retired campaign has no Remove player, and no empty ⋯', async () => {
    world.tables.campaigns.find((c) => c.id === campaign)!.retired_at = '2026-12-01T10:00:00Z';
    const user = await openPlayers();
    expect(await menuOf(user, 'Wren')).toEqual(['Edit', 'Give to a player', 'Remove character']);
    expect(screen.queryByRole('button', { name: 'More for Joe' })).toBeNull();
  });

  it('the question names what stays, in the plural for two, and has the toggle only while a link is open; Cancel changes nothing', async () => {
    world.addCharacter(campaign, 'Ash', { ownerId: sam });
    const user = await openPlayers();
    let popUp = await ask(user, 'Joe', 'Joe');
    expect(popUp.getByText('Joe can no longer open this campaign.')).toBeTruthy();
    expect(popUp.queryByText(/in the party/)).toBeNull();
    expect(popUp.queryByRole('switch')).toBeNull();
    await user.click(popUp.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isIn(joe)).toBe(true);
    cleanup();
    world.addInvite(campaign, 'HERON-1');
    const again = await openPlayers();
    popUp = await ask(again, 'Wren', 'Sam');
    expect(popUp.getByText(/^(Wren and Ash|Ash and Wren) stay in the party and become yours\.$/)).toBeTruthy();
    expect(popUp.getByRole('switch', { name: 'Deactivate the invite link' }).getAttribute('aria-checked')).toBe('true');
    expect(popUp.getByText('While the link is open, Sam can join again.')).toBeTruthy();
  });

  it.each(['the toast', 'the log'] as const)('removes the player, and the Undo of %s brings back the player, the character and the link', async (door) => {
    world.addInvite(campaign, 'HERON-1');
    const user = await openPlayers();
    const popUp = await ask(user, 'Wren', 'Sam');
    expect(popUp.getByText('Wren stays in the party and becomes yours.')).toBeTruthy();
    await user.click(popUp.getByRole('button', { name: 'Remove player' }));
    const toast = (await screen.findByText('Sam was removed.')).closest('.toast') as HTMLElement;
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isIn(sam)).toBe(false);
    expect([actor(wren).owner_type, link().status]).toEqual(['gm', 'revoked']);
    const row = () => screen.getByRole('button', { name: 'View Wren’s sheet' }).closest('li') as HTMLElement;
    await waitFor(() => expect(within(row()).getByText('Yours')).toBeTruthy());
    if (door === 'the toast') await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    else {
      await user.click(screen.getAllByRole('button', { name: 'Menu' })[0]!);
      await user.click(await screen.findByRole('button', { name: 'Log' }));
      await user.click(await screen.findByRole('button', { name: /^You removed Sam\./ }));
      await user.click(await screen.findByRole('button', { name: /^Undo: You removed Sam\./ }));
    }
    await waitFor(() => expect(isIn(sam)).toBe(true));
    expect([actor(wren).owner_user_id, link().status]).toEqual([sam, 'pending']);
    if (door === 'the toast') await waitFor(() => expect(within(row()).getByText(/^Sam, joined /)).toBeTruthy());
  });

  it('the character stays in its party: the party names it, offers no Delete, and the GM can move it', async () => {
    world.tables.companies.push({ id: 'company-heron', campaign_id: campaign, name: 'The Heron Company' });
    actor(wren).company_id = 'company-heron';
    const user = await openPlayers();
    const party = async () => (await screen.findByText('The Heron Company', { selector: '.gm__row-name' })).closest('li') as HTMLElement;
    expect(within(await party()).getByText('Wren')).toBeTruthy();
    await user.click((await ask(user, 'Wren', 'Sam')).getByRole('button', { name: 'Remove player' }));
    await screen.findByText('Sam was removed.');
    const field = () => screen.getByRole('combobox', { name: 'Party for Wren' });
    await waitFor(() => expect(within(field().closest('li') as HTMLElement).getByText('Yours')).toBeTruthy());
    expect(within(await party()).getByText('Wren')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete The Heron Company' })).toBeNull();
    await user.selectOptions(field(), 'No party');
    await waitFor(() => expect(actor(wren).company_id).toBeNull());
    expect(await screen.findByRole('button', { name: 'Delete The Heron Company' })).toBeTruthy();
  });

  it('with the toggle off, the link stays open', async () => {
    world.addInvite(campaign, 'HERON-1');
    const user = await openPlayers();
    const popUp = await ask(user, 'Joe', 'Joe');
    await user.click(popUp.getByRole('switch', { name: 'Deactivate the invite link' }));
    await user.click(popUp.getByRole('button', { name: 'Remove player' }));
    await screen.findByText('Joe was removed.');
    expect([isIn(joe), link().status]).toEqual([false, 'pending']);
  });

  it('with no link open there is no toggle, and the Undo of an earlier removal then opens no old link', async () => {
    world.addInvite(campaign, 'HERON-1');
    const user = await openPlayers();
    await user.click((await ask(user, 'Wren', 'Sam')).getByRole('button', { name: 'Remove player' }));
    await screen.findByText('Sam was removed.');
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Open invites' })).toBeNull());
    const popUp = await ask(user, 'Joe', 'Joe');
    expect(popUp.queryByRole('switch')).toBeNull();
    await user.click(popUp.getByRole('button', { name: 'Remove player' }));
    await screen.findByText('Joe was removed.');
    await user.click(screen.getAllByRole('button', { name: 'Menu' })[0]!);
    await user.click(await screen.findByRole('button', { name: 'Log' }));
    await user.click(await screen.findByRole('button', { name: /^You removed Sam\./ }));
    await user.click(await screen.findByRole('button', { name: /^Undo: You removed Sam\./ }));
    await waitFor(() => expect(isIn(sam)).toBe(true));
    expect([isIn(joe), link().status]).toEqual([false, 'revoked']);
  });

  it('a refusal stands in the pop-up, which stays open', async () => {
    const user = await openPlayers();
    const popUp = await ask(user, 'Joe', 'Joe');
    // Another of the GM's devices was first.
    const first = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, removePlayer, { campaignId: campaign, userId: joe, closeLinks: false });
    expect(first.ok).toBe(true);
    await user.click(popUp.getByRole('button', { name: 'Remove player' }));
    expect((await popUp.findByRole('alert')).textContent).toBe('That player was already removed.');
    expect(screen.getByRole('dialog', { name: 'Remove Joe?' })).toBeTruthy();
    expect(screen.queryByText('Joe was removed.')).toBeNull();
  });

  it('a removed player’s archived character is under Archived characters as the GM’s, with Restore', async () => {
    const fern = world.addCharacter(campaign, 'Fern', { ownerId: sam });
    actor(fern).status = 'archived';
    const user = await openPlayers();
    await user.click((await ask(user, 'Wren', 'Sam')).getByRole('button', { name: 'Remove player' }));
    await screen.findByText('Sam was removed.');
    const archived = () => screen.getByRole('heading', { name: 'Archived characters' }).nextElementSibling as HTMLElement;
    await waitFor(() => expect(within(archived()).getByText(/^Yours, level/)).toBeTruthy());
    await user.click(within(archived()).getByRole('button', { name: /Restore/ }));
    await screen.findByRole('button', { name: 'More for Fern' });
    // It has no player who could make it active, so the toast names none.
    expect(await screen.findByText('Fern is back in the campaign.')).toBeTruthy();
    expect(actor(fern)).toMatchObject({ status: 'active', owner_type: 'gm' });
  });

  it('a removed player’s waiting and sent-back characters are not on the page, nor in the Players tab’s count', async () => {
    const hollis = world.addCharacter(campaign, 'Hollis', { ownerId: sam, approval: 'pending' });
    world.addCharacter(campaign, 'Moss', { ownerId: sam, approval: 'rejected' });
    const user = await openPlayers();
    expect(screen.getByRole('group', { name: 'New character waiting: Hollis' })).toBeTruthy();
    await screen.findByRole('button', { name: 'Notices, 1 waiting' });
    await user.click((await ask(user, 'Wren', 'Sam')).getByRole('button', { name: 'Remove player' }));
    await screen.findByText('Sam was removed.');
    await waitFor(() => expect(screen.queryByText(/Hollis/)).toBeNull());
    expect(screen.queryByText(/Moss/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Waiting for approval' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Notices, \d+ waiting$/ })).toBeNull();
    // Kept as it is, for if they join again.
    expect(actor(hollis)).toMatchObject({ owner_user_id: sam, approval: 'pending' });
  });
});

describe('the removed player’s open page', () => {
  let copy: MemoryStoreCopy;
  let put: () => void;
  beforeEach(() => {
    copy = memoryStoreCopy();
    put = registerStoreCopy(copy);
  });
  afterEach(() => put());

  /** On the GM's own device, meanwhile: the session of Sam's open page is put back at once. */
  const removed = (person: string) =>
    act(async () => {
      world.signInAs(gm);
      const user = (await loadCurrentUser(world.db))!;
      const result = await runCommand(registry, world.db, user, removePlayer, { campaignId: campaign, userId: person, closeLinks: true });
      expect(result.ok).toBe(true);
      world.signInAs(sam);
    });
  // Sam's own: a GM's page of an earlier test can still write its last answer.
  const copied = () => [...copy.records.values()].filter((r) => r.campaignId === campaign && r.userId === sam);

  async function openAs(person: string): Promise<User> {
    world.signInAs(person);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Heron Road/ }));
    return user;
  }

  it.each(['Player', 'Scene', 'Pack', 'the log'] as const)('empties without a reload, and the device copy goes (%s)', async (where) => {
    const user = await openAs(sam);
    await screen.findByRole('region', { name: 'Vitals' });
    if (where === 'the log') {
      await user.click(screen.getAllByRole('button', { name: 'Menu' })[0]!);
      await user.click(await screen.findByRole('button', { name: 'Log' }));
      await screen.findByRole('dialog', { name: 'Log' });
    } else if (where !== 'Player') await openTab(user, new RegExp(`^${where}\\b`));
    await waitFor(() => expect(copied().length).toBeGreaterThan(0), { timeout: 4000 });
    await removed(sam);
    expect(await screen.findByText('You can no longer see this.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'See your campaigns' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Log' })).toBeNull());
    expect(screen.queryByText(/Wren|The Heron Road/)).toBeNull();
    await waitFor(() => expect(copied().map((r) => r.slice)).toEqual([]));
  });

  it('empties while making a character, and See your campaigns leads to a list without it', async () => {
    actor(wren).status = 'archived';
    world.tables.members.find((m) => m.user_id === sam)!.active_actor_id = null;
    const user = await openAs(sam);
    await user.click(await screen.findByRole('button', { name: 'Create your character' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Create your character' })).toBeNull());
    await copy.write({ userId: sam, campaignId: campaign, slice: 'scene_for_players', value: { kept: true }, tick: 1, savedAt: '2026-12-29T10:00:00Z' });
    // Somebody else goes: this page stays.
    await removed(joe);
    await act(async () => new Promise((done) => setTimeout(done, 400)));
    expect(screen.queryByText('You can no longer see this.')).toBeNull();
    await removed(sam);
    expect(await screen.findByText('You can no longer see this.')).toBeTruthy();
    await waitFor(() => expect(copied()).toEqual([]));
    await user.click(screen.getByRole('button', { name: 'See your campaigns' }));
    expect(await screen.findByRole('heading', { name: /Your campaigns/ })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /The Heron Road/ })).toBeNull());
  });
});
