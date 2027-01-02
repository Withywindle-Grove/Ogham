// @vitest-environment jsdom
// The place picker of the party's place ("Where now?", the Travel card), and a move to a pack's place from the GM's place
// page (M8b slice 0, pull request 2; the tree of places, #2503, drawing approved 2026-12-29). Invented packs and places; the
// stand-in database. What it checks, in plain words:
//   * it shows the path of the party's place with no level open, Near here under it, then Recently visited and New place;
//     with the party at no pack's place, World is open; there is no search;
//   * a level's rows say what each place is, a row that holds places goes in, and only a place the party can be at picks;
//   * with no packs listing places it says so and offers New place; offline, loading and an error say so;
//   * picking a pack's place from Move on moves the party there in ONE request: one log line, and one Undo takes
//     the place, its pieces and the move back together; picking it again finds the same place;
//   * the page of a pack's place says no "Players see" and offers no Rename (p2p-11). ("Part of …" and "Here: N places" went with the old place card, #1693.)
// Start expedition's own way to open it is in departList.test.tsx; Arrive is in departAtArea.test.tsx.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type Place } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { pickInTree, rowNamed } from '../testing/pickPlace.ts';
import { ScenePlace } from '../testing/scenePlace.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PlacePickerBody, PLACES_HOW, usePlacePicker } from './PlacePicker.tsx';
import { Icon } from '../ui/icons.tsx';
import { PlacesSpecimens } from '../gallery/PlacesSpecimens.tsx';

let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

const fen = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-fen',
  packName: 'Fen Marches',
  packKind: 'homebrew',
  entryId,
  name,
  type,
  parentId,
  key: null,
  hex: null,
  settlement: false,
  terrain: null,
  ...extra,
});
const PLACES: PackPlace[] = [
  fen('region', 'The Long Fen', 'region', null),
  fen('hex-0412', 'Heron Isle', 'location', 'region', { key: '0412', hex: '0412', terrain: 'marsh' }),
  fen('heron-site', 'Heron Isle', 'area', 'hex-0412'),
  fen('chapel', 'The Sunken Chapel', 'area', 'hex-0412'),
  fen('hex-0413', 'Saltreach and the Eel Weirs', 'location', 'region', { key: '0413', hex: '0413' }),
];
const typedPlace = (id: string, name: string): Place => ({ id, campaignId: campaign, name, description: '', notes: null, version: 1, notesVersion: 1, pack: null, playersName: '', regionId: '', terrainId: '' });

