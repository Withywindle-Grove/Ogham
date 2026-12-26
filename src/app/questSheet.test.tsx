// @vitest-environment jsdom
// The player's Quest (scene-build SB17, "Quest"; #1691; page 97, 97-P10, 97-P11, 97-Q7), on the whole player's screen
// against the stand-in database, through its own rules and the app's own commands. Invented names only. In plain words:
//   1. the tile opens the open hooks, newest first, each with whom it is for, its words, its pay, its giver, place and day;
//   2. the archived ones and those the GM ended stand in one fold, and an ended one says so;
//   3. an archive is this player's alone: the hook goes to the fold, and out of the notices; no other player's changes;
//      Undo and a refused tap bring it back;
//   4. a hook the GM ends goes to the fold while the sheet is open, and comes back when the GM undoes it;
//   5. rumours stand by the area where they were heard, the newest area open; a place or an area not known is not named;
//   6. nothing of another player's hook reaches the sheet; in the GM's view the archive is the player's own;
//   7. with nothing given it says so, and what couldn't be read is said, never taken for nothing;
//   8. the clock moving on reads nothing for the sheet;
//   9. the Adventure tile beside it opens the rules with the player's own chance, the one their Player tab shows.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoLatest } from '../core/undo.ts';
import { forgetFileLinks } from '../core/files.ts';
import { sendHook } from '../modules/library/callsToAdventure.ts';
import { endHook } from '../modules/library/sentHooks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addPlayersNotices } from '../testing/layoutPlayersNotices.ts';
import { addPlayersQuest, type QuestSends } from '../testing/layoutPlayersQuest.ts';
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
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const as = (id: string): CurrentUser => ({ id, roles: { [campaign]: id === gm ? 'gm' : 'player' } });

/** What the pictures hold: the party's call, Sam's own, two archived, one ended, fourteen rumours. */
async function given(): Promise<QuestSends> {
  await addPlayersNotices(world, { gm, campaign, flag: '1' });
  return addPlayersQuest(world, { gm, player: sam, campaign, character: brannoch, flag: '1' });
}

/** Does something as the GM on another device, then gives the sign-in back to `back`. */
async function asGm(back: string, does: () => Promise<{ ok: boolean }>) {
  world.signInAs(gm);
  expect((await does()).ok).toBe(true);
  world.signInAs(back);
}

type User = ReturnType<typeof userEvent.setup>;
async function openScene(who: 'sam' | 'tess' | 'gmView' = 'sam'): Promise<User> {
  world.signInAs({ sam, tess, gmView: gm }[who]);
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
async function openQuest(who: 'sam' | 'tess' | 'gmView' = 'sam') {
  const user = await openScene(who);
  await user.click(await screen.findByRole('button', { name: 'Quest' }));
  await screen.findByRole('dialog', { name: 'Quest' });
  await waitFor(() => expect(quest().queryByLabelText('Loading your hooks and rumours')).toBeNull());
  return user;
}

const quest = () => within(screen.getByRole('dialog', { name: 'Quest' }));
const tabs = () => quest().getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => b.textContent);
/** The cards in order, as "whom: first words". */
const cards = (root: ParentNode = document) => [...root.querySelectorAll('.quest-card')].map((c) => `${c.querySelector('.quest-card__who')!.textContent}: ${c.querySelector('.notice-words')!.textContent!.split(' ').slice(0, 4).join(' ')}`);
const card = (words: RegExp) => [...document.querySelectorAll<HTMLElement>('.quest-card')].find((c) => words.test(c.textContent!));
const origins = (root: ParentNode) => [...root.querySelectorAll('.notice-origin')].map((line) => line.textContent);
const heads = () => [...document.querySelectorAll('.quest-sheet__place')].map((h) => h.textContent);
const archive = (words: RegExp) => quest().getByRole('button', { name: new RegExp(`^Archive: .*${words.source}`) });
const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));
const PARTY = 'For the party: The harbour office of';
const OWN = `For ${P1_CHARACTER}: Old Sedge the net`;

/** The database refuses the next calls of `rpc`, in these words. */
function refuse(name: string, message: string) {
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((called: string, args: unknown) => {
    if (called !== name) return rpc(called, args);
    const refused = Promise.resolve({ data: null, error: { message, code: 'P0001' } });
    return Object.assign(refused, { setHeader: () => refused });
  }) as never);
}

