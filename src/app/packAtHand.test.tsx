// @vitest-environment jsdom
// What the GM's device read of a pack stays at hand (#2299). Invented places only, on the stand-in database:
//   * a line of the log that changes no rule leaves the book's list the same object; a changed pack gives a new one;
//   * a move and the place's page after it read the place's pack entry once; a changed pack is read again;
//   * the kept entries are the person's own, and go when they sign out.
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { keepPlaceEntriesOf } from '../modules/expedition/placeEntriesKept.ts';
import { loadGroupPlaces, placeEntryAtHand, readableEntryAtHand, setPlace } from '../modules/expedition/placePlay.ts';
import { deletePack, editPackEntry } from '../modules/library/library.ts';
import { packWasUpdated } from '../modules/library/packUpdated.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog, useLogVersion } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { usePlaceActions } from './placeActions.ts';
import { useLinkDetails } from './LinkedNote.tsx';
import { useCardLines } from './placeLinesAtHand.ts';
import type { PickedPlace } from './PlacePicker.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const PACK = 'pack-gull';
const TOWER = { id: 'gull-tower', name: 'The Gull Tower', type: 'area', playerView: { text: 'A tower of white stone.' }, gm: { text: { blocks: [{ p: 'The stair is rotten.' }] } } };
const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
/** How many reads of library entries asked for the tower by its id. */
let towerReads: number;

const gm = () => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const reader = () => ({ userId: gmId, campaignId: campaign });
const atHand = () => placeEntryAtHand(world.db, reader(), PACK, TOWER.id);
const entryRow = () => world.tables.library_entries.find((e) => e.pack_entry_id === TOWER.id)!;

/** A query that counts, on its way, each filter that names the tower's id. */
function watched(query: object): object {
  return new Proxy(query, {
    get(target, name) {
      const value: unknown = Reflect.get(target, name);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        if ((name === 'in' || name === 'eq') && args[0] === 'pack_entry_id' && [args[1]].flat().includes(TOWER.id)) towerReads += 1;
        const next: unknown = Reflect.apply(value, target, args);
        return next && typeof next === 'object' && name !== 'then' ? watched(next) : next;
      };
    },
  });
}

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.signInAs(gmId);
  world.tables.packs.push({ id: PACK, owner_user_id: gmId, campaign_id: null, name: 'The Gull Coast', kind: 'homebrew', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-gull', campaign_id: campaign, pack_id: PACK, pack_name: 'The Gull Coast', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-tower', pack_id: PACK, kind: 'location', pack_entry_id: TOWER.id, name: TOWER.name, data: TOWER });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  towerReads = 0;
  const counted = world.db as unknown as { from: (table: string) => object };
  const from = counted.from.bind(counted);
  vi.spyOn(counted, 'from').mockImplementation((table) => (table === 'library_entries' ? watched(from(table)) : from(table)));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const inLog = ({ children }: { children: ReactNode }) => (
  <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
    <ToastHost>{children}</ToastHost>
  </CampaignLog>
);
/** The book's list and the log's version, as the page reads them. */
const cardLines = () => renderHook(() => ({ lines: useCardLines(world.db, campaign), version: useLogVersion() }), { wrapper: inLog });
/** A line that changes no rule: the party goes to a place made by typing its name. */
const plainLine = () =>
  act(async () => {
    expect(await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: 'The strand' })).toMatchObject({ ok: true });
  });

describe('the book’s list of entries', () => {
  // Purpose: a log line that changes no rule must not make the list again, so the whole book card is not worked out again.
  it('stays the same object after a line that changes no rule', async () => {
    const { result } = cardLines();
    await waitFor(() => expect(result.current.lines).not.toBeNull());
    const { lines, version } = result.current;
    await plainLine();
    await waitFor(() => expect(result.current.version).toBeGreaterThan(version));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(result.current.lines).toBe(lines);
  });

  // Purpose: a changed pack is read again, so no stale word stays in the pop-ups.
  it('is read again when a pack changes', async () => {
    const { result } = cardLines();
    await waitFor(() => expect(result.current.lines).not.toBeNull());
    const { lines } = result.current;
    act(() => packWasUpdated());
    await waitFor(() => expect(result.current.lines).not.toBe(lines));
  });

  // Purpose: a first read that failed is not the end: the next line of the log reads again.
  it('is read again after a read that failed', async () => {
    const refusing = world.db as unknown as { rpc: (name: string, args: unknown) => unknown };
    const real = refusing.rpc.bind(refusing);
    let down = true;
    vi.spyOn(refusing, 'rpc').mockImplementation((name, args) => {
      if (name !== 'campaign_rules' || !down) return real(name, args);
      const refused = Object.assign(Promise.resolve({ data: null, error: { message: 'no', code: '42501' }, status: 403 }), { abortSignal: () => refused });
      return refused;
    });
    const { result } = cardLines();
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(result.current.lines).toBeNull();
    down = false;
    await plainLine();
    await waitFor(() => expect(result.current.lines).not.toBeNull());
  });
});

