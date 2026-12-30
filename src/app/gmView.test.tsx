// @vitest-environment jsdom
// The GM's view as the player, its row and its shell (page 32, M3a to M3d, M3j, M3k; approved 2026-11-21; rows C15a and
// C15b of plans/test-feedback-2026-11-19.md), on the stand-in database. Invented names.
//   Purpose:
//   1. A caster's row shows View sheet, Pack, Magic, Scene and ⋯ in that order; a character without a Magic tab shows
//      no Magic.
//   2. ⋯ holds Edit, Give to a player, Remove character and Remove player (#2453), and the row has no other Edit; Edit
//      opens the sheet's form, as the player's Edit does (⚑ 44), and Remove character opens today's panel.
//   3. An archived character keeps today's row; a sent-back one keeps today's row with ⋯ at its end (#2453), and View
//      sheet opens the full sheet (d5-22, ⚑ 43); a waiting one is no row.
//   4. The GM's own character has the same row; its view's band reads "Your view of Ash", with no logged line.
//   5. View sheet opens Wren's Player tab with the band "Sam's view of Wren" and its logged line; Pack, Magic and Scene
//      open on their tabs with the same band; "‹ Players" returns to the Players list from every tab.
//   6. Given to Robin while open, the band reads Robin's and the toast says "Wren is now Robin's."; removed while open,
//      the toast says "Wren left the campaign." and Players shows.
//   7. A read that fails shows "Couldn't load Wren's sheet." with Try again, and the way back still works.
//   8. Opening the view changes neither the tab the GM's own screen comes back to nor the one a player's device
//      restores.
//   9. On a phone the view's tab bar is Player, Scene, Pack, Magic and Log for a caster, four without Magic, and Log
//      opens the GM's own log.
//  10. The band's words, and whose a character is from the Players list (the pure parts).
//  11. A character removed from ⋯ and then restored comes back without its "Remove … from …?" panel open.
//  12. When the GM's own characters fail to read while the players read, the view on Ash stays open: no "Ash left the
//      campaign." toast.
//  13. When the view opens before it can tell whose Wren is, the first answer shows no toast ("Wren is now Sam's."):
//      the owner did not change.
//  14. Keyboard focus (audit fix 3): a door on the Players row puts focus on the view's heading, the character's name;
//      Enter on a row's ⋯ puts it on the menu's first item, and Escape puts it back on ⋯.
//  15. The GM's view of a Scene shows no "Recently" log lines: not a player's (⚑ 52, ruled 2026-11-24), nor his own
//      character's (#2312: they left every Scene).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { currentTab, openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { runCommand } from '../core/commands.ts';
import { whoseIs, type Player } from '../core/gmCampaign.ts';
import { archiveCharacter, reassignCharacter, toCharacterRef } from '../modules/characters/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { viewBandWords } from '../ui/ViewBand.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { keepPlaceForReload } from './placeOnReload.ts';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;
let tam: string;

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function windowOf(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const robin = world.addPerson('robin@lantern.example', 'Robin');
  campaign = world.addCampaign('The Reed Marches', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  tam = world.addCharacter(campaign, 'Tam', { ownerId: robin });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, robin, 'player', tam);
  // Invented setting rules, so the Player screen opens (and a prepared spell gives Wren a Magic tab: hasSpells).
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-fen', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules' } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }], uses_spent: {}, ac_override: null, form_id: null, version: 1 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

type User = ReturnType<typeof userEvent.setup>;
const actor = (id: string) => world.tables.actors.find((a) => a.id === id)!;
/** Each row's name as its View sheet button writes it (words rule 13), spelt out here rather than by the helper under test. */
const SHEET_OF: Record<string, string> = { Wren: 'Wren’s', Tam: 'Tam’s', Moss: 'Moss’', Ash: 'Ash’s' };
const rowOf = (name: string) => screen.getByRole('button', { name: `View ${SHEET_OF[name]} sheet` }).closest('li') as HTMLElement;
/** A row's buttons, ⋯ as "⋯". */
const buttonsOf = (row: HTMLElement) => within(row).getAllByRole('button').map((b) => (b.getAttribute('aria-label')?.startsWith('More for') ? '⋯' : b.textContent));
const band = () => screen.getByRole('note');

/** The read of the GM's own characters fails (no connection) while `on`; `failed` counts the failed reads. */
function gmReadsFail() {
  const reads = { on: true, failed: 0 };
  const from = world.db.from.bind(world.db);
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table as never) as unknown as { eq: (column: string, value: unknown) => unknown };
    if (table !== 'actors') return query;
    const eq = query.eq.bind(query);
    query.eq = (column, value) => {
      if (!reads.on || column !== 'owner_type' || value !== 'gm') return eq(column, value);
      reads.failed += 1;
      return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
    };
    return query;
  }) as unknown as typeof world.db.from);
  return reads;
}

