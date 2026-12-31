// @vitest-environment jsdom
// The ways out of a town (#2254, #2255; docs/specs/town.md, TWN14, L2, L12; mockups M63, M64 and M74), in the whole app over
// the scenarios' own town on the stand-in. Invented names only. In plain words:
//   * a player whose character stands on a road that the pack marks a way out has Suggest a place, on its page and beside Move
//     on; it goes to the GM. One who may not suggest has neither: not in the town, or the party is on an expedition;
//   * the page says nothing more of a road whose mark the pack keeps for the GM;
//   * the GM has Start expedition on a road's page and at the foot of Places, by the ⋯ menu's own rule: the same sheet, and
//     none on an expedition, without a session, on the town's own page or in a house.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startSession } from '../modules/expedition/play.ts';
import type { TownPlaceRef } from '../modules/expedition/town.ts';
import { barMenu, openTab } from '../testing/playerTabs.ts';
import { endTrip, go, leaveWith, leaveWithout } from '../testing/scenarios/inTown.ts';
import type { Row } from '../testing/scenarios/sceneBuilder.ts';
import type { Who } from '../testing/scenarios/scenario.ts';
import { eye, HEALER, inMarket, inTheMarket, type Market } from '../testing/scenarios/stiltMarket.ts';
import { showInTown } from '../testing/showInTown.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const road = (id: string, name: string): TownPlaceRef => ({ key: `place:${id}`, name, group: 'other' });
const [STAIR, GATE] = [road('ferry-stair', 'The Ferry Stair'), road('mud-gate', 'The Mud Gate')];
const ROADS: Row[] = [
  { id: 'ferry-stair', name: STAIR.name, type: 'location', parentId: 'market', key: '781', wayOut: true },
  { id: 'mud-gate', name: GATE.name, type: 'location', parentId: 'market', key: '783', wayOut: true, gmOnly: ['wayOut'] },
];
/** What a place's entry says. While it is not on the page the entry is not read, so no tile of its mark could stand yet. */
const wordsAt = (name: string) => `Here you read of ${name}.`;
const SUGGEST = 'Suggest a place';
const START = 'Start expedition';

let s: StandInWorld;
let m: Market;

