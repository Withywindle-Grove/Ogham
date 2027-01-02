// @vitest-environment jsdom
// The players' notices, each its own tile (scene-build SB14, "Notifications"; #1689; page 97, 97-P1, 97-P23, 97-Q4),
// on the whole player's screen against the stand-in database. Invented names only. What it checks, in plain words:
//   1. a hook and a rumour the GM sent are a tile each over the place's card, the newest first, the level last;
//   2. "Got it" and ✕ put a tile away for good, for this player on every device; on the Player tab the menu lists what
//      still waits, and a row whose details were opened and closed is gone from it, and from the count (#2372);
//   3. Undo brings the tile back; a refused tap brings the tile or the row back too and says so;
//   4. a notice put away on another device leaves this one, live;
//   5. a hook archived is in neither; a "Got it" from before the marks counts as put away;
//   6. a hook sent to another player's character never reaches this screen;
//   7. in the GM's view of a player the tiles show, and putting one away is the player's: the tap says so. The GM's own
//      Scene has none;
//   8. a level put away while it waited is a new tile once it is ready;
//   9. a rest that waits for the player's answer is under "!", not under the notices, and leaves it once answered;
//  10. a move of the clock reads nothing more for the notices;
//  11. a hook says who gave it, then where and on which day (#1906); a hook with no giver reads as it did; a name the
//      pack keeps for the GM, and the giver of another player's hook, never reach the player's device.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { archiveHook, putNoticeAway, type NoticeKind } from '../modules/expedition/playerMarks.ts';
import { markCallSeen, type CallSendRef } from '../modules/library/callCards.ts';
import { sendHook } from '../modules/library/callsToAdventure.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addPlayersNotices } from '../testing/layoutPlayersNotices.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const TURN = 600;

let world: FakeWorld;
let gm: string;
let sam: string;
let tess: string;
let campaign: string;
let brannoch: string;
let moss: string;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  tess = world.addPerson('tess@lantern.example', 'Tess');
  brannoch = await addP1Character(world, { gm, sam, fenPack });
  campaign = world.tables.campaigns[0]!.id as string;
  moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
  world.addMember(campaign, tess, 'player', moss);
  world.tables.packs.push({ id: 'weirs', owner_user_id: gm, campaign_id: null, name: 'The eel weirs', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-weirs', campaign_id: campaign, pack_id: 'weirs', option_choices: {}, priority: 9 });
  const hook = (id: string, name: string, order: number) => world.tables.library_entries.push({ id: `hook-${id}`, pack_id: 'weirs', kind: 'adventureHook', pack_entry_id: id, name, data: { text: name, pays: '', giver: null, order } });
  hook('bounty', 'Bounty on the Bog lurker', 0);
  hook('lantern', 'The lost lantern', 1);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const as = (id: string): CurrentUser => ({ id, roles: { [campaign]: id === gm ? 'gm' : 'player' } });

/** Does something as another person (or on another device), then gives the sign-in back to `back`. */
async function meanwhile<T>(who: string, back: string, act_: () => Promise<T>): Promise<T> {
  world.signInAs(who);
  const done = await act_();
  world.signInAs(back);
  return done;
}

/** The GM sends a hook, to the party or to one character; its ref as a player's device holds it. */
async function send(hookId: 'bounty' | 'lantern', body: string, to: string | null = null, back = sam): Promise<CallSendRef> {
  const sent = await meanwhile(gm, back, () => runCommand(registry, world.db, as(gm), sendHook, { campaignId: campaign, packId: 'weirs', hookId, actorId: to, body, pays: hookId === 'bounty' ? 'Ten silver a head' : '' }));
  if (!sent.ok) throw new Error(sent.message);
  return { id: (sent.value as { id: string }).id, campaignId: campaign, actorId: to, playerUserId: to === moss ? tess : to ? sam : null };
}
/** ✕ on a notice as Sam, on another device. */
const putAwayElsewhere = (kind: NoticeKind, about: string) => runCommand(registry, world.db, as(sam), putNoticeAway, { campaignId: campaign, kind, about });

/** Brannoch has the XP for level 4, with no gate (75-C2), or with one he waits on (75-C1). */
function levelWaits(gated = false) {
  const actor = world.tables.actors.find((a) => a.id === brannoch)!;
  actor.classes = [{ ...((actor.classes as Record<string, unknown>[])[0] ?? {}), xp: 6457 }];
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
  rules.data = { ...(rules.data as Record<string, unknown>), levelUp: { gates: gated ? [{ kind: 'time', note: 'Wardens rise only between journeys, in downtime.', source: 'p. 40' }] : [] } };
  Object.assign(world.tables.campaigns[0]!, { mode: 'adventure' });
  // Downtime is owed only while an expedition is open (#1462, #2251): the gate does not read the stored mode.
  if (gated) world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
}

/** Sam's own Scene, or the GM's view of it. */
async function openScene(who: 'sam' | 'gmView' = 'sam') {
  world.signInAs(who === 'sam' ? sam : gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (who === 'gmView') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await screen.findByRole('region', { name: 'Vitals' });
  await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.players-page')).toBeTruthy());
  return user;
}
type User = Awaited<ReturnType<typeof openScene>>;

const PARTY_HOOK = 'A call to adventure, for the party';
const titles = () => [...document.querySelectorAll('.notice-tile__title')].map((t) => t.textContent);
const tile = (name: string) => screen.findByRole(/^Level/.test(name) ? 'group' : 'region', { name });
const gotIt = (name: string) => screen.findByRole('button', { name: `Got it: ${name}` });
/** The Notifications menu, from the Player tab's banner. */
const openMenu = async (user: User) => {
  await openTab(user, 'Player');
  await screen.findByRole('button', { name: /^Notices, \d+ new$/ });
  await user.click(within(document.querySelector('.top-row') as HTMLElement).getByRole('button', { name: /^Notices/ }));
  return within(await screen.findByRole('dialog', { name: 'Notifications' }));
};
const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));
/** Every put away gets this answer from the database, or none (`Failed to fetch`: no connection). */
function refusePutAway(message: string) {
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (name !== 'put_notice_away') return rpc(name, args);
    const refused = Promise.resolve({ data: null, error: { message, code: message === 'Failed to fetch' ? '' : 'P0001' } });
    return Object.assign(refused, { setHeader: () => refused });
  }) as never);
}

