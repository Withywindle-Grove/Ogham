// @vitest-environment jsdom
// Switching characters on the screens (PLT12, #1847, #1737; page 99, 99-P30, P31, G4), against the stand-in database. The
// rule itself is src/testing/scenarios/characterSwitches.scenario.ts's; the look is tests/layout/plt12YourCharacters's.
// Invented names only. In plain words:
//   * between adventures Play switches at once; on an expedition it asks, the row waits, and Take back ends it;
//   * a refused tap says why;
//   * the player is told once of a Yes, a No, an expedition's end and a character archived or dead, also when the app was
//     closed meanwhile, and never of what they did themselves;
//   * the GM's note has Yes and No, each with Undo; another player's screen shows nothing.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { setActiveCharacter } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadPlayers, type Player } from '../core/gmCampaign.ts';
import { archiveCharacter } from '../modules/characters/commands.ts';
import { approveCharacterSwitch, loadCharacterSwitches, refuseCharacterSwitch, takeBackCharacterSwitch } from '../modules/characters/characterSwitch.ts';
import { endExpedition, loadScene } from '../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { addAway } from '../testing/layoutPlayerPage.ts';
import { addOwnCharacters } from '../testing/layoutSwitches.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmSwitchNotes } from './GmSwitchNotes.tsx';
import { switchAskedWords, switchEndedWords } from './switchWords.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
let world: FakeWorld;
let gm = '';
let sam = '';
let campaign = '';
let brannoch = '';

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack });
  campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const person = (id: string) => ({ id, roles: { [campaign]: id === gm ? 'gm' : 'player' } }) as CurrentUser;
const idOf = (name: string) => String(world.tables.actors.find((a) => a.name === name)!.id);
const playing = () => world.tables.members.find((m) => m.user_id === sam && m.campaign_id === campaign)!.active_actor_id;
const standing = () => world.tables.character_switches.map((s) => s.status);
const setUp = async ({ away = true, flag = '1' as '1' | 'waiting' } = {}) => {
  if (away) await addAway(world, { gm, campaign, flag: 'nomap' });
  await addOwnCharacters(world, { gm, player: sam, character: brannoch, flag });
};

/** What someone does on a device of their own, while `back` stays signed in here. */
async function elsewhere(who: string, back: string, send: () => Promise<{ ok: true } | { ok: false; message: string }>) {
  await act(async () => {
    world.signInAs(who);
    const done = await send();
    world.signInAs(back);
    if (!done.ok) throw new Error(done.message);
  });
}
const waitingOne = async () => (await loadCharacterSwitches(world.db, campaign, { waiting: true }))![0]!;
const gmAnswers = (yes: boolean, back = sam) =>
  elsewhere(gm, back, async () => runCommand(registry, world.db, person(gm), yes ? approveCharacterSwitch : refuseCharacterSwitch, { request: await waitingOne() }));
const gmArchives = (name: string) =>
  elsewhere(gm, sam, () => runCommand(registry, world.db, person(gm), archiveCharacter, { character: { id: idOf(name), campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false } }));
const gmEnds = () => elsewhere(gm, sam, async () => runCommand(registry, world.db, person(gm), endExpedition, { campaignId: campaign, expedition: (await loadScene(world.db, campaign))!.expedition! }));
const samAsks = (name: string, back = gm) =>
  elsewhere(sam, back, () => runCommand(registry, world.db, person(sam), setActiveCharacter, { campaignId: campaign, character: { id: idOf(name), ownerUserId: sam, approval: 'approved', archived: false } }));
const settle = () => act(() => new Promise((done) => setTimeout(done, 700)));

async function asSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}
async function openSheet(user: Awaited<ReturnType<typeof asSam>>) {
  await user.click(await screen.findByRole('button', { name: 'Character options' }));
  await user.click(screen.getByRole('button', { name: 'Your characters' }));
  return within(await screen.findByRole('dialog', { name: 'Your characters' }));
}
const rowOf = (sheet: ReturnType<typeof within>, name: string) => sheet.getAllByRole('listitem').find((row: HTMLElement) => row.textContent?.includes(name))!;
const toasts = () => [...document.querySelectorAll('.toast')].map((t) => t.textContent);