async function openPlayers(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  await openTab(user, /^Players/);
  // The Magic door waits for the setting and the prepared spells.
  await screen.findByRole('button', { name: "Open Wren’s magic" });
  return user;
}

describe('the Players row (C15a; M3a, M3b)', () => {
  it("a caster's row is View sheet, Pack, Magic, Scene, ⋯; a character without a Magic tab has no Magic", async () => {
    await openPlayers();
    expect(buttonsOf(rowOf('Wren'))).toEqual(['View sheet', 'Pack', 'Magic', 'Scene', '⋯']);
    expect(buttonsOf(rowOf('Tam'))).toEqual(['View sheet', 'Pack', 'Scene', '⋯']);
    // The page's one accent stays "Invite a player".
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Invite a player' }).className).toContain('button-primary');
  });

  it('⋯ holds Edit, Give to a player, Remove character and Remove player, and the row has no other Edit; Edit opens the form', async () => {
    const user = await openPlayers();
    expect(within(rowOf('Wren')).queryByRole('button', { name: /Edit/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More for Wren' }));
    const menu = document.querySelector('.more-menu__panel') as HTMLElement;
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['Edit', 'Give to a player', 'Remove character', 'Remove player']);
    await user.click(within(menu).getByRole('button', { name: 'Edit' }));
    // The same Edit screen the player's Edit opens (⚑ 44): the sheet's form, its way back to Players.
    await screen.findByRole('form', { name: 'Edit Wren' });
    await user.click(screen.getByRole('button', { name: 'Back to Players' }));
    await screen.findByRole('button', { name: 'More for Wren' });
  });

  it('Remove character from ⋯ opens today’s panel; Cancel puts it away; Remove archives', async () => {
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: 'More for Tam' }));
    await user.click(screen.getByRole('button', { name: 'Remove character' }));
    const panel = await screen.findByRole('group', { name: 'Remove Tam' });
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Remove Tam' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More for Tam' }));
    await user.click(screen.getByRole('button', { name: 'Remove character' }));
    await user.click(within(await screen.findByRole('group', { name: 'Remove Tam' })).getByRole('button', { name: 'Remove' }));
    await screen.findByText(/Tam was removed from The Reed Marches/);
    expect(actor(tam).status).toBe('archived');
  });

  it('a character removed from ⋯ and then restored comes back without its Remove panel open', async () => {
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: 'More for Tam' }));
    await user.click(screen.getByRole('button', { name: 'Remove character' }));
    await user.click(within(await screen.findByRole('group', { name: 'Remove Tam' })).getByRole('button', { name: 'Remove' }));
    const archived = (await screen.findByRole('heading', { name: 'Archived characters' })).nextElementSibling as HTMLElement;
    await user.click(within(archived).getByRole('button', { name: /Restore/ }));
    await screen.findByRole('button', { name: 'More for Tam' });
    expect(screen.queryByRole('group', { name: 'Remove Tam' })).toBeNull();
  });

  // A waiting character is not a row on Players: only in Waiting for approval (M3a; pg32-match, 2026-11-21).
  it("an archived character keeps today's row; a sent-back one keeps today's with ⋯, View sheet opening the full sheet; a waiting one is no row", async () => {
    Object.assign(actor(tam), { status: 'archived' });
    world.addCharacter(campaign, 'Hollis', { ownerId: sam, approval: 'pending' });
    world.addCharacter(campaign, 'Moss', { ownerId: sam, approval: 'rejected' });
    const user = await openPlayers();
    const archived = (await screen.findByRole('heading', { name: 'Archived characters' })).nextElementSibling as HTMLElement;
    expect(within(archived).getAllByRole('button').map((b) => b.textContent)).toEqual(['Restore', 'Delete permanently']);
    expect(screen.queryByRole('button', { name: "View Hollis’ sheet" })).toBeNull();
    const approval = screen.getByRole('heading', { name: 'Waiting for approval' }).nextElementSibling as HTMLElement;
    expect(within(approval).getByRole('group', { name: 'New character waiting: Hollis' })).toBeTruthy();
    expect(within(rowOf('Moss')).getByText('Moss (sent back)')).toBeTruthy();
    expect(buttonsOf(rowOf('Moss'))).toEqual(['View sheet', 'Delete', '⋯']);
    await user.click(screen.getByRole('button', { name: "View Moss’ sheet" }));
    // The full sheet's page, not the view: no band.
    await screen.findByRole('button', { name: 'Back to Players' });
    expect(screen.queryByRole('note')).toBeNull();
  });

  // Purpose: the page has one main-color button (#2461): the first waiting character's Approve, never a second one's nor
  // Invite a player; a training request that waits above has plain buttons and takes it from nothing; and with the invite
  // form open, the form's own is the one.
  it('has one main button: the first Approve, or the invite form’s, also while a training request waits', async () => {
    const main = () => [...document.querySelectorAll('.gm-players .button-primary')].map((b) => b.textContent);
    world.addCharacter(campaign, 'Hollis', { ownerId: sam, approval: 'pending' });
    world.addCharacter(campaign, 'Moss', { ownerId: sam, approval: 'pending' });
    await openPlayers();
    expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(2);
    expect(main()).toEqual(['Approve']);
    const first = screen.getAllByRole('group', { name: /^New character waiting: / })[0]!;
    expect(within(first).getByRole('button', { name: 'Approve' }).className).toContain('button-primary');
    cleanup();
    world.tables.requests.push({
      id: 'req-train', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'training', direction: 'playerAsks', text: 'Wren asks to train for level 4', cost_text: '',
      prompt: { training: 'tr-1', level: 4, weeks: 3, cost: { heron: 600 }, mentor: 'm1', mentorName: 'Dame Orrin' }, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-11T08:00:00Z',
    });
    const user = await openPlayers();
    await screen.findByRole('button', { name: 'Allow' });
    expect(main()).toEqual(['Approve']);
    await user.click(screen.getByRole('button', { name: 'Invite a player' }));
    expect(main()).toEqual(['Make invite link']);
  });

  // Purpose: a screen over Players closes the open invite, so the link just made is a row of Open invites on the way back
  // (review of PR 2480, 10).
  it('a link just made is in Open invites after the stash was open over the page', async () => {
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: 'Invite a player' }));
    await user.click(screen.getByRole('button', { name: 'Make invite link' }));
    await screen.findByRole('button', { name: 'Deactivate link' });
    expect(screen.queryByRole('heading', { name: 'Open invites' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Inventory' }));
    await user.click(await screen.findByRole('button', { name: /^(Back to |‹ )Players$/ }));
    await screen.findByRole('heading', { name: 'Open invites' });
    expect(screen.getByRole('button', { name: 'Invite a player' })).toBeTruthy();
  });

  it("the GM's own character has the same row, and its band reads \"Your view of Ash\" alone", async () => {
    world.addCharacter(campaign, 'Ash');
    const user = await openPlayers();
    expect(buttonsOf(rowOf('Ash'))).toEqual(['View sheet', 'Pack', 'Scene', '⋯']);
    expect(within(rowOf('Ash')).getByText('Yours')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: "View Ash’s sheet" }));
    await waitFor(() => expect(band().getAttribute('aria-label')).toBe('Your view of Ash'));
    expect(band().textContent).toBe('Your view of Ash');
  });

  // Purpose: a character whose name ends in s takes the mark alone on the row's doors (words rule 13), on an open row
  // and on a sent-back one's View sheet.
  it('a name ending in s reads "View Lantern Wardens’ sheet", "Open Lantern Wardens’ pack" and "… scene"', async () => {
    Object.assign(actor(tam), { name: 'Lantern Wardens' });
    world.addCharacter(campaign, 'Moss', { ownerId: sam, approval: 'rejected' });
    await openPlayers();
    const row = screen.getByRole('button', { name: 'More for Lantern Wardens' }).closest('li') as HTMLElement;
    const labels = within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels.slice(0, 3)).toEqual(['View Lantern Wardens’ sheet', 'Open Lantern Wardens’ pack', 'Open Lantern Wardens’ scene']);
    expect(screen.getByRole('button', { name: 'View Moss’ sheet' })).toBeTruthy();
  });
});