describe('the hooks (1, 2; 97-P10)', () => {
  // Purpose: the tile opens on Hooks, the open ones only, newest first, whole, with who gave each, where and when; the
  // tabs count them.
  it('shows the open hooks in the book’s words, with who gave them, where and when', async () => {
    await given();
    await openQuest();
    expect(tabs()).toEqual(['Hooks, 2', 'Rumours, 14']);
    expect(quest().getByRole('button', { name: 'Hooks, 2' }).getAttribute('aria-pressed')).toBe('true');
    expect(cards()).toEqual([PARTY, OWN]);
    const party = card(/harbour office of Saltwick/)!;
    expect(within(party).getByText('The harbour office of Saltwick wants the manifest of the cog stranded on the bar, and word of what became of its crew.')).toBeTruthy();
    expect(within(party).getByText('5 crowns for each sailor brought home, 50 for the manifest')).toBeTruthy();
    expect(origins(party)).toEqual(['Mother Tallow, harbour clerk', 'The harbour office, Day 1']);
    expect(origins(card(/Old Sedge/)!)).toEqual(['Old Sedge, net mender', 'The jetty, Day 1']);
  });

  // Purpose (SB17: "Archived hooks and those the GM ended sit in a fold"): the fold counts both and opens on a tap; only
  // the ended one says "Ended", and none in it offers an archive.
  it('keeps the archived and the ended in a fold, the ended one marked', async () => {
    await given();
    const user = await openQuest();
    const fold = quest().getByRole('button', { name: 'Archived and ended, 3' });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    await user.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(cards()).toEqual([PARTY, OWN, 'For the party: The chandler pays for', 'For the party: The reeve wants the', `For ${P1_CHARACTER}: A ferry hand looks`]);
    expect([...document.querySelectorAll('.quest-card')].map((c) => c.querySelector('.quest-card__ended')?.textContent ?? '')).toEqual(['', '', '', 'Ended', '']);
    expect(quest().getAllByRole('button', { name: /^Archive:/ })).toHaveLength(2);
  });

  // Purpose: the fold says what it holds and no more: "Ended" with only an ended one, "Archived" with only archived ones.
  it('names the fold by what is in it', async () => {
    await given();
    world.tables.player_marks.length = 0;
    await openQuest();
    expect(quest().getByRole('button', { name: 'Ended, 1' })).toBeTruthy();
    cleanup();
    world.tables.hook_send_ends.length = 0;
    const user = await openQuest();
    expect(quest().queryByRole('button', { name: /^(Archived|Ended)/ })).toBeNull();
    await user.click(archive(/The chandler/));
    expect(await quest().findByRole('button', { name: 'Archived, 1' })).toBeTruthy();
  });

  // Purpose: neither an archived nor an ended hook is a notice any more, on the Scene or in the bar's menu.
  it('leaves archived and ended hooks out of the notices', async () => {
    await given();
    await openScene();
    await screen.findByRole('region', { name: 'A call to adventure, for the party' });
    const told = [...document.querySelectorAll('.notice-tile')].map((t) => t.textContent!);
    expect(told.some((t) => t.includes('Old Sedge the net mender'))).toBe(true);
    for (const gone of ['chandler', 'bell buoy', 'ferry hand']) expect(told.some((t) => t.includes(gone)), gone).toBe(false);
  });
});

describe('the archive (3)', () => {
  // Purpose (SB17: "A player archives a hook for themselves only"): one tap, no question; the hook goes to the fold here,
  // and stays open for another player of the party.
  it('archives a hook for this player alone', async () => {
    await given();
    const user = await openQuest();
    await user.click(archive(/The harbour office/));
    await waitFor(() => expect(tabs()[0]).toBe('Hooks, 1'));
    expect(cards()).toEqual([OWN]);
    expect(await screen.findByText('Archived')).toBeTruthy();
    expect(quest().getByRole('button', { name: 'Archived and ended, 4' })).toBeTruthy();
    expect(world.tables.player_marks.filter((m) => m.player_user_id !== sam)).toEqual([]);
    expect(screen.queryByRole('region', { name: 'A call to adventure, for the party' })).toBeNull();
    cleanup();
    await openQuest('tess');
    expect(cards()).toContain(PARTY);
  });

  // Purpose: Undo over confirm: the toast's Undo opens the hook again, on the database too.
  it('opens it again with Undo', async () => {
    await given();
    const user = await openQuest();
    await user.click(archive(/The harbour office/));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(cards()).toEqual([PARTY, OWN]));
    await waitFor(() => expect(world.tables.player_marks.at(-1)).toMatchObject({ mark: 'archived', undone: true }));
    await settle();
    expect(cards()).toEqual([PARTY, OWN]);
  });

  // Purpose: a tap the database refuses leaves the hook open and says why.
  it('leaves the hook open when the archive is refused, and says why', async () => {
    await given();
    const user = await openQuest();
    refuse('archive_hook', 'The weir gate is shut.');
    await user.click(archive(/The harbour office/));
    expect(await screen.findByText('The weir gate is shut.')).toBeTruthy();
    expect(cards()).toEqual([PARTY, OWN]);
    expect(screen.queryByText('Archived')).toBeNull();
  });

  // Purpose: the focus never falls out of the sheet: it goes to the next hook's box, then to the fold.
  it('moves the focus to the next hook, then to the fold', async () => {
    await given();
    const user = await openQuest();
    archive(/The harbour office/).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(archive(/Old Sedge/)));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(quest().getByRole('button', { name: 'Archived and ended, 5' })));
    expect(quest().getByText('No open hooks.')).toBeTruthy();
  });
});