describe('Your characters, from ⋯', () => {
  // Purpose (AC 1, 5): the approved characters alone, and between adventures Play switches at once and shows the new one.
  it('lists the approved characters, and between adventures Play switches at once', async () => {
    await setUp({ away: false });
    world.addCharacter(campaign, 'Pending Pell', { ownerId: sam, approval: 'pending' });
    const user = await asSam();
    const sheet = await openSheet(user);
    expect(sheet.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'BBrannoch FenwardLantern Warden, level 3Playing now',
      'WWrenLantern Warden, level 2Play',
      'OOld HesperLantern Warden, level 4Play',
    ]);
    await user.click(sheet.getByRole('button', { name: 'Play Wren' }));
    await waitFor(() => expect(playing()).toBe(idOf('Wren')));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(standing()).toEqual([]);
    expect(toasts()).toEqual([]);
  });

  // Purpose (AC 2): on an expedition the row waits, the present character stays, another ask moves the wait, and Take back ends it with no toast.
  it('on an expedition asks the GM, and Take back ends it', async () => {
    await setUp();
    const user = await asSam();
    const sheet = await openSheet(user);
    await user.click(sheet.getByRole('button', { name: 'Play Wren' }));
    await waitFor(() => expect(rowOf(sheet, 'Wren').textContent).toContain('Waits for the GM'));
    expect(rowOf(sheet, 'Brannoch').textContent).toContain('Playing now');
    await user.click(sheet.getByRole('button', { name: 'Play Old Hesper' }));
    await waitFor(() => expect(rowOf(sheet, 'Old Hesper').textContent).toContain('Waits for the GM'));
    await waitFor(() => expect(sheet.getByRole('button', { name: 'Play Wren' })).toBeTruthy());
    await user.click(sheet.getByRole('button', { name: 'Take back: Old Hesper' }));
    await waitFor(() => expect(standing()).toEqual(['replaced', 'takenBack']));
    expect(sheet.queryByText('Waits for the GM')).toBeNull();
    expect(playing()).toBe(brannoch);
    await settle();
    expect(toasts()).toEqual([]);
  });

  // Purpose: a tap the database refuses changes nothing and says why.
  it('says why a tap is refused', async () => {
    await setUp();
    const user = await asSam();
    const sheet = await openSheet(user);
    Object.assign(world.tables.actors.find((a) => a.name === 'Wren')!, { status: 'dead' });
    await user.click(sheet.getByRole('button', { name: 'Play Wren' }));
    expect(await screen.findByText('That character is dead.')).toBeTruthy();
    expect(standing()).toEqual([]);
  });
});

describe('what the player is told', () => {
  // Purpose (AC 3): one toast for the GM's Yes, and the tab is the new character's.
  it('of a Yes, once', async () => {
    await setUp({ flag: 'waiting' });
    await asSam();
    await gmAnswers(true);
    expect(await screen.findByText('Your GM said yes. You now play Wren.', {}, { timeout: 3000 })).toBeTruthy();
    expect(playing()).toBe(idOf('Wren'));
    await settle();
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
  });

  // Purpose (AC 3): a No names who they still play.
  it('of a No', async () => {
    await setUp({ flag: 'waiting' });
    await asSam();
    await gmAnswers(false);
    expect(await screen.findByText('Your GM said no to Wren. You still play Brannoch Fenward.', {}, { timeout: 3000 })).toBeTruthy();
  });

  // Purpose (spec's table): the expedition's end makes the switch, and says so.
  it('of the switch at the expedition’s end', async () => {
    await setUp({ flag: 'waiting' });
    await asSam();
    await gmEnds();
    expect(await screen.findByText('The expedition ended. You now play Wren.', {}, { timeout: 3000 })).toBeTruthy();
  });

  // Purpose (AC 6): the character asked for is archived while the app is closed; the next opening tells it, once.
  it('of a request that ended while the app was closed, on the next opening', async () => {
    await setUp({ flag: 'waiting' });
    await asSam();
    await waitFor(() => expect(Object.keys(localStorage).some((key) => key.startsWith('grimoire.switchAsked:'))).toBe(true));
    cleanup();
    await gmArchives('Wren');
    await asSam();
    expect(await screen.findByText('Wren was archived. Your request has ended.', {}, { timeout: 3000 })).toBeTruthy();
    cleanup();
    await asSam();
    await settle();
    expect(toasts()).toEqual([]);
  });

  // Purpose (AC 6): each way a request ends reads differently, and the player's own taps say nothing.
  it('has words for each end', () => {
    expect(switchEndedWords({ status: 'ended', endReason: 'died' }, 'Wren', 'Ash')).toBe('Wren is dead. Your request has ended.');
    expect(switchEndedWords({ status: 'ended', endReason: 'gone' }, null, 'Ash')).toBe("You can't play that character now. Your request has ended.");
    expect(switchEndedWords({ status: 'refused', endReason: null }, 'Wren', null)).toBe('Your GM said no to Wren.');
    for (const status of ['takenBack', 'replaced', 'waiting'] as const) expect(switchEndedWords({ status, endReason: null }, 'Wren', 'Ash')).toBeNull();
  });
});