describe('the tiles over the place’s card (1; 97-P1)', () => {
  // Purpose: each notice is one tile with its own words, what it pays and its day, the newest first and the level last,
  // all of them before the place's card; the old card in the prompt slot is gone.
  it('draws one tile for each, newest first, the level last, over the card', async () => {
    levelWaits();
    await send('bounty', 'A bounty on the Bog lurker.');
    await send('lantern', 'A Lantern Warden never came back.', brannoch);
    await openScene();
    await gotIt(PARTY_HOOK);
    await tile('Level 4 is ready');
    expect(titles()).toEqual([`A call to adventure, for ${P1_CHARACTER}`, PARTY_HOOK, 'Level 4 is ready']);
    // Two that stand together are a list: neither Got it has the main color (std-26, #2457).
    for (const name of [`A call to adventure, for ${P1_CHARACTER}`, PARTY_HOOK]) expect((await gotIt(name)).className).toContain('button-secondary');
    const party = within(await tile(PARTY_HOOK));
    expect(party.getByText('A bounty on the Bog lurker.')).toBeTruthy();
    expect(party.getByText('Ten silver a head')).toBeTruthy();
    expect(party.getByText('Day 1')).toBeTruthy();
    // jsdom has no media queries: the one column, its notices first on the page.
    expect(document.querySelector('.players-page')!.firstElementChild!.getAttribute('data-area')).toBe('notices');
    expect(screen.queryByRole('group', { name: 'Calls to adventure' })).toBeNull();
  });

  // Purpose (75-E1; "level-up otherwise unchanged"): the level's tile opens the level-up when nothing else is asked.
  it('opens the level-up from the level’s tile', async () => {
    levelWaits();
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: 'Level 4 is ready' }));
    expect(await screen.findByRole('dialog', { name: /reaches level 4$/ })).toBeTruthy();
  });
});

