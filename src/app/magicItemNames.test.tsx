// @vitest-environment jsdom
// What players call a magic item, on every screen of theirs that names it (#1674; scene-build SB4, "Magic item"; hard
// rule 5): the plain face name until the GM shows its name, the real one from then on. On the stand-in database, as Sam,
// Wren's player, holding a dagger the GM handed out. Invented names only. What it checks, in plain words:
//   1. With nothing shown, and with a property shown but not the name, the Pack, the item's sheet, the Player tab's At
//      hand, the Scene's card, the party stash, the toast of putting it there and the log all say the face name, and no
//      screen holds the real name anywhere; the spark stands once the property is shown.
//   2. Once the name is shown they read it at hand, in the Pack, and on the sheet with the shown property under it.
//   3. The shown rows are read as a tab with items opens, when a new item comes and when the device comes back, and on
//      no other change of the campaign: a tick alone sends no request for them (scripts/perf-count.mjs).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import { hideMagicRow, showMagicRow } from '../modules/expedition/magicItemRows.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { addCoin } from '../modules/inventory/purse.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const FACE = 'Green glass dagger';
const REAL = 'Tideglass of the Ninth Bell';
const SHED = {
  id: 'net-shed',
  name: 'The Net Shed',
  type: 'location',
  gm: { text: { blocks: [{ id: 'crate', p: `In the straw lies the ${REAL}, wrapped in a net.` }] } },
  treasure: [
    { text: FACE, magicItem: { name: REAL, properties: [{ id: 'keen', lead: 'Keen', text: 'Its edge never dulls.' }, { id: 'curse', lead: 'Curse', text: 'Its holder can never swim.' }] } },
    { text: 'Tin whistle' },
  ],
};

const registry = createAppRegistry();
let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';
let placeId = '';

/** Something the GM does on another device, then Sam's again. */
async function asGm<T>(run: (user: { id: string; roles: Record<string, 'gm'> }) => Promise<T>): Promise<T> {
  world.signInAs(gm);
  const done = await run({ id: gm, roles: { [campaign]: 'gm' } });
  world.signInAs(sam);
  return done;
}
const showRow = (rowId: string, show = true) =>
  asGm(async (user) => {
    const done = await runCommand(registry, world.db, user, show ? showMagicRow : hideMagicRow, { campaignId: campaign, placeId, itemKey: '0:thing', rowId });
    expect(done.ok).toBe(true);
  });
const hand = (entry: number, name: string) =>
  asGm(async (user) => {
    const done = await runCommand(registry, world.db, user, giveFind, { campaignId: campaign, to: wren, placeId, things: [{ name, qty: 1 }], coins: {}, rows: [{ key: `${entry}:thing`, qty: 1, of: 1 }] });
    expect(done.ok).toBe(true);
  });

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-net-shed', pack_id: 'pack-reed', kind: 'location', pack_entry_id: SHED.id, name: SHED.name, data: SHED });
  placeId = await asGm(async (user) => {
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
    const moved = await runCommand(registry, world.db, user, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: SHED.id, name: SHED.name, data: SHED } });
    if (!moved.ok) throw new Error(moved.message);
    const place = String(world.tables.places.find((p) => p.pack_entry_id === SHED.id)!.id);
    // The card's words name the item: shown to the players, the database writes the face name in them.
    expect((await runCommand(registry, world.db, user, showBookRow, { campaignId: campaign, placeId: place, group: 1, rowId: 'crate' })).ok).toBe(true);
    return place;
  });
  await hand(0, FACE);
  world.signInAs(sam);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((done) => setTimeout(done, 700)));

/** Opens the campaign as Sam (on his Player tab), settled. */
async function openAsSam() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}
type User = Awaited<ReturnType<typeof openAsSam>>;

/** Everything the page says or names, to a reader or a screen reader. */
const said = () => document.body.innerHTML;