describe('the view (C15b; M3c, M3d, M3j, M3k)', () => {
  it("View sheet opens Wren's Player tab with Sam's band; Pack, Magic and Scene open on theirs; ‹ Players comes back", async () => {
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "View Wren’s sheet" }));
    await screen.findByRole('region', { name: 'Vitals' });
    expect(band().getAttribute('aria-label')).toBe('Sam’s view of Wren. What you do here is logged as yours.');
    expect(band().textContent).toBe('Sam’s view of WrenWhat you do here is logged as yours.');
    expect(await currentTab(user)).toBe('Player');
    // The way back on every tab.
    for (const tab of ['Pack', 'Magic', 'Scene', 'Player']) {
      await openTab(user, tab);
      expect(screen.getByRole('button', { name: '‹ Players' })).toBeTruthy();
      expect(band().getAttribute('aria-label')).toMatch(/^Sam’s view of Wren\./);
    }
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    await screen.findByRole('button', { name: 'Invite a player' });

    for (const [door, tab] of [
      ["Open Wren’s pack", 'Pack'],
      ["Open Wren’s magic", 'Magic'],
      ["Open Wren’s scene", 'Scene'],
    ] as const) {
      await user.click(await screen.findByRole('button', { name: door }));
      expect(await currentTab(user)).toBe(tab);
      expect(band().getAttribute('aria-label')).toMatch(/^Sam’s view of Wren\./);
      await user.click(screen.getByRole('button', { name: '‹ Players' }));
    }
    await screen.findByRole('button', { name: 'Invite a player' });
  });

  // Purpose (table 92-T): given to another player while open, the band shows the new owner, so no toast; removed while
  // open, the view closes, so its toast stays (out of sight) and Players opens.
  it('given to Robin while open, the band follows with no toast; removed while open, a toast and back to Players', async () => {
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "View Wren’s sheet" }));
    await screen.findByRole('region', { name: 'Vitals' });
    const gmUser = { id: gm, roles: { [campaign]: 'gm' as const } };
    const robin = world.tables.members.find((m) => m.campaign_id === campaign && m.active_actor_id === tam)!.user_id as string;
    // Another of the GM's devices gives Wren to Robin.
    expect((await runCommand(registry, world.db, gmUser, reassignCharacter, { character: toCharacterRef(actor(wren) as never), to: { userId: robin, role: 'player' } })).ok).toBe(true);
    await waitFor(() => expect(band().getAttribute('aria-label')).toBe('Robin’s view of Wren. What you do here is logged as yours.'));
    expect(screen.queryByText('Wren is now Robin’s.')).toBeNull();
    expect(screen.getByRole('region', { name: 'Vitals' })).toBeTruthy();

    expect((await runCommand(registry, world.db, gmUser, archiveCharacter, { character: toCharacterRef(actor(wren) as never) })).ok).toBe(true);
    expect(await screen.findByText('Wren left the campaign.')).toBeTruthy();
    await screen.findByRole('button', { name: 'Invite a player' });
    expect(screen.queryByRole('note')).toBeNull();
    void user;
  });

  it("the GM's own characters failing to read while the players read doesn't close the view on Ash", async () => {
    world.addCharacter(campaign, 'Ash');
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "View Ash’s sheet" }));
    await waitFor(() => expect(band().getAttribute('aria-label')).toBe('Your view of Ash'));
    const reads = gmReadsFail();
    // A logged change elsewhere reads the Players list again; the GM's own characters can't be read this time.
    const gmUser = { id: gm, roles: { [campaign]: 'gm' as const } };
    expect((await runCommand(registry, world.db, gmUser, archiveCharacter, { character: toCharacterRef(actor(tam) as never) })).ok).toBe(true);
    await waitFor(() => expect(reads.failed).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Ash left the campaign.')).toBeNull();
    expect(band().getAttribute('aria-label')).toBe('Your view of Ash');
  });

  it("the view opened before it can tell whose Wren is shows no toast on the first answer", async () => {
    const reads = gmReadsFail();
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "View Wren’s sheet" }));
    await screen.findByRole('region', { name: 'Vitals' });
    // The GM's own characters read again: now it can tell Wren is Sam's, which is no change of owner.
    reads.on = false;
    const gmUser = { id: gm, roles: { [campaign]: 'gm' as const } };
    expect((await runCommand(registry, world.db, gmUser, archiveCharacter, { character: toCharacterRef(actor(tam) as never) })).ok).toBe(true);
    await waitFor(() => expect(band().getAttribute('aria-label')).toBe('Sam’s view of Wren. What you do here is logged as yours.'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Wren is now Sam’s.')).toBeNull();
  });

  it("a read that fails says so with Try again, and ‹ Players still goes back", async () => {
    const user = await openPlayers();
    // The character can't be read (its row hidden from the read, as a failed connection would leave it).
    const kept = world.tables.actors;
    world.tables.actors = kept.filter((a) => a.id !== wren);
    await user.click(screen.getByRole('button', { name: "View Wren’s sheet" }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Couldn’t load Wren’s sheet.');
    expect(band().getAttribute('aria-label')).toMatch(/^Sam’s view of Wren\./);
    world.tables.actors = kept;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('region', { name: 'Vitals' });
    world.tables.actors = kept.filter((a) => a.id !== wren);
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    world.tables.actors = kept;
    await screen.findByRole('button', { name: 'Invite a player' });
  });

  it("opening the view changes neither the GM's own section to come back to nor a player's tab", async () => {
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "Open Wren’s pack" }));
    await openTab(user, 'Magic');
    keepPlaceForReload();
    expect(JSON.parse(sessionStorage.getItem('grimoire.placeOnReload') ?? 'null')).toMatchObject({ tab: 'players' });
  });

  it('on a phone the tab bar is the player’s, five for a caster and four without Magic, and Log opens the GM’s log', async () => {
    windowOf(375);
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "View Wren’s sheet" }));
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
    await waitFor(() => expect(nav.getAllByRole('button').map((b) => b.textContent)).toEqual(['Player', 'Scene', 'Pack', 'Magic', 'Log']));
    // "‹ Players" in ≡'s place.
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    await user.click(nav.getByRole('button', { name: 'Log' }));
    expect(await screen.findByRole('dialog', { name: /Log/ })).toBeTruthy();
    cleanup();

    const again = await openPlayers();
    await again.click(screen.getByRole('button', { name: "View Tam’s sheet" }));
    const bar = within(await screen.findByRole('navigation', { name: 'Main' }));
    await waitFor(() => expect(bar.getAllByRole('button').map((b) => b.textContent)).toEqual(['Player', 'Scene', 'Pack', 'Log']));
  });
});