describe('read or put away, it is gone (2; 97-P23, #2372)', () => {
  // Purpose: "Got it" writes the player's own mark and the notice is gone: no tile, no count on the Scene, none on the
  // Player tab. The toast says where a call stays, and the Quest sheet has it.
  it('Got it takes the notice away for good, and the call stays in Quest', async () => {
    const sent = await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    // The one tile's Got it has the main color, alone on the page (std-26, #2457).
    await gotIt(PARTY_HOOK);
    expect([...document.querySelectorAll('.players-page :is(.button-primary, .raised-tile--accent)')].map((b) => b.textContent)).toEqual(['Got it']);
    await user.click(await gotIt(PARTY_HOOK));
    await waitFor(() => expect(titles()).toEqual([]));
    expect(await screen.findByText('Kept in the Quest sheet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notices' })).toBeTruthy();
    expect(world.tables.player_marks).toMatchObject([{ player_user_id: sam, mark: 'putAway', kind: 'hook', about: sent.id, undone: false }]);
    await user.click(screen.getByRole('button', { name: /^Quest/ }));
    expect(within(await screen.findByRole('dialog', { name: /^Quest/ })).getByText('A bounty on the Bog lurker.')).toBeTruthy();
    await user.keyboard('{Escape}');
    await openTab(user, 'Player');
    await settle();
    expect(screen.getByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose (Francis, F57 and 28 Dec): a tap on a call in the menu opens its words and takes nothing away; each way out
  // (the ✕, Escape) makes it go from the menu and the count, and the Quest sheet has it; the toast's Undo is there.
  it.each(['✕', 'Escape'])('a call opened from the menu stays until %s, then is gone and in Quest', async (way) => {
    const sent = await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    const menu = await openMenu(user);
    await user.click(menu.getByRole('button', { name: new RegExp(PARTY_HOOK) }));
    const words = within(await screen.findByRole('dialog', { name: PARTY_HOOK }));
    expect(words.getByText('A bounty on the Bog lurker.')).toBeTruthy();
    expect(words.getByText('Ten silver a head')).toBeTruthy();
    await settle();
    expect(world.tables.player_marks).toEqual([]);
    if (way === '✕') await user.click(words.getByRole('button', { name: 'Close' }));
    else await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: PARTY_HOOK })).toBeNull();
    await waitFor(() => expect(world.tables.player_marks).toMatchObject([{ player_user_id: sam, mark: 'putAway', kind: 'hook', about: sent.id, undone: false }]));
    expect(await screen.findByText('Kept in the Quest sheet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    expect((await screen.findByRole('dialog', { name: 'Notices' })).textContent).toContain('Nothing new.');
    await user.keyboard('{Escape}');
    await openTab(user, 'Scene');
    await user.click(await screen.findByRole('button', { name: /^Quest/ }));
    expect(within(await screen.findByRole('dialog', { name: /^Quest/ })).getByText('A bounty on the Bog lurker.')).toBeTruthy();
    expect(world.tables.player_marks).toHaveLength(1);
  });

  // Purpose: a level's row closes the menu, opens the same level-up as its tile, and closing that puts the notice
  // away; the banner no longer counts it and its sheet no longer holds it, but the level's tile stays on the Player tab.
  it('opens the level-up from the level’s row, and leaves its tile', async () => {
    levelWaits();
    const user = await openScene();
    const menu = await openMenu(user);
    await user.click(menu.getByRole('button', { name: 'Level 4 is ready' }));
    expect(await screen.findByRole('dialog', { name: /reaches level 4$/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    await settle();
    expect(world.tables.player_marks).toEqual([]);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(world.tables.player_marks).toMatchObject([{ mark: 'putAway', kind: 'level' }]));
    await user.click(await screen.findByRole('button', { name: 'Notices' }));
    expect((await screen.findByRole('dialog', { name: 'Notices' })).textContent).toContain('Nothing new.');
    expect(document.querySelector('.player-page__level .level-tile')).toBeTruthy();
  });

  // Purpose (#2372): while the player's marks can't be read, nothing says that the level was put away: it stays among the
  // Player tab's notices, and in their count.
  it('keeps the level’s notice and its count while the marks are unread', async () => {
    levelWaits();
    world.failTable('player_marks', 'Failed to fetch');
    const user = await openScene();
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: 'Notices, 1 new' }));
    expect((await screen.findByRole('dialog', { name: 'Notices' })).textContent).toContain('Ready for level 4');
  });

  // Purpose: focus never falls to the top of the page: it goes to the next tile's button, then to the bar's Notices.
  it('moves the focus to the next tile, then to Notices', async () => {
    levelWaits();
    await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    await tile('Level 4 is ready');
    (await gotIt(PARTY_HOOK)).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Put away: Level 4 is ready' })));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Notices/ })));
    expect(titles()).toEqual([]);
  });

  // Purpose: with nothing new the Scene's banner has no count, and says so in words.
  it('says so when nothing is new', async () => {
    const user = await openScene();
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    expect((await screen.findByRole('dialog', { name: 'Notices' })).textContent).toContain('Nothing new.');
  });

  // Purpose: the Scene's banner counts the Player tab's own notices alone, for the tiles show the rest; the Player tab's
  // menu holds both, its own as one row that leads to their sheet.
  it('counts the Player tab’s own notices, and leads to them from one row', async () => {
    world.tables.sheet_changes.push({
      id: 'change-1', campaign_id: campaign, actor_id: brannoch, requester_id: sam, field: 'MUS', label: 'Muscle', from_value: 15, to_value: 16,
      status: 'waiting', reason: null, answered_at: null, created_at: '2026-12-22T09:00:00Z', version: 1, undone: false,
    });
    await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    await gotIt(PARTY_HOOK);
    const count = () => Number(/(\d+) new$/.exec(screen.getByRole('button', { name: /^Notices/ }).getAttribute('aria-label')!)?.[1] ?? 0);
    const others = count();
    expect(others).toBeGreaterThan(0);
    const menu = await openMenu(user);
    expect(count()).toBe(others + 1);
    await user.click(menu.getByRole('button', { name: /^More notices/ }));
    expect(await screen.findByRole('dialog', { name: 'Notices' })).toBeTruthy();
  });
});