describe('the GM’s note', () => {
  let players: Player[] = [];
  const ASKED = 'Brannoch Fenward’s player asks to play Wren.';
  const tiles = () => screen.queryAllByRole('group').map((g) => g.getAttribute('aria-label'));
  async function openGm() {
    world.signInAs(gm);
    players = (await loadPlayers(world.db, campaign))!;
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={person(gm)} campaignId={campaign}>
          <GmNoticesProvider>
            <GmNoticeTiles />
            <GmSwitchNotes db={world.db} user={person(gm)} campaignId={campaign} active players={players} />
          </GmNoticesProvider>
        </CampaignLog>
      </ToastHost>,
    );
  }

  // Purpose (AC 3): the ask brings the note with no ✕; the player's Take back takes it away.
  it('comes with the ask and goes when its player takes it back', async () => {
    await setUp();
    await openGm();
    await samAsks('Wren');
    const tile = await screen.findByRole('group', { name: ASKED });
    expect(within(tile).getAllByRole('button').map((b) => b.textContent)).toEqual(['Yes', 'No']);
    await elsewhere(sam, gm, async () => runCommand(registry, world.db, person(sam), takeBackCharacterSwitch, { request: await waitingOne() }));
    await waitFor(() => expect(tiles()).toEqual([]), { timeout: 3000 });
  });

  // Purpose (AC 3): Yes switches, and Undo gives the character back and the note with it.
  it('Yes switches, and Undo brings the note back', async () => {
    await setUp({ flag: 'waiting' });
    await openGm();
    fireEvent.click(within(await screen.findByRole('group', { name: ASKED })).getByRole('button', { name: `Yes: ${ASKED}` }));
    const toast = (await screen.findByText('Brannoch Fenward’s player now plays Wren.')).closest<HTMLElement>('.toast')!;
    expect(playing()).toBe(idOf('Wren'));
    expect(tiles()).toEqual([]);
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await screen.findByRole('group', { name: ASKED });
    expect([playing(), standing()]).toEqual([brannoch, ['waiting']]);
  });

  // Purpose (AC 3): No leaves the player their character, with Undo too.
  it('No changes nobody, and has Undo', async () => {
    await setUp({ flag: 'waiting' });
    await openGm();
    fireEvent.click(within(await screen.findByRole('group', { name: ASKED })).getByRole('button', { name: `No: ${ASKED}` }));
    const toast = (await screen.findByText('You said no to Wren.')).closest<HTMLElement>('.toast')!;
    expect([playing(), standing()]).toEqual([brannoch, ['refused']]);
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await screen.findByRole('group', { name: ASKED });
    expect(standing()).toEqual(['waiting']);
  });

  // Purpose: an answer to a request its player took back a moment before says why, and the note is gone.
  it('says why an answer came too late', async () => {
    await setUp({ flag: 'waiting' });
    await openGm();
    const tile = await screen.findByRole('group', { name: ASKED });
    Object.assign(world.tables.character_switches[0]!, { status: 'takenBack' });
    fireEvent.click(within(tile).getByRole('button', { name: /^Yes: / }));
    expect(await screen.findByText('Its player took it back.')).toBeTruthy();
    await waitFor(() => expect(tiles()).toEqual([]));
  });

  // Purpose: a player who plays nobody is named themselves.
  it('names a player who plays nobody', () => {
    expect(switchAskedWords({ player: 'Sam', playing: null }, 'Wren')).toBe('Sam asks to play Wren.');
  });
});
