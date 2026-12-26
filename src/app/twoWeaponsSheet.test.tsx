// @vitest-environment jsdom
// Two weapons in hand from the item sheet (sitting C of the fixes loop 3: sc-3, sc-4; ruling fx3-11, #822), beside
// twoWeapons.test.tsx and twoWeaponsUndo.test.tsx (a pinned row's Wield). On the shared P1 character (Brannoch, the reed
// spear in hand, the eel knife pinned to the Player tab), against the stand-in database. Invented names only (hard rule 2).
// What it checks, in plain words:
//   (The sheet is the thing's pop-up on the Pack tab, and its Hold is the place "In hand" there: #1875, #1887.)
//   1. The item sheet's Hold on a two-handed knife puts the spear away, as a pinned row's Wield does; the toast names the
//      spear ("Eel knife in hand; Reed spear put away"), and its Undo brings back what was in hand.
//   2. The log's Undo of that Hold leaves the same state as the toast's, and the log's line names the spear too.
//   3. Hold on a one-handed knife beside the spear keeps both in hand, and no toast speaks of a put-away.
//   4. The equip warning's "anyway" and its offer follow the same rule: either way the spear is put away; the offer's
//      shield comes off as before, and "anyway" puts the held shield away with the spear (#1876), one Undo for both.
//   5. The toast of Wield on a pinned row names the weapon it put away (sc-4).
//   6. What the warning's offer takes off counts for no hands: a weapon that fits beside the new one stays (#1021, #1098).
//   7. The toast's Undo after the offer brings back what the hands rule put away; what the offer took off is a change of
//      its own in the log and stays off (#1021, item 3).
//   8. With two things in hand and a one-handed knife, the sheet and a pinned row's Wield ask which one goes (#1876), a
//      shield too; nothing changes before the pick, only the one picked is put away, and one Undo brings it back.
//   9. After a warning is passed "anyway", the question still comes, and the warning goes once it is answered.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../core/events.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registry() };
});

let world: FakeWorld;
let sam = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
/** Gives the knife's own copy `hands` (the pack's word for how many hands it takes). */
function knifeHands(hands: number) {
  const knife = lineOf('line-p1-knife');
  knife.item_data = { ...(knife.item_data as Record<string, unknown>), hands };
}
/** A reed shield held, and the setting's warning for a two-handed weapon beside a shield (invented, as smoke's). */
function shieldAndWarning() {
  const spear = lineOf('line-p1-spear');
  world.tables.inventory_lines.push({ ...spear, id: 'line-p1-shield', name: 'Reed shield', category: 'armour', weight_coin: 50, equipped: true, pinned: false, item_data: { slot: 'shield' }, source_pack_id: null, source_entry_id: null });
  world.tables.library_entries.push({ id: 'entry-warn-two-handed', pack_id: 'pack-p1-fen', kind: 'hook', pack_entry_id: 'warn-two-handed', name: 'warn-two-handed', data: { id: 'warn-two-handed', name: 'warn-two-handed', kind: 'warn', when: 'equip', test: 'item.hands == 2 and equipped.shield != null', message: '{item.name} needs both hands.', offer: 'stowOther' } });
}
/** What is in hand now, as stored: the spear's and the knife's `equipped`. */
const inHandNow = () => ({ spear: lineOf('line-p1-spear').equipped, knife: lineOf('line-p1-knife').equipped });
const allInHand = () => ({ ...inHandNow(), shield: lineOf('line-p1-shield').equipped });
const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));
const campaignOf = () => String(world.tables.actors.find((a) => a.id === lineOf('line-p1-knife').actor_id)!.campaign_id);