describe('back again (3)', () => {
  // Purpose: Undo over confirm: the toast's Undo brings the tile back, on the database too.
  it('Undo brings the tile back', async () => {
    await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    await user.click(await gotIt(PARTY_HOOK));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await gotIt(PARTY_HOOK);
    await waitFor(() => expect(world.tables.player_marks[0]!.undone).toBe(true));
    await settle();
    expect(titles()).toEqual([PARTY_HOOK]);
    expect(screen.getByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose: a tap the database refuses leaves the notice where it was and says why; nothing is counted.
  it('a refused tap leaves the tile, and says why', async () => {
    await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    const button = await gotIt(PARTY_HOOK);
    refusePutAway('The weir gate is shut.');
    await user.click(button);
    await gotIt(PARTY_HOOK);
    expect(await screen.findByText('The weir gate is shut.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notices' })).toBeTruthy();
    expect(screen.queryByText('Kept in the Quest sheet')).toBeNull();
  });

  // Purpose: details closed while the put away is refused, or gets no answer: it says why, and the row is back in the
  // menu and the count.
  it.each([
    ['refused', 'The weir gate is shut.', /The weir gate is shut\./],
    ['with no connection', 'Failed to fetch', /Failed to fetch/],
  ])('a row closed while the put away is %s comes back, and says why', async (_, answer, why) => {
    await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    const menu = await openMenu(user);
    refusePutAway(answer);
    await user.click(menu.getByRole('button', { name: new RegExp(PARTY_HOOK) }));
    const words = within(await screen.findByRole('dialog', { name: PARTY_HOOK }));
    await user.click(words.getByRole('button', { name: 'Close' }));
    expect(await screen.findByText(why)).toBeTruthy();
    expect((await openMenu(user)).getByRole('button', { name: new RegExp(PARTY_HOOK) })).toBeTruthy();
    expect(world.tables.player_marks).toEqual([]);
  });
});

describe('on all of the player’s devices (4, 5)', () => {
  // Purpose: the mark is the player's, not the device's: put away elsewhere, the tile leaves this screen without a
  // reload; a hook the GM sends meanwhile arrives.
  it('follows a notice put away on another device, and a new one, live', async () => {
    const first = await send('bounty', 'A bounty on the Bog lurker.');
    await openScene();
    await gotIt(PARTY_HOOK);
    expect((await putAwayElsewhere('hook', first.id)).ok).toBe(true);
    await waitFor(() => expect(titles()).toEqual([]));
    await send('lantern', 'A Lantern Warden never came back.', brannoch);
    await waitFor(() => expect(titles()).toEqual([`A call to adventure, for ${P1_CHARACTER}`]));
  });

  // Purpose: the same on the Player tab: put away on another device, the call leaves this one's count, live.
  it('leaves the Player tab’s count when it is put away on another device', async () => {
    const sent = await send('bounty', 'A bounty on the Bog lurker.');
    const user = await openScene();
    await openTab(user, 'Player');
    await screen.findByRole('button', { name: 'Notices, 1 new' });
    expect((await putAwayElsewhere('hook', sent.id)).ok).toBe(true);
    expect(await screen.findByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose: an archived hook is no notice; a "Got it" given before the marks came is not asked again; a third, new one
  // shows that the menu was read: one row, not three.
  it('leaves out an archived hook and an old Got it', async () => {
    const old = await send('bounty', 'A bounty on the Bog lurker.');
    const kept = await send('lantern', 'A Lantern Warden never came back.', brannoch);
    world.signInAs(sam);
    expect((await runCommand(registry, world.db, as(sam), markCallSeen, { send: old })).ok).toBe(true);
    expect((await runCommand(registry, world.db, as(sam), archiveHook, { send: kept })).ok).toBe(true);
    levelWaits();
    const user = await openScene();
    await tile('Level 4 is ready');
    expect(titles()).toEqual(['Level 4 is ready']);
    const menu = await openMenu(user);
    expect(menu.getAllByRole('button').map((row) => row.textContent)).toEqual(['Level 4 is ready']);
  });
});

describe('whose notices they are (6, 7)', () => {
  // Purpose (hard rule 5): a hook sent to another player's character is nowhere on this player's screen.
  it('never shows a hook sent to another player’s character', async () => {
    await send('lantern', 'Only for Moss: the lantern was seen at the weir.', moss);
    await send('bounty', 'A bounty on the Bog lurker.');
    await openScene();
    await gotIt(PARTY_HOOK);
    expect(titles()).toEqual([PARTY_HOOK]);
    expect(document.body.textContent).not.toContain('Only for Moss');
  });

  // Purpose (page 32; hard rule 10): the GM's view shows Sam's tiles and nobody else's; putting one away is Sam's, so
  // the tap says why and writes nothing.
  it('shows the GM that player’s tiles, and says a put away is the player’s own', async () => {
    await send('lantern', 'Only for Moss: the lantern was seen at the weir.', moss, gm);
    await send('bounty', 'A bounty on the Bog lurker.', null, gm);
    const user = await openScene('gmView');
    await user.click(await gotIt(PARTY_HOOK));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can put this away' })).toBeTruthy();
    expect(titles()).toEqual([PARTY_HOOK]);
    expect(world.tables.player_marks).toEqual([]);
  });

  // Purpose: in the GM's view of a player's Player tab a row opens to read and writes nothing: it is still in the menu.
  it('lets the GM read a row and puts nothing away', async () => {
    await send('bounty', 'A bounty on the Bog lurker.', null, gm);
    const user = await openScene('gmView');
    await gotIt(PARTY_HOOK);
    await user.click((await openMenu(user)).getByRole('button', { name: new RegExp(PARTY_HOOK) }));
    const words = within(await screen.findByRole('dialog', { name: PARTY_HOOK }));
    expect(words.getByText('A bounty on the Bog lurker.')).toBeTruthy();
    await user.click(words.getByRole('button', { name: 'Close' }));
    await settle();
    expect((await openMenu(user)).getByRole('button', { name: new RegExp(PARTY_HOOK) })).toBeTruthy();
    expect(world.tables.player_marks).toEqual([]);
  });

  // Purpose: the GM's own Scene has no notice tiles: the GM sent them, and can put none away.
  it('draws none on the GM’s own Scene', async () => {
    await send('bounty', 'A bounty on the Bog lurker.', null, gm);
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, 'Scene');
    await settle();
    // The page's own place for the GM's notices stands there, empty (#1670).
    expect(document.querySelector('.notice-tile')).toBeNull();
  });
});

describe('the level’s notice (8)', () => {
  // Purpose: what a level waits on is part of its mark: put away while downtime was owed, it comes back once it is
  // ready, so the player never misses it.
  it('is a new tile once the level is ready', async () => {
    levelWaits(true);
    const user = await openScene();
    const away = await screen.findByRole('button', { name: /^Put away: Level 4/ });
    await user.click(away);
    await waitFor(() => expect(titles()).toEqual([]));
    cleanup();
    forgetCampaignSetting();
    levelWaits();
    await openScene();
    expect(await tile('Level 4 is ready')).toBeTruthy();
    expect(titles()).toEqual(['Level 4 is ready']);
  });
});

describe('what waits now is under "!" (9)', () => {
  // Purpose (SB14: "What waits for the player now is under !"; SB11): a rest due is the caller's urgent item, which leads
  // to its tile, never a notice; answered, it leaves the "!". With no caller the item says to elect one, with no button.
  it('counts a rest due in Urgent until it is answered', async () => {
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-lantern-rulesSet-lantern-road-rules')!;
    rules.data = {
      ...(rules.data as Record<string, unknown>),
      exploration: {
        modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {}, rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three.' } }],
      },
    };
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
    if (started.error) throw new Error(started.error.message);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    await world.db.rpc('advance_clock', { campaign, by_seconds: 3 * TURN, seen_version: clock.version as number });
    const user = await openScene();
    await openTab(user, 'Pack');
    await user.click(await screen.findByRole('button', { name: /^Urgent, \d+ waiting$/ }));
    const elect = within(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByRole('region', { name: 'Rest' }));
    expect(elect.getByText('Elect a caller')).toBeTruthy();
    expect(elect.queryByRole('button')).toBeNull();
    // The GM names Brannoch: his player is asked now.
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    world.signInAs(gm);
    await world.db.from('campaigns').update({ settings: { ...((row.settings as Record<string, unknown> | null) ?? {}), caller: brannoch } }).eq('id', campaign);
    world.signInAs(sam);
    const rest = within((await screen.findByText('Rest due now')).closest<HTMLElement>('section')!);
    await user.click(rest.getByRole('button', { name: 'Answer' }));
    // Its tile is on the Scene, which shows now; no notice says it too.
    expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull();
    const prompt = within(await screen.findByRole('region', { name: 'Rest due' }));
    expect(titles()).toEqual(['Rest due']);
    await user.click(prompt.getByRole('button', { name: 'Rest' }));
    await waitFor(() => expect(world.tables.character_rests.some((r) => r.actor_id === brannoch && r.chosen_at !== null)).toBe(true));
    await settle();
    const urgent = screen.getByRole('button', { name: /^Urgent/ });
    if (urgent.getAttribute('aria-label') !== 'Urgent, nothing waiting') {
      await user.click(urgent);
      expect(within(screen.getByRole('dialog', { name: 'Urgent' })).queryByText('Rest due now')).toBeNull();
    }
  });
});

describe('who gave a hook (11; #1906; 97-P1, 97-P23)', () => {
  /** The pack says who gives this hook, as the importer keeps it: the giver's place has its map key. */
  const givenBy = (hookId: 'bounty' | 'lantern', giver: { name: string; role: string }, giverNpcId?: string) => {
    const entry = world.tables.library_entries.find((e) => e.id === `hook-${hookId}`)!;
    entry.data = { ...(entry.data as Record<string, unknown>), giver: { ...giver, place: '2 The Reed Market' }, giverNpcId: giverNpcId ?? null };
  };
  const origins = (within_: Element) => [...within_.querySelectorAll('.notice-origin')].map((line) => line.textContent);
  /** Everything the player's device was answered, by any read, as one text. */
  function heardByTheDevice(): () => string {
    const heard: string[] = [];
    const from = world.db.from.bind(world.db) as (table: string) => object;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => object;
    // Every answer passes `then`; each step of a query answers a query again.
    const listen = (query: object): object =>
      new Proxy(query, {
        get(on, key) {
          const value = Reflect.get(on, key, on) as unknown;
          if (typeof value !== 'function') return value;
          if (key === 'then') {
            return (done?: (answer: unknown) => unknown, failed?: (why: unknown) => unknown) =>
              (value as (a: (answer: unknown) => unknown, b?: (why: unknown) => unknown) => unknown).call(on, (answer) => (heard.push(JSON.stringify(answer)), done ? done(answer) : answer), failed);
          }
          return (...args: unknown[]) => {
            const next = (value as (...a: unknown[]) => unknown).apply(on, args);
            return typeof next === 'object' && next !== null ? listen(next) : next;
          };
        },
      });
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => listen(from(table))) as never);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => listen(rpc(name, args))) as never);
    return () => heard.join('\n');
  }

  // Purpose: the giver, the place and the day, on the tile, in the menu's row and in the words the row opens.
  it('names the giver, the place and the day, on the tile, in the menu and in the words it opens', async () => {
    await addPlayersNotices(world, { gm, campaign, flag: '1' });
    const user = await openScene();
    const told = ['Mother Tallow, harbour clerk', 'The harbour office, Day 1'];
    expect(origins(await tile(PARTY_HOOK))).toEqual(told);
    const row = (await openMenu(user)).getByRole('button', { name: new RegExp(PARTY_HOOK) });
    for (const line of told) expect(within(row).getByText(line)).toBeTruthy();
    // Heard with commas between, as every row of a list.
    expect(row.getAttribute('aria-label')).toBe([PARTY_HOOK, ...told].join(', '));
    await user.click(row);
    expect(origins(await screen.findByRole('dialog', { name: PARTY_HOOK }))).toEqual(told);
  });

  // Purpose: a giver with no role is the name alone, with no comma left over.
  it('names a giver with no role by the name alone', async () => {
    givenBy('bounty', { name: 'Old Marrow', role: '' });
    await send('bounty', 'A bounty on the Bog lurker.');
    await openScene();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Old Marrow', 'Day 1']);
  });

  // Purpose: a hook sent before givers were kept, and one with no giver, read as they did: no empty line, no gap.
  it('reads a hook with no giver as before', async () => {
    await send('bounty', 'A bounty on the Bog lurker.');
    expect(world.tables.hook_send_givers).toEqual([]);
    await openScene();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Day 1']);
  });

  // Purpose (hard rule 5): neither the name the pack keeps for the GM nor the giver of a hook sent to another player's
  // character is in any answer to this player's device; so it is not only the screen that leaves them out. The party's
  // own giver is in those answers, which shows that the test hears them.
  it('never sends the player a name the pack hides, or the giver of another player’s hook', async () => {
    world.tables.library_entries.push({ id: 'npc-nameless', pack_id: 'weirs', kind: 'npc', pack_entry_id: 'nameless', name: 'The nameless one', data: { role: 'ferry hand' } });
    world.tables.library_entry_secrets.push({ id: 'npc-nameless', pack_id: 'weirs', data: { name: 'Lamplighter Quill' } });
    givenBy('lantern', { name: 'Lamplighter Quill', role: 'ferry hand' }, 'nameless');
    await send('lantern', 'A Lantern Warden never came back.', brannoch);
    givenBy('lantern', { name: 'Sedge the warden', role: 'weir warden' });
    await send('lantern', 'Only for Moss: the lantern was seen at the weir.', moss);
    givenBy('bounty', { name: 'Mother Tallow', role: 'harbour clerk' });
    await send('bounty', 'A bounty on the Bog lurker.');
    // Moss's giver is stored, and there to leak; the hidden name never was.
    expect(world.tables.hook_send_givers.map((g) => g.name)).toEqual(['Sedge the warden', 'Mother Tallow']);
    const heard = heardByTheDevice();
    await openScene();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Mother Tallow, harbour clerk', 'Day 1']);
    expect(origins(await tile(`A call to adventure, for ${P1_CHARACTER}`))).toEqual(['Day 1']);
    await settle();
    expect(heard()).toContain('Mother Tallow');
    for (const hidden of ['Lamplighter Quill', 'ferry hand', 'Sedge the warden', 'weir warden', 'The Reed Market']) {
      expect(heard(), hidden).not.toContain(hidden);
      expect(document.body.textContent, hidden).not.toContain(hidden);
    }
  });

  // Purpose: a place not shown to the player stays unnamed beside a giver who is named: the two are apart.
  it('leaves a place not yet shown unnamed beside the giver', async () => {
    await addPlayersNotices(world, { gm, campaign, flag: '1' });
    // The GM's one show of the place is taken back.
    expect(world.tables.piece_shows).toHaveLength(1);
    world.tables.piece_shows[0]!.undone = true;
    await openScene();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Mother Tallow, harbour clerk', 'Day 1']);
  });

  // Purpose: the GM's device reads every giver, but its view of Sam's Scene draws Sam's alone.
  it('draws no other player’s giver in the GM’s view of a player', async () => {
    givenBy('lantern', { name: 'Sedge the warden', role: 'weir warden' });
    await send('lantern', 'Only for Moss: the lantern was seen at the weir.', moss, gm);
    givenBy('bounty', { name: 'Mother Tallow', role: 'harbour clerk' });
    await send('bounty', 'A bounty on the Bog lurker.', null, gm);
    await openScene('gmView');
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Mother Tallow, harbour clerk', 'Day 1']);
    expect(titles()).toEqual([PARTY_HOOK]);
    expect(document.querySelector('.players-notices')!.textContent).not.toContain('Sedge');
  });

  // Purpose: a giver that couldn't be read keeps no hook from the player.
  it('shows the hook without its giver when the giver can’t be read', async () => {
    givenBy('bounty', { name: 'Mother Tallow', role: 'harbour clerk' });
    await send('bounty', 'A bounty on the Bog lurker.');
    world.failTable('hook_send_givers', 'Failed to fetch');
    await openScene();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Day 1']);
  });

  // Purpose: a later read that fails takes no giver off the screen that an earlier one put there.
  it('keeps a giver already shown when a later read fails', async () => {
    givenBy('bounty', { name: 'Mother Tallow', role: 'harbour clerk' });
    await send('bounty', 'A bounty on the Bog lurker.');
    await openScene();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Mother Tallow, harbour clerk', 'Day 1']);
    world.failTable('hook_send_givers', 'Failed to fetch');
    await send('lantern', 'A Lantern Warden never came back.', brannoch);
    await tile(`A call to adventure, for ${P1_CHARACTER}`);
    await settle();
    expect(origins(await tile(PARTY_HOOK))).toEqual(['Mother Tallow, harbour clerk', 'Day 1']);
  });
});

