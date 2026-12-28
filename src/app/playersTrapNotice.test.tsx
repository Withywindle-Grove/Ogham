// @vitest-environment jsdom
// What a trap did, told to the player it caught (scene-build SB24, SB14; #1697; page 97, 97-P36, 97-Q17), on the whole
// player's screen against the stand-in database. Invented names only. In plain words:
//   1. the tile says "You fell for a trap! Be more careful." and what it did, and names no trap and no place;
//   2. a tap anywhere on it puts it away, for good, with an Undo; on the Player tab its row in the menu does the same;
//   3. a player with two caught characters has one tile for each, each beginning with whose it is;
//   4. a character nothing happened to still has the tile, with no second line;
//   5. it comes live, and goes again when the GM takes the spring back;
//   6. in the GM's view of a player the tile shows, and another player's never does.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { undoLatest } from '../core/undo.ts';
import { springTrap } from '../modules/expedition/trapState.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addTrapAlert, TRAP_KEPT } from '../testing/layoutTrapAlert.ts';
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
let campaign: string;
let brannoch: string;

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
  brannoch = await addP1Character(world, { gm, sam, fenPack });
  campaign = world.tables.campaigns[0]!.id as string;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const spring = (flag: '1' | 'two' | 'bare' = '1', caught = brannoch) => addTrapAlert(world, { gm, campaign, caught, flag });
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
const CAUGHT = 'You fell for a trap! Be more careful.';
const FIRE = /^Put away: You fell for a trap! Be more careful\. 4\sdamage taken\. On fire for 3\sturns\.$/;
const tiles = () => [...document.querySelectorAll('.notice-tile--trap')].map((t) => [...t.querySelectorAll('.notice-tile__lines > *')].map((l) => l.textContent!.replaceAll('\u00a0', ' ')));

