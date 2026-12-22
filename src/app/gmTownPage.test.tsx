// @vitest-environment jsdom
// The town on the GM's place page (loop 5b piece E, TC1; spec docs/specs/town-rest.md, "Piece E" and seam 1; rulings
// l5b-2, trb-1; page 19 TW1, TW1b, approved ap-8, with page 23 LA1 winning). Invented town and words only, on the
// stand-in database. In plain words:
//   * in Reedmouth, a town from a pack, the GM gets the place page: no rule's button (pp93-1), the book button "From the
//     book" once (no piece says the book's words, fx3-10; pp93-1), the Calls line and the picture's row each once; "Overview" reads Safe and the cost of living; the town's facts
//     and "About the town" are not on the card (About the town is in Region, #1742); the watch's box is the card's last part;
//   * a Tables row carries the table's mark and its name in the regular weight's class;
//   * a town with no watch, no facts and no tables draws no box, no Tables card and no empty Overview;
//   * between expeditions Move on and every eye open their pop-up and write nothing, and Move on is plain;
//   * on the whole app: the GM in a town sees the place page during an expedition and after it ends, and a player there
//     is sent none of the GM's Overview.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import { closePopUp, openWaiting } from '../testing/openWaiting.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetFileLinks } from '../core/files.ts';
import { openDepart, startExpedition } from '../testing/depart.ts';
import { noCaller } from '../testing/noCaller.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { openRegion, regionTile } from '../testing/regionTile.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage, NOT_SHOWN_YET, NOT_UNDER_WAY } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

const WATCH_WORDS = 'Six Wardens with poles and nets.';
const REEDMOUTH = {
  id: 'reedmouth',
  name: 'Reedmouth',
  type: 'area',
  identity: 'A river town of reed-cutters and ferrymen.',
  playerView: { text: 'Smoke over reed roofs; a bell at the water gate.', aspects: [{ lead: 'Water gate', text: 'New tar on the Wardens’ boats.' }] },
  facts: [{ lead: 'Ruler', text: 'Warden Halewyn, for the Heron Wardens.' }],
  settlement: {
    size: 'small town',
    population: 1100,
    watch: { text: WATCH_WORDS, leads: [{ lead: 'Arrival on the scene', text: '2d6 rounds after a cry is raised.' }], statBlockId: 'heron-warden' },
  },
  gm: { text: 'Reedmouth stands where the river forgets itself among the reeds.', sections: [{ heading: 'The Wardens’ grip', text: 'They tax the quay.' }] },
  rules: [{ id: 'trouble', name: 'Trouble in town', button: 'The watch comes', text: 'A cry raised brings the watch.' }],
  tableIds: ['locals'],
};
const HAMLET = { id: 'otter-holm', name: 'Otter Holm', type: 'area', settlement: { size: 'hamlet' }, playerView: { text: 'Three huts and a jetty.' } };
const LOCALS = { id: 'locals', name: 'What the locals look like', die: 'd6', rows: [{ min: 1, max: 6, result: 'Mud to the knee' }] };
const LIVING: TownRules = { services: [], lodgings: [], lifestyles: [{ name: 'Comfortable', rate: '2 herons a day' }] };

function seed() {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  for (const data of [REEDMOUTH, HAMLET]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  world.tables.library_entries.push({ id: 'entry-locals', pack_id: 'pack-reed', kind: 'table', pack_entry_id: LOCALS.id, name: LOCALS.name, data: LOCALS });
  world.tables.library_entries.push({ id: 'entry-warden', pack_id: 'pack-reed', kind: 'statBlock', pack_entry_id: 'heron-warden', name: 'Heron Warden', data: { name: 'Heron Warden' } });
  world.tables.library_entries.push({ id: 'entry-hook', pack_id: 'pack-reed', kind: 'adventureHook', pack_entry_id: 'ferry', name: 'The unpaid ferrymen', data: { text: 'They will say so to anyone.', pays: '', giver: null, order: 0 } });
}

/** The party in a town of the pack, during an expedition; the row with a picture when asked. */
async function inTown(data: typeof REEDMOUTH | typeof HAMLET, safety: 'safe' | null = 'safe', picture = false) {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: data.id, name: data.name, data } });
  if (!moved.ok) throw new Error(moved.message);
  const placed = world.tables.places.find((p) => p.name === data.name && !p.undone)!;
  placed.safety = safety;
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  return { trip, row: picture ? { ...row, picture: { id: 'picture-1', assetId: 'asset-1', shown: false, shownAt: null } } : row };
}

