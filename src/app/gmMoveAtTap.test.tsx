// @vitest-environment jsdom
// The GM's page shows the new place at the tap of a move, before the database answers (#2302, parent #2298). The page
// itself (PartyGroups) on the stand-in database, with the move's answer held back. Invented names only.
// Purposes, in plain words:
//   1. The new place's name and the book's words show while the answer is out, and the old place's go.
//   2. Until the answer brings the new visit no eye is drawn on a row, though one was open there last time; then the
//      eyes stand as they are stored. What would write to the place says "Still saving…" and writes nothing.
//   3. A refused move puts the old place back and says why.
//   4. An answer of the Scene read before the move does not put the old place back while the move is out.
//   5. A name just typed, which the device cannot know, waits for the answer: the old place stays until then.
//   6. The log's Undo takes the party back, as before.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoLatest } from '../core/undo.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const HEATH = 'The Low Heath';
const PIER = { id: 'reed-pier', name: 'Reed pier', type: 'location', gm: { text: { blocks: [{ id: 'arrive', aloud: true, p: 'The boards creak.' }, { id: 'keeper', lead: 'Keeper', text: 'He counts the boats.' }] } } };
const SHED = { id: 'eel-shed', name: 'Eel shed', type: 'location', gm: { text: { blocks: [{ id: 'smell', p: 'Smoke and salt.' }] } } };

let world: FakeWorld;
let campaign: string;
let me: CurrentUser;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The GM's other device, whose commands wait behind nothing of this page's. */
const other = () => ({ rpc: world.db.rpc.bind(world.db), from: world.db.from.bind(world.db) }) as unknown as FakeWorld['db'];
const placeId = (name: string) => String(world.tables.places.find((p) => p.name === name)!.id);
const visits = () => world.tables.group_places.filter((v) => !v.undone && !v.moved_on);

