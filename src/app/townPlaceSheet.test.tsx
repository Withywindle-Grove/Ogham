// @vitest-environment jsdom
// A place in town opened in the wide sheet (loop 5b piece G, TC3; spec docs/specs/town-rest.md "Piece G" and seam 1,
// "the sheet (G, H, I, J)"; page 19 TW2, TW2 at 375, TW3, approved ap-8). Invented town and words only, on the stand-in
// database. In plain words:
//   * the title is drawn once, the town's name over it; the description and each part in the pack's order;
//   * focus goes back to the row on ✕, on Escape and on a tap outside; open, Escape, open another, Escape, open a third;
//   * two columns only with something at the left (the place's picture); a failed read keeps the sheet open, and says so;
//   * "Open today" writes `town.openPlace` at once with Undo; a place inside opens the same sheet with the way back;
//   * a setting's service opens the same sheet with what it does and its note.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { setPlacePicture } from '../modules/expedition/placePicture.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import { createFakeDb, type FailingRead, type FakeWorld } from '../testing/fakeDb.ts';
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
const CHAPEL = {
  id: 'chapel',
  key: '1',
  name: 'The Lantern Chapel',
  playerView: { text: 'A squat stone chapel with a brass lantern over its door.', aspects: [{ lead: 'The lantern', text: 'Brass, green with age.' }, { lead: 'The tally', text: 'A slate of names.' }] },
};
const OWN = [CHAPEL, { id: 'hall', key: '2', name: 'Wardens’ Hall' }, { id: 'market', key: '3', name: 'The Reed Market', playerView: { text: 'Open stalls under a thatched roof.' } }];
const SETTING: TownRules = {
  services: [{ id: 'stall', name: 'The Tinker’s Stall', kind: 'buy', rate: null, note: 'Mending, pots and small ironwork.' }],
  lodgings: [],
  lifestyles: [],
};