describe('keyboard focus in the view (audit fix 3)', () => {
  it("a door on the Players row puts focus on the view's heading, the character's name", async () => {
    window.history.replaceState(null, '', '/?new=player&new=pack');
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "Open Wren’s pack" }));
    // The Pack page draws no name in its bar either (#1887): its heading is only heard.
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Wren/));
    expect(document.activeElement?.classList.contains('visually-hidden')).toBe(true);
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    await user.click(await screen.findByRole('button', { name: "View Wren’s sheet" }));
    // The Player tab's page draws no name in its bar: the heading there is only heard, and holds focus once the page is in.
    await screen.findByRole('region', { name: 'Vitals' });
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Wren'));
    expect(document.activeElement?.classList.contains('visually-hidden')).toBe(true);
  });

  it("Enter on a row's ⋯ puts focus on the menu's first item; Escape puts it back on ⋯", async () => {
    const user = await openPlayers();
    const more = screen.getByRole('button', { name: 'More for Wren' });
    more.focus();
    await user.keyboard('{Enter}');
    const menu = document.querySelector('.more-menu__panel') as HTMLElement;
    expect(document.activeElement).toBe(within(menu).getByRole('button', { name: 'Edit' }));
    await user.keyboard('{Escape}');
    expect(document.querySelector('.more-menu__panel')).toBeNull();
    expect(document.activeElement).toBe(more);
  });
});

