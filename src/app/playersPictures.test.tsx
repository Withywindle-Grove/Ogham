// @vitest-environment jsdom
// The pictures the GM shows the players, a tile each on their Scene (#1673; docs/specs/scene-build.md, SB4 "Pictures";
// page 97, 97-P21), on the whole player's screen against the stand-in database. Invented names only. In plain words:
//   1. a picture shown to the group is a tile over the place's card, the oldest first, before the notices; it holds the
//      picture and its alternative text, and nothing on the page says what it is of (hard rule 5);
//   2. one tap puts it away at once, for this player on every device; Undo brings it back; a refused tap brings it back
//      and says so; it is not kept under Notices;
//   3. a picture shown while the page is open arrives, and one the GM hides leaves, with no tap;
//   4. another group's picture never shows;
//   5. a picture that can't be loaded says so, with Try again, and can still be put away;
//   6. in the GM's view of a player the tile shows, and putting it away is the player's: the tap says so;
//   7. a move of the clock reads nothing for the pictures.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { hidePicture, putPictureAway, type PictureInput } from '../modules/expedition/pictureShows.ts';
import { callSceneVote } from '../modules/expedition/sceneVotes.ts';
import { sendHook } from '../modules/library/callsToAdventure.ts';
import { addPackPicture } from '../modules/library/packPictures.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { showEntryPicture } from './showEntryPicture.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const LURKER_ALT = 'A hunched shape under duckweed, one pale eye open.';
const OSK_ALT = 'A thin man with an eel trap on his back.';
/** What no player may read: whose picture it is, and the image's id. */
const NEVER = /Bog lurker|bog-lurker|art-lurker|Osk the Eeler|art-osk/;

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;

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
  const tess = world.addPerson('tess@lantern.example', 'Tess');
  await addP1Character(world, { gm, sam, fenPack });
  campaign = world.tables.campaigns[0]!.id as string;
  world.addMember(campaign, tess, 'player', world.addCharacter(campaign, 'Moss', { ownerId: tess, approval: 'approved' }));
  world.tables.packs.push({ id: 'weirs', owner_user_id: gm, campaign_id: null, name: 'The eel weirs', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-weirs', campaign_id: campaign, pack_id: 'weirs', option_choices: {}, priority: 9 });
  const pictured = async (kind: string, id: string, name: string, imageId: string, imageAlt: string) => {
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'weirs', kind, pack_entry_id: id, name, data: { id, name, imageId, imageAlt } });
    const kept = await meanwhile(gm, gm, () => runCommand(registry, world.db, as(gm), addPackPicture, { packId: 'weirs', ownerUserId: gm, mapId: imageId, type: 'art', image: new Blob([id], { type: 'image/png' }) }));
    if (!kept.ok) throw new Error(kept.message);
  };
  await pictured('statBlock', 'bog-lurker', 'Bog lurker', 'art-lurker', LURKER_ALT);
  await pictured('npc', 'osk', 'Osk the Eeler', 'art-osk', OSK_ALT);
  world.tables.library_entries.push({ id: 'hook-bounty', pack_id: 'weirs', kind: 'adventureHook', pack_entry_id: 'bounty', name: 'Bounty', data: { text: 'A bounty.', pays: '', giver: null, order: 0 } });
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

const picture = (of: 'lurker' | 'osk', group = 1): PictureInput => ({
  campaignId: campaign,
  group,
  entry: of === 'lurker' ? { packId: 'weirs', kind: 'statBlock', entryId: 'bog-lurker' } : { packId: 'weirs', kind: 'npc', entryId: 'osk' },
});
/** The GM's eye tapped open. */
async function show(of: 'lurker' | 'osk') {
  const done = await meanwhile(gm, sam, () => showEntryPicture(registry, world.db, as(gm), picture(of)));
  if (!done.ok) throw new Error(done.message);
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

const PUT_AWAY = 'Put away the picture: ';
const tile = (alt: string) => screen.findByRole('button', { name: `${PUT_AWAY}${alt}` });
const tiles = () => screen.queryAllByRole('button', { name: new RegExp(`^${PUT_AWAY}`) }).map((b) => b.getAttribute('aria-label')!.slice(PUT_AWAY.length));
const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));