function seed(own: readonly Record<string, unknown>[]) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-town', pack_id: 'pack-reed', kind: 'location', pack_entry_id: TOWN.id, name: TOWN.name, data: TOWN });
  for (const p of own) {
    const data = { type: 'location', parentId: TOWN.id, ...p };
    world.tables.library_entries.push({ id: `entry-${String(p.id)}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: String(p.id), name: String(p.name), data });
  }
  // A place inside a place: the chapel's crypt.
  world.tables.library_entries.push({ id: 'entry-crypt', pack_id: 'pack-reed', kind: 'location', pack_entry_id: 'crypt', name: 'The crypt', data: { id: 'crypt', name: 'The crypt', type: 'location', parentId: 'chapel', key: '1a', playerView: { text: 'Low and damp.' } } });
}

/** The party in Reedmouth during an expedition. */
async function inTown() {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  if (!moved.ok) throw new Error(moved.message);
  Object.assign(world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!, { safety: 'safe', town: {} });
  return started.data!.id;
}

/** The chapel's own place in the campaign, with a picture set on it (as the GM would, from its place page). */
async function chapelPicture() {
  const entry = world.tables.library_entries.find((e) => e.pack_entry_id === 'chapel')!;
  const made = await runCommand(registry, world.db, gm(), placeFromPack, { campaignId: campaign, entry: { packId: 'pack-reed', packEntryId: 'chapel', name: 'The Lantern Chapel', data: entry.data as Record<string, unknown> } });
  if (!made.ok) throw new Error(made.message);
  world.tables.assets.push({ id: 'asset-chapel', campaign_id: campaign, kind: 'place', name: 'The chapel', visibility: 'gm' });
  await world.db.storage.from('campaign-files').upload(`${campaign}/asset-chapel`, new Blob(['a picture'], { type: 'image/svg+xml' }));
  const set = await runCommand(registry, world.db, gm(), setPlacePicture, { campaignId: campaign, place: made.value, assetId: 'asset-chapel' });
  if (!set.ok) throw new Error(set.message);
}

function Parts({ trip, rules }: { trip: string; rules: TownRules | null }) {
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
      visit={null}
      rules={rules}
      checks={[]}
      switches={null}
      offerSwitches={false}
      underWay
      onChanged={() => setVersion((v) => v + 1)}
    />
  );
}

function show(trip: string, rules: TownRules | null = SETTING) {
  render(
    <ToastHost>
      <Parts trip={trip} rules={rules} />
    </ToastHost>,
  );
}

const places = () => screen.getByRole('group', { name: 'Places in town' });
const rowOf = async (name: string) => within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('button', { name: `Open ${name}` });
const sheetOf = (name: string) => screen.findByRole('dialog', { name: `Reedmouth: ${name}` });

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

describe('A place in town opened in the wide sheet (piece G, TC3)', () => {
  // Purpose (TW2): the title is drawn once, with the town's name over it; the description and each part follow in the
  // pack's order, each lead-in bold; nothing at the left, so one column.
  it('draws the title once, the town over it, and the words in the pack’s order', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    await user.click(await rowOf('1. The Lantern Chapel'));
    const sheet = within(await sheetOf('1. The Lantern Chapel'));
    await sheet.findByText('A squat stone chapel with a brass lantern over its door.');
    expect(sheet.getAllByText('1. The Lantern Chapel')).toHaveLength(1);
    expect(sheet.getByText('Reedmouth')).toBeTruthy();
    const parts = [...document.querySelectorAll('.town-sheet__part')].map((p) => p.textContent);
    expect(parts).toEqual(['A squat stone chapel with a brass lantern over its door.', 'The lantern. Brass, green with age.', 'The tally. A slate of names.']);
    expect(document.querySelector('.town-sheet--two')).toBeNull();
  });

  // Purpose (FX3-3, #813; fx3-7): a place in town opens as the centred card on a tablet and the PC, never the Side
  // panel beside the rail; it is the Wide card (720 px, cef-8's cap, so a shop's stock table keeps TW3's one row), and
  // the Sheet, so on a phone it rises from the foot.
  it('opens as the centred card, the sheet from the foot on a phone', async () => {
    seed(OWN);
    show(await inTown());
    await userEvent.setup().click(await rowOf('1. The Lantern Chapel'));
    const card = await sheetOf('1. The Lantern Chapel');
    expect(card.className).toContain('dialog--wide');
    expect(card.className).toContain('dialog--sheet');
    expect(card.className).not.toContain('dialog--side');
  });

  // Purpose (seam 1): focus goes back to the row that opened the sheet on ✕, on Escape and on a tap outside.
  it('gives focus back to the row on ✕, Escape and a tap outside', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    const row = await rowOf('1. The Lantern Chapel');
    await user.click(row);
    await user.click(within(await sheetOf('1. The Lantern Chapel')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(document.activeElement).toBe(row));
    await user.click(row);
    await sheetOf('1. The Lantern Chapel');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(row));
    await user.click(row);
    await sheetOf('1. The Lantern Chapel');
    // A mouse's press on the dimmed page closes it.
    fireEvent.pointerDown(document.querySelector('.dialog__backdrop')!, { pointerType: 'mouse' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  // Purpose (the audit's finding 4): open a place, Escape, open another, Escape, open a third; each opens.
  it('opens, Escape, another, Escape, a third: each opens', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    for (const name of ['1. The Lantern Chapel', '2. Wardens’ Hall', '3. The Reed Market']) {
      await user.click(await rowOf(name));
      expect(within(await sheetOf(name)).getAllByText(name)).toHaveLength(1);
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  // Purpose (TW2): two columns only with something at the left: the chapel with its picture takes two, Wardens' Hall
  // with no picture and no words one, and says it has none.
  it('takes two columns only with a picture at the left', async () => {
    seed(OWN);
    const trip = await inTown();
    await chapelPicture();
    show(trip);
    const user = userEvent.setup();
    await user.click(await rowOf('1. The Lantern Chapel'));
    await within(await sheetOf('1. The Lantern Chapel')).findByRole('button', { name: /Open the picture of/ });
    expect(document.querySelector('.town-sheet--two')).not.toBeNull();
    await user.keyboard('{Escape}');
    await user.click(await rowOf('2. Wardens’ Hall'));
    await within(await sheetOf('2. Wardens’ Hall')).findByText('The pack gives no description or parts for this place.');
    expect(document.querySelector('.town-sheet--two')).toBeNull();
  });

  // Purpose (seam 1): a failed read of the words says so and keeps the sheet open; Try again reads them.
  it('keeps the sheet open on a failed read, and reads again on Try again', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    const row = await rowOf('1. The Lantern Chapel');
    const from = world.db.from.bind(world.db) as unknown as (table: string) => unknown;
    // The shared read of library entries (entryRead.ts) names the kind with `in`: only the place's own read fails, by the
    // stand-in's own failure (the one `failTable` uses; failTable itself would fail every read of the entries).
    const failing = (query: { select: (columns: string) => unknown }) => {
      const select = query.select.bind(query);
      return Object.assign(query, {
        select: (columns: string) => {
          const read = select(columns) as FailingRead;
          const within = read.in.bind(read);
          read.in = (column, values) => (column === 'kind' && values.includes('location') ? within(column, values).failing({ message: 'Failed to fetch' }) : within(column, values));
          return read;
        },
      });
    };
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { select: (columns: string) => unknown };
      return table === 'library_entries' ? failing(query) : query;
    }) as unknown as typeof world.db.from);
    await user.click(row);
    const sheet = within(await sheetOf('1. The Lantern Chapel'));
    await sheet.findByText("Couldn't read the words of 1. The Lantern Chapel. Check your connection and try again.");
    expect(screen.getByRole('dialog')).toBeTruthy();
    spy.mockRestore();
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    await sheet.findByText('A squat stone chapel with a brass lantern over its door.');
  });

  // Purpose (mc-15, TW2; page 92 part 2, 92-6): "Open today" is the switch; a flip writes `town.openPlace` at once,
  // the row says "Closed today.", no toast, and a second flip opens it again.
  it('sets Open today at once, with no toast; a second flip opens it again', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    await user.click(await rowOf('3. The Reed Market'));
    const sheet = within(await sheetOf('3. The Reed Market'));
    const open = sheet.getByRole('switch', { name: 'Open today' });
    expect(open.getAttribute('aria-checked')).toBe('true');
    await user.click(open);
    await waitFor(() => expect(sheet.getByRole('switch', { name: 'Open today' }).getAttribute('aria-checked')).toBe('false'));
    expect(world.tables.events.filter((e) => e.type === 'town.openPlace' && !e.undone)).toHaveLength(1);
    expect(within(places()).getByText(/Closed today\./)).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(sheet.getByRole('switch', { name: 'Open today' }));
    await waitFor(() => expect(sheet.getByRole('switch', { name: 'Open today' }).getAttribute('aria-checked')).toBe('true'));
  });

  // Purpose (TW2): "Inside" lists a place one level in; it opens in the same sheet with the way back to its parent.
  it('opens a place inside in the same sheet, with the way back', async () => {
    seed(OWN);
    show(await inTown());
    const user = userEvent.setup();
    await user.click(await rowOf('1. The Lantern Chapel'));
    const chapel = within(await sheetOf('1. The Lantern Chapel'));
    await user.click(within(chapel.getByRole('group', { name: 'Inside' })).getByRole('button', { name: 'Open 1a. The crypt' }));
    const crypt = within(await sheetOf('1a. The crypt'));
    await crypt.findByText('Low and damp.');
    expect(crypt.queryByRole('switch', { name: 'Open today' })).toBeNull();
    await user.click(crypt.getByRole('button', { name: 'Back' }));
    await within(await sheetOf('1. The Lantern Chapel')).findByText('The lantern.');
  });

  // Purpose (piece G): a setting's service opens the same sheet, its kind in the heading, with what it does and its note.
  it('opens a setting’s service in the same sheet with what it does and its note', async () => {
    seed([]);
    show(await inTown());
    const user = userEvent.setup();
    await user.click(await rowOf('The Tinker’s Stall'));
    const sheet = within(await sheetOf('The Tinker’s Stall (Shop)'));
    expect(sheet.getByText('Mending, pots and small ironwork.')).toBeTruthy();
    expect(sheet.getByRole('switch', { name: 'Open today' })).toBeTruthy();
  });
});