describe('a rule the pack keeps for the GM', () => {
  // Purpose (hard rule 5, #2373): the two readers of a link know who reads: the panel opens for the GM, and never for a
  // player, even on a device that still holds it.
  it.each([
    ['the place page', () => useCardLines(world.db, campaign)?.linkDetail ?? null],
    ['a note', () => useLinkDetails(world.db, campaign)],
  ])('opens from %s for the GM alone', async (_, links) => {
    const id = 'under-stair';
    world.tables.library_entries.push({ id: 'entry-under-stair', pack_id: PACK, kind: 'gmReferencePanel', pack_entry_id: id, name: 'Under the stair', data: { id, title: 'Under the stair', gmOnly: true, entries: [{ text: 'It counts their steps.' }] } });
    const opened = async (role: 'gm' | 'player') => {
      const wrapper = ({ children }: { children: ReactNode }) => (
        <CampaignLog db={world.db} user={{ id: gmId, roles: { [campaign]: role } } as CurrentUser} campaignId={campaign}>
          {children}
        </CampaignLog>
      );
      const { result, unmount } = renderHook(links, { wrapper });
      await waitFor(() => expect(result.current).not.toBeNull());
      const detail = result.current!({ kind: 'rule', packId: '', id, label: id }, PACK);
      unmount();
      return detail?.name ?? null;
    };
    expect(await opened('gm')).toBe('Under the stair');
    expect(await opened('player')).toBeNull();
  });
});

describe('a place’s kept entry', () => {
  // Purpose: the second reader gets the first one's answer, whole for the GM's page and cut for the place made from it.
  it('is read once, and a place is still made from its readable part only', async () => {
    world.tables.library_entries[0]!.data = { ...TOWER, clues: [{ text: 'Gull feathers.', gmOnly: true }] };
    expect((await atHand())?.data.gm).toEqual(TOWER.gm);
    const readable = await readableEntryAtHand(world.db, reader(), PACK, TOWER.id);
    expect(readable?.data.playerView).toEqual(TOWER.playerView);
    expect(towerReads).toBe(1);
  });

  // Purpose: a read that failed is not kept, so Try again reads.
  it('is not kept when the read failed', async () => {
    world.failTable('library_entries', 'offline');
    expect(await atHand()).toBeNull();
    world.failTable('library_entries', null);
    expect((await atHand())?.name).toBe(TOWER.name);
  });

  // Purpose: changed rules, an entry edited in the library and a deleted pack are read again; another campaign's change
  // is not a reason to read.
  it('is read again when its pack or the campaign’s rules change', async () => {
    await atHand();
    forgetCampaignSetting('another-campaign');
    await atHand();
    expect(towerReads).toBe(1);

    forgetCampaignSetting(campaign);
    await atHand();
    expect(towerReads).toBe(2);

    const edited = await runCommand(registry, world.db, gm(), editPackEntry, { packId: PACK, ownerUserId: gmId, kind: 'location', packEntryId: TOWER.id, data: { ...TOWER, name: 'The Heron Tower' } });
    expect(edited).toMatchObject({ ok: true });
    expect((await atHand())?.name).toBe('The Heron Tower');

    expect(await runCommand(registry, world.db, gm(), deletePack, { packId: PACK, ownerUserId: gmId })).toMatchObject({ ok: true });
    expect(await atHand()).toBeNull();
  });

  // Purpose: an answer from before a change of the rules is never kept after it.
  it('does not keep a read that was out when the rules changed', async () => {
    const before = atHand();
    forgetCampaignSetting(campaign);
    await before;
    await atHand();
    expect(towerReads).toBe(2);
  });

  // Purpose (hard rule 5): the entry holds the GM's words, so another person on this device never gets it, and it goes
  // when the person signs out or another signs in.
  it('is the person’s own, and goes when they sign out or another signs in', async () => {
    await atHand();
    await placeEntryAtHand(world.db, { userId: 'somebody-else', campaignId: campaign }, PACK, TOWER.id);
    expect(towerReads).toBe(2);
    keepPlaceEntriesOf(gmId);
    await atHand();
    expect(towerReads).toBe(2);
    keepPlaceEntriesOf(null);
    await atHand();
    expect(towerReads).toBe(3);
    keepPlaceEntriesOf('somebody-else');
    await atHand();
    expect(towerReads).toBe(4);
  });
});

describe('a move and the page after it', () => {
  const open = () => ({ id: campaign, name: 'The Gull Coast', role: 'gm', line: null }) as OpenCampaign;
  const moveToTower = async () => {
    const { result } = renderHook(() => usePlaceActions({ db: world.db, user: gm(), campaign: open(), group: 1, groupLabel: null, onChanged: () => undefined, explain: () => undefined }), { wrapper: ToastHost });
    const tower = { kind: 'pack', place: { packId: PACK, entryId: TOWER.id, name: TOWER.name } } as unknown as PickedPlace;
    await act(async () => {
      expect(await result.current.move(tower)).toBe(true);
    });
  };

  // Purpose: a move to a place whose entry is at hand sends no read of it.
  it('sends no read of an entry at hand', async () => {
    await atHand();
    await moveToTower();
    expect(towerReads).toBe(1);
  });

  // Purpose: the page draws the book's words from the entry the move read, and new words when the pack changes.
  it('draws the entry the move read, and the new words when the pack changes', async () => {
    await moveToTower();
    // Changed with no word of it to this device: a page that read the entry again would show it.
    entryRow().data = { ...TOWER, gm: { text: { blocks: [{ p: 'The stair is mended.' }] } } };
    const row = (await loadGroupPlaces(world.db, campaign, 'trip'))?.get(1) ?? null;
    render(
      <SceneWaitingProvider>
        <GmPlacePage db={world.db} user={gm()} campaign={open()} expeditionId="trip" group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
      </SceneWaitingProvider>,
      { wrapper: inLog },
    );
    expect(await screen.findByText('The stair is rotten.')).toBeTruthy();
    // The page's list of entries is in: from here a change of the packs is heard.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    act(() => packWasUpdated());
    expect(await screen.findByText('The stair is mended.')).toBeTruthy();
    expect(screen.queryByText('The stair is rotten.')).toBeNull();
  });
});