describe('the picture’s tile (97-P21)', () => {
  // Purpose (hard rule 5): the tile is the picture with its alternative text, before a notice, and neither the page's
  // words nor its code names the creature or the image.
  it('holds the picture and its words alone, the oldest first, before the notices', async () => {
    await show('lurker');
    await show('osk');
    const sent = await meanwhile(gm, sam, () => runCommand(registry, world.db, as(gm), sendHook, { campaignId: campaign, packId: 'weirs', hookId: 'bounty', actorId: null, body: 'A bounty.', pays: '' }));
    expect(sent.ok).toBe(true);
    await openScene();
    const first = await tile(LURKER_ALT);
    await screen.findByRole('button', { name: /^Got it/ });
    expect(tiles()).toEqual([LURKER_ALT, OSK_ALT]);
    expect(first.textContent).toBe('');
    const img = await waitFor(() => first.querySelector('img')!);
    expect(img.alt).toBe(LURKER_ALT);
    const box = document.querySelector('.players-notices')!;
    expect([...box.children].map((el) => (el.classList.contains('notice-tile--picture') ? 'picture' : 'notice'))).toEqual(['picture', 'picture', 'notice']);
    expect(document.documentElement.outerHTML).not.toMatch(NEVER);
  });

  // Purpose (97-P24): an open vote waits for an answer, so its tile stands over a shown picture's.
  it('stands under an open vote', async () => {
    const moss = String(world.tables.actors.find((a) => a.name === 'Moss')!.id);
    const tess = String(world.tables.actors.find((a) => a.name === 'Moss')!.owner_user_id);
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    row.settings = { ...(row.settings as object | null), caller: moss };
    const called = await meanwhile(tess, sam, () => runCommand(registry, world.db, as(tess), callSceneVote, { campaignId: campaign, caller: { id: moss, campaignId: campaign, ownerType: 'user', ownerUserId: tess, approval: 'approved', archived: false } }));
    expect(called.ok).toBe(true);
    await show('lurker');
    await openScene();
    const picture_ = await tile(LURKER_ALT);
    const yay = await screen.findByRole('button', { name: /Yay/ });
    const box = document.querySelector('.players-notices')!;
    expect(box.children).toHaveLength(2);
    expect(box.children[0]!.contains(yay)).toBe(true);
    expect(box.children[1]!.contains(picture_)).toBe(true);
  });

  // Purpose: a picture shown while the page is open arrives, and one the GM hides goes, with no tap of the player's.
  it('arrives when the GM shows it, and leaves when the GM hides it', async () => {
    await openScene();
    await settle();
    expect(tiles()).toEqual([]);
    await show('lurker');
    await tile(LURKER_ALT);
    await meanwhile(gm, sam, () => runCommand(registry, world.db, as(gm), hidePicture, picture('lurker')));
    await waitFor(() => expect(tiles()).toEqual([]));
  });

  // Purpose: the page is one group's: a picture shown to another group is not on it, even for the same campaign.
  it('shows only the pictures of the group on the page', async () => {
    await show('lurker');
    world.tables.picture_shows[0]!.group_number = 2;
    await openScene();
    await settle();
    expect(tiles()).toEqual([]);
  });
});

