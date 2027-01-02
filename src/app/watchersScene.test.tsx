// @vitest-environment jsdom
// The Scene of a player whose only character died (#2685; page 108, 108-1 and 108-1b, approved 2026-12-30; ssc-1 to
// ssc-5). They watch the group the character was in, and act for nobody. Against the stand-in database, with invented
// people and places. What may be read at all is src/testing/scenarios/watchers.scenario.ts's. In plain words:
//   1. the page is the group's: its place and its order, also where nobody living is left in the group; no Move on, no
//      Vote, no ⋯; Light opens the group's lights to read; the GM's view of this player is the same page;
//   2. the open vote is its title, its time and its runes: no buttons, no red edge; this device never ends it;
//   3. who plays a character, or is not known to watch yet, is no watcher.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { characterDies } from '../modules/characters/dies.ts';
import { chooseGroup } from '../modules/expedition/groupPlay.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { watchedGroupOf, type PlayersHost } from '../modules/expedition/sceneForPlayers.ts';
import { callSceneVote, endSceneVote } from '../modules/expedition/sceneVotes.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import type { CharacterLightView } from './LightSection.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayersSceneFactsContext } from './PlayersScenePage.tsx';
import type { PlayersVote } from './playersVote.ts';
import { VoteTile } from './PlayersVoteTile.tsx';
import { usePlayersVote } from './usePlayersVote.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/**
 * Sam's Wren and Tess's Ash on an expedition at the gallery. `apart`: Wren alone in Group 2, at a place of its own.
 * Then Wren dies.
 */
async function table({ apart = false, dies = true } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const tess = world.addPerson('tess@lantern.example', 'Tess');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: tess, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tess, 'player', ash);
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    tess: { id: tess, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  const refOf = (id: string, ownerUserId: string): CharacterRef => ({ id, campaignId: campaign, ownerType: 'user', ownerUserId, approval: 'approved', archived: false });
  const done = async <I, T, O>(run: Promise<{ ok: boolean; message?: string }> & { i?: I; t?: T; o?: O }) => {
    const result = await run;
    if (!result.ok) throw new Error(result.message);
  };
  world.signInAs(gm);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await done(runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: 'The Moth Gallery', placeId: null, packEntry: null }));
  let group = 1;
  if (apart) {
    await done(runCommand(registry, world.db, users.gm, chooseGroup, { character: { id: wren, campaignId: campaign, ownerUserId: sam }, group: null }));
    group = Number(world.tables.party_group_members.find((m) => m.actor_id === wren)!.group_number);
    await done(runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group, name: 'The Cellar Stair', placeId: null, packEntry: null }));
  }
  if (dies) await done(runCommand(registry, world.db, users.gm, characterDies, { character: refOf(wren, sam) }));
  return { gm, sam, tess, campaign, users, wren, ash, group, refOf, done };
}
type Table = Awaited<ReturnType<typeof table>>;

const light: Fact = { id: 'light', label: 'Light', value: 'Rushlight', sub: null, state: 'quiet', warn: false, die: null };
/** The dead character's own light, which the page must not offer to light. */
const ownLight = { ring: { from: null, open: false }, light: null, options: [] } as unknown as CharacterLightView;

function open(t: Table, { asGm = false, menuPlace = null as HTMLElement | null, onOpen = () => undefined as void } = {}) {
  world.signInAs(asGm ? t.gm : t.sam);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: asGm ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <PlayersSceneFactsContext.Provider value={{ facts: [light], onOpen, claim: () => undefined }}>
        <PartyGroups db={world.db} user={asGm ? t.users.gm : t.users.sam} campaign={campaign} menuPlace={menuPlace} light={ownLight} {...(asGm ? { player: t.sam } : {})} />
      </PlayersSceneFactsContext.Provider>
    </ToastHost>,
  );
}

const area = (container: HTMLElement, name: 'top' | 'bottom' | 'marching') => container.querySelector<HTMLElement>(`.players-page__area[data-area="${name}"]`)!;
const tilesOf = (row: HTMLElement) => [...row.querySelectorAll('.raised-tile__word')].map((w) => w.textContent);