/** Opens Brannoch's Player tab as Sam, settled. */
async function opened() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  expect(await screen.findByRole('region', { name: 'Pinned' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}
/** Opens the knife's item sheet from the Pack tab. */
async function knifeSheet() {
  const user = await opened();
  await openTab(user, 'Pack');
  await user.click((await screen.findAllByRole('button', { name: /^Eel knife/ }))[0]!);
  return user;
}
/** The log's line for the put-on of `type`, and its words as Sam reads them. */
async function logLine(type: string) {
  world.signInAs(sam);
  const log = await loadLog(world.db, campaignOf());
  const entry = groupEntries(log!.events).find((e) => e.main.type === type)!;
  return { entry, words: describeEntry(entry, await loadLogNames(world.db, campaignOf(), sam), createAppRegistry()) };
}

describe('two weapons in hand from the item sheet (sc-3, sc-4)', () => {
  // Purpose 1.
  it('Hold on a two-handed knife puts the spear away, says so, and the toast’s Undo brings it back', async () => {
    knifeHands(2);
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    expect(await screen.findByText('Eel knife in hand; Reed spear put away')).toBeTruthy();
    expect(inHandNow()).toEqual({ spear: false, knife: true });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(inHandNow()).toEqual({ spear: true, knife: false }));
  });

  // Purpose 2.
  it('the log’s Undo of that Hold leaves the same state, and its line names the spear', async () => {
    knifeHands(2);
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await waitFor(() => expect(inHandNow()).toEqual({ spear: false, knife: true }));
    const { entry, words } = await logLine('inventory.equip');
    expect(entry.events).toHaveLength(2);
    expect(words).toBe('You equipped Eel knife; Reed spear put away.');
    const me: CurrentUser = { id: sam, roles: { [campaignOf()]: 'player' } };
    const undone = await runCommand(createAppRegistry(), world.db, me, undoChange, { campaignId: campaignOf(), eventId: entry.main.id, authorUserId: sam });
    expect(undone.ok).toBe(true);
    expect(inHandNow()).toEqual({ spear: true, knife: false });
  });

  // Purpose 3.
  it('Hold on a one-handed knife keeps the spear in hand, with no put-away toast', async () => {
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await waitFor(() => expect(inHandNow()).toEqual({ spear: true, knife: true }));
    await settle();
    expect(screen.queryByText(/put away/)).toBeNull();
    expect((await logLine('inventory.equip')).words).toBe('You equipped Eel knife.');
  });

  // Purpose 4.
  it('the warning’s "anyway" puts the spear and the shield away, and one Undo brings both back', async () => {
    knifeHands(2);
    shieldAndWarning();
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await screen.findByText('Eel knife needs both hands.');
    await user.click(screen.getByRole('button', { name: /anyway/i }));
    expect(await screen.findByText('Eel knife in hand; Reed spear and Reed shield put away')).toBeTruthy();
    expect(allInHand()).toEqual({ spear: false, knife: true, shield: false });
    expect((await logLine('inventory.equipAnyway')).words).toBe('You equipped Eel knife despite a warning; Reed spear and Reed shield put away.');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(allInHand()).toEqual({ spear: true, knife: false, shield: true }));
  });

  // Purpose 8.
  it.each(['the item sheet', 'a pinned row’s Wield'])('%s asks which of two things goes, and only that one does', async (from) => {
    shieldAndWarning();
    const user = from === 'the item sheet' ? await knifeSheet() : await opened();
    if (from === 'the item sheet') await user.click(await screen.findByRole('button', { name: 'In hand' }));
    else await user.click(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: 'Wield Eel knife' }));
    const question = await screen.findByRole('dialog', { name: 'Both hands full. Which do you replace?' });
    expect(within(question).getAllByRole('button').map((b) => b.textContent)).toEqual(['✕', 'Reed spear', 'Reed shield']);
    expect(allInHand()).toEqual({ spear: true, knife: false, shield: true });
    await user.click(within(question).getByRole('button', { name: 'Reed shield' }));
    expect(await screen.findByText('Eel knife in hand; Reed shield put away')).toBeTruthy();
    expect(allInHand()).toEqual({ spear: true, knife: true, shield: false });
    expect((await logLine('inventory.equip')).entry.events).toHaveLength(2);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(allInHand()).toEqual({ spear: true, knife: false, shield: true }));
  });

  // Purpose 9.
  it('asks after "anyway" too, from the warning, which goes with the answer', async () => {
    shieldAndWarning();
    world.tables.library_entries.push({ id: 'entry-warn-crowded', pack_id: 'pack-p1-fen', kind: 'hook', pack_entry_id: 'warn-crowded', name: 'warn-crowded', data: { id: 'warn-crowded', name: 'warn-crowded', kind: 'warn', when: 'equip', test: 'equipped.hand != null', message: 'The hands are full.' } });
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await user.click(await screen.findByRole('button', { name: 'Do it anyway' }));
    await user.click(await screen.findByRole('button', { name: 'Reed spear' }));
    await waitFor(() => expect(allInHand()).toEqual({ spear: false, knife: true, shield: true }));
    await waitFor(() => expect(screen.queryByText('The hands are full.')).toBeNull());
    expect(await logLine('inventory.equipAnyway')).toMatchObject({ words: 'You equipped Eel knife despite a warning; Reed spear put away.' });
  });

  // Purpose 4.
  it('the warning’s offer stows the shield and puts the spear away', async () => {
    knifeHands(2);
    shieldAndWarning();
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await user.click(await screen.findByRole('button', { name: 'Stow the Reed shield' }));
    expect(await screen.findByText('Eel knife in hand; Reed spear put away')).toBeTruthy();
    expect({ ...inHandNow(), shield: lineOf('line-p1-shield').equipped }).toEqual({ spear: false, knife: true, shield: false });
  });

  // Purpose 6.
  it('the warning’s offer takes off the spear only: a hook that fits beside the knife stays in hand', async () => {
    const spear = lineOf('line-p1-spear');
    world.tables.inventory_lines.push({ ...spear, id: 'line-p1-hook', name: 'Boat hook', pinned: false, source_pack_id: null, source_entry_id: null });
    world.tables.library_entries.push({ id: 'entry-warn-crowded', pack_id: 'pack-p1-fen', kind: 'hook', pack_entry_id: 'warn-crowded', name: 'warn-crowded', data: { id: 'warn-crowded', name: 'warn-crowded', kind: 'warn', when: 'equip', test: 'equipped.hand != null', message: 'The hands are full.', offer: 'swap' } });
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await user.click(await screen.findByRole('button', { name: 'Swap for the Reed spear' }));
    await waitFor(() => expect(inHandNow()).toEqual({ spear: false, knife: true }));
    await settle();
    expect(lineOf('line-p1-hook').equipped).toBe(true);
    expect(screen.queryByText(/put away/)).toBeNull();
  });

  // Purpose 7.
  it('Undo after the offer brings the spear back and leaves the shield stowed', async () => {
    knifeHands(2);
    shieldAndWarning();
    const user = await knifeSheet();
    await user.click(await screen.findByRole('button', { name: 'In hand' }));
    await user.click(await screen.findByRole('button', { name: 'Stow the Reed shield' }));
    await screen.findByText('Eel knife in hand; Reed spear put away');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(inHandNow()).toEqual({ spear: true, knife: false }));
    expect(lineOf('line-p1-shield').equipped).toBe(false);
  });

  // Purpose 5.
  it('Wield on a pinned row names the weapon it put away', async () => {
    knifeHands(2);
    const user = await opened();
    await user.click(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: 'Wield Eel knife' }));
    expect(await screen.findByText('Eel knife in hand; Reed spear put away')).toBeTruthy();
  });
});
