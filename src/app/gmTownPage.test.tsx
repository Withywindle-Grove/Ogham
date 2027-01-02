// @vitest-environment jsdom
// The GM in a town, on the whole app (loop 5b piece E, TC1; the town's own page since #2246, townPageGm.test.tsx).
// Invented town and words only, on the stand-in database. In plain words:
//   * the GM in a town sees the town's own page during an expedition and after it ends, and a player there gets none
//     of it;
//   * a refresh that fails keeps the page, with Try again.
// The tests of a town drawn on the page of another place went with that page (#2279).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import { closePopUp, openWaiting } from '../testing/openWaiting.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { forgetFileLinks } from '../core/files.ts';
import { openDepart, startExpedition } from '../testing/depart.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gmId: string;
let campaign: string;

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

describe("the GM's town on the whole Scene (piece E, TC1)", () => {
  // Invented rules: a market town mode and a cost of living, as the town screen's tests use.
  function table() {
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-quay', owner_user_id: gmId, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({
      id: 'entry-quay-rules',
      pack_id: 'pack-quay',
      kind: 'rulesSet',
      pack_entry_id: 'quay-rules',
      name: 'Quay rules',
      data: {
        id: 'quay-rules',
        name: 'Quay rules',
        settlement: { services: [{ id: 'buy-gear', name: 'The Tinker’s Stall', kind: 'buy' }] },
        downtime: { lifestyles: [{ name: 'Comfortable', rate: { sp: 2 } }] },
        exploration: { modes: [{ id: 'quay', name: 'Market town', step: { value: 1, unit: 'partOfDay' }, procedure: [], checks: [] }] },
      },
    });
    world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 2 });
    return { sam };
  }

  async function openAs(person: string) {
    cleanup();
    forgetFileLinks();
    forgetCampaignSetting();
    sessionStorage.clear();
    world.signInAs(person);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    return user;
  }

  // Purpose (#2246): the GM in a town sees the town's page during an expedition and after it ends, where the party
  // stayed: the town's name once, Shops and Services, and no Move on and no Overview; a player there gets none of it.
  it("shows the GM the town's page, during an expedition and between them; a player gets none of it", async () => {
    const { sam } = table();
    const user = await openAs(gmId);
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await typePlace(user, 'Quay Gate', /^Where: /, await openDepart(user));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Quay Gate', level: 2 });
    const quay = world.tables.places.find((p) => p.name === 'Quay Gate' && !p.undone)!;
    await world.db.from('places').update({ safety: 'safe', version: Number(quay.version) }).eq('id', String(quay.id));
    const isTheTownsPage = async () => {
      const quayCard = await screen.findByRole('region', { name: 'Quay Gate' });
      expect(within(quayCard).getByRole('heading', { name: 'Quay Gate', level: 2 })).toBeTruthy();
      expect(screen.getAllByRole('heading', { name: 'Quay Gate' })).toHaveLength(1);
      for (const word of ['Shops', 'Services', 'Encounter']) expect(screen.getByRole('button', { name: word })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Move on' })).toBeNull();
      expect(screen.queryByRole('group', { name: 'Overview' })).toBeNull();
    };
    // The stand-in looks at the first start only now, when the place is a town, so the arrival (#2844) lies over the page.
    await user.click(within(await screen.findByRole('dialog', { name: 'Quay Gate' })).getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Quay Gate' })).toBeNull());
    await isTheTownsPage();

    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
    // The end card waits in Notices (notices-for-the-gm, #1334), not on the page.
    await waitFor(() => openWaiting(user, 'Expedition ended'));
    await closePopUp(user);
    await isTheTownsPage();

    const player = await openAs(sam);
    await openTab(player, 'Scene');
    await screen.findByRole('region', { name: 'Time' });
    expect(screen.queryByRole('region', { name: 'Quay Gate' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Encounter' })).toBeNull();
  });

  // Purpose (story 11): a refresh that fails keeps the town's page as it was, says so with Try again, and Try again
  // reads it again.
  it('keeps the page on a failed refresh, with Try again', async () => {
    table();
    const user = await openAs(gmId);
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await typePlace(user, 'Quay Gate', /^Where: /, await openDepart(user));
    await startExpedition(user);
    const quay = () => world.tables.places.find((p) => p.name === 'Quay Gate' && !p.undone)!;
    await world.db.from('places').update({ safety: 'safe', version: Number(quay().version) }).eq('id', String(quay().id));
    const heading = { name: 'Quay Gate', level: 2 };
    await screen.findByRole('heading', heading);
    // The Scene's one read fails from now on (offline): the page draws from it (#2301).
    const rpc = world.db.rpc.bind(world.db) as unknown as (name: string, args: unknown) => unknown;
    const spy = vi
      .spyOn(world.db, 'rpc')
      .mockImplementation(((name: string, args: unknown) => (name === 'scene_for_gm' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args))) as unknown as typeof world.db.rpc);
    await (world.db.from('places').update({ notes: 'Mud to the knee.', version: Number(quay().version) } as never) as unknown as { eq: (c: string, v: string) => Promise<unknown> }).eq('id', String(quay().id));
    const row = await screen.findByText("Couldn't load the party's groups. Check your connection and try again.");
    expect(screen.getByRole('heading', heading)).toBeTruthy();
    spy.mockRestore();
    await user.click(within(row.closest('.refresh-failed') as HTMLElement).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText("Couldn't load the party's groups. Check your connection and try again.")).toBeNull());
    expect(screen.getByRole('heading', heading)).toBeTruthy();
  });
});
