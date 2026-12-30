// @vitest-environment jsdom
// The vote on the players' Scene (scene-build SB15; #1686; page 97, 97-P5, 97-P8, 97-P24, 97-P28, 97-P29), on the whole
// player's screen against the stand-in database. Invented names only. What it checks, in plain words:
//   1. a player calls a vote from the Caller tile: their tile says what to do, Yay is theirs and the other two say why
//      not; Undo, from the toast or from another device, takes the vote away;
//   2. any player may, the party's caller or not, with a caller or without, for the group of their page (#2495); a
//      second vote while one is open is refused in words;
//   3. another player reads who asks, is told under "!", votes by one tap and changes it, on this device and in the
//      database;
//   4. secret (hard rule 5): no count, and no other player's name or ballot, is on the page or in what is sent to it;
//   5. the last ballot ends it: the result is a notice, put away like the others, from its tile or its row in the menu;
//   6. at 0:00 the buttons stay and say that the vote has ended;
//   7. in the GM's view of a player nothing says whether they voted, and a tap says whose it is; the GM's own Scene has none;
//   8. the GM's pause and go on show here, and the runes share out the length that the GM set (#1666).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoLatest } from '../core/undo.ts';
import { callSceneVote, castSceneBallot, type SceneVoteChoice } from '../modules/expedition/sceneVotes.ts';
import { goOnTimer, pauseTimer, setVoteLength } from '../modules/expedition/timers.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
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
let ana: string;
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
  ana = world.addPerson('ana@lantern.example', 'Ana');
  brannoch = await addP1Character(world, { gm, sam, fenPack });
  campaign = world.tables.campaigns[0]!.id as string;
  moss = world.addCharacter(campaign, 'Moss', { ownerId: tess, approval: 'approved' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: ana, approval: 'approved' });
  world.addMember(campaign, tess, 'player', moss);
  world.addMember(campaign, ana, 'player', reed);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const as = (id: string): CurrentUser => ({ id, roles: { [campaign]: id === gm ? 'gm' : 'player' } });
const callerIs = (character: string | null) => {
  const row = world.tables.campaigns.find((c) => c.id === campaign)!;
  row.settings = { ...(row.settings as object | null), caller: character };
};

/** Does something as another person (or on another device), then gives the sign-in back to `back`. */
async function meanwhile<T>(who: string, back: string, act_: () => Promise<T>): Promise<T> {
  world.signInAs(who);
  const done = await act_();
  world.signInAs(back);
  return done;
}
/** Tess, Moss's player and the caller, calls a vote on her own device. */
async function tessCalls(back = sam) {
  callerIs(moss);
  const called = await meanwhile(tess, back, () => runCommand(registry, world.db, as(tess), callSceneVote, { campaignId: campaign, caller: { id: moss, campaignId: campaign, ownerType: 'user', ownerUserId: tess, approval: 'approved', archived: false } }));
  if (!called.ok) throw new Error(called.message);
  return called.value;
}
const votes = (who: string, choice: SceneVoteChoice) => meanwhile(who, sam, () => runCommand(registry, world.db, as(who), castSceneBallot, { vote: { id: String(world.tables.scene_votes[0]!.id), campaignId: campaign }, choice }));
const ballotOf = (who: string) => world.tables.scene_ballots.find((b) => b.player_user_id === who)?.choice;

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

const MINE = 'Explain your proposition to the party';
const THEIRS = 'Moss calls for a decision!';
const tile = async (name: string) => within(await screen.findByRole('region', { name }));
const pressed = (within_: Awaited<ReturnType<typeof tile>>) => within_.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
async function openCaller(user: User) {
  await user.click(await screen.findByRole('button', { name: /^Caller/ }));
  return within(await screen.findByRole('group', { name: 'Caller' }));
}
const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));