/** Every screen of Sam's that names the dagger, each read whole: it says `name`, and none says `never`. */
async function everyScreen(user: User, name: string, never: string) {
  const says = async (where: string) => {
    await waitFor(() => expect(said(), where).toContain(name));
    // The real name leaks from anywhere on the page. The face name still stands on the Scene, which stays on the page
    // behind the other tabs, so for that one only the open tab and what lies over it are read.
    const page = never === REAL ? said() : [...document.querySelectorAll('.player__tab:not([hidden]), [role="dialog"]')].map((el) => el.innerHTML).join('');
    expect(page, where).toContain(name);
    expect(page, where).not.toContain(never);
  };
  await says('the Player tab');
  await openTab(user, 'Scene');
  await settle();
  // The Scene holds "New in your pack" and the log's line, which keep the face name after the show: the card until #1953
  // (it reads the store itself), the log for good (it says what was handed over). So only the leak is held here.
  expect(said(), 'the Scene').toContain(FACE);
  expect(said(), 'the Scene').not.toContain(never === FACE ? 'Its holder can never swim.' : never);
  await openTab(user, /^Pack\b/);
  await says('the Pack');
  await user.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
  const sheet = await screen.findByRole('dialog', { name });
  await says('the item’s sheet');
  await user.click(within(sheet).getByRole('button', { name: 'Close' }));
}

describe('what players call a magic item', () => {
  // Purpose 1. The leak is the real name on any screen: the whole page's markup is read, spoken labels included.
  it.each([
    ['nothing of it is shown', false],
    ['a property is shown and the name is not', true],
  ])('is its face name while %s', async (_when, property) => {
    if (property) await showRow('keen');
    // In hand, so that the Player tab's At hand names it too.
    world.tables.inventory_lines.find((l) => l.name === FACE)!.pinned = true;
    const user = await openAsSam();
    await everyScreen(user, FACE, REAL);
    expect(document.querySelectorAll('.pack__name .spark')).toHaveLength(property ? 1 : 0);
    // Put in the stash: its toast, the stash's screen, and the log.
    await user.click(screen.getByRole('button', { name: new RegExp(`^${FACE}`) }));
    const sheet = await screen.findByRole('dialog', { name: FACE });
    expect(within(sheet).queryByText('Its edge never dulls.') !== null).toBe(property);
    expect(sheet.innerHTML).not.toContain('Its holder can never swim.');
    await user.click(within(sheet).getByRole('button', { name: 'Give to' }));
    await user.click(await screen.findByRole('button', { name: 'Send to party stash' }));
    const toast = await screen.findByText(new RegExp(`${FACE}.*stash|stash.*${FACE}`, 'i'));
    expect(toast.textContent).not.toContain(REAL);
    await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
    expect(await within(await screen.findByRole('region', { name: 'Party Stash' })).findByRole('button', { name: `Take ${FACE}` })).toBeTruthy();
    expect(said()).not.toContain(REAL);
    const log = (await world.db.from('events').select('*').eq('campaign_id', campaign)) as unknown as { data: unknown[] };
    expect(JSON.stringify(log.data)).toContain(FACE);
    expect(JSON.stringify(log.data)).not.toContain(REAL);
  });

  // Purpose 2.
  it('is its real name once the name is shown, with what is shown of it and no more', async () => {
    await showRow('');
    await showRow('keen');
    world.tables.inventory_lines.find((l) => l.name === FACE)!.pinned = true;
    const user = await openAsSam();
    await everyScreen(user, REAL, FACE);
    await user.click(screen.getByRole('button', { name: new RegExp(`^${REAL}`) }));
    const sheet = await screen.findByRole('dialog', { name: REAL });
    expect(sheet.querySelector('.dialog__title .spark, .dialog__head .spark')).not.toBeNull();
    expect(within(sheet).getByText('Keen.').closest('p')?.textContent).toBe('Keen. Its edge never dulls.');
    expect(sheet.innerHTML).not.toContain('Curse');
    // A player has no eye on it.
    expect(within(sheet).queryAllByRole('switch', { name: /Show players/ })).toEqual([]);
  });

  // Purpose 3.
  it('is read again as the Pack opens, a new item comes or the device comes back, and not on a tick alone', async () => {
    const user = await openAsSam();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let asked = 0;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name === 'magic_rows_shown') asked += 1;
      return rpc(name, args);
    }) as never);
    await openTab(user, /^Pack\b/);
    await settle();
    expect(asked, 'the Pack opened').toBe(1);
    // A change of the campaign with no new item: coin, and the eye itself, which tells a player's device nothing.
    await asGm((by) => runCommand(registry, world.db, by, addCoin, { to: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, coins: { heron: 2 } }));
    await showRow('');
    await settle();
    expect(asked, 'a tick alone').toBe(1);
    expect(said()).not.toContain(REAL);
    await hand(1, 'Tin whistle');
    await waitFor(() => expect(said()).toContain(REAL));
    expect(asked, 'a new item').toBe(2);
    await showRow('', false);
    await act(async () => void window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(said()).not.toContain(REAL));
    expect(said()).toContain(FACE);
  });
});