describe('what a move of the clock reads (10)', () => {
  // Purpose (perf P3a: Next turn stays one read for a player): with a hook and a level on screen, the clock moving on
  // reads neither the marks, the places nor the level's facts again; a new hook reads the marks once more.
  it('reads nothing more for the notices', async () => {
    levelWaits();
    await send('bounty', 'A bounty on the Bog lurker.');
    world.signInAs(gm);
    await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' });
    await openScene();
    await tile('Level 4 is ready');
    await settle();
    const names: string[] = [];
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (names.push(table), from(table))) as never);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => (names.push(name), rpc(name, args))) as never);
    const ours = () => names.filter((n) => ['player_marks', 'send_places', 'hook_send_givers', 'given_levels', 'trainings', 'mentors'].includes(n));
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    await act(async () => {
      await meanwhile(gm, sam, async () => world.db.rpc('advance_clock', { campaign, by_seconds: TURN, seen_version: clock.version as number }));
      await new Promise((r) => setTimeout(r, 600));
    });
    // The move did reach this screen.
    expect(names).toContain('scene_for_players');
    expect(ours()).toEqual([]);
    await send('lantern', 'A Lantern Warden never came back.', brannoch);
    await waitFor(() => expect(titles()).toHaveLength(3));
    expect(ours()).toContain('player_marks');
  });
});