describe('the GM ends a hook (4)', () => {
  // Purpose (#1728; Francis: "End it, players see it ended"): with the sheet open the hook goes to the fold, marked; the
  // GM's Undo opens it again.
  it('moves it to the fold live, and back when the GM undoes it', async () => {
    const { own } = await given();
    const user = await openQuest();
    await asGm(sam, () => runCommand(registry, world.db, as(gm), endHook, { send: { id: own, campaignId: campaign } }));
    await waitFor(() => expect(cards()).toEqual([PARTY]));
    await user.click(quest().getByRole('button', { name: 'Archived and ended, 4' }));
    expect(within(card(/Old Sedge/)!).getByText('Ended')).toBeTruthy();
    const end = world.tables.hook_send_ends.find((e) => e.send_id === own)!;
    await asGm(sam, async () => {
      const undone = await undoLatest(registry, world.db, as(gm), campaign, endHook.name, { table: 'hook_send_ends', id: String(end.id) });
      return { ok: undone.kind === 'undone' && undone.result.ok };
    });
    await waitFor(() => expect(cards().slice(0, 2)).toEqual([PARTY, OWN]));
  });
});

describe('the rumours (5; 97-P11)', () => {
  // Purpose (#2055): two places of one area share its heading, the newest area open, newest first, and each card names its
  // own place; the next one is folded under its name, the others in one fold.
  it('sorts them by the area where they were heard, the newest open', async () => {
    await given();
    const user = await openQuest();
    await user.click(quest().getByRole('button', { name: 'Rumours, 14' }));
    expect(heads()).toEqual(['Saltwick, newest first', 'Saltwick Island', 'Older places']);
    expect(cards()).toEqual(['Heard by the party: The customs men were', `Heard by ${P1_CHARACTER}: Old Sedge’s brother owes`]);
    expect(origins(screen.getByRole('dialog', { name: 'Quest' }))).toEqual(['The Tarred Door, Day 4', 'The jetty, Day 3']);
    expect(quest().queryByRole('button', { name: /^Archive:/ })).toBeNull();
    await user.click(quest().getByRole('button', { name: '9 rumours' }));
    expect(cards()).toHaveLength(11);
    // A place with no area above it is the heading itself, so its cards say the day alone.
    expect(origins(screen.getByRole('dialog', { name: 'Quest' })).slice(2)).toEqual(Array(9).fill('Day 2'));
    await user.click(quest().getByRole('button', { name: '3 places, 3 rumours' }));
    expect(cards()).toHaveLength(14);
  });

  // Purpose (hard rule 5; #2055): a place whose area the player may not know heads its own rumour; a place they were not
  // shown, in an area they know, stands under the area with the day alone; with neither it is "Place not known". No name
  // they may not know is anywhere on the screen.
  it('names neither a place nor an area that the player may not know', async () => {
    await given();
    const user = await openQuest();
    await user.click(quest().getByRole('button', { name: 'Rumours, 14' }));
    await user.click(quest().getByRole('button', { name: '3 places, 3 rumours' }));
    expect(heads().slice(3)).toEqual(['The tide mill', 'Place not known', 'The Reed Fens']);
    expect(origins(screen.getByRole('dialog', { name: 'Quest' })).slice(2)).toEqual(['Day 1', 'Day 1', 'Day 1']);
    expect(document.body.textContent).toContain('A lamp was seen under the ice.');
    expect(document.body.textContent).not.toMatch(/Lamplighter|Sunken Quarter|Eel Reeve|candle crypt/);
  });
});