beforeEach(async () => {
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  s = standInWorld();
  // Everyone has said their name, so the app opens on the campaigns.
  for (const profile of s.world.tables.profiles) Object.assign(profile, { named_at: '2026-01-01T00:00:00Z' });
  // No map: the page has the list Places.
  // The town's own entry has the mark too: its page still has no tile. Each place has words, which come with its entry.
  const said = (name: unknown) => ({ gm: { text: { blocks: [{ id: 'said', p: wordsAt(String(name)) }] } } });
  m = await inTheMarket(s.ctx, { locations: [...inMarket(), ...ROADS].map((place) => ({ ...place, ...said(place.name) })), maps: [], entry: { wayOut: true, ...said('the town') } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const page = () => document.querySelector<HTMLElement>('.town-page');
const button = (name: string) => within(page()!).queryByRole('button', { name });
async function open(who: Who) {
  const { db } = await s.signIn(who);
  const user = userEvent.setup();
  render(<Root db={db} />);
  await user.click(await screen.findByRole('button', { name: /The Reedmouth Delve/ }));
  if (who !== 'gm') {
    // The first time, a tap on the character makes it the one they play.
    await waitFor(() => expect(screen.queryByText(/, tap to play$/) ?? barMenu()).toBeTruthy());
    const notYet = screen.queryByText(/, tap to play$/);
    if (notYet) await user.click(notYet);
    await openTab(user, 'Scene');
  }
  await waitFor(() => expect(page()?.querySelector('[data-area="card"]')?.textContent).toBeTruthy());
  await waitFor(() => expect(button('Places') ?? button('Map')).toBeTruthy());
  return user;
}
type User = Awaited<ReturnType<typeof open>>;
async function places(user: User) {
  await user.click(button('Places')!);
  return within(await screen.findByRole('dialog', { name: 'Places' }));
}
const session = () => s.ctx.as('gm', startSession, { campaignId: m.h.campaign.id });

describe('a player’s ways out of a town', () => {
  // Purpose (TWN14, L12): on the road where they stand, the tile opens the places their group has been at; what they pick goes to the GM.
  it('has Suggest a place on a road’s page, and the GM gets it', async () => {
    await endTrip(s.ctx, m);
    await session();
    await eye(s.ctx, m, STAIR, true);
    await go(s.ctx, 'playerA', m, [m.h.wren], STAIR);
    const user = await open('playerA');
    await user.click(await within(page()!).findByRole('button', { name: SUGGEST }));
    const sheet = within(await screen.findByRole('dialog', { name: SUGGEST }));
    await user.click(await sheet.findByRole('button', { name: /^Stilt Market/ }));
    await user.click(sheet.getByRole('button', { name: 'Suggest' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: SUGGEST })).toBeNull());
    cleanup();
    await open('gm');
    await within(page()!).findByRole('button', { name: /^Party will travel to / });
  });

  // Purpose: at the foot of the list it stands before Move on; the list closes first, and one pop-up is open at a time.
  it('has it at the foot of Places, before Move on', async () => {
    await endTrip(s.ctx, m);
    await eye(s.ctx, m, STAIR, true);
    const user = await open('playerA');
    const list = await places(user);
    const foot = list.getByRole('button', { name: 'Move on' }).parentElement!;
    expect(within(foot).getAllByRole('button').map((b) => b.textContent)).toEqual([SUGGEST, 'Move on']);
    expect(button(SUGGEST), 'the town’s own page').toBeNull();
    await user.click(within(foot).getByRole('button', { name: SUGGEST }));
    await screen.findByRole('dialog', { name: SUGGEST });
    expect(screen.queryByRole('dialog', { name: 'Places' })).toBeNull();
  });

  // Purpose (L2, hard rule 5): a house has no tile, and a gate whose mark the pack keeps for the GM looks like a house.
  it('says nothing of a mark that the pack keeps for the GM', async () => {
    await endTrip(s.ctx, m);
    for (const at of [HEALER, GATE]) {
      await go(s.ctx, 'gm', m, [m.h.wren], at);
      await open('playerA');
      await within(page()!).findByText(new RegExp(at.name));
      expect(button(SUGGEST), at.name).toBeNull();
      cleanup();
    }
  });

  // Purpose: on an expedition the caller asks, so a player in the town with the party has only Move on.
  it('has neither while the party is on an expedition', async () => {
    await endTrip(s.ctx, m);
    await eye(s.ctx, m, STAIR, true);
    // Which character is played is picked before the party leaves.
    await open('playerA');
    cleanup();
    await leaveWith(s.ctx, m, [m.h.wren, m.h.ash], m.market);
    await showInTown(s.world, s.ctx.who('gm').userId, m.h.campaign.id, [STAIR]);
    const user = await open('playerA');
    const list = await places(user);
    expect(list.getByRole('button', { name: 'Move on' })).toBeTruthy();
    expect(list.queryByRole('button', { name: SUGGEST })).toBeNull();
  });

  // Purpose: one who stayed while the party is away has no group to suggest for, and no tile that could only refuse.
  it('has neither for one who stayed behind, on the road too', async () => {
    await endTrip(s.ctx, m);
    await eye(s.ctx, m, STAIR, true);
    await go(s.ctx, 'gm', m, [m.h.ash], STAIR);
    await open('playerB');
    expect(button(SUGGEST), 'before the party leaves').toBeTruthy();
    cleanup();
    await leaveWithout(s.ctx, m, m.h.ash, m.hut);
    const user = await open('playerB');
    await within(page()!).findByText(new RegExp(STAIR.name));
    expect(button(SUGGEST)).toBeNull();
    const list = await places(user);
    expect(list.queryByRole('button', { name: SUGGEST })).toBeNull();
  });
});

describe('the GM’s ways into Start expedition', () => {
  /** Opens that place's page from Places. */
  async function read(user: User, at: TownPlaceRef) {
    await user.click((await places(user)).getByRole('button', { name: new RegExp(at.name) }));
    await within(page()!).findByText(wordsAt(at.name));
  }

  // Purpose (M63): the road's page has the filled tile, which opens the ⋯ menu's own sheet; the town's page and a house have none.
  // It is the one filled button there (#2457): "Move all here" is filled in a house and quiet on the road.
  it('stands on a road’s page alone, and opens the one sheet', async () => {
    await endTrip(s.ctx, m);
    await session();
    const user = await open('gm');
    await within(page()!).findByText(wordsAt('the town'));
    expect(button(START), 'the town’s own page').toBeNull();
    await read(user, HEALER);
    expect(button(START), 'a house').toBeNull();
    expect(button('Move all here')!.className, 'a house').toContain('button-primary');
    await read(user, GATE);
    await within(page()!).findByRole('button', { name: START });
    expect(button('Move all here')!.className, 'a road').toContain('button-secondary');
    await user.click(button(START)!);
    const sheet = within(await screen.findByRole('dialog', { name: START }));
    await sheet.findByRole('group', { name: 'Who goes' });
    expect(screen.getAllByRole('dialog', { name: START })).toHaveLength(1);
  });

  // Purpose (M64, twn-57): the foot of Places has it, quiet, and no Move on; Places closes first.
  it('stands at the foot of Places', async () => {
    await endTrip(s.ctx, m);
    await session();
    const user = await open('gm');
    const list = await places(user);
    expect(list.queryByRole('button', { name: 'Move on' })).toBeNull();
    await user.click(list.getByRole('button', { name: START }));
    await screen.findByRole('dialog', { name: START });
    expect(screen.queryByRole('dialog', { name: 'Places' })).toBeNull();
  });

  // Purpose: the ⋯ menu's rule. On an expedition, and while no session runs, the menu has no such row, and the page no way in.
  it.each([
    ['on an expedition', async () => void (await session())],
    ['while no session runs', async () => void (await endTrip(s.ctx, m))],
  ])('has none %s', async (_when: string, set: () => Promise<void>) => {
    await set();
    const user = await open('gm');
    const list = await places(user);
    expect(list.queryByRole('button', { name: START })).toBeNull();
    await user.click(list.getByRole('button', { name: new RegExp(STAIR.name) }));
    await within(page()!).findByText(wordsAt(STAIR.name));
    expect(button(START)).toBeNull();
  });
});
