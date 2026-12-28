// @vitest-environment jsdom
// The eye of a picture made by hand and the eyes of the hazards in What is hidden here turn at the tap, before the
// database answers (#2315, second half), as the GM's page holds them: from the campaign store's one read of his Scene.
// On the stand-in database, the answers held back. Invented names only. In plain words, for both kinds of eye:
//   1. The eye turns while the answer is out, and stays turned once it is in; until then nothing is shown to players.
//   2. A refused tap turns it back and says why.
//   3. Two quick taps end as the second one left it.
//   4. A tap on another eye meanwhile turns that one too, and "Still saving…" never comes.
//   5. A hazard's eye shows its row of the book (#2346); a look shown before that keeps it open until one tap hides it.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { HIDDEN_HERE_WORDS } from '../modules/expedition/hiddenHere.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { createFakeDb,type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { GmHiddenHere } from './HiddenHere.tsx';
import { PictureSection } from './PlaceCard.tsx';
import { useGmScene } from './useCampaignStore.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let me: CurrentUser;

/** The party at a gate hall with a picture and two hazards that have a look; nothing shown yet. */
beforeEach(() => {
  world = createFakeDb();
  localStorage.clear();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Gull Tower', gm);
  me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gm, campaign_id: null, name: 'The Gull Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const hazards = [
    { name: 'The sinking flagstone', appearance: 'One flagstone sits low', trigger: 'Stepped on', row: 'flagstone' },
    { name: 'The loose lintel', appearance: 'Dust falls from the lintel', trigger: 'A shout', row: 'lintel' },
  ];
  const blocks = [{ id: 'flagstone', p: 'One flagstone sits lower than the rest.' }, { id: 'lintel', p: 'The lintel hangs by a pin.' }];
  world.tables.library_entries.push({ id: 'entry-gate', pack_id: 'pack-gull', kind: 'location', pack_entry_id: 'gate', name: 'Gate hall', data: { id: 'gate', name: 'Gate hall', key: '1', hazards, gm: { text: { blocks } } } });
  const at = '2026-12-11T12:00:00Z';
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  world.tables.places.push({
    id: 'place-gate', campaign_id: campaign, name: 'Gate hall', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-gull', pack_entry_id: 'gate', pack_type: null, pack_parent_id: null, pack_key: '1',
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: at, updated_at: at,
  });
  world.tables.group_places.push({ id: 'visit-gate', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place-gate', shown: true, moved_on: false, undone: false, created_at: at });
  const piece = (id: string, kind: string, body: string, name: string, asset: string | null, position: number) =>
    world.tables.place_pieces.push({ id, place_id: 'place-gate', campaign_id: campaign, kind, body, lead: '', position, gm_value: name, gm_trigger: '', gm_stat_line: '', version: 1, undone: false, created_at: at, asset_id: asset });
  hazards.forEach((h, n) => piece(`piece-${n}`, 'hazard', h.appearance, h.name, null, n + 1));
  piece('piece-picture', 'picture', '', '', 'asset-gate', 3);
  world.signInAs(gm);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const nothing = () => undefined;
const nobody = () => null;
const noStep = () => null;
const SETTING: PlayerAction[] = [];
/** The two parts, drawn from the store's read as the GM's page draws them. */
function Page() {
  const row = useGmScene(world.db, me.id, campaign).value?.place.groupPlaces?.get(1);
  if (!row?.place) return null;
  return (
    <>
      {row.picture && <PictureSection db={world.db} user={me} campaign={{ id: campaign, name: 'The Gull Tower', role: 'gm', line: null }} place={row.place} row={row} picture={row.picture} onChanged={nothing} />}
      <GmHiddenHere db={world.db} user={me} campaignId={campaign} row={row} setting={SETTING} nameOf={nobody} stepAt={noStep} onChanged={nothing} />
    </>
  );
}

const KINDS = [
  { kind: 'the picture', eye: () => screen.getByRole('button', { name: /^(Show players the picture|Hide the picture from players)$/ }), piece: 'piece-picture' },
  { kind: 'a hazard', eye: () => within(screen.getByRole('dialog')).getByRole('switch', { name: /flagstone/ }), piece: 'flagstone' },
];

async function open(kind: string) {
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <Page />
      </CampaignLog>
    </ToastHost>,
  );
  const button = await screen.findByRole('button', { name: HIDDEN_HERE_WORDS.open });
  if (kind === 'a hazard') {
    await userEvent.click(button);
    await within(await screen.findByRole('dialog')).findByRole('switch', { name: /flagstone/ });
  }
}

/** Holds back every answer of the piece eye and the row eye until `answer`; with `refused`, that is what they then say. */
function hold() {
  const { promise: gate, resolve: open } = Promise.withResolvers<string | undefined>();
  const rpc = world.db.rpc.bind(world.db) as (n: string, a: unknown) => PromiseLike<unknown>;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (name !== 'show_place_piece' && name !== 'show_place_row') return rpc(name, args);
    let tag: [string, string] | null = null;
    const run = gate.then((refused) => {
      if (refused) return { data: null, error: { code: 'P0001', message: refused } };
      const call = rpc(name, args) as PromiseLike<unknown> & { setHeader?: (k: string, v: string) => unknown };
      if (tag) call.setHeader?.(...tag);
      return call;
    });
    const held = Object.assign(run, { setHeader: (key: string, value: string) => ((tag = [key, value]), held), abortSignal: () => held });
    return held;
  }) as never);
  return (refused?: string) => act(async () => (open(refused), await gate, await new Promise((done) => setTimeout(done, 50))));
}
const isOn = (eye: Element) => (eye.getAttribute('aria-checked') ?? eye.getAttribute('aria-pressed')) === 'true';
/** The pictures' and old looks' pieces and the rows of the book that the group is shown now. */
const shownToPlayers = () => [...world.tables.piece_shows, ...world.tables.place_row_shows].filter((s) => s.shown && !s.undone).map((s) => s.piece_id ?? s.row_id);

