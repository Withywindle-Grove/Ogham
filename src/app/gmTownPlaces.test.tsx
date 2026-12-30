// @vitest-environment jsdom
// Places in town and Things to do on the GM's place card (loop 5b piece F, TC2; spec docs/specs/town-rest.md "Piece F"
// and seam 1, "the GM's town (E, F)"; tn-3, p2p-3, hx-2; page 19 TW1b, TW12, TW1d). Invented town and words only, on
// the stand-in database. In plain words:
//   * a pack town lists its own places (one level under it) in the map key's order, "1. The Lantern Chapel", with each
//     one's line; a place inside a place is not on the list; a town with none lists the setting's shops and lodgings;
//     with none there either, "The setting lists no shops or lodgings." and the rest behind ⓘ (#1133 rule 4, R4-47);
//   * a row's eye shows the place to the players at once (one log line; no toast, the eye glows and a second tap hides
//     it: page 92 part 2, 92-6); a pack's shop is kept as a shop;
//   * no "N of M shown" count (#1133 B, G3): the open eyes say what players see, leftovers included; Hide all hides exactly that, in one log line with
//     the log's one Undo and no toast, and is absent with nothing shown; a leftover stands under "Still shown from
//     before" only while shown;
//   * eight rows, then "Show all N" (three on a phone); a find field past twenty places;
//   * a closed place says "Closed today."; a failed read says so with Try again; Things to do folds a note under its row.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { GmTownParts } from './GmTownParts.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

const TOWN = { id: 'reedmouth', name: 'Reedmouth', type: 'area', settlement: { size: 'small town' }, playerView: { text: 'Smoke over reed roofs.' } };
const OWN = [
  { id: 'tanner', key: '5', name: 'Hob Tanner’s (bladesmith)', identity: 'A forge that never seems to go out.' },
  { id: 'market', key: '3', name: 'The Reed Market', identity: 'Open stalls under a thatched roof.' },
  { id: 'chapel', key: '1', name: 'The Lantern Chapel', identity: 'A squat stone chapel.' },
  { id: 'eel', key: '4', name: 'The Eel and Lantern (inn)', identity: 'Three storeys of tarred timber.' },
  { id: 'hall', key: '2', name: 'Wardens’ Hall', identity: 'On stilts above the flood line.' },
];
const SETTING: TownRules = {
  services: [
    { id: 'stall', name: 'The Tinker’s Stall', kind: 'buy', rate: null, note: '' },
    { id: 'criers', name: 'Hear the criers', kind: 'other', rate: null, note: 'At the market cross, by noon.' },
    { id: 'toll', name: 'Pay the Wardens’ toll', kind: 'other', rate: null, note: '' },
  ],
  lodgings: [{ name: 'A common lodging', rate: '1 sp a night', sleeps: null }],
  lifestyles: [],
};