describe('the caller calls (1; 97-P5, 97-P28)', () => {
  beforeEach(() => callerIs(brannoch));

  // Purpose: Vote stands beside Notes; a tap calls the vote, folds the Caller tile and shows the caller's own tile.
  it('from the Caller tile: their tile, with Yay theirs from the start', async () => {
    const user = await openScene();
    const caller = await openCaller(user);
    expect(caller.getAllByRole('button').map((b) => b.textContent)).toEqual(['Vote', 'Notes']);
    await user.click(caller.getByRole('button', { name: 'Vote' }));
    const mine = await tile(MINE);
    expect(world.tables.scene_votes).toMatchObject([{ called_by: sam, state: 'open' }]);
    expect(pressed(mine)).toEqual(['Yay']);
    expect(mine.getByRole('timer').textContent).toMatch(/^(3:00|2:5\d)$/);
    expect(screen.queryByRole('group', { name: 'Caller' })).toBeNull();
    // Their own vote is given, so nothing waits for them under "!".
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
  });

  // Purpose (97-P28; never a dead button): the caller's Nay and Abstain look closed, and a tap says why and sends nothing.
  it('Nay and Abstain say why they are closed to the caller', async () => {
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    const mine = await tile(MINE);
    expect(mine.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-disabled')])).toEqual([['Yay', 'false'], ['Nay', 'true'], ['⋯Abstain', 'true']]);
    for (const word of ['Nay', 'Abstain']) {
      await user.click(mine.getByRole('button', { name: word }));
      expect(await screen.findByText('Your vote is Yay')).toBeTruthy();
      expect(screen.getByText('You called this vote, so you vote for it.')).toBeTruthy();
      await user.keyboard('{Escape}');
    }
    expect(ballotOf(sam)).toBe('yay');
  });

  // Purpose (Undo over confirm): the toast's Undo takes the vote away from the table.
  it('the toast’s Undo takes the vote away', async () => {
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    await tile(MINE);
    const toast = (await screen.findByText('You called a vote')).closest<HTMLElement>('.toast')!;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: MINE })).toBeNull());
    expect(world.tables.scene_votes).toMatchObject([{ undone: true, state: 'open' }]);
  });

  // Purpose (the other door to Undo): undone from the log on the caller's other device, it leaves this screen, live.
  it('an Undo on another device takes it away here too', async () => {
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    await tile(MINE);
    const row = { table: 'scene_votes' as const, id:String(world.tables.scene_votes[0]!.id) };
    expect(await undoLatest(registry, world.db, as(sam), campaign, callSceneVote.name, row)).toMatchObject({ kind: 'undone', result: { ok: true } });
    await waitFor(() => expect(screen.queryByRole('region', { name: MINE })).toBeNull());
  });
});