describe('whose they are (6)', () => {
  // Purpose (hard rule 5): what was sent to Sam's character is not on Tess's sheet, archived or not.
  it('never shows another player’s hook or rumour', async () => {
    await given();
    const user = await openQuest('tess');
    expect(cards()).toEqual([PARTY, 'For the party: The chandler pays for']);
    await user.click(quest().getByRole('button', { name: 'Ended, 1' }));
    await user.click(quest().getByRole('button', { name: 'Rumours, 13' }));
    expect(document.body.textContent).not.toMatch(/Old Sedge|ferry hand/);
  });

  // Purpose (hard rule 10; page 32): the GM's view of Sam shows Sam's hooks, with Sam's archive, and nobody else's; to
  // archive one is Sam's own, so the tap says why and writes nothing.
  it('shows the GM that player’s Quest, and says the archive is the player’s own', async () => {
    await given();
    await asGm(gm, () => runCommand(registry, world.db, as(gm), sendHook, { campaignId: campaign, packId: 'pack-saltwick', hookId: 'manifest', actorId: moss, body: 'Only for Moss: the lantern was seen at the weir.', pays: '' }));
    const user = await openQuest('gmView');
    expect(cards()).toEqual([PARTY, OWN]);
    expect(quest().getByRole('button', { name: 'Archived and ended, 3' })).toBeTruthy();
    const before = world.tables.player_marks.length;
    await user.click(archive(/The harbour office/));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can archive this' })).toBeTruthy();
    expect(world.tables.player_marks).toHaveLength(before);
    expect(cards()).toEqual([PARTY, OWN]);
  });
});

describe('nothing, and not read (7)', () => {
  // Purpose (the empty state): each tab says in words that nothing was given.
  it('says so with no hook and no rumour', async () => {
    const user = await openQuest();
    expect(tabs()).toEqual(['Hooks, 0', 'Rumours, 0']);
    expect(quest().getByText('No hooks yet.')).toBeTruthy();
    await user.click(quest().getByRole('button', { name: 'Rumours, 0' }));
    expect(quest().getByText('No rumours yet.')).toBeTruthy();
  });

  // Purpose: when the ends can't be read the hooks stay, and the sheet says that a part is missing; opened again, with
  // the read working, the ended hook is in the fold and the words are gone.
  it('says when a part of it could not be read, and reads it again on the next opening', async () => {
    await given();
    world.failTable('hook_send_ends', 'Failed to fetch');
    const user = await openQuest();
    expect(quest().getByText('Couldn’t read all of it. Close this and open it again.')).toBeTruthy();
    expect(cards()).toContain(PARTY);
    await user.click(quest().getByRole('button', { name: 'Close' }));
    world.failTable('hook_send_ends', null);
    await user.click(screen.getByRole('button', { name: 'Quest' }));
    await waitFor(() => expect(quest().queryByText('Couldn’t read all of it. Close this and open it again.')).toBeNull());
    expect(quest().getByRole('button', { name: 'Archived and ended, 3' })).toBeTruthy();
  });

  // Purpose (#1958 with SB17): while the player's marks can't be read the Scene draws no notice, for an old one could stand
  // open; the sheet keeps the hooks and says that a part is missing. Read again, the archived ones are in the fold and the
  // notices are back.
  it('keeps the hooks while the marks can’t be read, and puts all right on the next opening', async () => {
    await given();
    world.failTable('player_marks', 'Failed to fetch');
    const user = await openQuest();
    expect(quest().getByText('Couldn’t read all of it. Close this and open it again.')).toBeTruthy();
    expect(cards()).toContain(PARTY);
    expect(quest().getByRole('button', { name: 'Ended, 1' })).toBeTruthy();
    expect(document.querySelector('.notice-tile')).toBeNull();
    await user.click(quest().getByRole('button', { name: 'Close' }));
    world.failTable('player_marks', null);
    await user.click(screen.getByRole('button', { name: 'Quest' }));
    await waitFor(() => expect(quest().getByRole('button', { name: 'Archived and ended, 3' })).toBeTruthy());
    expect(quest().queryByText('Couldn’t read all of it. Close this and open it again.')).toBeNull();
    expect(document.querySelector('.notice-tile')).toBeTruthy();
  });

  // Purpose (#1691, the second review): a hook the GM ended stands on the Scene only while the ends can't be read; the next
  // line of the log, of any kind, reads them again, with no tap.
  it('takes an ended call off the Scene at the next log line, once the ends can be read', async () => {
    await given();
    world.failTable('hook_send_ends', 'Failed to fetch');
    await openScene();
    const stands = () => [...document.querySelectorAll('.notice-tile')].some((t) => t.textContent!.includes('the bell buoy silenced'));
    await waitFor(() => expect(stands()).toBe(true));
    world.failTable('hook_send_ends', null);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    world.signInAs(gm);
    await act(() => world.db.rpc('advance_clock', { campaign, by_seconds: 600, seen_version: clock.version as number }));
    world.signInAs(sam);
    await waitFor(() => expect(stands()).toBe(false), { timeout: 3000 });
  });
});