function seed(own: readonly { id: string; key: string | null; name: string; identity?: string }[]) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-town', pack_id: 'pack-reed', kind: 'location', pack_entry_id: TOWN.id, name: TOWN.name, data: TOWN });
  for (const p of own) {
    const data = { id: p.id, name: p.name, type: 'location', parentId: TOWN.id, key: p.key, identity: p.identity ?? '' };
    world.tables.library_entries.push({ id: `entry-${p.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: p.id, name: p.name, data });
  }
  // A place inside a place (2b): the chapel's crypt, two levels under the town.
  world.tables.library_entries.push({ id: 'entry-crypt', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'crypt', name: 'The crypt', data: { id: 'crypt', name: 'The crypt', type: 'location', parentId: 'chapel', key: '1a' } });
  // The pack's shop at the market (sh-1).
  world.tables.library_entries.push({ id: 'entry-shop', pack_id: 'pack-reed', kind: 'shop', pack_entry_id: 'reed-market', name: 'The Reed Market', data: { name: 'The Reed Market', locationId: 'market' } });
}

/** The party in Reedmouth during an expedition; the town's list as stored set first when given. */
async function inTown(town: Record<string, unknown> = {}) {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  if (!moved.ok) throw new Error(moved.message);
  const placed = world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!;
  Object.assign(placed, { safety: 'safe', town });
  return trip;
}

/** The parts, re-read after each change as the Scene does. */
function Parts({ trip, rules, phone, between = false }: { trip: string; rules: TownRules | null; phone: boolean; between?: boolean }) {
  const [row, setRow] = useState<GroupPlace | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    void loadGroupPlaces(world.db, campaign, trip).then((found) => setRow(found?.get(1) ?? null));
  }, [trip, version]);
  if (!row?.place) return null;
  return (
    <GmTownParts
      db={world.db}
      user={gm()}
      campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }}
      place={row.place}
      visit={between ? row : null}
      rules={rules}
      checks={[]}
      switches={null}
      offerSwitches={false}
      underWay={!between}
      phone={phone}
      onChanged={() => setVersion((v) => v + 1)}
    />
  );
}

function show(trip: string, rules: TownRules | null = SETTING, phone = false) {
  render(
    <ToastHost>
      <Parts trip={trip} rules={rules} phone={phone} />
    </ToastHost>,
  );
}

const places = () => screen.getByRole('group', { name: 'Places in town' });
const rowNames = () => within(places()).queryAllByRole('button', { name: /^Open / }).map((b) => b.getAttribute('aria-label')!.replace(/^Open /, ''));
const stored = () => world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!.town as Record<string, { kind: string; shown: boolean }>;
/** The open eyes: what the players see (the heading's "N of M shown" count went in #1133 B, G3). */
const openEyes = () => within(places()).queryAllByRole('switch', { name: /^Shown to players:/, checked: true });
const lines = () => world.tables.events.filter((e) => e.type === 'town.showPlace' && !e.undone);

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

describe('Places in town on the GM’s card (piece F, TC2)', () => {
  // Purpose (tn-3, p2p-3): a pack town lists its own places in the key's order by numbered name, each with its line; a
  // place inside a place is not on the town's list, and the setting's shops and lodgings are not listed beside them.
  it("lists a pack town's own places in the key's order", async () => {
    seed(OWN);
    show(await inTown());
    await within(await screen.findByRole('group', { name: 'Places in town' })).findByText('1. The Lantern Chapel');
    expect(rowNames()).toEqual(['1. The Lantern Chapel', '2. Wardens’ Hall', '3. The Reed Market', '4. The Eel and Lantern (inn)', '5. Hob Tanner’s (bladesmith)']);
    expect(within(places()).getByText('A squat stone chapel.')).toBeTruthy();
    expect(within(places()).queryByText(/The crypt/)).toBeNull();
    expect(within(places()).queryByText('The Tinker’s Stall')).toBeNull();
    expect(openEyes()).toHaveLength(0);
    // Hide all only while something is shown (hx-2).
    expect(within(places()).queryByRole('button', { name: 'Hide all places in town' })).toBeNull();
  });

  // Purpose: a town with no places of its own lists the setting's shops and lodgings, as before.
  it('lists the setting’s places in a town with none of its own', async () => {
    seed([]);
    show(await inTown());
    await within(await screen.findByRole('group', { name: 'Places in town' })).findByText('The Tinker’s Stall');
    expect(rowNames()).toEqual(['The Tinker’s Stall', 'A common lodging']);
    expect(within(places()).getByText('Shop, sells')).toBeTruthy();
  });

  // Purpose: the eye shows a place at once, one log line, with no toast: the eye glows once and a second tap hides it
  // again (page 92 part 2, 92-6); a pack's shop is kept as a shop (piece C reads it) and made a place of the campaign so
  // an ask at it is answered at once.
  it('shows a place with its eye, which glows with no toast, and keeps a pack’s shop as a shop', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    const market = await within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('switch', { name: 'Shown to players: 3. The Reed Market' });
    await user.click(market);
    await waitFor(() => expect(stored()['place:market']).toMatchObject({ kind: 'shop', shown: true }));
    await waitFor(() => expect(within(places()).getByRole('switch', { name: 'Shown to players: 3. The Reed Market' }).parentElement!.classList.contains('reveal-glow')).toBe(true));
    expect(document.querySelector('.toast')).toBeNull();
    expect(lines()).toHaveLength(1);
    await waitFor(() => expect(openEyes()).toHaveLength(1));
    // Review Spec 2 (stories 57, 58): the shop shown is made a place of the campaign, one level under the town, so an
    // ask at it is offered and answered from its stock at once; a place that is not a shop is not made.
    const made = (id: string) => world.tables.places.filter((p) => p.pack_entry_id === id && !p.undone);
    expect(made('market')).toMatchObject([{ pack_id: 'pack-reed', pack_parent_id: 'reedmouth' }]);
    await user.click(within(places()).getByRole('switch', { name: 'Shown to players: 1. The Lantern Chapel' }));
    await waitFor(() => expect(stored()['place:chapel']).toMatchObject({ kind: 'other', shown: true }));
    expect(made('chapel')).toEqual([]);
    // A second tap on the eye hides it again.
    await user.click(within(places()).getByRole('switch', { name: 'Shown to players: 1. The Lantern Chapel' }));
    await waitFor(() => expect(stored()['place:chapel']?.shown ?? false).toBe(false));
  });

  // Purpose (review bug 3): between expeditions the eye shows the place alone; it never asks to open the town on the
  // ended visit (which the database refuses: "That group has moved on from there.").
  it('between expeditions, shows the place without showing the town on the ended visit', async () => {
    seed(OWN);
    const trip = await inTown();
    const rpc = vi.spyOn(world.db, 'rpc');
    render(
      <ToastHost>
        <Parts trip={trip} rules={SETTING} phone={false} between />
      </ToastHost>,
    );
    const user = userEvent.setup();
    await user.click(await within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('switch', { name: 'Shown to players: 3. The Reed Market' }));
    await waitFor(() => expect(stored()['place:market']).toMatchObject({ shown: true }));
    expect(rpc.mock.calls.filter(([name]) => ['show_town_place', 'show_place_piece'].includes(name))).toEqual([]);
  });

  // Purpose (TW1d, hx-2): the leftovers players still see have their eyes open; Hide all hides exactly those shown, in
  // one log line with no toast (page 92 part 2, 92-7: the eyes shut in place); the log's one Undo brings back what it
  // hid.
  it("hides what players see, leftovers included, with no toast; the log's one Undo brings them back", async () => {
    seed(OWN);
    show(
      await inTown({
        'service:stall': { name: 'The Tinker’s Stall', kind: 'shop', shown: true, open: true },
        'lodging:a common lodging': { name: 'A common lodging', kind: 'lodging', shown: true, open: true },
        'place:hall': { name: 'Wardens’ Hall', kind: 'other', shown: false, open: true },
      }),
    );
    const user = userEvent.setup();
    const before = await within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('group', { name: 'Still shown from before' });
    expect(within(before).getByText('The Tinker’s Stall')).toBeTruthy();
    expect(within(before).getByText('A common lodging')).toBeTruthy();
    expect(openEyes()).toHaveLength(2);
    await user.click(within(places()).getByRole('button', { name: 'Hide all places in town' }));
    await waitFor(() => expect(lines()).toHaveLength(1));
    await waitFor(() => expect(within(places()).queryByRole('group', { name: 'Still shown from before' })).toBeNull());
    expect(openEyes()).toHaveLength(0);
    expect(within(places()).queryByRole('button', { name: 'Hide all places in town' })).toBeNull();
    expect(stored()['service:stall']!.shown).toBe(false);
    expect(document.querySelector('.toast')).toBeNull();
    // The log's Undo on Hide all's one line.
    const undone = await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(lines()[0]!.id), authorUserId: gmId });
    expect(undone.ok).toBe(true);
    expect(stored()['service:stall']!.shown).toBe(true);
    expect(stored()['lodging:a common lodging']!.shown).toBe(true);
  });

  // Purpose (#533, hard rule 5): a place shown before an Update renamed it has one row, its eye open, as players still see
  // it; the eye hides it from them.
  it('shows and hides a renamed place by its own row', async () => {
    seed(OWN);
    const chapel = world.tables.library_entries.find((e) => e.pack_entry_id === 'chapel')!;
    Object.assign(chapel, { pack_entry_id: 'lantern-chapel', data: { ...(chapel.data as Record<string, unknown>), id: 'lantern-chapel', replaces: ['chapel'] } });
    show(await inTown({ 'place:chapel': { name: 'The Lantern Chapel', kind: 'other', shown: true, open: true } }));
    const eye = await within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('switch', { name: 'Shown to players: 1. The Lantern Chapel' });
    expect(eye.getAttribute('aria-checked')).toBe('true');
    expect(openEyes()).toHaveLength(1);
    expect(within(places()).queryByRole('group', { name: 'Still shown from before' })).toBeNull();
    await userEvent.setup().click(eye);
    await waitFor(() => expect(Object.values(stored()).filter((e) => e.shown)).toEqual([]));
  });

  // Purpose (#847, FX3-14): Undo on the older of two shows in one town takes back that place's own change only, never
  // the newer show of another place on the same town row. The newer show comes from the GM's other device; the eye's
  // show has no toast (page 92 part 2, 92-6), so the log's Undo of the older line is the door: it refuses, and both
  // places stay shown.
  it("leaves a newer place shown when the log's Undo is tapped on an older show in the same town", async () => {
    seed(OWN);
    const trip = await inTown();
    show(trip);
    const user = userEvent.setup();
    await user.click(await within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('switch', { name: 'Shown to players: 1. The Lantern Chapel' }));
    await waitFor(() => expect(stored()['place:chapel']?.shown).toBe(true));
    const town = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!.place!;
    const newer = await runCommand(registry, world.db, gm(), showTownPlace, { campaignId: campaign, place: town, entry: { key: 'place:hall', name: 'Wardens’ Hall', group: 'other' }, shown: true });
    expect(newer.ok).toBe(true);
    // The log's door on the older line: refused, and both stay shown.
    const older = lines().find((e) => JSON.stringify(e.after).includes('place:chapel') && !JSON.stringify(e.after).includes('place:hall'))!;
    const fromLog = await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(older.id), authorUserId: gmId });
    expect(fromLog.ok ? null : fromLog.message).toBe("That's changed since. Undo the later change first.");
    expect(stored()['place:hall']?.shown).toBe(true);
    expect(stored()['place:chapel']?.shown).toBe(true);
  });

  // Purpose (TW1b, TW12): eight rows, then "Show all N"; nine places leave one behind it; a phone shows three.
  it('shows eight rows, then Show all; three on a phone', async () => {
    seed(Array.from({ length: 9 }, (_, i) => ({ id: `p${i + 1}`, key: String(i + 1), name: `Place ${i + 1}` })));
    const trip = await inTown();
    show(trip);
    const user = userEvent.setup();
    await within(await screen.findByRole('group', { name: 'Places in town' })).findByText('1. Place 1');
    expect(rowNames()).toHaveLength(8);
    expect(within(places()).getByText(/^1 more place\./)).toBeTruthy();
    await user.click(within(places()).getByRole('button', { name: 'Show all 9' }));
    expect(rowNames()).toHaveLength(9);
    expect(within(places()).queryByRole('button', { name: /^Show all/ })).toBeNull();
    cleanup();
    show(trip, SETTING, true);
    await within(await screen.findByRole('group', { name: 'Places in town' })).findByText('1. Place 1');
    expect(rowNames()).toEqual(['1. Place 1', '2. Place 2', '3. Place 3']);
    expect(within(places()).getByRole('button', { name: 'Show all 9' })).toBeTruthy();
    expect(within(places()).queryByRole('searchbox', { name: 'Find a place' })).toBeNull();
  });

  // Purpose (TW12): forty places bring a find field; a find shows every match, by name or number.
  it('finds a place among forty', async () => {
    seed(Array.from({ length: 40 }, (_, i) => ({ id: `p${i + 1}`, key: String(i + 1), name: i === 32 ? 'The ferry stage' : `Place ${i + 1}` })));
    show(await inTown());
    const user = userEvent.setup();
    await within(await screen.findByRole('group', { name: 'Places in town' })).findByText('1. Place 1');
    expect(within(places()).getByText(/^32 more places\./)).toBeTruthy();
    await user.type(within(places()).getByRole('searchbox', { name: 'Find a place' }), 'ferry');
    expect(rowNames()).toEqual(['33. The ferry stage']);
    await user.clear(within(places()).getByRole('searchbox', { name: 'Find a place' }));
    await user.type(within(places()).getByRole('searchbox', { name: 'Find a place' }), 'nowhere');
    expect(within(places()).getByText('No place in town matches “nowhere”.')).toBeTruthy();
  });

  // Purpose: a closed place says "Closed today." on its row; a long name stays whole on its row.
  it('says Closed today on a closed place, and keeps a long name', async () => {
    const long = 'The House of the Drowned Bell and the Seven Lanterns of the Old Causeway, with its yard (almshouse)';
    seed([...OWN, { id: 'bell', key: '6', name: long }]);
    show(await inTown({ 'place:tanner': { name: 'Hob Tanner’s (bladesmith)', kind: 'other', shown: false, open: false } }));
    await within(await screen.findByRole('group', { name: 'Places in town' })).findByText('Closed today.');
    expect(screen.getByText('Closed today.').closest('.list-row')!.textContent).toContain('5. Hob Tanner’s (bladesmith)');
    expect(within(places()).getByText(`6. ${long}`)).toBeTruthy();
  });

  // Purpose (#1133 rule 4, R4-47): a town with no places and a setting with none says "The setting lists no shops or
  // lodgings." alone; that an adventure's town adds its own opens from the ⓘ beside it.
  it('says the setting lists no shops or lodgings, with the rest behind ⓘ', async () => {
    seed([]);
    show(await inTown(), { services: [], lodgings: [], lifestyles: [] });
    const user = userEvent.setup();
    const line = await within(await screen.findByRole('group', { name: 'Places in town' })).findByText(/^The setting lists no shops or lodgings\./);
    expect(line.textContent).toBe('The setting lists no shops or lodgings. ⓘ');
    await user.click(within(line).getByRole('button', { name: "An adventure's town adds its own." }));
    expect(within(screen.getByRole('dialog', { name: 'Shops and lodgings' })).getByText("An adventure's town adds its own.")).toBeTruthy();
  });

  // Purpose: a failed read says so, with Try again, which reads it again.
  it('says a failed read, with Try again', async () => {
    seed(OWN);
    const trip = await inTown();
    const from = world.db.from.bind(world.db) as unknown as (table: string) => unknown;
    const failing = { select: () => ({ eq: () => ({ order: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) }) }) };
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'campaign_packs' ? failing : from(table))) as unknown as typeof world.db.from);
    show(trip);
    const user = userEvent.setup();
    await screen.findByText("Couldn't read the town's places. Check your connection and try again.");
    spy.mockRestore();
    await user.click(within(places()).getByRole('button', { name: 'Try again' }));
    await within(places()).findByText('1. The Lantern Chapel');
  });

  // Purpose: Things to do lists the setting's town activities, a row each; a note folds under its row.
  it('lists Things to do, a note folded under its row', async () => {
    seed(OWN);
    show(await inTown());
    const todo = await screen.findByRole('group', { name: 'Things to do' });
    expect(within(todo).getByText('Hear the criers')).toBeTruthy();
    expect(within(todo).getByText('Pay the Wardens’ toll')).toBeTruthy();
    expect(within(todo).getByText('At the market cross, by noon.').closest('details')!.open).toBe(false);
  });
});