describe.each(KINDS)('the eye of $kind, at the tap (#2315)', ({ kind, eye, piece }) => {
  // Purpose 1.
  it('turns before the answer, and the players see it only with the answer', async () => {
    await open(kind);
    const answer = hold();
    expect(isOn(eye())).toBe(false);
    await userEvent.click(eye());
    await waitFor(() => expect(isOn(eye())).toBe(true));
    expect(shownToPlayers()).toEqual([]);
    await answer();
    await waitFor(() => expect(shownToPlayers()).toEqual([piece]));
    expect(isOn(eye())).toBe(true);
  });

  // Purpose 2.
  it('turns back and says why when it is refused', async () => {
    await open(kind);
    const answer = hold();
    await userEvent.click(eye());
    await waitFor(() => expect(isOn(eye())).toBe(true));
    await answer('The lamp is out.');
    await waitFor(() => expect(isOn(eye())).toBe(false));
    expect((await screen.findAllByText(/The lamp is out\./)).length).toBeGreaterThan(0);
    expect(shownToPlayers()).toEqual([]);
  });

  // Purpose 3.
  it('ends as the second of two quick taps left it', async () => {
    await open(kind);
    const answer = hold();
    await userEvent.click(eye());
    await waitFor(() => expect(isOn(eye())).toBe(true));
    await userEvent.click(eye());
    await waitFor(() => expect(isOn(eye())).toBe(false));
    await answer();
    await waitFor(() => expect([...world.tables.piece_shows, ...world.tables.place_row_shows]).toHaveLength(1));
    await waitFor(() => expect(shownToPlayers()).toEqual([]));
    expect(isOn(eye())).toBe(false);
  });
});

describe('two eyes, one after the other', () => {
  // Purpose 4.
  it('turns the second eye while the first is still being saved', async () => {
    await open('a hazard');
    const answer = hold();
    const lintel = () => within(screen.getByRole('dialog')).getByRole('switch', { name: /lintel/ });
    await userEvent.click(KINDS[1]!.eye());
    await userEvent.click(lintel());
    await waitFor(() => expect([isOn(KINDS[1]!.eye()), isOn(lintel())]).toEqual([true, true]));
    expect(screen.queryByText('Still saving…')).toBeNull();
    await answer();
    await waitFor(() => expect(shownToPlayers().sort()).toEqual(['flagstone', 'lintel']));
  });
});

describe('a hazard’s look shown before its eye showed the row (#2346)', () => {
  const lookShown = () =>
    world.tables.piece_shows.push({ id: 'show-old', piece_id: 'piece-0', group_place_id: 'visit-gate', campaign_id: campaign, shown: true, shown_at: '2026-12-11T12:00:00Z', undone: false, version: 1, created_at: '2026-12-11T12:00:00Z' });
  const eye = KINDS[1]!.eye;

  // Purpose 5: the eye stands open while players still have the look, one tap takes it back, and the next shows the row.
  it.each([false, true])('stands open, and one tap hides all of it (its row shown too: %s)', async (rowToo) => {
    lookShown();
    if (rowToo) await world.db.rpc('show_place_row' as never, { the_place: 'place-gate', party_group: 1, book_row: 'flagstone', show_it: true } as never);
    await open('a hazard');
    await waitFor(() => expect(isOn(eye())).toBe(true));
    await userEvent.click(eye());
    await waitFor(() => expect(shownToPlayers()).toEqual([]));
    await waitFor(() => expect(isOn(eye())).toBe(false));
    await userEvent.click(eye());
    await waitFor(() => expect(shownToPlayers()).toEqual(['flagstone']));
    expect(isOn(eye())).toBe(true);
  });
});
