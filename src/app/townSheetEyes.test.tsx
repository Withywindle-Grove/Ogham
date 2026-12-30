// @vitest-environment jsdom
// The eyes on a place's sheet (loop 5b piece I, TC5; spec docs/specs/town-rest.md "Piece I" and seam 1, "the sheet
// (G, H, I, J)"; tri-2 to tri-4; page 19 TW2, TW2 at 375, approved ap-8). Invented town and words only, on the stand-in
// database. In plain words:
//   * the first tap on a place nobody has touched shows the part and its row in one tap, writes three lines (the row,
//     the place made, the part), says both in one toast, and its Undo hides both; the place stays made;
//   * on a place already shown and made, a tap writes one line; a second tap hides it; neither has a toast (the log's
//     Undo is the way back);
//   * the town too, when players don't see it yet, named in the same toast;
//   * if the part's show fails, the row's show is put back and the toast says why;
//   * the picture's row has its eye;
//   * between expeditions an eye opens "Not shown yet" and writes nothing;
//   * the pack's one line for a place with no description carries the crossed eye, "Only you see this.";
//   * a player's flip of an eye is refused.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { setPlacePicture } from '../modules/expedition/placePicture.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, showPiece, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { hideTownPiece, showTownPiece } from '../modules/expedition/townParts.ts';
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
const CHAPEL = {
  id: 'chapel',
  key: '1',
  name: 'The Lantern Chapel',
  identity: 'A squat chapel by the quay.',
  playerView: { text: 'A squat stone chapel with a brass lantern over its door.', aspects: [{ lead: 'The lantern', text: 'Brass, green with age.' }] },
};
const HALL = { id: 'hall', key: '2', name: 'Wardens’ Hall', identity: 'On stilts above the flood line.' };