/** The same places as library entries in the stand-in, attached to the campaign. */
function seedPack() {
  world.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: {}, priority: 1 });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'Fen Marches', kind: 'homebrew', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  for (const p of PLACES) {
    const data: Record<string, unknown> = { id: p.entryId, name: p.name, type: p.type, parentId: p.parentId ?? undefined, key: p.key ?? undefined, hex: p.hex ?? undefined, terrain: p.terrain ?? undefined, playerView: { text: `What players notice at ${p.name}.` }, gm: { notes: `The GM's notes on ${p.name}.` } };
    world.tables.library_entries.push({ id: `entry-${p.entryId}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: p.entryId, name: p.name, data });
  }
}

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
});
afterEach(cleanup);

const level = (name: string) => within(screen.getByRole('region', { name }));
const rows = (name: string) => level(name).getAllByRole('button').map((b) => b.textContent?.trim());
/** The names of a list of tiles, each over its line. */
const tiles = (name: string) => level(name).getAllByRole('button').map((b) => [b.querySelector('.end-place__name')?.textContent, b.textContent?.replace(b.querySelector('.end-place__name')?.textContent ?? '', '').trim()]);
/** A place the campaign already has from a pack (the party stood there before). */
const visited = (id: string, from: PackPlace): Place => ({ ...typedPlace(id, from.name), pack: { packId: from.packId, entryId: from.entryId, type: from.type, parentId: from.parentId ?? '', key: from.key ?? '' } });

describe('the picker', () => {
  // Purpose: with the party at no pack's place the tree starts at World, a tap goes in one level at a time, each row says
  // what it is, and a hex that holds places is picked from its own level.
  it('opens World where the party is at no pack’s place, and goes in one level at a time', async () => {
    const picked: unknown[] = [];
    render(<PlacePickerBody places={PLACES} recent={[typedPlace('p1', 'The Reed Camp')]} current={null} onPick={(p) => picked.push(p)} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(rows('World')).toEqual(['The Long Fen Region', 'The Reed Camp Added by you']);
    expect(tiles('Recently visited')).toEqual([['The Reed Camp', 'Added by you']]);
    await pickInTree(userEvent, 'The Long Fen');
    expect(rows('The Long Fen')).toEqual(['The Long Fen Region', '0412 Heron Isle Hex', '0413 Saltreach and the Eel Weirs Hex']);
    await userEvent.click(level('The Long Fen').getByRole('button', { name: rowNamed('Heron Isle') }));
    expect(rows('Heron Isle')).toEqual(['0412 Heron Isle Hex', 'Heron Isle Area', 'The Sunken Chapel Area']);
    expect(picked).toEqual([]);
    await userEvent.click(level('Heron Isle').getByRole('button', { name: rowNamed('The Sunken Chapel') }));
    expect(picked).toEqual([{ kind: 'pack', place: PLACES[3] }]);
  });

  // Purpose: with the party at a pack's place its path shows and no level is open; Near here lists the place's own places
  // and its neighbours; the place itself is not under Recently visited, and its row in the tree says "Party here".
  it("shows the path of the party's place, and Near here under it", async () => {
    const here = visited('p-hex', PLACES[1]!);
    render(<PlacePickerBody places={PLACES} recent={[here]} current={here} onPick={() => undefined} />);
    expect(within(screen.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent)).toEqual(['World', 'The Long Fen']);
    expect(screen.getAllByRole('region').map((one) => one.getAttribute('aria-label'))).toEqual(['Near here']);
    expect(tiles('Near here')).toEqual([
      ['Heron Isle', 'Area, Heron Isle'],
      ['The Sunken Chapel', 'Area, Heron Isle'],
      ['Saltreach and the Eel Weirs', 'Hex 0413, The Long Fen'],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'The Long Fen' }));
    expect(rows('The Long Fen')[1]).toBe('0412 Heron Isle Hex Party here');
  });

  // Purpose (the review of #2503): the Travel card's sheet stays when its picker goes, so it puts the picker back as it opens:
  // the party's path alone, and not New place's step or the level a tap opened before.
  it('opens as new after a reset, in a sheet that stays', async () => {
    const here = visited('p-hex', PLACES[1]!);
    function Sheet() {
      const { path, body, reset } = usePlacePicker({ places: PLACES, recent: [], current: here, onPick: () => undefined });
      return (
        <>
          {path}
          {body}
          <button type="button" onClick={reset}>
            Put back
          </button>
        </>
      );
    }
    render(<Sheet />);
    await userEvent.click(screen.getByRole('button', { name: 'The Long Fen' }));
    expect(screen.getByRole('region', { name: 'The Long Fen' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'New place' }));
    await userEvent.click(screen.getByRole('button', { name: 'Put back' }));
    expect(screen.getAllByRole('region').map((one) => one.getAttribute('aria-label'))).toEqual(['Near here']);
  });

  // Purpose (the review of #2503): two rooms of one name in one place are told apart by their map numbers, in Near here and in
  // Recently visited; a name that stands once has none.
  it('gives two tiles that read the same their map numbers', () => {
    const rooms = [fen('deep', 'The Deep', 'floor', null), fen('r7', 'Well Room', 'room', 'deep', { key: '7' }), fen('r8', 'Store', 'room', 'deep', { key: '8' }), fen('r9', 'Store', 'room', 'deep', { key: '9' })];
    const here = visited('p-7', rooms[1]!);
    render(<PlacePickerBody places={rooms} recent={[here, visited('p-8', rooms[2]!), visited('p-9', rooms[3]!)]} current={here} onPick={() => undefined} />);
    const names = (list: string) => tiles(list).map(([name]) => name);
    expect(names('Near here')).toEqual(['8. Store', '9. Store']);
    expect(names('Recently visited')).toEqual(['8. Store', '9. Store']);
    cleanup();
    render(<PlacePickerBody places={rooms} recent={[]} current={visited('p-8', rooms[2]!)} onPick={() => undefined} />);
    expect(names('Near here')).toEqual(['Well Room', 'Store']);
  });

  it('with no packs listing places it says so (how to get them behind an ⓘ) and offers New place; loading, offline and an error say so; Move on, unnamed when allowed', async () => {
    const picked: unknown[] = [];
    render(<PlacePickerBody places={[]} recent={[]} current={null} allowUnnamed onPick={(p) => picked.push(p)} />);
    expect(screen.getByText(/None of this campaign's packs lists places/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'World' })).toBeNull();
    // #1133 C-61 (Francis, 2026-12-19): how to get places is off the face, behind an ⓘ beside the fact, and opens from it.
    expect(screen.queryByText(/attach an adventure or a region/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: PLACES_HOW }));
    const info = await screen.findByRole('dialog', { name: 'Places from your packs' });
    expect(within(info).getByText(PLACES_HOW)).toBeTruthy();
    await userEvent.click(within(info).getByRole('button', { name: 'Close' }));
    await userEvent.click(screen.getByRole('button', { name: 'New place' }));
    // #1133 C-20 (Francis, 2026-12-19): the typed place's two buttons carry the pin and the back arrow.
    const pin = render(<Icon name="pin" size={20} />).container.querySelector('svg')!.innerHTML;
    const back = render(<Icon name="back" size={20} />).container.querySelector('svg')!.innerHTML;
    expect(screen.getByRole('button', { name: 'Move on, unnamed' }).firstElementChild!.innerHTML).toBe(pin);
    expect(screen.getByRole('button', { name: 'Back to the list' }).firstElementChild!.innerHTML).toBe(back);
    await userEvent.click(screen.getByRole('button', { name: 'Move on, unnamed' }));
    expect(picked).toEqual([{ kind: 'unnamed' }]);
    cleanup();
    render(<PlacePickerBody places={null} recent={[]} current={null} onPick={() => undefined} />);
    expect(screen.getByRole('status', { name: "Loading your packs' places" })).toBeTruthy();
    cleanup();
    render(<PlacePickerBody places={null} recent={[]} current={null} offline onPick={() => undefined} />);
    expect(screen.getByText(/You're offline/)).toBeTruthy();
    cleanup();
    render(<PlacePickerBody places="error" recent={[]} current={null} onPick={() => undefined} />);
    expect(screen.getByText(/couldn't be read/)).toBeTruthy();
  });
});

// Placing the party offers Locations only (p2p-2; plan scene-point-to-point B5; its ⚑ 6 ruled 2026-11-18). An invented
// adventure: an island (Region) holding a harbour (Area) of Locations and a village (an Area with no Location under it).
const reed = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({ ...fen(entryId, name, type, parentId, extra), packId: 'pack-reed', packName: 'The Reed Marches', packKind: 'adventure' });
const HARBOUR: PackPlace[] = [
  reed('island', 'Saltwick Island', 'region', null),
  reed('harbour', 'The Drowned Harbour', 'area', 'island'),
  reed('anchorage', 'The Anchorage', 'location', 'harbour'),
  reed('jetty', 'The Jetty', 'location', 'harbour', { key: '1' }),
  reed('wreck', 'The Wreck', 'location', 'harbour', { key: '2' }),
  reed('village', 'Saltwick Village', 'area', 'island', { settlement: true }),
];

describe('the picker offers Locations only where a pack gives them (p2p-2)', () => {
  // Purpose: a Region or an Area that holds Locations is never picked: a tap opens its places, its own level has no row
  // for it, and only a Location's tap places the party.
  it('a tap on a Region or an Area that holds Locations opens its places and picks nothing; a Location picks', async () => {
    const picked: unknown[] = [];
    render(<PlacePickerBody places={HARBOUR} recent={[]} current={null} onPick={(p) => picked.push(p)} />);
    await pickInTree(userEvent, 'Saltwick Island');
    expect(rows('Saltwick Island')).toEqual(['Saltwick Village Settlement', 'The Drowned Harbour Area']);
    await userEvent.click(level('Saltwick Island').getByRole('button', { name: 'The Drowned Harbour Area' }));
    expect(rows('The Drowned Harbour')).toEqual(['1 The Jetty Location', '2 The Wreck Location', 'The Anchorage Location']);
    expect(picked).toEqual([]);
    await userEvent.click(level('The Drowned Harbour').getByRole('button', { name: '1 The Jetty Location' }));
    expect(picked).toEqual([{ kind: 'pack', place: HARBOUR[3] }]);
  });

  // Purpose: an Area with no Location under it, in the same pack, is still a place to pick, as before (the rulings leave
  // places with no Locations of their own to later sittings).
  it('an Area with no Location under it is still picked, as before', async () => {
    const picked: unknown[] = [];
    render(<PlacePickerBody places={HARBOUR} recent={[]} current={null} onPick={(p) => picked.push(p)} />);
    await pickInTree(userEvent, 'Saltwick Island', 'Saltwick Village');
    expect(picked).toEqual([{ kind: 'pack', place: HARBOUR[5] }]);
  });

  // Purpose: Near here at a Location lists the other Locations of its Area; and for a party that stood at the Area
  // before this rule, it lists the Area's Locations and the village, never the Area's neighbours that hold Locations.
  it('Near here lists Locations, and no Area or Region that holds them', () => {
    const wrecks = [...HARBOUR, reed('north-bar', 'The North Bar', 'area', 'island'), reed('bar-hulk', 'The Hulk', 'location', 'north-bar')];
    const near = () => tiles('Near here').map(([name]) => name);
    render(<PlacePickerBody places={wrecks} recent={[]} current={visited('p-jetty', HARBOUR[3]!)} onPick={() => undefined} />);
    expect(near()).toEqual(['The Wreck', 'The Anchorage']);
    cleanup();
    render(<PlacePickerBody places={wrecks} recent={[]} current={visited('p-harbour', HARBOUR[1]!)} onPick={() => undefined} />);
    expect(near()).toEqual(['The Jetty', 'The Wreck', 'The Anchorage', 'Saltwick Village']);
  });

  // Purpose: Recently visited leaves out an Area the party stood at before, where its pack gives Locations; a visited
  // Location, a typed place and the village stay, and each still places the party.
  it('Recently visited leaves out an Area that holds Locations and keeps Locations, typed places and other Areas', async () => {
    const picked: unknown[] = [];
    const jetty = visited('p-jetty', HARBOUR[3]!);
    const camp = typedPlace('p-camp', 'The Reed Camp');
    render(<PlacePickerBody places={HARBOUR} recent={[visited('p-harbour', HARBOUR[1]!), jetty, camp, visited('p-village', HARBOUR[5]!)]} current={null} onPick={(p) => picked.push(p)} />);
    expect(tiles('Recently visited')).toEqual([
      ['The Jetty', 'Location, The Drowned Harbour'],
      ['The Reed Camp', 'Added by you'],
      ['Saltwick Village', 'Settlement, Saltwick Island'],
    ]);
    await userEvent.click(level('Recently visited').getByRole('button', { name: /The Jetty/ }));
    await userEvent.click(level('Recently visited').getByRole('button', { name: /The Reed Camp/ }));
    expect(picked).toEqual([
      { kind: 'place', place: jetty },
      { kind: 'place', place: camp },
    ]);
  });
});

describe('everything else places the party as before (the plan’s ⚑ 6, ruled 2026-11-18)', () => {
  // Purpose: a Region whose pack gives no Locations (a wilderness of hexes) is still picked, first in its own level (#2503).
  it('a Region of hexes is still a place to pick', async () => {
    const picked: unknown[] = [];
    render(<PlacePickerBody places={PLACES} recent={[]} current={null} onPick={(p) => picked.push(p)} />);
    await pickInTree(userEvent, 'The Long Fen', 'The Long Fen');
    expect(picked).toEqual([{ kind: 'pack', place: PLACES[0] }]);
  });

  // Purpose: a typed name is taken as a new place, in a campaign with no pack and beside a pack's Area of the same name.
  it('New place takes a typed name, with no pack and beside one', async () => {
    const picked: unknown[] = [];
    const type = async (places: PackPlace[], name: string) => {
      render(<PlacePickerBody places={places} recent={[]} current={null} onPick={(p) => picked.push(p)} />);
      await userEvent.click(screen.getByRole('button', { name: 'New place' }));
      await userEvent.type(screen.getByRole('textbox', { name: "A place that isn't listed" }), name);
      await userEvent.click(screen.getByRole('button', { name: 'Set place' }));
      cleanup();
    };
    await type([], 'The Reed Camp');
    await type(HARBOUR, 'The Drowned Harbour');
    expect(picked).toEqual([
      { kind: 'other', name: 'The Reed Camp' },
      { kind: 'other', name: 'The Drowned Harbour' },
    ]);
  });

  // Purpose: while the packs' places are still loading, nothing is hidden that the picker can't yet judge: a place
  // visited before is still offered (the rule needs the pack's list to know what holds Locations).
  it('while the packs load, Recently visited is as before', () => {
    render(<PlacePickerBody places={null} recent={[visited('p-harbour', HARBOUR[1]!)]} current={null} onPick={() => undefined} />);
    expect(level('Recently visited').getByRole('button', { name: 'The Drowned Harbour' })).toBeTruthy();
  });
});

describe('no marker comment becomes words on the screen', () => {
  // Purpose: a "words: names" marker belongs in code, never in what a player or the GM reads (Design, #532).
  it('the gallery specimens and the picker show no "//"', () => {
    render(<PlacesSpecimens Specimen={({ name, children }) => <figure aria-label={name}>{children}</figure>} />);
    expect(document.body.textContent).not.toContain('//');
    expect(screen.getByRole('button', { name: '0412 Heron Isle Hex', pressed: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'The Sunken Chapel Area', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show 6 more hexes, by map number' })).toBeTruthy();
  });
});

describe('the place page with a pack (one line, one Undo; delivery 6)', () => {
  const start = async () => {
    seedPack();
    const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
    return started.data!.id;
  };
  const card = async (expeditionId: string) => {
    const rows = await loadGroupPlaces(world.db, campaign, expeditionId);
    const row = rows?.get(1) ?? null;
    return (
      <ToastHost>
        <ScenePlace db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={expeditionId} row={row} />
      </ToastHost>
    );
  };

  // Purpose (page 92 part 2, 92-7): picking a pack place moves the party there in one request with no toast (the page
  // reads the new place); the one log line's Undo takes the place, its pieces and the move back together.
  it('picking a pack place moves the party there in one request: one line, no toast, one log Undo for the place, its pieces and the move', async () => {
    const trip = await start();
    const view = render(await card(trip));
    await userEvent.click(await screen.findByRole('button', { name: 'Move on' }));
    await pickInTree(userEvent, 'The Long Fen', 'Heron Isle', 'Heron Isle Hex');
    await waitFor(() => expect(world.tables.places.find((p) => p.pack_entry_id === 'hex-0412')).toBeTruthy());
    expect(screen.queryByText('The party is at Heron Isle (Hex), 0412')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    const place = world.tables.places.find((p) => p.pack_entry_id === 'hex-0412');
    expect(place).toBeTruthy();
    expect(world.tables.place_pieces.filter((p) => p.place_id === place!.id)).toHaveLength(1);
    expect(world.tables.piece_shows).toHaveLength(0);
    // One request: the place, its notes, its piece and the move share the move's request id and type.
    const lines = world.tables.events.filter((e) => e.type === 'place.set');
    expect(new Set(lines.map((e) => e.request_id)).size).toBe(1);
    expect(lines.map((e) => e.target_table).sort()).toEqual(['group_places', 'place_notes', 'place_pieces', 'places']);
    expect(world.tables.events.filter((e) => e.type === 'place.fromPack')).toHaveLength(0);
    // The log's Undo (the door LogView uses) takes it all back together.
    expect(await runCommand(createAppRegistry(), world.db, gm(), undoChange, { campaignId: campaign, eventId: String(lines[0]!.id), authorUserId: gmId })).toMatchObject({ ok: true });
    await waitFor(() => expect(world.tables.places.find((p) => p.id === place!.id)?.undone).toBe(true));
    expect(world.tables.place_pieces.filter((p) => p.place_id === place!.id).every((p) => p.undone)).toBe(true);
    expect(world.tables.group_places.filter((g) => g.place_id === place!.id).every((g) => g.undone)).toBe(true);
    view.unmount();
  });

  // Purpose (p2p-11; page 92 part 2): a pack place's page reads its name, with no Players see and no Rename; coming back to
  // a place after another finds the same place, not a second one.
  it('reads its name with no Players see and no Rename (p2p-11); a place come back to is the same place', async () => {
    const trip = await start();
    render(await card(trip));
    await userEvent.click(await screen.findByRole('button', { name: 'Move on' }));
    await pickInTree(userEvent, 'The Long Fen', 'Heron Isle', 'Heron Isle Hex');
    await waitFor(() => expect(world.tables.places.some((p) => p.pack_entry_id === 'hex-0412')).toBe(true));
    cleanup();
    render(await card(trip));
    expect(await screen.findByRole('heading', { name: /Heron Isle/ })).toBeTruthy();
    expect(document.body.textContent).not.toContain('//');
    // B3 (p2p-11, "Yes, everywhere"): no "Players see" and no Rename for players on this page either.
    expect(screen.queryByText(/Players see/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rename for players' })).toBeNull();
    const goTo = async (entryId: string) => {
      const data = world.tables.library_entries.find((e) => e.pack_entry_id === entryId)!.data as Record<string, unknown>;
      const moved = await runCommand(createAppRegistry(), world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: entryId, name: String(data.name), data } });
      expect(moved).toMatchObject({ ok: true });
      const place = world.tables.places.find((p) => p.pack_entry_id === entryId)!;
      expect(world.tables.group_places.filter((g) => !g.moved_on && !g.undone).map((g) => g.place_id)).toEqual([place.id]);
    };
    await goTo('chapel');
    // Back at the hex: the same place, not a second one.
    await goTo('hex-0412');
    expect(world.tables.places.filter((p) => p.pack_entry_id === 'hex-0412' && !p.undone)).toHaveLength(1);
  });
});
