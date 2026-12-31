// @vitest-environment jsdom
// Undo of the Log's lines that the old town screens wrote (#2279). The screens are gone; their lines stay in the Log of a
// campaign, and the Log's Undo on each still works. The tests came from the screens' own files (gmTownPlaces.test.tsx,
// stockTable.test.tsx), and write the lines by their commands. Invented shop, places and things only, on the stand-in.
//   * Hide all is one line, and its one Undo brings back what it hid;
//   * Undo of an older show of a place is refused while a newer one of the same town stands;
//   * Undo of a Reset puts back what that Reset changed, and nothing of an earlier one;
//   * Undo of one flip leaves a later flip of another thing.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { resetStock, setStock } from '../modules/requests/shopStock.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { LogView } from './LogView.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const lines = (type: string) => world.tables.events.filter((e) => e.type === type && !e.undone);
/** The Log's Undo on one line: `undoChange` on that line's id. */
const undoLine = (line: Record<string, unknown> | undefined) => runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line!.id), authorUserId: gmId });

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetCampaignSetting();
});
afterEach(cleanup);

const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, playerView: { text: 'Smoke over reed roofs.' } };
const STALL = { key: 'service:stall', name: 'The Tinker’s Stall', group: 'shop' as const };
const LODGING = { key: 'lodging:a common lodging', name: 'A common lodging', group: 'lodging' as const };
const stored = () => world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!.town as Record<string, { shown: boolean }>;
/** The party in Reedmouth during an expedition, with the town's list as stored. */
async function inTown(town: Record<string, unknown> = {}) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-town', pack_id: 'pack-reed', kind: 'location', pack_entry_id: TOWN.id, name: TOWN.name, data: TOWN });
  for (const [id, name] of [['chapel', 'The Lantern Chapel'], ['hall', 'Wardens’ Hall']] as const)
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: id, name, data: { id, name, type: 'location', parentId: TOWN.id } });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  expect((await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } })).ok).toBe(true);
  Object.assign(world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!, { safety: 'safe', town });
  return async () => (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!.place!;
}

// Purpose (TW1d, hx-2): Hide all is one line of the Log, and its one Undo brings back every place that it hid, and none
// that was hidden before.
it("hides what players see, leftovers included, with no toast; the log's one Undo brings them back", async () => {
  const town = await inTown({
    'service:stall': { name: 'The Tinker’s Stall', kind: 'shop', shown: true, open: true },
    'lodging:a common lodging': { name: 'A common lodging', kind: 'lodging', shown: true, open: true },
    'place:hall': { name: 'Wardens’ Hall', kind: 'other', shown: false, open: true },
  });
  const shown = () => Object.entries(stored()).flatMap(([key, e]) => (e.shown ? [key] : [])).sort();
  expect((await runCommand(registry, world.db, gm(), showTownPlace, { campaignId: campaign, place: await town(), entry: STALL, others: [LODGING], shown: false })).ok).toBe(true);
  expect(shown()).toEqual([]);
  expect(lines('town.showPlace')).toHaveLength(1);
  expect(await undoLine(lines('town.showPlace')[0])).toMatchObject({ ok: true });
  expect(shown()).toEqual(['lodging:a common lodging', 'service:stall']);
});

// Purpose (#847, FX3-14): Undo on the older of two shows in one town never takes back the newer show of another place on
// the same town row: it is refused, and both places stay shown.
it("leaves a newer place shown when the log's Undo is tapped on an older show in the same town", async () => {
  const town = await inTown();
  for (const entry of [{ key: 'place:chapel', name: 'The Lantern Chapel', group: 'other' as const }, { key: 'place:hall', name: 'Wardens’ Hall', group: 'other' as const }])
    expect((await runCommand(registry, world.db, gm(), showTownPlace, { campaignId: campaign, place: await town(), entry, shown: true })).ok).toBe(true);
  const older = lines('town.showPlace').find((e) => JSON.stringify(e.after).includes('place:chapel') && !JSON.stringify(e.after).includes('place:hall'));
  expect(await undoLine(older)).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
  expect([stored()['place:chapel']?.shown, stored()['place:hall']?.shown]).toEqual([true, true]);
});

const set = async (itemId: string, answer: 'in' | 'out') => expect((await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId, day: 1, answer })).ok).toBe(true);
const reset = async (itemIds: string[]) => expect((await runCommand(registry, world.db, gm(), resetStock, { campaignId: campaign, serviceId: 'stall', day: 1, itemIds })).ok).toBe(true);
const answers = () => Object.fromEntries(world.tables.shop_stock.filter((r) => !r.undone).map((r) => [r.item_id, r.answer]));

// Purpose (review of #784, finding 1): Reset's Undo takes back this Reset, even when the first row it could name is
// already on "?" from an earlier Reset (the database writes no event on a row the Reset leaves as it is).
it('the log’s Undo on a Reset puts back what this Reset changed, with a row already on "?" first', async () => {
  await set('rope', 'in');
  await reset(['rope']);
  await set('spyglass', 'in');
  await reset(['rope', 'spyglass']);
  expect(answers()).toEqual({ rope: 'undecided', spyglass: 'undecided' });
  expect(await undoLine(lines('stock.reset').at(-1))).toMatchObject({ ok: true });
  expect(answers()).toEqual({ rope: 'undecided', spyglass: 'in' });
});

// Purpose (seam 2 by the log's door, story 41; review of #784, finding 4): the log's Undo on the rope's flip puts the
// rope back on "?" and leaves a later flip of another thing as it is.
it('the log’s Undo on one flip leaves a later flip of another thing', async () => {
  await set('rope', 'in');
  await set('spyglass', 'out');
  const user = userEvent.setup();
  render(
    <ToastHost>
      <LogView db={world.db} user={gm()} campaignId={campaign} />
    </ToastHost>,
  );
  await user.click(await screen.findByRole('checkbox', { name: /Verbose/ }));
  // Newest first: the rope's flip is the second line.
  const flips = await screen.findAllByRole('button', { name: /^You changed something/ });
  expect(flips).toHaveLength(2);
  await user.click(flips[1]!);
  await user.click(await screen.findByRole('button', { name: /^Undo: / }));
  await waitFor(() => expect(Object.entries(answers()).filter(([, answer]) => answer !== 'undecided')).toEqual([['spyglass', 'out']]));
});