describe("the view's Scene (⚑ 52)", () => {
  it("shows no Recently log lines in the view of the GM's own character's Scene, nor of a player's", async () => {
    world.addCharacter(campaign, 'Ash');
    const user = await openPlayers();
    await user.click(screen.getByRole('button', { name: "Open Ash’s scene" }));
    expect(await currentTab(user)).toBe('Scene');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('region', { name: 'Recently' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    await user.click(await screen.findByRole('button', { name: "Open Wren’s scene" }));
    expect(await currentTab(user)).toBe('Scene');
    await waitFor(() => expect(band().getAttribute('aria-label')).toMatch(/^Sam’s view of Wren\./));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('region', { name: 'Recently' })).toBeNull();
  });
});

describe('the pure parts', () => {
  it("the band's words: a player's view with its logged line; the GM's own, one line", () => {
    expect(viewBandWords('Sam', 'Wren')).toEqual({ name: 'Sam’s view of Wren', logged: 'What you do here is logged as yours.' });
    expect(viewBandWords(null, 'Ash')).toEqual({ name: 'Your view of Ash', logged: null });
  });

  it('whose a character is: a player’s, the GM’s own, or gone (archived or deleted)', () => {
    const character = (id: string, archived = false) => ({ id, archived }) as Player['characters'][number];
    const players = [{ userId: 'u-sam', name: 'Sam', joinedAt: '', characters: [character('wren'), character('fen', true)] }];
    const own = [{ id: 'ash', archived: false }, { id: 'bryn', archived: true }] as never[];
    expect(whoseIs('wren', players, own)).toEqual({ player: 'Sam' });
    expect(whoseIs('ash', players, own)).toEqual({ player: null });
    expect(whoseIs('fen', players, own)).toBe('gone');
    expect(whoseIs('bryn', players, own)).toBe('gone');
    expect(whoseIs('nobody', players, own)).toBe('gone');
  });
});