describe('the page of one who watches (1)', () => {
  // Purpose (108-1, 108-1b; ssc-3, ssc-4): every tile that acts for the group is gone, what they may read stays, and it
  // is the same for the GM who looks at their Scene.
  it.each([{ asGm: false }, { asGm: true }])('has the group’s place and order, and nothing to act with (the GM’s view: $asGm)', async ({ asGm }) => {
    const t = await table();
    const menuPlace = document.body.appendChild(document.createElement('div'));
    const onOpen = vi.fn();
    const { container } = open(t, { asGm, menuPlace, onOpen });
    await screen.findByRole('heading', { name: 'The Moth Gallery' });
    await within(area(container, 'marching')).findByRole('button', { name: /^Ash/ });
    await waitFor(() => expect(tilesOf(area(container, 'bottom'))).toEqual(['Adventure']));
    // No circle of theirs, no ⋯ and no button of the list.
    expect(within(area(container, 'marching')).queryByRole('button', { name: /Wren|Edit marching order/ })).toBeNull();
    expect(menuPlace.childElementCount).toBe(0);
    // Light reads the group's lights, and never offers the dead character's.
    await userEvent.click(within(area(container, 'top')).getByRole('button', { name: 'Light: Rushlight.' }));
    expect(onOpen.mock.calls).toEqual([['light']]);
    await userEvent.click(within(area(container, 'top')).getByRole('button', { name: 'Caller: No caller' }));
    const under = screen.getByRole('group', { name: 'Caller' });
    expect(within(under).getAllByRole('button').map((b) => b.textContent)).toEqual(['Notes']);
    expect(under.querySelector('.raised-tile--wide')).not.toBeNull();
    menuPlace.remove();
  });

  // Purpose (ssc-4; review, finding 2): a hold on a circle, which starts a move for a player, says why it does not for one
  // who watches, and the order stays.
  it('a hold on a circle says whose order it is, and nothing moves', async () => {
    const t = await table();
    const { container } = open(t);
    await screen.findByRole('heading', { name: 'The Moth Gallery' });
    const ash = await within(area(container, 'marching')).findByRole('button', { name: /^Ash/ });
    fireEvent.pointerDown(ash, { clientX: 10, clientY: 10, pointerId: 1, pointerType: 'touch' });
    const popUp = await screen.findByRole('dialog', { name: "Can't move them now" }, { timeout: 2000 });
    expect(within(popUp).getByText('You watch this group: its players set the order.')).toBeTruthy();
    fireEvent.pointerUp(ash, { clientX: 10, clientY: 10, pointerId: 1, pointerType: 'touch' });
    expect(world.tables.events.filter((e) => String(e.type).startsWith('marching'))).toEqual([]);
  });

  // Purpose (ssc-1): the group they watch is the one the character was in, not the party's first, and it stays theirs to
  // read with nobody living in it.
  it('is the page of the character’s own group, with nobody living left in it', async () => {
    const t = await table({ apart: true });
    const { container } = open(t);
    await screen.findByRole('heading', { name: 'The Cellar Stair' });
    await waitFor(() => expect(area(container, 'marching').textContent).toMatch(/No one in Group 2 now|No characters yet/));
    expect(screen.queryByText('The Moth Gallery')).toBeNull();
  });

  // Purpose ("nothing changes" for who plays): the same table with Wren alive has Move on, Vote and the ⋯.
  it('leaves the page of one who plays as it was', async () => {
    const t = await table({ dies: false });
    const menuPlace = document.body.appendChild(document.createElement('div'));
    const { container } = open(t, { menuPlace });
    await within(menuPlace).findByRole('button', { name: 'Scene options' });
    expect(tilesOf(area(container, 'bottom'))).toEqual(['Adventure', 'Move on']);
    await userEvent.click(within(area(container, 'top')).getByRole('button', { name: 'Caller: No caller' }));
    expect(within(screen.getByRole('group', { name: 'Caller' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Vote', 'Notes']);
    menuPlace.remove();
  });
});

describe('the vote of one who watches (2)', () => {
  const FAR = 8_000_000_000_000;
  const shown = (watching: boolean): PlayersVote => ({
    held: { id: 'v', campaignId: 'fen', group: 1, result: null, endsAt: '', calledBy: null, secondsLeft: 161, lengthSeconds: 180, myChoice: null, clock: { overAt: FAR, secondsLeft: 161, readAt: FAR - 161_000 } },
    caller: 'Briar',
    mine: false,
    choice: null,
    watching,
  });

  // Purpose (ssc-2, ssc-5): who asks and the time, with no button and without the red edge that says "answer this".
  it('has its title and its time, no button and no red edge', () => {
    const { container, rerender } = render(<VoteTile vote={shown(true)} cast={() => Promise.resolve(null)} />);
    expect(screen.getByRole('heading', { name: 'Briar calls for a decision!' })).toBeTruthy();
    expect(container.querySelector('.runes')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.raised-tile--glowing')).toBeNull();
    rerender(<VoteTile vote={shown(false)} cast={() => Promise.resolve(null)} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(container.querySelector('.raised-tile--glowing')).not.toBeNull();
  });

  // Purpose ("a watcher never acts"): at 0:00 this device asks for no end, which the database would refuse; it reads again
  // until a player's device ended the vote, and then has the result.
  it('ends with another’s device, and then shows its result', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-23T18:00:00Z'), toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    const t = await table();
    // One more player, so that the vote does not end with the caller's own Yay.
    const kit = world.addPerson('kit@lantern.example', 'Kit');
    world.addMember(t.campaign, kit, 'player', world.addCharacter(t.campaign, 'Reed', { ownerId: kit, approval: 'approved' }));
    const pass =async (ms: number) => {
      await act(() => vi.advanceTimersByTimeAsync(ms));
      for (let i = 0; i < 3; i += 1) await act(() => vi.advanceTimersByTimeAsync(0));
    };
    world.signInAs(t.tess);
    await t.done(runCommand(registry, world.db, t.users.tess, callSceneVote, { campaignId: t.campaign, caller: t.refOf(t.ash, t.tess) }));
    const vote = { id: String(world.tables.scene_votes[0]!.id), campaignId: t.campaign };
    world.signInAs(t.sam);
    const asked = vi.spyOn(world.db, 'rpc');
    const ends = () => asked.mock.calls.filter(([name]) => (name as string) === 'end_scene_vote').length;
    const party = { members: new Map<string, number>(), marchers: [], watches: 1 };
    const { result } = renderHook(() => usePlayersVote({ db: world.db, user: t.users.sam, campaignId: t.campaign, playerId: t.sam, characterId: t.wren, active: true, party, beat: 0 }));
    await pass(0);
    expect(result.current).toMatchObject({ watching: true, vote: { watching: true, choice: null } });
    await pass(185_000);
    expect(ends()).toBe(0);
    expect(result.current.vote).not.toBeNull();
    world.signInAs(t.tess);
    await act(() => t.done(runCommand(registry, world.db, t.users.tess, endSceneVote, { vote })));
    world.signInAs(t.sam);
    await pass(30_000);
    expect(ends()).toBe(1);
    expect(result.current.result?.title).toBe('The Yays have it!');
  });
});

describe('who watches (3)', () => {
  const host = (watches: number | null) => ({ watches }) as PlayersHost;
  // Purpose: a character in play decides first, for it is in the page's small first read too; with none, the page waits
  // for what the database says and never takes silence for an answer.
  it('is nobody with a character in play, and not known until the database has said so', () => {
    expect(watchedGroupOf([{ ownerUserId: 'sam' }], host(2), 'sam')).toBeNull();
    expect(watchedGroupOf([{ ownerUserId: 'tess' }], host(2), 'sam')).toBe(2);
    expect(watchedGroupOf([{ ownerUserId: 'tess' }], host(null), 'sam')).toBeNull();
    expect(watchedGroupOf([{ ownerUserId: 'tess' }], undefined, 'sam')).toBeUndefined();
  });
});