function page(trip: string | null, row: GroupPlace | null, rules: TownRules | null = LIVING) {
  const onChanged = vi.fn();
  render(
    <ToastHost>
      <SceneWaitingProvider>
        <GmPlacePage
          db={world.db}
          user={gm()}
          campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }}
          expeditionId={trip}
          group={1}
          groupLabel={null}
          row={row}
          checks={[]}
          recent={[]}
          townRules={rules}
          town={<section aria-label="The town: stand-in">Places in town</section>}
          marching={<section aria-label="Marching order">Marching order</section>}
          callerNow={noCaller}
          onChanged={onChanged}
        />
      </SceneWaitingProvider>
    </ToastHost>,
  );
  return { onChanged };
}

const card = () => screen.getByRole('region', { name: 'Where the party is' });

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  seed();
});
afterEach(cleanup);

describe("the town on the GM's place page (piece E, TC1)", () => {
  // Purpose (story 3): in Reedmouth the card is the place's card as built: the Calls line and the picture's row, each
  // once, and Move on; the book button once, as no piece says the book's words (fx3-10, #1299; pp93-1); no rule's
  // button beside it (pp93-1: the rule is in Rules).
  it("draws the place card's parts once each, in a town", async () => {
    const { trip, row } = await inTown(REEDMOUTH, 'safe', true);
    page(trip, row);
    expect(await screen.findByRole('heading', { name: 'Reedmouth', level: 2 })).toBeTruthy();
    expect(await screen.findAllByRole('button', { name: /^Calls to adventure/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^The watch comes/ })).toBeNull();
    // fx3-10 (page 77, 77-H1; #1299): no piece of Reedmouth says the book's words, so the book button keeps them, once.
    expect(screen.getAllByRole('button', { name: 'From the book' })).toHaveLength(1);
    // The picture's row, loaded or failed (piece L: the stand-in's file never loads): its one row and its one eye.
    expect(document.querySelectorAll('.place-page__piece--picture')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Show players the picture' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Move on' })).toHaveLength(1);
    // The town's own parts stand under the card, not in it (#1669).
    expect(within(card()).queryByRole('region', { name: 'The town: stand-in' })).toBeNull();
    const parts = screen.getByRole('region', { name: 'The town: stand-in' });
    expect(card().compareDocumentPosition(parts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose (story 4, l5b-2): Overview reads Safe and the cost of living; the town's facts and "About the town" are
  // not on the card; what the book says about the town is in Region, on Knowledge (#1742).
  it('reads Overview on the card, and keeps About the town in Region’s Knowledge', async () => {
    const { trip, row } = await inTown(REEDMOUTH);
    page(trip, row);
    const overview = await screen.findByRole('group', { name: 'Overview' });
    expect(overview.textContent).toBe('Overview. Safe. Living: Comfortable, 2 herons a day.');
    await screen.findByRole('button', { name: /^Calls to adventure/ });
    expect(within(card()).queryByText(/Warden Halewyn/)).toBeNull();
    expect(within(card()).queryByText('About the town')).toBeNull();
    expect(within(card()).queryByText('The Wardens’ grip')).toBeNull();
    const sheet = await openRegion();
    expect(within(sheet).getByRole('heading', { name: 'The Wardens’ grip' })).toBeTruthy();
    expect(within(sheet).getByText('They tax the quay.')).toBeTruthy();
  });

  // Purpose (trb-1): the watch's box stands on the GM's card, its last part, with Reedmouth's watch and the stat block
  // it fights as, by name.
  it("puts the watch's box last on the card", async () => {
    const { trip, row } = await inTown(REEDMOUTH);
    page(trip, row);
    const box = await screen.findByRole('group', { name: 'The watch' });
    expect(within(box).getByText(WATCH_WORDS)).toBeTruthy();
    expect(await within(box).findByText('Heron Warden')).toBeTruthy();
    expect(card().lastElementChild).toBe(box);
  });

  // Purpose (story 6, the audit): a Tables row carries the table's mark and its name in the regular weight, not bold.
  it("draws a Tables row with the table's mark and its name in regular weight", async () => {
    const { trip, row } = await inTown(REEDMOUTH);
    page(trip, row);
    const tables = await screen.findByRole('region', { name: 'Tables' });
    const name = await within(tables).findByText('What the locals look like');
    expect(name.className).toContain('table-item__name--page');
    expect(name.closest('button')!.querySelector('.table-item__mark svg')).not.toBeNull();
    expect(within(tables).getByRole('button', { name: /What the locals look like/ })).toBeTruthy();
  });

  // Purpose (story 10; trb-1): a hamlet with no watch, no facts, no tables and nothing to say of its safety or living
  // draws no watch's box, no Tables card and no Overview.
  it('shows nothing empty for a town with no watch, no facts and no tables', async () => {
    const { trip, row } = await inTown(HAMLET, null);
    page(trip, row, null);
    expect(await screen.findByRole('heading', { name: 'Otter Holm', level: 2 })).toBeTruthy();
    await regionTile();
    // The pack's entry is read once its book row can show; give it a turn, then check nothing empty stands.
    await waitFor(() => expect(screen.queryByText('Still reading the pack…')).toBeNull());
    expect(screen.queryByRole('group', { name: 'The watch' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Tables' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Overview' })).toBeNull();
  });

  // Purpose (story 8): between expeditions Move on opens its pop-up and writes nothing, and it is plain (the band's
  // Depart holds the accent).
  it('between expeditions, Move on explains in a pop-up, writes nothing and is plain', async () => {
    const user = userEvent.setup();
    const { row } = await inTown(REEDMOUTH, 'safe', true);
    const { onChanged } = page(null, row);
    const moveOn = await screen.findByRole('button', { name: 'Move on' });
    expect(moveOn.className).not.toContain('raised-tile--accent');
    const events = world.tables.events.length;
    await user.click(moveOn);
    const why = await screen.findByRole('dialog', { name: NOT_UNDER_WAY.title });
    expect(within(why).getByText(NOT_UNDER_WAY.why)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /Move on/ })).toBeNull();
    expect(world.tables.events.length).toBe(events);
    expect(onChanged).not.toHaveBeenCalled();
    expect(document.querySelectorAll('.button-primary, .raised-tile--accent')).toHaveLength(0);
  });

  // Purpose (story 8; gpp-1): between expeditions a piece's eye and the picture's eye each open "Not shown yet" and
  // write nothing; with a piece shown there is no Hide all for the pieces (the foot row went, gm-place-page GP3).
  it('between expeditions, an eye opens "Not shown yet" and writes nothing; no Hide all', async () => {
    const user = userEvent.setup();
    const { row } = await inTown(REEDMOUTH, 'safe', true);
    // One piece shown before the expedition ended (Hide all stood for it until gpp-1).
    const shown = { ...row, pieces: row.pieces.map((p, at) => (at === 0 ? { ...p, shown: true } : p)) };
    page(null, shown);
    const events = world.tables.events.length;
    const shows = world.tables.piece_shows.length;
    const closeWhy = async () => {
      const why = await screen.findByRole('dialog', { name: NOT_SHOWN_YET.title });
      expect(within(why).getByText(NOT_SHOWN_YET.why)).toBeTruthy();
      await user.click(within(why).getByRole('button', { name: /Close/ }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: NOT_SHOWN_YET.title })).toBeNull());
    };
    await user.click((await screen.findAllByRole('button', { name: /^Show players/ })).find((b) => b.closest('.place-page__piece--picture') === null)!);
    await closeWhy();
    await user.click(screen.getByRole('button', { name: 'Show players the picture' }));
    await closeWhy();
    expect(screen.queryByRole('button', { name: 'Hide all' })).toBeNull();
    expect(world.tables.events.length).toBe(events);
    expect(world.tables.piece_shows.length).toBe(shows);
  });

  // Purpose (rgs-2; story 8): between expeditions Region still opens, and the eye on a Knowledge section opens "Not shown
  // yet" and shares nothing.
  it("between expeditions, Region's eye on a section explains and shares nothing", async () => {
    const user = userEvent.setup();
    const { row } = await inTown(REEDMOUTH, 'safe', true);
    page(null, row);
    const sheet = within(await openRegion());
    await user.click(await sheet.findByRole('switch', { name: 'Shown to the party: The Wardens’ grip' }));
    expect(await screen.findByRole('dialog', { name: NOT_SHOWN_YET.title })).toBeTruthy();
    expect(world.tables.knowledge_shares).toEqual([]);
  });

  // Purpose (story 9): during an expedition in a town, with nothing waiting, Move on is the one accent, as at any place.
  it('during an expedition in a town, Move on is the accent', async () => {
    const { trip, row } = await inTown(REEDMOUTH);
    page(trip, row);
    expect((await screen.findByRole('button', { name: 'Move on' })).className).toContain('raised-tile--accent');
    expect(document.querySelectorAll('.button-primary, .raised-tile--accent')).toHaveLength(1);
  });
});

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

  // Purpose (stories 1, 2 and 12): the GM in a town sees the place page during an expedition and after it ends, where
  // the party stayed, with the old town screen's own card gone; a player there is sent none of the GM's Overview.
  it('shows the GM the place page in town, during an expedition and between them; a player gets none of it', async () => {
    const { sam } = table();
    const user = await openAs(gmId);
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await typePlace(user, 'Quay Gate', /^Where\?:/, await openDepart(user));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Quay Gate', level: 2 });
    const quay = world.tables.places.find((p) => p.name === 'Quay Gate' && !p.undone)!;
    await world.db.from('places').update({ safety: 'safe', version: Number(quay.version) }).eq('id', String(quay.id));
    const overview = await screen.findByRole('group', { name: 'Overview' });
    expect(overview.textContent).toBe('Overview. Safe. Living: Comfortable, 2 sp a day.');
    expect(within(card()).getByRole('heading', { name: 'Quay Gate', level: 2 })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Move on' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
    // The end card waits in Notices (notices-for-the-gm, #1334), not on the page.
    await waitFor(() => openWaiting(user, 'Expedition ended'));
    await closePopUp(user);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move on' }).className).not.toContain('raised-tile--accent'));
    expect(within(card()).getByRole('heading', { name: 'Quay Gate', level: 2 })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Overview' }).textContent).toBe('Overview. Safe. Living: Comfortable, 2 sp a day.');
    // The old town screen's own card (its name over Safe) is gone: the town's name is the page's heading alone.
    expect(screen.getAllByRole('heading', { name: 'Quay Gate' })).toHaveLength(1);

    const player = await openAs(sam);
    await openTab(player, 'Scene');
    await screen.findByRole('region', { name: 'Time' });
    expect(screen.queryByRole('group', { name: 'Overview' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Where the party is' })).toBeNull();
  });

  // Purpose (story 11): a refresh that fails keeps the town's page as it was, says so with Try again, and Try again
  // reads it again.
  it('keeps the page on a failed refresh, with Try again', async () => {
    table();
    const user = await openAs(gmId);
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await typePlace(user, 'Quay Gate', /^Where\?:/, await openDepart(user));
    await startExpedition(user);
    const quay = () => world.tables.places.find((p) => p.name === 'Quay Gate' && !p.undone)!;
    await world.db.from('places').update({ safety: 'safe', version: Number(quay().version) }).eq('id', String(quay().id));
    await screen.findByRole('group', { name: 'Overview' });
    // The groups' read fails from now on (offline).
    const from = world.db.from.bind(world.db) as unknown as (table: string) => unknown;
    const failing = { select: () => ({ eq: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) }) };
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'party_group_members' ? failing : from(table))) as unknown as typeof world.db.from);
    await (world.db.from('places').update({ notes: 'Mud to the knee.', version: Number(quay().version) } as never) as unknown as { eq: (c: string, v: string) => Promise<unknown> }).eq('id', String(quay().id));
    const row = await screen.findByText("Couldn't load the party's groups. Check your connection and try again.");
    expect(screen.getByRole('group', { name: 'Overview' })).toBeTruthy();
    expect(within(card()).getByRole('heading', { name: 'Quay Gate', level: 2 })).toBeTruthy();
    spy.mockRestore();
    await user.click(within(row.closest('.refresh-failed') as HTMLElement).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText("Couldn't load the party's groups. Check your connection and try again.")).toBeNull());
    expect(screen.getByRole('group', { name: 'Overview' })).toBeTruthy();
  });
});