function seed() {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-town', pack_id: 'pack-reed', kind: 'location', pack_entry_id: TOWN.id, name: TOWN.name, data: TOWN });
  for (const p of [CHAPEL, HALL]) {
    world.tables.library_entries.push({ id: `entry-${p.id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: p.id, name: p.name, data: { type: 'location', parentId: TOWN.id, ...p } });
  }
}

/** The party in Reedmouth, during an expedition or (`between`) after it ended. Players see the town when `townShown`. */
async function inTown({ between = false, townShown = true } = {}) {
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: TOWN.id, name: TOWN.name, data: TOWN } });
  if (!moved.ok) throw new Error(moved.message);
  Object.assign(world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!, { safety: 'safe', town: {} });
  const trip = started.data!.id;
  if (townShown) {
    const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
    const shown = await runCommand(registry, world.db, gm(), showPiece, { campaignId: campaign, row, piece: row.pieces.find((p) => p.kind === 'description')! });
    if (!shown.ok) throw new Error(shown.message);
  }
  if (between) {
    const expedition = world.tables.expeditions.find((e) => e.id === trip)!;
    await world.db.rpc('end_expedition' as never, { expedition: trip, seen_version: Number(expedition.version) } as never);
  }
  return { trip, underWay: !between };
}

/** The chapel's own place, made as the GM would (from its place page), with its row in the town's list shown. */
async function chapelMadeAndShown(picture = false) {
  const entry = world.tables.library_entries.find((e) => e.pack_entry_id === 'chapel')!;
  const made = await runCommand(registry, world.db, gm(), placeFromPack, { campaignId: campaign, entry: { packId: 'pack-reed', packEntryId: 'chapel', name: CHAPEL.name, data: entry.data as Record<string, unknown> } });
  if (!made.ok) throw new Error(made.message);
  world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!.town = { 'place:chapel': { name: CHAPEL.name, kind: 'other', shown: true, open: true } };
  if (picture) {
    world.tables.assets.push({ id: 'asset-chapel', campaign_id: campaign, kind: 'place', name: 'The chapel', visibility: 'gm' });
    await world.db.storage.from('campaign-files').upload(`${campaign}/asset-chapel`, new Blob(['a picture'], { type: 'image/svg+xml' }));
    const set = await runCommand(registry, world.db, gm(), setPlacePicture, { campaignId: campaign, place: made.value, assetId: 'asset-chapel' });
    if (!set.ok) throw new Error(set.message);
  }
}

function Parts({ trip, underWay }: { trip: string; underWay: boolean }) {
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
      visit={{ id: row.id, pieces: row.pieces, picture: row.picture ?? null }}
      rules={null}
      checks={[]}
      switches={null}
      offerSwitches={false}
      underWay={underWay}
      onChanged={() => setVersion((v) => v + 1)}
    />
  );
}

function show({ trip, underWay }: { trip: string; underWay: boolean }) {
  render(
    <ToastHost>
      <Parts trip={trip} underWay={underWay} />
    </ToastHost>,
  );
}

const rowOf = async (name: string) => within(await screen.findByRole('group', { name: 'Places in town' })).findByRole('button', { name: `Open ${name}` });
const sheetOf = (name: string) => screen.findByRole('dialog', { name: `Reedmouth: ${name}` });
const eye = (label: string) => screen.findByRole('switch', { name: `Shown to players: ${label}` });
// A log line is one request: its row changes share the request's id.
const lines = (type: string) => new Set(world.tables.events.filter((e) => e.type === type && !e.reverts_event_id).map((e) => e.request_id)).size;
const shownNow = () => world.tables.town_piece_shows.filter((s) => s.shown === true && !s.undone).length;
const chapelRow = () => (world.tables.places.find((p) => p.name === TOWN.name && !p.undone)!.town as Record<string, { shown: boolean }> | null)?.['place:chapel'];

async function openChapel() {
  const user = userEvent.setup();
  await user.click(await rowOf('1. The Lantern Chapel'));
  await sheetOf('1. The Lantern Chapel');
  return user;
}

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  seed();
});
afterEach(cleanup);

describe('The eyes on a place’s sheet (piece I, TC5)', () => {
  // Purpose (tri-2, tri-4): the first tap on a place nobody touched (its row hidden, never made) shows the row and the
  // part in one tap, with three lines all the GM's (town.showPlace, place.fromPack, town.showPiece) and one toast naming
  // both; the eye then reads open. Undo hides the part and the row again; the place stays made.
  it('shows a part of an untouched place with its row in one tap, three lines, one toast, one Undo', async () => {
    show(await inTown());
    const user = await openChapel();
    const description = await eye('the description');
    expect(description.getAttribute('aria-checked')).toBe('false');
    await user.click(description);
    await screen.findByText('Shown: 1. The Lantern Chapel and its description');
    expect([lines('town.showPlace'), lines('place.fromPack'), lines('town.showPiece')]).toEqual([1, 1, 1]);
    expect(chapelRow()?.shown).toBe(true);
    await waitFor(async () => expect((await eye('the description')).getAttribute('aria-checked')).toBe('true'));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(shownNow()).toBe(0));
    await waitFor(() => expect(chapelRow()?.shown ?? false).toBe(false));
    await waitFor(async () => expect((await eye('the description')).getAttribute('aria-checked')).toBe('false'));
    expect(world.tables.places.filter((p) => p.pack_entry_id === 'chapel' && !p.undone)).toHaveLength(1);
  });

  // Purpose (tri-2, #2098): when players don't see the town yet, the same tap opens the town too, and the toast names all
  // three; none of the town's own pieces is shown.
  it('opens the town too when players don’t see it yet, and none of its own pieces', async () => {
    show(await inTown({ townShown: false }));
    const user = await openChapel();
    await user.click(await eye('The lantern'));
    await screen.findByText('Shown: Reedmouth, 1. The Lantern Chapel and “The lantern”');
    expect(world.tables.piece_shows.filter((s) => s.shown === true && !s.undone)).toHaveLength(0);
    expect(world.tables.group_places.filter((g) => !!g.town_shown_at)).toHaveLength(1);
    expect(shownNow()).toBe(1);
  });

  // Purpose (page 92 part 2, 92-6): on a place already shown and made, a tap writes one line and has no toast (the eye
  // reads open); a second tap hides it, again with no toast; a third shows it again.
  it('shows and hides a part of a shown place, one line each, with no toast', async () => {
    const at = await inTown();
    await chapelMadeAndShown();
    show(at);
    const user = await openChapel();
    await user.click(await eye('The lantern'));
    await waitFor(async () => expect((await eye('The lantern')).getAttribute('aria-checked')).toBe('true'));
    expect([lines('town.showPlace'), lines('place.fromPack'), lines('town.showPiece')]).toEqual([0, 1, 1]);
    expect(screen.queryByText('Shown to players: The lantern')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(await eye('The lantern'));
    await waitFor(async () => expect((await eye('The lantern')).getAttribute('aria-checked')).toBe('false'));
    expect(shownNow()).toBe(0);
    expect(screen.queryByText('Hidden from players: The lantern')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(await eye('The lantern'));
    await waitFor(() => expect(shownNow()).toBe(1));
    await waitFor(async () => expect((await eye('The lantern')).getAttribute('aria-checked')).toBe('true'));
  });

  // Purpose (seam 2, #711; review of #784, finding 4; page 92 part 2): the log's Undo on one part's show hides that
  // part again and leaves another part of the same place shown after it.
  it('the log’s Undo on one part’s show leaves a later show of another part', async () => {
    const at = await inTown();
    await chapelMadeAndShown();
    show(at);
    const user = await openChapel();
    await user.click(await eye('The lantern'));
    await waitFor(() => expect(shownNow()).toBe(1));
    expect(document.querySelector('.toast')).toBeNull();
    const lanternShow = world.tables.town_piece_shows.find((s) => s.shown === true)!;
    // Meanwhile the GM shows the chapel's description (another part, the same kind of change), after the lantern.
    const visit = (await loadGroupPlaces(world.db, campaign, at.trip))!.get(1)!;
    const description = world.tables.place_pieces.find((pc) => String(pc.body).startsWith('A squat stone chapel'))!;
    expect(await runCommand(registry, world.db, gm(), showTownPiece, { campaignId: campaign, visitId: visit.id, pieceId: String(description.id) })).toMatchObject({ ok: true });
    const shownIds = () => world.tables.town_piece_shows.filter((s) => s.shown === true && !s.undone).map((s) => s.piece_id);
    expect(shownIds()).toHaveLength(2);
    const line = [...world.tables.events].reverse().find((e) => e.target_table === 'town_piece_shows' && e.target_id === lanternShow.id && !e.reverts_event_id)!;
    expect(await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId })).toMatchObject({ ok: true });
    await waitFor(() => expect(shownIds()).toEqual([description.id]));
  });

  // Purpose (tri-4; #1393): if the part's show fails after the row was shown, the row is put back, the toast says why,
  // and no row glows (the change never landed).
  it('puts the row back when the part can’t be shown, and lights no row', async () => {
    show(await inTown());
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'show_town_place_piece' ? Promise.resolve({ data: null, error: { message: 'That group has moved on from there.' } }) : rpc(name as never, args as never)) as never);
    const user = await openChapel();
    await user.click(await eye('the description'));
    await screen.findByText('That group has moved on from there.');
    await waitFor(() => expect(chapelRow()?.shown ?? false).toBe(false));
    expect(shownNow()).toBe(0);
    expect(document.querySelector('.reveal-glow')).toBeNull();
  });

  // Purpose (#1393; page 92 part 2, 92-6): a part's row on the sheet glows once after its eye's tap, in place of a
  // toast, and the glow fades; the other parts' rows stay unlit.
  it('lights a part’s row once after its eye’s tap, then lets the glow fade', async () => {
    const at = await inTown();
    await chapelMadeAndShown();
    show(at);
    const user = await openChapel();
    const rowOf = async (label: string) => (await eye(label)).closest('li')!;
    expect((await rowOf('The lantern')).classList.contains('reveal-glow')).toBe(false);
    await user.click(await eye('The lantern'));
    await waitFor(async () => expect((await rowOf('The lantern')).classList.contains('reveal-glow')).toBe(true));
    expect((await rowOf('the description')).classList.contains('reveal-glow')).toBe(false);
    await waitFor(async () => expect((await rowOf('The lantern')).classList.contains('reveal-glow')).toBe(false), { timeout: 2000 });
  });

  // Purpose (#1393, review of PR 1450 finding 1): a second eye tapped while the first eye's change is still being
  // written is ignored (one change at a time), so its row does not glow and its eye stays closed; the first row glows
  // once its change has landed.
  it('does not light a second row whose tap was ignored while the first change was written', async () => {
    const at = await inTown();
    await chapelMadeAndShown();
    show(at);
    const user = await openChapel();
    const rowOf = async (label: string) => (await eye(label)).closest('li')!;
    await eye('the description');
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const rpc = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => held.then(() => rpc(name as never, args as never))) as never);
    await user.click(await eye('The lantern'));
    await user.click(await eye('the description'));
    expect((await rowOf('The lantern')).classList.contains('reveal-glow')).toBe(false);
    expect((await rowOf('the description')).classList.contains('reveal-glow')).toBe(false);
    release();
    await waitFor(async () => expect((await rowOf('The lantern')).classList.contains('reveal-glow')).toBe(true));
    expect((await rowOf('the description')).classList.contains('reveal-glow')).toBe(false);
    await waitFor(async () => expect((await eye('The lantern')).getAttribute('aria-checked')).toBe('true'));
    expect((await eye('the description')).getAttribute('aria-checked')).toBe('false');
    expect(shownNow()).toBe(1);
  });

  // Purpose (#1393; page 92 part 2, 92-9): a show that also shows the place's row keeps its toast with Undo, and the
  // part's row glows as well.
  it('lights the part’s row as well when its show keeps a toast', async () => {
    show(await inTown());
    const user = await openChapel();
    await user.click(await eye('the description'));
    await screen.findByText('Shown: 1. The Lantern Chapel and its description');
    await waitFor(async () => expect((await eye('the description')).closest('li')!.classList.contains('reveal-glow')).toBe(true));
  });

  // Purpose (#1393; TW2): the picture's row has its eye, which shows the picture alone with no toast; the picture's
  // box glows once (the driver's ruling on PR 1450's ⚑1).
  it('shows the picture by its own eye, and its box glows once', async () => {
    const at = await inTown();
    await chapelMadeAndShown(true);
    show(at);
    const user = await openChapel();
    await user.click(await eye('the picture'));
    await waitFor(() => expect(world.tables.town_piece_shows).toHaveLength(1));
    expect(screen.queryByText('Shown to players: the picture')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    const picture = world.tables.place_pieces.find((pc) => pc.kind === 'picture' && !pc.undone)!;
    expect(world.tables.town_piece_shows.map((s) => s.piece_id)).toEqual([picture.id]);
    await waitFor(() => expect(document.querySelector('.town-sheet__picture')!.classList.contains('reveal-glow')).toBe(true));
    await waitFor(() => expect(document.querySelector('.town-sheet__picture')!.classList.contains('reveal-glow')).toBe(false), { timeout: 2000 });
  });

  // Purpose (User Story 50; #1393): between expeditions an eye opens "Not shown yet", writes nothing, and no row glows.
  it('opens “Not shown yet” between expeditions, writes nothing and lights no row', async () => {
    show(await inTown({ between: true }));
    const user = await openChapel();
    const before = world.tables.events.length;
    await user.click(await eye('the description'));
    await screen.findByRole('dialog', { name: 'Not shown yet' });
    expect(world.tables.events.length).toBe(before);
    expect(document.querySelector('.reveal-glow')).toBeNull();
  });

  // Purpose (tri-3): a place with no description shows the pack's one line for it first, with the crossed eye and
  // "Only you see this." and no eye to tap; a place with a description has no such line.
  it('carries the pack’s one line with the crossed eye only when the place has no description', async () => {
    show(await inTown());
    const user = userEvent.setup();
    await user.click(await rowOf('2. Wardens’ Hall'));
    const hall = within(await sheetOf('2. Wardens’ Hall'));
    await hall.findByText('On stilts above the flood line.');
    expect(hall.getByRole('img', { name: 'Only you see this.' })).toBeTruthy();
    expect(hall.queryByRole('switch', { name: /^Shown to players/ })).toBeNull();
    expect(hall.queryByText('The pack gives no description or parts for this place.')).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(await rowOf('1. The Lantern Chapel'));
    const chapel = within(await sheetOf('1. The Lantern Chapel'));
    await chapel.findByText('A squat stone chapel with a brass lantern over its door.');
    expect(chapel.queryByText('A squat chapel by the quay.')).toBeNull();
    expect(chapel.queryByRole('img', { name: 'Only you see this.' })).toBeNull();
  });

  // Purpose: a player's flip of an eye is refused, a show and a hide alike, and nothing is written.
  it('refuses a player’s flip', async () => {
    const { trip } = await inTown();
    await chapelMadeAndShown();
    const visit = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
    const piece = world.tables.place_pieces.find((pc) => pc.body === 'Brass, green with age.')!;
    const playerId = world.addPerson('sam@lantern.example', 'Sam');
    world.tables.members.push({ campaign_id: campaign, user_id: playerId, base_role: 'player' });
    world.signInAs(playerId);
    const player = { id: playerId, roles: { [campaign]: 'player' } } as CurrentUser;
    for (const command of [showTownPiece, hideTownPiece]) {
      const done = await runCommand(registry, world.db, player, command, { campaignId: campaign, visitId: visit.id, pieceId: String(piece.id) });
      expect(done.ok).toBe(false);
    }
    expect(world.tables.town_piece_shows).toHaveLength(0);
  });
});