describe('nothing to show while a part is missing (7)', () => {
  // Purpose: nothing read is not nothing given: while a part is missing neither tab says that there is none yet.
  it('never says "yet" over a read that failed', async () => {
    await addPlayersNotices(world, { gm, campaign, flag: '1' });
    world.failTable('hook_send_ends', 'Failed to fetch');
    const user = await openQuest();
    await user.click(archive(/The harbour office/));
    await waitFor(() => expect(cards()).toEqual([]));
    expect(quest().queryByText(/No .*hooks/)).toBeNull();
    await user.click(quest().getByRole('button', { name: 'Rumours, 0' }));
    expect(quest().getByText('Couldn’t read all of it. Close this and open it again.')).toBeTruthy();
    expect(quest().queryByText('No rumours yet.')).toBeNull();
  });
});

describe('Adventure beside it (9; 97-P35)', () => {
  // Purpose (SB17: "This reader and the Player tab take a figure from the same code"): over a rule stands the player's own
  // character with the chance that their Player tab shows for the same skill, and nobody else of the party.
  it('shows the player’s own chance, the same as on the Player tab', async () => {
    const rules = world.tables.library_entries.find((e) => e.kind === 'rulesSet' && Array.isArray((e.data as Record<string, unknown>).skills))!;
    const data = rules.data as { skills: Record<string, unknown>[] };
    rules.data = {
      ...data,
      skills: data.skills.map((s) => (s.id === 'hark' ? { ...s, default: 3 } : s)),
      gmReference: [{ id: 'doors', title: 'At a door', rulesFor: 'adventuring', actions: [{ name: 'Hark at a door', skill: 'hark' }], entries: [{ text: 'Hold your breath first.' }] }],
    };
    // Two letters each where the first clash, as on the marching order.
    world.addMember(campaign, world.addPerson('una@lantern.example', 'Una'), 'player', world.addCharacter(campaign, 'Bryn Alder', { ownerId: tess }));
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: 'Adventure' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Adventure' }));
    const own = within(await sheet.findByRole('region', { name: /’s? chances$/ }));
    expect(own.getByRole('heading').textContent).toContain(P1_CHARACTER);
    expect(own.getAllByRole('listitem').map((r) => r.textContent)).toEqual([expect.stringContaining('Hark at a door')]);
    expect(own.getByText('3 or more on d6')).toBeTruthy();
    expect(own.getByText('BF')).toBeTruthy();
    expect(sheet.getByText('Hold your breath first.')).toBeTruthy();
    expect(sheet.queryByText(/Moss|Bryn/)).toBeNull();
    // The Player tab's Skills book says the same chance as a percent (ptb-3): 4 of the 6 faces.
    await user.keyboard('{Escape}');
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(await screen.findByRole('button', { name: 'Skills' }));
    const skills = within(await screen.findByRole('dialog', { name: 'Skills' }));
    await user.click(await skills.findByRole('button', { name: 'Hark' }));
    expect(skills.getByRole('article', { name: 'Hark' }).textContent).toContain('67% or lower');
    expect(skills.getByRole('article', { name: 'Hark' }).textContent).toContain('Succeeds on a 3+, roll 1d6');
  });
});

describe('what it reads (8)', () => {
  // Purpose (perf P3a: Next turn stays one read for a player): the clock moving on reads nothing for the Quest.
  it('reads nothing more when the clock moves on', async () => {
    await given();
    await openQuest();
    await settle();
    const from = vi.spyOn(world.db, 'from');
    const rpc = vi.spyOn(world.db, 'rpc');
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    world.signInAs(gm);
    await world.db.rpc('advance_clock', { campaign, by_seconds: 600, seen_version: clock.version as number });
    world.signInAs(sam);
    await settle();
    const about = ['hook_send_givers', 'hook_send_ends', 'player_marks', 'hook_sends'];
    expect(from.mock.calls.filter(([table]) => about.includes(table as string))).toEqual([]);
    expect((rpc.mock.calls as unknown as [string][]).filter(([name]) => name === 'send_places')).toEqual([]);
  });
});