describe('the player’s alert (97-P36)', () => {
  // Purpose (SB24, "It names no trap"): the player is told that a trap caught them and what it did to them. The trap's
  // name and row are nowhere on their page, and the tile doesn't name the place.
  it('says what the trap did, and names no trap', async () => {
    await spring();
    await openScene();
    await screen.findByRole('button', { name: FIRE });
    expect(tiles()).toEqual([[CAUGHT, '4 damage taken. On fire for 3 turns.']]);
    for (const kept of TRAP_KEPT.slice(0, 2)) expect(document.body.innerHTML).not.toContain(kept);
    for (const kept of TRAP_KEPT) expect(document.querySelector('.players-notices')!.innerHTML).not.toContain(kept);
  });

  // Purpose (97-P36; SB14; #2372): one tap puts it away, as the player's own mark, and Notices does not count it.
  it('a tap puts it away for good', async () => {
    await spring();
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: FIRE }));
    await waitFor(() => expect(tiles()).toEqual([]));
    expect(world.tables.player_marks).toMatchObject([{ player_user_id: sam, mark: 'putAway', kind: 'trap', about: world.tables.trap_alerts[0]!.id, undone: false }]);
    expect(await screen.findByText('Put away')).toBeTruthy();
    await openTab(user, 'Player');
    expect(await screen.findByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose (#2372): in the Player tab's menu the row has both lines and opens nothing, so its tap puts it away with a
  // toast; the menu says that nothing is left, keeps the focus, and Undo brings the row back.
  it('its row in the menu puts it away, and Undo brings it back', async () => {
    await spring();
    const user = await openScene();
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: 'Notices, 1 new' }));
    const card = await screen.findByRole('dialog', { name: 'Notifications' });
    const menu = within(card);
    expect(menu.getByText(CAUGHT)).toBeTruthy();
    expect(menu.getByText(/4\sdamage taken\. On fire for 3\sturns\./)).toBeTruthy();
    await user.click(menu.getByRole('button', { name: FIRE }));
    expect(await menu.findByText('Nothing new.')).toBeTruthy();
    expect(card.contains(document.activeElement)).toBe(true);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await menu.findByRole('button', { name: FIRE })).toBeTruthy();
    await waitFor(() => expect(world.tables.player_marks).toMatchObject([{ kind: 'trap', undone: true }]));
  });

  // Purpose (page 32; hard rule 10): in the GM's view the row's tap says whose it is to put away, and writes nothing.
  it('its row in the GM’s view says that only the player can put it away', async () => {
    await spring();
    const user = await openScene('gmView');
    await openTab(user, 'Player');
    await user.click(await screen.findByRole('button', { name: /^Notices, \d+ new$/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Notifications' })).getByRole('button', { name: FIRE }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can put this away' })).toBeTruthy();
    expect(world.tables.player_marks).toEqual([]);
  });

  // Purpose: a mis-tap costs nothing: Undo brings the alert back.
  it('Undo brings it back', async () => {
    await spring();
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: FIRE }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: FIRE })).toBeTruthy();
  });

  // Purpose (reading 9): one tile for each caught character, the second line beginning with whose it is.
  it('says whose it is where two of the player’s characters were caught', async () => {
    await spring('two');
    await openScene();
    await waitFor(() => expect(tiles()).toHaveLength(2));
    const lines = tiles().map(([title, did]) => [title, did]).sort((a, b) => a[1]!.localeCompare(b[1]!));
    expect(lines).toEqual([
      [CAUGHT, `${P1_CHARACTER}: 4 damage taken. On fire for 3 turns.`],
      [CAUGHT, 'Wren Saltmarsh-Underhill of the Long Quay: 1 damage taken. Your lamp is out.'],
    ]);
  });

  // Purpose: caught with no damage and no effect, the tile is its first line alone.
  it('has no second line where nothing was done', async () => {
    await spring('bare');
    await openScene();
    expect(await screen.findByRole('button', { name: `Put away: ${CAUGHT}` })).toBeTruthy();
    expect(tiles()).toEqual([[CAUGHT]]);
  });

  // Purpose: it reaches a Scene already open, and the GM's Undo of the spring takes it off again.
  it('comes live, and goes when the spring is taken back', async () => {
    await openScene();
    expect(tiles()).toEqual([]);
    await act(async () => {
      await spring();
      world.signInAs(sam);
      await new Promise((r) => setTimeout(r, 600));
    });
    await waitFor(() => expect(tiles()).toHaveLength(1));
    await act(async () => {
      world.signInAs(gm);
      const undone = await undoLatest(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, campaign, springTrap.name, null); // null: this test's one spring
      expect(undone).toMatchObject({ kind: 'undone', result: { ok: true } });
      world.signInAs(sam);
      await new Promise((r) => setTimeout(r, 600));
    });
    await waitFor(() => expect(tiles()).toEqual([]));
  });

  // Purpose (97-G74): the GM sees in a player's view what that player sees, and no other player's alert.
  it('shows in the GM’s view of that player', async () => {
    await spring();
    await openScene('gmView');
    await waitFor(() => expect(tiles()).toEqual([[CAUGHT, '4 damage taken. On fire for 3 turns.']]));
  });
  // Purpose: with two characters caught the view says whose each is, as the player's own screen does; and a spring made
  // while the view is open reaches it, as its Undo does.
  it('says whose each is in it, and follows a spring and its Undo', async () => {
    await openScene('gmView');
    expect(tiles()).toEqual([]);
    await act(async () => {
      await spring('two');
      await new Promise((r) => setTimeout(r, 600));
    });
    await waitFor(() => expect(tiles().map(([, did]) => did!.split(':')[0]).sort()).toEqual([P1_CHARACTER, 'Wren Saltmarsh-Underhill of the Long Quay']));
    await act(async () => {
      expect(await undoLatest(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, campaign, springTrap.name, null)).toMatchObject({ kind: 'undone', result: { ok: true } }); // null: this test's one spring
      await new Promise((r) => setTimeout(r, 600));
    });
    await waitFor(() => expect(tiles()).toEqual([]));
  });
  it('never shows another player’s in it', async () => {
    const tess = world.addPerson('tess@lantern.example', 'Tess');
    const moss = world.addCharacter(campaign, 'Moss', { ownerId: tess, approval: 'approved' });
    world.addMember(campaign, tess, 'player', moss);
    await spring('bare', moss);
    await openScene('gmView');
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(world.tables.trap_alerts).toHaveLength(1);
    expect(tiles()).toEqual([]);
  });
});