describe('who may call (2)', () => {
  // Purpose (#2495): a player who is not the caller calls a vote by the same tap: it is theirs, with Yay given.
  it('a player who is not the caller calls one', async () => {
    callerIs(moss);
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    expect(pressed(await tile(MINE))).toEqual(['Yay']);
    expect(world.tables.scene_votes).toMatchObject([{ called_by: sam, state: 'open' }]);
    expect(ballotOf(tess)).toBeNull();
  });

  // Purpose (#2495): the party needs no caller for a vote.
  it('a player calls one while the party has no caller', async () => {
    callerIs(null);
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    await tile(MINE);
    expect(world.tables.scene_votes).toMatchObject([{ called_by: sam, state: 'open' }]);
  });

  // Purpose (#2495): in a split party a player calls it for the group of their own character, not of the party's caller.
  it('is for the player’s own group, not the caller’s', async () => {
    callerIs(moss);
    world.tables.party_group_members.push(...[brannoch, moss].map((actor_id, i) => ({ campaign_id: campaign, actor_id, group_number: i === 0 ? 2 : 1 })));
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    await waitFor(() => expect(world.tables.scene_votes).toMatchObject([{ called_by: sam, group_number: 2 }]));
    expect(world.tables.scene_ballots.map((b) => b.player_user_id)).toEqual([sam]);
  });

  // Purpose (#2495; hard rule 5): Tess has characters in both groups, and group 2 votes. Sam, in group 1 alone, may not
  // know of that vote: his own call goes through.
  it('another group’s open vote, which he may not read, does not stop him', async () => {
    callerIs(moss);
    const heron = world.addCharacter(campaign, 'Heron', { ownerId: tess, approval: 'approved' });
    const reed = world.tables.actors.find((a) => a.name === 'Reed')!.id;
    world.tables.party_group_members.push(...[brannoch, moss, heron, reed].map((actor_id, i) => ({ campaign_id: campaign, actor_id, group_number: i < 2 ? 1 : 2 })));
    const theirs = await meanwhile(ana, sam, () => runCommand(registry, world.db, as(ana), callSceneVote, { campaignId: campaign, caller: { id: String(reed), campaignId: campaign, ownerType: 'user', ownerUserId: ana, approval: 'approved', archived: false } }));
    expect(theirs).toMatchObject({ ok: true, value: { group: 2, result: null } });
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    await tile(MINE);
    expect(world.tables.scene_votes).toMatchObject([{ group_number: 2, state: 'open' }, { called_by: sam, group_number: 1, state: 'open' }]);
  });

  // Purpose (#2495): one vote at a time for a group, also for a player who joined it after the call and has no ballot in it.
  it('his own group’s open vote refuses a second, though he joined after the call', async () => {
    world.tables.party_group_members.push({ campaign_id: campaign, actor_id: brannoch, group_number: 2 });
    await tessCalls();
    world.tables.party_group_members.pop();
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    expect(await screen.findByText('A vote is open already.')).toBeTruthy();
    expect(world.tables.scene_votes).toHaveLength(1);
    expect(ballotOf(sam)).toBeUndefined();
  });

  // Purpose (#2495; hard rule 10): a player whose character waits for the GM's approval has no group to call it for, and
  // the tap says what they need.
  it('a player with no character in play reads why not', async () => {
    callerIs(moss);
    world.tables.actors.find((a) => a.id === brannoch)!.approval = 'pending';
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    expect(await screen.findByText('You can call a vote once you have a character in play.')).toBeTruthy();
    expect(world.tables.scene_votes).toEqual([]);
  });

  it('one vote at a time: a second tap says that one is open', async () => {
    callerIs(brannoch);
    const user = await openScene();
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    await tile(MINE);
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    expect(await screen.findByText('A vote is open already.')).toBeTruthy();
    expect(world.tables.scene_votes).toHaveLength(1);
  });
});