/** The party at a heath made by hand; the pier was visited before, its keeper shown; the shed never. The page open. */
async function table() {
  const gm = world.addPerson('ines@marsh.example', 'Ines');
  const sam = world.addPerson('sam@marsh.example', 'Sam');
  campaign = world.addCampaign('The Reed Fords', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  world.signInAs(gm);
  me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  for (const place of [PIER, SHED]) world.tables.library_entries.push({ id: `entry-${place.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: place.id, name: place.name, data: place });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const go = (input: { name: string; packEntry?: Parameters<typeof setPlace.run>[2]['packEntry'] }) => runCommand(registry, other(), me, setPlace, { campaignId: campaign, group: 1, ...input });
  expect(await go({ name: '', packEntry: { packId: 'pack-reed', packEntryId: PIER.id, name: PIER.name, data: PIER as never } })).toMatchObject({ ok: true });
  expect(await runCommand(registry, other(), me, showBookRow, { campaignId: campaign, placeId: placeId(PIER.name), group: 1, rowId: 'keeper' })).toMatchObject({ ok: true });
  expect(await go({ name: HEATH })).toMatchObject({ ok: true });
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <PartyGroups db={world.db} user={me} campaign={{ id: campaign, name: 'The Reed Fords', role: 'gm', line: null }} />
      </CampaignLog>
    </ToastHost>,
  );
  await heading(HEATH);
}

const heading = (name: string) => screen.findByRole('heading', { name }, { timeout: 4000 });
const eyes = () => screen.queryAllByRole('switch').map((eye) => [eye.getAttribute('aria-label'), eye.getAttribute('aria-checked')]);

/** Holds back each call of these database functions until `answer`; with `refused`, that is what they then say. */
function hold(...names: string[]) {
  const { promise: gate, resolve: open } = Promise.withResolvers<string | undefined>();
  const rpc = world.db.rpc.bind(world.db) as (n: string, a: unknown) => PromiseLike<unknown>;
  const calls: string[] = [];
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (!names.includes(name)) return rpc(name, args);
    calls.push(name);
    const run = gate.then((refused) => (refused ? { data: null, error: { code: 'P0001', message: refused } } : rpc(name, args)));
    return Object.assign(run, { setHeader: () => run });
  }) as never);
  return { calls, answer: (refused?: string) => act(async () => (open(refused), await gate)) };
}

/** Where now?, from the Move on tile of a place made by hand, and a tap on `name` in it. */
async function pick(name: string) {
  const tap = userEvent.setup();
  await tap.click(screen.getByRole('button', { name: 'Move on' }));
  const picker = await screen.findByRole('dialog', { name: 'Where now?' });
  await tap.type(within(picker).getByRole('textbox'), name);
  await tap.click((await within(picker).findAllByRole('button', { name: new RegExp(name) }))[0]!);
  return tap;
}

describe("a move on the GM's page, shown at the tap (#2302)", () => {
  // Purposes 1 and 2, at a place the party comes back to.
  it('shows the name and the words before the answer, with no eye until the new visit is known', async () => {
    await table();
    const move = hold('set_group_place_at');
    const tap = await pick(PIER.name);
    await heading(PIER.name);
    expect(await screen.findByText('He counts the boats.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: HEATH })).toBeNull();
    expect(move.calls).toHaveLength(1);
    expect(visits().map((v) => v.place_id)).toEqual([placeId(HEATH)]);
    expect(eyes()).toEqual([]);

    const lines = world.tables.events.length;
    await tap.click(screen.getByRole('button', { name: 'Move on' }));
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    expect(world.tables.events).toHaveLength(lines);

    await move.answer();
    await waitFor(() => expect(eyes()).toEqual([['Show players: The boards creak.', 'false'], ['Show players: Keeper', 'true']]), { timeout: 4000 });
    expect(visits().map((v) => v.place_id)).toEqual([placeId(PIER.name)]);
  });

  // Purpose 1, at a place the campaign does not have yet: it is made by the move, and shows before it is made.
  it('shows a place the party never saw before it is made', async () => {
    await table();
    const move = hold('make_place_from_pack');
    await pick(SHED.name);
    await heading(SHED.name);
    expect(await screen.findByText('Smoke and salt.')).toBeTruthy();
    expect(world.tables.places.some((p) => p.name === SHED.name)).toBe(false);
    await move.answer();
    await waitFor(() => expect(eyes()).toEqual([['Show players: Smoke and salt.', 'false']]), { timeout: 4000 });
    expect(visits().map((v) => v.place_id)).toEqual([placeId(SHED.name)]);
  });

  // Purpose 3.
  it('puts the old place back and says why when the move is refused', async () => {
    await table();
    const move = hold('set_group_place_at');
    await pick(PIER.name);
    await heading(PIER.name);
    await move.answer('The ferry is chained.');
    await heading(HEATH);
    expect(screen.queryByRole('heading', { name: PIER.name })).toBeNull();
    expect(await screen.findByText(/The ferry is chained\./)).toBeTruthy();
  });

  // Purpose 3, at a place the move makes first: its making is refused, or the move after it.
  it.each(['make_place_from_pack', 'set_group_place_at'])('puts the old place back and says why when %s is refused for a place not made yet', async (step) => {
    await table();
    const move = hold(step);
    await pick(SHED.name);
    await heading(SHED.name);
    await move.answer('The ferry is chained.');
    await heading(HEATH);
    expect(screen.queryByRole('heading', { name: SHED.name })).toBeNull();
    expect(await screen.findByText(/The ferry is chained\./)).toBeTruthy();
    expect(visits().map((v) => v.place_id)).toEqual([placeId(HEATH)]);
  });

  // Purpose 4.
  it('keeps the new place when the Scene is read again before the move is in', async () => {
    await table();
    const move = hold('set_group_place_at');
    await pick(PIER.name);
    await heading(PIER.name);
    const read = vi.mocked(world.db.rpc);
    const before = read.mock.calls.filter(([name]) => (name as string) === 'scene_for_gm').length;
    // Another device's line asks for the Scene again: its answer still has the party at the heath.
    await act(() => runCommand(registry, other(), me, showBookRow, { campaignId: campaign, placeId: placeId(PIER.name), group: 1, rowId: 'arrive' }));
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(read.mock.calls.filter(([name]) => (name as string) === 'scene_for_gm').length).toBeGreaterThan(before), { timeout: 4000 });
    await act(async () => new Promise((done) => setTimeout(done, 200)));
    expect(screen.getByRole('heading', { name: PIER.name })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: HEATH })).toBeNull();
    await move.answer();
    await waitFor(() => expect(visits().map((v) => v.place_id)).toEqual([placeId(PIER.name)]));
    expect(screen.getByRole('heading', { name: PIER.name })).toBeTruthy();
  });

  // Purpose 5.
  it('waits for the answer at a name just typed', async () => {
    await table();
    const move = hold('set_group_place');
    const tap = userEvent.setup();
    await tap.click(screen.getByRole('button', { name: 'Move on' }));
    const picker = await screen.findByRole('dialog', { name: 'Where now?' });
    await tap.click(within(picker).getByRole('button', { name: /Other/ }));
    await tap.type(await screen.findByRole('textbox'), 'The Salt Stair');
    await tap.click(screen.getByRole('button', { name: 'Set place' }));
    await waitFor(() => expect(move.calls).toHaveLength(1));
    expect(screen.getByRole('heading', { name: HEATH })).toBeTruthy();
    await move.answer();
    await heading('The Salt Stair');
  });

  // Purpose 6.
  it("goes back to the old place on the log's Undo", async () => {
    await table();
    await pick(PIER.name);
    await waitFor(() => expect(eyes()).toHaveLength(2), { timeout: 4000 });
    const visit = visits()[0]!;
    await act(async () => void (await undoLatest(registry, world.db, me, campaign, 'place.set', { table: 'group_places', id: String(visit.id) })));
    await heading(HEATH);
    expect(screen.queryByRole('heading', { name: PIER.name })).toBeNull();
  });
});