describe('put away', () => {
  // Purpose: one tap takes the tile off at once and stores it for this player alone; it isn't kept under Notices; the
  // toast's Undo brings it back.
  it('one tap puts it away, and Undo brings it back', async () => {
    await show('lurker');
    const user = await openScene();
    await user.click(await tile(LURKER_ALT));
    expect(tiles()).toEqual([]);
    await waitFor(() => expect(world.tables.picture_put_aways).toMatchObject([{ player_user_id: sam, undone: false }]));
    expect(await screen.findByText('Picture put away')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Notices, \d/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await tile(LURKER_ALT)).toBeTruthy();
    expect(world.tables.picture_put_aways).toMatchObject([{ undone: true }]);
  });

  // Purpose: Undo shows the picture again at once, in its own place, before the database has answered.
  it('Undo shows it again before the answer comes', async () => {
    await show('lurker');
    await show('osk');
    const user = await openScene();
    await user.click(await tile(LURKER_ALT));
    await waitFor(() => expect(world.tables.picture_put_aways).toHaveLength(1));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    await settle();
    const rpc = world.db.rpc.bind(world.db);
    let answer = () => {};
    const held = new Promise<void>((done) => (answer = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'shown_pictures' ? held.then(() => rpc(name as never, args)) : rpc(name as never, args))) as never);
    await user.click(undo);
    expect(tiles()).toEqual([LURKER_ALT, OSK_ALT]);
    answer();
    await settle();
    expect(tiles()).toEqual([LURKER_ALT, OSK_ALT]);
  });

  // Purpose: a tap that is refused brings the tile back and says why.
  it('comes back when the tap is refused', async () => {
    await show('lurker');
    const user = await openScene();
    const button = await tile(LURKER_ALT);
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'put_picture_away' ? Promise.resolve({ data: null, error: { code: 'P0001', message: "That picture isn't shown to you now." } }) : rpc(name as never, args))) as never);
    await user.click(button);
    expect(await screen.findByText("That picture isn't shown to you now.")).toBeTruthy();
    expect(await tile(LURKER_ALT)).toBeTruthy();
  });

  // Purpose (hard rule 5): the GM hides the picture while a put away is under way, and it is refused for that: the picture
  // never stands again from this device's own copy, not from an earlier put away and its Undo, nor when the next read fails.
  it('stays away when it is refused because the GM has hidden it', async () => {
    await show('lurker');
    const user = await openScene();
    await user.click(await tile(LURKER_ALT));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.picture_put_aways).toMatchObject([{ undone: true }]));
    await settle();
    const button = await tile(LURKER_ALT);
    const rpc = world.db.rpc.bind(world.db);
    let refuse = () => {};
    const held = new Promise<void>((done) => (refuse = done));
    let down = false;
    let found: number | null = null;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      if (name === 'put_picture_away') return held.then(() => ({ data: null, error: { code: 'P0001', message: "That picture isn't shown to you now." } }));
      if (name !== 'shown_pictures') return rpc(name as never, args);
      if (down) return Promise.resolve({ data: null, error: { message: 'down' } });
      return Promise.resolve(rpc(name as never, args)).then((answer) => {
        found = ((answer as { data: unknown[] | null }).data ?? []).length;
        return answer;
      });
    }) as never);
    await user.click(button);
    const hid = await meanwhile(gm, sam, () => runCommand(registry, world.db, as(gm), hidePicture, picture('lurker')));
    expect(hid.ok).toBe(true);
    await waitFor(() => expect(found).toBe(0));
    await settle();
    down = true;
    refuse();
    expect(await screen.findByText("That picture isn't shown to you now.")).toBeTruthy();
    await settle();
    expect(tiles()).toEqual([]);
  });

  // Purpose: put away on another device of this player's, it leaves this one too.
  it('leaves when it is put away on another device', async () => {
    await show('lurker');
    await openScene();
    await tile(LURKER_ALT);
    const done = await runCommand(registry, world.db, as(sam), putPictureAway, { campaignId: campaign, copyId: String(world.tables.picture_shows[0]!.asset_id) });
    expect(done.ok).toBe(true);
    await waitFor(() => expect(tiles()).toEqual([]));
  });

  // Purpose: the GM's view of a player shows what that player sees, and the tap says that putting it away is theirs.
  it('is the player’s alone in the GM’s view', async () => {
    await show('lurker');
    const user = await openScene('gmView');
    await user.click(await tile(LURKER_ALT));
    expect(within(await screen.findByRole('dialog')).getByText('Only Sam can put this away')).toBeTruthy();
    expect(world.tables.picture_put_aways).toEqual([]);
    expect(tiles()).toEqual([LURKER_ALT]);
  });
});

describe('when it can’t be loaded, and what it asks for', () => {
  // Purpose: a picture with no link says so and can be tried again; ✕ still puts it away.
  it('says so, tries again, and can still be put away', async () => {
    await show('lurker');
    const from = world.db.storage.from.bind(world.db.storage);
    let down = true;
    vi.spyOn(world.db.storage, 'from').mockImplementation(((bucket: string) => ({ ...from(bucket), createSignedUrls: (paths: string[], seconds: number) => (down ? Promise.resolve({ data: null, error: { message: 'down' } }) : from(bucket).createSignedUrls(paths, seconds)) })) as never);
    const user = await openScene();
    const failed = await screen.findByRole('group', { name: LURKER_ALT });
    expect(within(failed).getByText('The picture couldn’t load.')).toBeTruthy();
    down = false;
    await user.click(within(failed).getByRole('button', { name: 'Try again' }));
    await waitFor(async () => expect((await tile(LURKER_ALT)).querySelector('img')).toBeTruthy());
    act(() => {
      document.querySelector('.notice-picture')!.dispatchEvent(new Event('error'));
    });
    await user.click(within(await screen.findByRole('group', { name: LURKER_ALT })).getByRole('button', { name: `${PUT_AWAY}${LURKER_ALT}` }));
    await waitFor(() => expect(world.tables.picture_put_aways).toHaveLength(1));
  });

  // Purpose (the per-tap targets of perf:count): Next turn moves the clock, and the pictures are not read for it.
  it('reads nothing more when the clock moves', async () => {
    await show('lurker');
    await openScene();
    await tile(LURKER_ALT);
    await settle();
    const rpc = vi.spyOn(world.db, 'rpc');
    const asked = () => rpc.mock.calls.map(([name]) => name as string);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    await act(async () => {
      await meanwhile(gm, sam, async () => world.db.rpc('advance_clock', { campaign, by_seconds: 600, seen_version: clock.version as number }));
      await new Promise((r) => setTimeout(r, 600));
    });
    // The move did reach this screen.
    expect(asked()).toContain('scene_for_players');
    expect(asked()).not.toContain('shown_pictures');
  });
});