describe('another player answers (3, 4; 97-P24)', () => {
  // Purpose: called while they look, the tile comes live, before the other notices; one tap votes, another changes it.
  it('comes live, takes a vote by one tap, and another tap changes it', async () => {
    const user = await openScene();
    await tessCalls();
    const theirs = await tile(THEIRS);
    expect(document.querySelector('.players-notices')!.firstElementChild!.getAttribute('aria-label')).toBe(THEIRS);
    expect(pressed(theirs)).toEqual([]);
    await user.click(theirs.getByRole('button', { name: 'Nay' }));
    await waitFor(() => expect(ballotOf(sam)).toBe('nay'));
    expect(pressed(theirs)).toEqual(['Nay']);
    await user.click(theirs.getByRole('button', { name: 'Abstain' }));
    await waitFor(() => expect(ballotOf(sam)).toBe('abstain'));
    expect(pressed(theirs)).toEqual(['⋯Abstain']);
    expect(theirs.getAllByRole('button').some((b) => b.getAttribute('aria-disabled') === 'true')).toBe(false);
  });

  // Purpose (SB14: what waits now is under "!"): from any tab the "!" says who asks and leads to the tile; once the
  // ballot is given it is quiet.
  it('waits under "!" until the ballot is given, and leads to the Scene', async () => {
    await tessCalls();
    const user = await openScene();
    await tile(THEIRS);
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    const urgent = within(await screen.findByRole('dialog', { name: 'Urgent' }));
    expect(urgent.getByText(THEIRS)).toBeTruthy();
    await user.click(urgent.getByRole('button', { name: 'Vote' }));
    await user.click((await tile(THEIRS)).getByRole('button', { name: 'Yay' }));
    expect(await screen.findByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
  });

  // Purpose (hard rule 5): after two of three have voted, nothing on the tile or in the read says so, or who has.
  it('shows no count and no voter, and is sent none', async () => {
    const read = vi.spyOn(world.db, 'rpc');
    await tessCalls();
    await votes(ana, 'nay');
    await openScene();
    await tile(THEIRS);
    const words = screen.getByRole('region', { name: THEIRS }).textContent!;
    expect(words).not.toMatch(/Reed|Ana|Tess/);
    expect(words.replace(/\d:\d\d/, '').replace(/\d+ (minute|second)s?/g, '')).not.toMatch(/\d/);
    const answers = await Promise.all(read.mock.results.filter((_, i) => String(read.mock.calls[i]![0]) === 'scene_votes_now').map((r) => r.value as Promise<{ data: Record<string, unknown>[] }>));
    expect(answers.length).toBeGreaterThan(0);
    for (const { data } of answers) {
      for (const row of data) expect(Object.keys(row).sort()).toEqual(['called_by', 'ends_at', 'group_number', 'length_seconds', 'my_choice', 'result', 'seconds_left', 'state', 'vote_id']);
      expect(JSON.stringify(data)).not.toContain(ana);
    }
  });
});

describe('the result (5; 97-P8)', () => {
  // Purpose: the last ballot, this device's own, ends the vote at once; its result is one line with ✕, which puts it
  // away for good (#2372).
  it('takes the tile’s place, and is put away for good', async () => {
    await tessCalls();
    await votes(ana, 'nay');
    const user = await openScene();
    (await tile(THEIRS)).getByRole('button', { name: 'Nay' }).focus();
    await user.keyboard('{Enter}');
    const result = within(await screen.findByRole('group', { name: 'Proposition fails! Do better.' }));
    expect(screen.queryByRole('region', { name: THEIRS })).toBeNull();
    // The focus was in the tile that went: it is not lost at the top of the page.
    expect(document.activeElement).not.toBe(document.body);
    await user.click(result.getByRole('button', { name: 'Put away: Proposition fails! Do better.' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Proposition fails! Do better.' })).toBeNull());
    expect(world.tables.player_marks).toMatchObject([{ player_user_id: sam, kind: 'vote', about: world.tables.scene_votes[0]!.id }]);
    await openTab(user, 'Player');
    expect(await screen.findByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose (#2372): in the Player tab's menu the result is all in its row, so the row's tap puts it away.
  it('is put away by its row in the menu', async () => {
    await tessCalls();
    await votes(ana, 'nay');
    const user = await openScene();
    await user.click((await tile(THEIRS)).getByRole('button', { name: 'Nay' }));
    await screen.findByRole('group', { name: 'Proposition fails! Do better.' });
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: 'Notices, 1 new' }));
    const menu = within(await screen.findByRole('dialog', { name: 'Notifications' }));
    await user.click(menu.getByRole('button', { name: 'Put away: Proposition fails! Do better.' }));
    expect(await menu.findByText('Nothing new.')).toBeTruthy();
    await waitFor(() => expect(world.tables.player_marks).toMatchObject([{ player_user_id: sam, kind: 'vote', undone: false }]));
  });

  // Purpose: ended by another player's ballot, the result comes here live.
  it('comes live when another player gives the last ballot', async () => {
    await tessCalls();
    const user = await openScene();
    await user.click((await tile(THEIRS)).getByRole('button', { name: 'Nay' }));
    await waitFor(() => expect(ballotOf(sam)).toBe('nay'));
    await votes(ana, 'abstain');
    expect(await screen.findByRole('group', { name: 'Tie. All smoke, no fire.' })).toBeTruthy();
  });
});

describe('at 0:00 (6; 97-P29)', () => {
  // Purpose: until the result is in, the runes are all dark and the buttons as they were; a tap says that it has ended.
  it('the buttons stay and say that the vote has ended', async () => {
    await tessCalls();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'end_scene_vote') return rpc(name, args);
      // No answer yet.
      const waiting = new Promise(() => undefined);
      return Object.assign(waiting, { setHeader: () => waiting });
    }) as never);
    world.tables.scene_votes[0]!.ends_at = new Date(Date.now() - 1000).toISOString();
    const user = await openScene();
    const theirs = await tile(THEIRS);
    expect(theirs.getByRole('timer').textContent).toBe('0:00');
    expect(document.querySelectorAll('.rune--lit, .rune--now')).toHaveLength(0);
    await user.click(theirs.getByRole('button', { name: 'Yay' }));
    expect(await screen.findByText('That vote has ended.')).toBeTruthy();
    expect(pressed(theirs)).toEqual([]);
    expect(ballotOf(sam)).toBeNull();
  });
});

describe('the GM’s clock (8; #1666)', () => {
  const asGm = (act_: () => Promise<{ ok: boolean }>) => meanwhile(gm, sam, act_);

  // Purpose: the GM pauses the vote and goes on with it, each on the GM's own device: the player's clock stands and says
  // so, a ballot is still taken, and then the clock runs again.
  it('a pause shows on the player’s screen, and so does its end', async () => {
    await tessCalls();
    const user = await openScene();
    const theirs = await tile(THEIRS);
    const vote = { id: String(world.tables.scene_votes[0]!.id), campaignId: campaign };
    expect(await asGm(() => runCommand(registry, world.db, as(gm), pauseTimer, { campaignId: campaign, vote }))).toMatchObject({ ok: true });
    expect(await theirs.findByText('Paused')).toBeTruthy();
    await user.click(theirs.getByRole('button', { name: 'Nay' }));
    await waitFor(() => expect(ballotOf(sam)).toBe('nay'));
    expect(await asGm(() => runCommand(registry, world.db, as(gm), goOnTimer, { campaignId: campaign, vote }))).toMatchObject({ ok: true });
    await waitFor(() => expect(theirs.queryByText('Paused')).toBeNull());
  });

  // Purpose: a vote of 1 minute begins with its runes alight, not with a third of them, as runes of 3 minutes would show
  // it (at most 8 of 24). A slow machine may see a few go out; half of them would be 30 seconds.
  it('the runes share out the length that the GM set', async () => {
    expect(await asGm(() => runCommand(registry, world.db, as(gm), setVoteLength, { campaignId: campaign, minutes: 1 }))).toMatchObject({ ok: true });
    await tessCalls();
    await openScene();
    await tile(THEIRS);
    const runes = document.querySelectorAll('.rune__line').length;
    expect(runes).toBeGreaterThan(0);
    expect(document.querySelectorAll('.rune--out').length).toBeLessThan(runes / 2);
  });
});

describe('the GM (7)', () => {
  // Purpose (a ballot is secret from the GM too; the View band): the player has voted, and nothing in the view says so.
  it('in his view of a player: the tile without the ballot, and each tap says whose it is', async () => {
    await tessCalls();
    await votes(sam, 'nay');
    const user = await openScene('gmView');
    const theirs = await tile(THEIRS);
    expect(pressed(theirs)).toEqual([]);
    await user.click(theirs.getByRole('button', { name: 'Yay' }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can vote here' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click((await openCaller(user)).getByRole('button', { name: 'Vote' }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can call a vote here' })).toBeTruthy();
    expect(ballotOf(sam)).toBe('nay');
    expect(world.tables.scene_votes).toHaveLength(1);
  });

  // Purpose: the players' tile is no part of the GM's own Scene; his notice of a vote is #1687's.
  it('his own Scene has no vote tile', async () => {
    await tessCalls(gm);
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, 'Scene');
    await settle();
    expect(document.querySelector('.vote-tile')).toBeNull();
  });
});
