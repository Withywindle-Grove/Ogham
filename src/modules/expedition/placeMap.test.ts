// A place's map (dec-7 piece 5m-2; docs/plans/dec-7-5-place-page-and-map.md; mockup december/11, frames 2c and 4d).
// Invented places and maps only. What it checks, in plain words:
//   * a place shows no map when its pack names none, "wanted" when the pack names one the campaign hasn't added, and
//     the campaign's copy once added, at that place and at every other place whose map it is (one copy per campaign);
//   * a place made by hand has no map until one is tied to it, and then shows it under the copy's own name;
//   * + Map's two commands: the GM uploads the copy (an asset of kind map, the GM's alone) and ties it to the place, in
//     the log; Undo unties it and the place asks for the map again; a player reads nothing of the copy;
//   * the tie takes only a map of the place's own campaign;
//   * a map or a picture with no title is named as players read the place, as the place stands when it is added.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, STALE, STALE_CODE, type CurrentUser } from '../../core/commands.ts';
import { packPicturePath, splitPackPicturePath } from '../../core/files.ts';
import type { Db } from '../../core/supabase.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { PackMap } from '../library/packMaps.ts';
import { addPlaceMap, loadMapShown, loadPackPicture, loadPlaceMap, resolvePlaceMap, setPlaceMap, shareEventOf, shareMap, type PlaceMapRow } from './placeMap.ts';
import { mapCopyName } from './placeMapName.ts';
import { addPlacePicture } from './placePicture.ts';
import type { Place } from './placePlay.ts';

const chart: PackMap = { id: 'harbour-chart', file: 'maps/harbour-chart.png', title: 'The harbour chart', alt: 'A silted harbour, its bar and five spots', locationIds: ['harbour', 'jetty'], source: 'p. 12' };
const cave: PackMap = { id: 'cave-plan', file: 'maps/cave-plan.png', title: 'The sea cave', alt: 'A cave behind the breakwater', locationIds: ['sea-cave'], source: '' };
const row = (id: string, entryId: string | null, mapAssetId: string | null = null, packId: string | null = entryId ? 'pack-marsh' : null): PlaceMapRow => ({ id, packId, entryId, mapAssetId });

describe('resolvePlaceMap: which map a place shows', () => {
  // Purpose: a place whose pack names no map draws nothing where the map would be (frame 2a).
  it('no map when the pack names none for the place', () => {
    expect(resolvePlaceMap(row('p-shed', 'customs-shed'), [chart, cave], [])).toEqual({ kind: 'none' });
  });

  // Purpose: the pack names a map and the campaign has no copy: the row asks for it by title and file (frame 2c).
  it('wanted when the pack names a map and no place of the campaign holds a copy', () => {
    expect(resolvePlaceMap(row('p-harbour', 'harbour'), [chart, cave], [row('p-harbour', 'harbour'), row('p-cave', 'sea-cave', 'asset-cave')])).toEqual({ kind: 'wanted', map: chart });
  });

  // Purpose: once tied, the place shows the copy, with the pack's title and words for a screen reader.
  it('the copy tied to the place, with the pack’s title and alt', () => {
    expect(resolvePlaceMap(row('p-harbour', 'harbour', 'asset-chart'), [chart], [])).toEqual({ kind: 'added', assetId: 'asset-chart', title: 'The harbour chart', alt: 'A silted harbour, its bar and five spots' });
  });

  // Purpose: one copy per campaign: a map that belongs to two places is asked for once and shows at both.
  it('another place whose map it is shares the copy it holds', () => {
    const places = [row('p-harbour', 'harbour', 'asset-chart'), row('p-jetty', 'jetty')];
    expect(resolvePlaceMap(row('p-jetty', 'jetty'), [chart], places)).toMatchObject({ kind: 'added', assetId: 'asset-chart' });
  });

  // Purpose: a copy held by a place of another pack, or of another map, is never taken for this one.
  it('a copy of another map or another pack is not shared', () => {
    const otherPack = row('p-elsewhere', 'harbour', 'asset-other', 'pack-other');
    const otherMap = row('p-cave', 'sea-cave', 'asset-cave');
    expect(resolvePlaceMap(row('p-jetty', 'jetty'), [chart, cave], [otherPack, otherMap])).toEqual({ kind: 'wanted', map: chart });
  });

  // Purpose: a place made by hand shows nothing until a map is tied, then the copy under its own name.
  it('a place made by hand: none, then its tied copy under the copy’s name', () => {
    expect(resolvePlaceMap(row('p-bog', null), [], [])).toEqual({ kind: 'none' });
    expect(resolvePlaceMap(row('p-bog', null, 'asset-sketch'), [], [], new Map([['asset-sketch', 'Sketch of the bog']]))).toEqual({ kind: 'added', assetId: 'asset-sketch', title: 'Sketch of the bog', alt: 'Sketch of the bog, the map' });
  });

  // S13 (mc-58, frame 1b): at a spot, the Scene carries the place's map: a spot its pack's maps don't name shows the map
  // of the nearest place up its trail, and says whose it is.
  const upTrail = (entryId: string) => (entryId === 'wreck' ? ['wreck', 'harbour', 'island'] : [entryId]);
  const harbourOnly: PackMap = { ...chart, locationIds: ['harbour'] };

  // Purpose: a spot no map names shows the map of the place it is in (the wreck shows the harbour's chart, wanted).
  it('at a spot no map names: the map of the nearest place up its trail, and whose it is', () => {
    expect(resolvePlaceMap(row('p-wreck', 'wreck'), [harbourOnly], [], new Map(), upTrail)).toEqual({ kind: 'wanted', map: harbourOnly, from: 'harbour' });
  });

  // Purpose: one copy per campaign, at a spot too: added at the wreck, the harbour shows that copy and asks for nothing.
  it('a copy added at a spot is the place’s copy too', () => {
    const places = [row('p-wreck', 'wreck', 'asset-chart'), row('p-harbour', 'harbour')];
    expect(resolvePlaceMap(row('p-harbour', 'harbour'), [harbourOnly], places, new Map(), upTrail)).toEqual({ kind: 'added', assetId: 'asset-chart', title: 'The harbour chart', alt: chart.alt });
    expect(resolvePlaceMap(row('p-wreck', 'wreck', 'asset-chart'), [harbourOnly], places, new Map(), upTrail)).toEqual({ kind: 'added', assetId: 'asset-chart', title: 'The harbour chart', alt: chart.alt, from: 'harbour' });
  });

  // Purpose: a spot its own map names shows its own, not the place's.
  it('a spot with a map of its own shows its own', () => {
    const wreckPlan: PackMap = { ...cave, id: 'wreck-plan', title: 'The wreck, decks', locationIds: ['wreck'] };
    expect(resolvePlaceMap(row('p-wreck', 'wreck'), [harbourOnly, wreckPlan], [], new Map(), upTrail)).toEqual({ kind: 'wanted', map: wreckPlan });
  });
});

describe('+ Map: the copy uploaded and tied (fake database)', () => {
  let world: FakeWorld;
  let gm: CurrentUser;
  let sam: CurrentUser;
  let samId: string;
  let campaign: string;
  const registry = createAppRegistry();
  const harbour = { id: 'p-harbour', name: 'The Drowned Harbour', version: 1, pack: { packId: 'pack-marsh', entryId: 'harbour', type: 'region', parentId: '', key: '' } };
  const jetty = { id: 'p-jetty', name: '1 The jetty', version: 1, pack: { packId: 'pack-marsh', entryId: 'jetty', type: 'area', parentId: 'harbour', key: '1' } };

  beforeEach(() => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@lantern.example', 'Priya');
    samId = world.addPerson('sam@lantern.example', 'Sam');
    campaign = world.addCampaign('The Reed Marches', gmId);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: samId });
    world.addMember(campaign, samId, 'player', wren);
    world.tables.campaign_packs.push({ id: 'cp-marsh', campaign_id: campaign, pack_id: 'pack-marsh', option_choices: {}, priority: 1 });
    world.tables.library_entries.push({ id: 'entry-chart', pack_id: 'pack-marsh', kind: 'map', pack_entry_id: chart.id, name: chart.title, data: { ...chart } });
    const place = (p: typeof harbour) => ({ id: p.id, campaign_id: campaign, name: p.name, description: '', pack_id: p.pack.packId, pack_entry_id: p.pack.entryId, map_asset_id: null, version: 1, undone: false });
    world.tables.places.push(place(harbour), place(jetty));
    world.signInAs(gmId);
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
    sam = { id: samId, roles: { [campaign]: 'player' } };
  });

  const add = async () => {
    const added = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: harbour, title: chart.title, image: new Blob(['a chart'], { type: 'image/png' }) });
    if (!added.ok) throw new Error(added.message);
    const tied = await runCommand(registry, world.db, gm, setPlaceMap, { campaignId: campaign, place: harbour, assetId: added.value });
    if (!tied.ok) throw new Error(tied.message);
    return added.value;
  };

  // Purpose: before anything is added, the harbour asks for its map by the pack's title and file.
  it('the place asks for the map the pack names', async () => {
    expect(await loadPlaceMap(world.db, campaign, harbour)).toEqual({ kind: 'wanted', map: { ...chart, locationIds: ['harbour', 'jetty'] } });
  });

  // Purpose (B14, p2p-27): a picture that came with the pack is offered at the place to the GM of a campaign that uses
  // the pack (whoever owns the pack), and fetched from where the pack keeps it; a player is offered and fetches nothing.
  it("the picture that came with the pack is offered to the campaign's GM, and never to a player", async () => {
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: world.addPerson('wren@lantern.example', 'Wren'), campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    const kept = new Blob(['the chart, bundled'], { type: 'image/png' });
    world.files.set('pack-files/pack-marsh/harbour-chart', kept);
    expect(await loadPlaceMap(world.db, campaign, harbour)).toEqual({ kind: 'wanted', map: { ...chart, locationIds: ['harbour', 'jetty'] }, packed: 'pack-marsh/harbour-chart' });
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBe(kept);
    // Another map of the pack, whose picture didn't come: asked for by hand, as before.
    expect(await loadPackPicture(world.db, 'pack-marsh/cave-plan')).toBeNull();
    world.signInAs(samId);
    expect(await loadPlaceMap(world.db, campaign, harbour)).toEqual({ kind: 'none' });
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBeNull();
    expect((await world.db.storage.from('pack-files').list('pack-marsh')).data).toEqual([]);
  });

  // Purpose (#769): the path a pack picture is read from is the one it is saved at, taken apart again by the same
  // module that puts it together.
  it('a pack picture path splits back into its pack and map', () => {
    expect(splitPackPicturePath(packPicturePath('pack-marsh', 'harbour-chart'))).toEqual({ folder: 'pack-marsh', name: 'harbour-chart' });
  });

  // Purpose (#769): saving the very same file a second time still counts as a new save, as the hosted storage's
  // `updated_at` does, so a read past the cache asks for the new one.
  it('each upload of a pack picture is a new save, even of the same file', async () => {
    const wren = world.addPerson('wren@lantern.example', 'Wren');
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: wren, campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.signInAs(wren);
    const same = new Blob(['the chart'], { type: 'image/png' });
    const stamp = async () => (await world.db.storage.from('pack-files').list('pack-marsh')).data?.[0]?.updated_at;
    expect((await world.db.storage.from('pack-files').upload('pack-marsh/harbour-chart', same)).error).toBeNull();
    const first = await stamp();
    expect(first).toBeDefined();
    expect((await world.db.storage.from('pack-files').upload('pack-marsh/harbour-chart', same)).error).toBeNull();
    expect(await stamp()).not.toBe(first);
  });

  // Purpose (#769): the storage keeps a pack picture's first read for a while after a save, so the read asks past that
  // cache by the picture's last save: an unchanged picture is asked for at the same address (the cache may serve it),
  // and a picture the pack's owner replaces reads back as the new one at once.
  it('a replaced pack picture reads back as the new one, past the storage cache', async () => {
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: world.addPerson('wren@lantern.example', 'Wren'), campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    const asked: (string | undefined)[] = [];
    const from = world.db.storage.from.bind(world.db.storage);
    (world.db.storage as { from: unknown }).from = (bucket: string) => {
      const real = from(bucket);
      return { ...real, download: (path: string, options?: { cacheNonce?: string }) => (asked.push(options?.cacheNonce), real.download(path, options)) };
    };
    const first = new Blob(['the chart'], { type: 'image/png' });
    world.files.set('pack-files/pack-marsh/harbour-chart', first);
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBe(first);
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBe(first);
    const redrawn = new Blob(['the chart, redrawn'], { type: 'image/png' });
    world.files.set('pack-files/pack-marsh/harbour-chart', redrawn);
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBe(redrawn);
    expect(asked[0]).toBeDefined();
    expect(asked[1]).toBe(asked[0]);
    expect(asked[2]).not.toBe(asked[1]);
  });

  // Purpose (#808): when the storage can't list the pack's pictures, the read has no stamp to go by, so it skips the
  // cache with a fresh address each time and still answers with the picture.
  it('a failed list still reads the picture, at a fresh address each time', async () => {
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: world.addPerson('wren@lantern.example', 'Wren'), campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    const asked: (string | undefined)[] = [];
    const from = world.db.storage.from.bind(world.db.storage);
    // The storage's `from` is typed by the client's own bucket class, which a stand-in with a failing `list` can't
    // match; the cast swaps it for this test's world only.
    (world.db.storage as { from: unknown }).from = (bucket: string) => {
      const real = from(bucket);
      return {
        ...real,
        list: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }),
        download: (path: string, options?: { cacheNonce?: string }) => (asked.push(options?.cacheNonce), real.download(path, options)),
      };
    };
    const now = vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(2000);
    const chartFile = new Blob(['the chart'], { type: 'image/png' });
    world.files.set('pack-files/pack-marsh/harbour-chart', chartFile);
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBe(chartFile);
    expect(await loadPackPicture(world.db, 'pack-marsh/harbour-chart')).toBe(chartFile);
    now.mockRestore();
    expect(asked).toEqual(['1000', '2000']);
  });

  // Purpose (#2389): the GM's read has the pins of the map that the copy is; a copy that does not say which map it is (a
  // level's map file, a copy older than that) has none, as its picture may be another.
  it('gives the pins only of a copy that keeps which map it is', async () => {
    const pins = [{ locationId: 'jetty', x: 26, y: 37 }];
    world.tables.library_entries.find((e) => e.id === 'entry-chart')!.data = { ...chart, pins };
    const assetId = await add();
    expect(await loadPlaceMap(world.db, campaign, harbour)).not.toHaveProperty('pins');
    world.tables.assets.find((a) => a.id === assetId)!.map_entry_id = 'entry-chart';
    expect(await loadPlaceMap(world.db, campaign, harbour)).toMatchObject({ kind: 'added', pins });
    expect(await loadPlaceMap(world.db, campaign, jetty)).toMatchObject({ kind: 'added', pins });
  });

  // Purpose: + Map stores the copy as the campaign's map, the GM's alone, ties it to the place and logs the tie;
  // the jetty, which the same map names, shows the same copy.
  it('the GM adds the map: a map asset, hidden, tied to the place, in the log; shared by the jetty', async () => {
    const assetId = await add();
    expect(world.tables.assets.filter((a) => a.id === assetId).map((a) => [a.kind, a.visibility, a.name])).toEqual([['map', 'gm', 'The harbour chart']]);
    expect(world.tables.places.find((p) => p.id === harbour.id)?.map_asset_id).toBe(assetId);
    expect(world.tables.events.some((e) => e.type === 'place.setMap' && e.target_table === 'places' && e.audience === 'gm')).toBe(true);
    expect(await loadPlaceMap(world.db, campaign, harbour)).toEqual({ kind: 'added', assetId, title: 'The harbour chart', alt: chart.alt });
    expect(await loadPlaceMap(world.db, campaign, jetty)).toMatchObject({ kind: 'added', assetId });
  });

  // Purpose: the toast's Undo unties the map, and the place asks for it again.
  it('Undo takes the map off the place again', async () => {
    await add();
    const line = world.tables.events.filter((e) => e.type === 'place.setMap').sort((a, b) => Number(b.seq) - Number(a.seq))[0]!;
    const undone = await runCommand(registry, world.db, gm, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm.id });
    expect(undone.ok).toBe(true);
    expect(world.tables.places.find((p) => p.id === harbour.id)?.map_asset_id).toBeNull();
    expect(await loadPlaceMap(world.db, campaign, harbour)).toMatchObject({ kind: 'wanted' });
  });

  // Purpose: a player can't read the place's tie or change it. (The copy's own row and file are kept from players by the
  // database's rule, which the stand-in doesn't model: supabase/tests/dec-7-5m-2-place-map.test.ts checks them.)
  it('a player reads nothing of the tie and cannot change it', async () => {
    await add();
    world.signInAs(samId);
    expect(await loadPlaceMap(world.db, campaign, harbour)).toEqual({ kind: 'none' });
    const tie = await runCommand(registry, world.db, sam, setPlaceMap, { campaignId: campaign, place: harbour, assetId: null });
    expect(tie.ok).toBe(false);
    expect(world.tables.places.find((p) => p.id === harbour.id)?.map_asset_id).not.toBeNull();
  });

  // Purpose (5m-3, the map's eye): the GM shares the map at once, logged as the GM's line; the copy's own visibility is
  // what changes (players' reading of it is the database's existing rule); Undo hides it again.
  it('the eye: the GM shares the map, in the log; Undo hides it again', async () => {
    const assetId = await add();
    expect(await loadMapShown(world.db, assetId)).toBe(false);
    const shared = await runCommand(registry, world.db, gm, shareMap, { campaignId: campaign, assetId, shown: true });
    expect(shared.ok).toBe(true);
    expect(world.tables.assets.find((a) => a.id === assetId)?.visibility).toBe('all');
    expect(await loadMapShown(world.db, assetId)).toBe(true);
    const line = world.tables.events.filter((e) => e.type === 'place.shareMap').sort((a, b) => Number(b.seq) - Number(a.seq))[0]!;
    expect(line).toMatchObject({ target_table: 'assets', target_id: assetId });
    const undone = await runCommand(registry, world.db, gm, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm.id });
    expect(undone.ok).toBe(true);
    expect(world.tables.assets.find((a) => a.id === assetId)?.visibility).toBe('gm');
  });

  // Purpose: hiding it again is the same command the other way: the copy is the GM's alone again.
  it('the eye: hidden again by a second tap', async () => {
    const assetId = await add();
    await runCommand(registry, world.db, gm, shareMap, { campaignId: campaign, assetId, shown: true });
    const hidden = await runCommand(registry, world.db, gm, shareMap, { campaignId: campaign, assetId, shown: false });
    expect(hidden.ok).toBe(true);
    expect(world.tables.assets.find((a) => a.id === assetId)?.visibility).toBe('gm');
  });

  // Purpose: a player can't share the map (the command refuses before the database is asked).
  it('the eye: a player cannot share the map', async () => {
    const assetId = await add();
    world.signInAs(samId);
    const shared = await runCommand(registry, world.db, sam, shareMap, { campaignId: campaign, assetId, shown: true });
    expect(shared.ok).toBe(false);
    expect(world.tables.assets.find((a) => a.id === assetId)?.visibility).toBe('gm');
  });

  // Purpose (#851's review): a GM naming another campaign of theirs, where the GM's check passes, doesn't reach this
  // campaign's map: the write is tied to the campaign named, so it matches no row and is refused.
  it("the eye: a GM can't share a map of another campaign by naming their own", async () => {
    const assetId = await add();
    const other = world.addCampaign('The Salt Flats', gm.id);
    const gmOfBoth = { ...gm, roles: { ...gm.roles, [other]: 'gm' as const } };
    const shared = await runCommand(registry, world.db, gmOfBoth, shareMap, { campaignId: other, assetId, shown: true });
    expect(shared.ok).toBe(false);
    expect(world.tables.assets.find((a) => a.id === assetId)?.visibility).toBe('gm');
  });

  // Purpose (#851's review): the toast's Undo takes back the share it names, found by its own run's request id, not
  // the GM's newest share: after a share and a hide, the share's line is the share's, not the hide's.
  it("the eye: each run's own line, by its request id", async () => {
    const assetId = await add();
    const first = crypto.randomUUID();
    const second = crypto.randomUUID();
    await runCommand(registry, world.db, gm, shareMap, { campaignId: campaign, assetId, shown: true }, { requestId: first });
    await runCommand(registry, world.db, gm, shareMap, { campaignId: campaign, assetId, shown: false }, { requestId: second });
    const lines = world.tables.events.filter((e) => e.type === 'place.shareMap');
    const of = (requestId: string) => String(lines.find((e) => e.request_id === requestId)?.id);
    expect(await shareEventOf(world.db, campaign, first)).toBe(of(first));
    expect(await shareEventOf(world.db, campaign, second)).toBe(of(second));
    expect(of(first)).not.toBe(of(second));
    expect(await shareEventOf(world.db, campaign, crypto.randomUUID())).toBeNull();
  });

  // Purpose (#851's review): a copy that can't be read has no known eye (null), never a closed one.
  it("the eye: unknown (null) when the copy can't be read", async () => {
    expect(await loadMapShown(world.db, 'no-such-asset')).toBeNull();
  });

  // Purpose: the tie takes a map only: a place's picture can't be made its map.
  it('the tie refuses an asset that is not a map', async () => {
    world.tables.assets.push({ id: 'asset-photo', campaign_id: campaign, kind: 'place', name: 'A photo', visibility: 'gm' });
    const tied = await runCommand(registry, world.db, gm, setPlaceMap, { campaignId: campaign, place: harbour, assetId: 'asset-photo' });
    expect(tied.ok).toBe(false);
    expect(world.tables.places.find((p) => p.id === harbour.id)?.map_asset_id).toBeNull();
  });

  // Purpose: a place made by hand takes a map the same way, and shows it under the copy's own name.
  it('a place made by hand takes a map the same way', async () => {
    world.tables.places.push({ id: 'p-bog', campaign_id: campaign, name: 'The bog camp', description: '', pack_id: null, pack_entry_id: null, map_asset_id: null, version: 1, undone: false });
    const bog = { id: 'p-bog', name: 'The bog camp', version: 1, pack: null };
    expect(await loadPlaceMap(world.db, campaign, bog)).toEqual({ kind: 'none' });
    const added = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: bog, title: '', image: new Blob(['a sketch'], { type: 'image/jpeg' }) });
    if (!added.ok) throw new Error(added.message);
    await runCommand(registry, world.db, gm, setPlaceMap, { campaignId: campaign, place: bog, assetId: added.value });
    expect(await loadPlaceMap(world.db, campaign, bog)).toEqual({ kind: 'added', assetId: added.value, title: 'The bog camp', alt: 'The bog camp, the map' });
  });
});

describe('a map or a picture with no title of its own is named as players read the place (pn-1, rp-11)', () => {
  const vault = { name: "Lantern Warden's vault", playersName: 'An old cellar' };

  // Purpose: the name a copy is given, in the order it is taken: the title, the players' name, the place's own name,
  // then the plain words. A link's words stay and its code goes, wherever the name came from.
  it.each([
    ['its title, whatever the place is called', 'The harbour chart', vault, 'The harbour chart'],
    ["the players' name where the title is only the place's own name", "[[location:sunken-vault|Lantern Warden's vault]]", vault, 'An old cellar'],
    ["that title where players have no other name", 'The bog camp', { name: 'The bog camp', playersName: '' }, 'The bog camp'],
    ['no part of a mark that is not whole', '', { name: 'The mill [[location:sunken-vault', playersName: '' }, 'The mill'],
    ["the players' name before the place's own", '', vault, 'An old cellar'],
    ["the place's own name where players have no other", ' ', { name: 'The bog camp', playersName: '' }, 'The bog camp'],
    ["a link's words, not its code", '', { name: 'Below [[location:sunken-vault|the mill]]', playersName: '' }, 'Below the mill'],
    ["a link's words in the players' name too", '', { name: 'Vault', playersName: '[[location:sunken-vault|Old mill]]' }, 'Old mill'],
    ['plain words with no name at all', '', { name: ' ', playersName: '' }, 'A map'],
  ])('%s', (_what, title, place, expected) => {
    expect(mapCopyName(title, place)).toBe(expected);
  });

  // Purpose (#2016's second review): no title carries a place's own name where players have another for it: not among
  // other words, not in other case or marks, not another place's (the longest name first). A name that is only part of
  // a word stays, and so does one players know.
  it.each([
    ['among other words', "Lantern Warden's vault, the upper level", [], 'An old cellar, the upper level'],
    ['in other case and marks', 'The LANTERN WARDEN’S  VAULT (upper)', [], 'The An old cellar (upper)'],
    ["another place's", 'Ways to the Sunken Mill', [{ name: 'Sunken Mill', playersName: 'A ruin' }], 'Ways to the A ruin'],
    ['the longest first', 'Mill cellar', [{ name: 'Mill', playersName: 'A ruin' }, { name: 'Mill cellar', playersName: 'A cold room' }], 'A cold room'],
    ['once, though the name put in holds one too', 'Mill, by night', [{ name: 'Mill', playersName: 'The old mill' }, { name: 'Old mill', playersName: 'A ruin' }], 'The old mill, by night'],
    ['after a line break, with its accent written apart', 'Ways\nto the Me\u0301re', [{ name: 'M\u00e9re', playersName: 'A pool' }], 'Ways\nto the A pool'],
    // The last review: the ways one name can be written.
    ['with a dotted capital I', 'Ways to İnnfen', [{ name: 'Innfen', playersName: 'A ruin' }], 'Ways to A ruin'],
    ['without its accent', 'Ways to the Mere', [{ name: 'M\u00e9re', playersName: 'A pool' }], 'Ways to the A pool'],
    ['after an emoji', '\u{1F3DA}\uFE0F Mill, by night', [{ name: 'Mill', playersName: 'A ruin' }], '\u{1F3DA}\uFE0F A ruin, by night'],
    ['with a soft hyphen in it', 'The Sun\u00ADken Mill', [{ name: 'Sunken Mill', playersName: 'A ruin' }], 'The A ruin'],
    ['without its article', 'Sunken Mill, by night', [{ name: 'The Sunken Mill', playersName: 'A ruin' }], 'A ruin, by night'],
    ['with its article', 'Ways to the Sunken Mill', [{ name: 'The Sunken Mill', playersName: 'A ruin' }], 'Ways to A ruin'],
    ["not without its article where that is a place's name players know", 'Mill, by night', [{ name: 'The Mill', playersName: 'A ruin' }, { name: 'Mill', playersName: '' }], 'Mill, by night'],
    ['not inside a longer name players know', 'Mill cellar, by night', [{ name: 'Mill', playersName: 'A ruin' }, { name: 'Mill cellar', playersName: '' }], 'Mill cellar, by night'],
    ['with "and" for "&"','Ways to the Rope and Anchor', [{ name: 'Rope & Anchor', playersName: 'An inn' }], 'Ways to the An inn'],
    ['of marks alone','\u2020\u2020', [{ name: '\u2020\u2020', playersName: 'A grave' }], 'A grave'],
    ['twice', 'Mill to Mill', [{ name: 'Mill', playersName: 'A ruin' }], 'A ruin to A ruin'],
    ['part of a word', 'Windmills of the fen', [{ name: 'Mill', playersName: 'A ruin' }], 'Windmills of the fen'],
    ['one players know', 'The bog camp, by night', [{ name: 'The bog camp', playersName: '' }], 'The bog camp, by night'],
  ])('a title that holds a name: %s', (_what, title, others, expected) => {
    expect(mapCopyName(title, vault, others)).toBe(expected);
  });

  let world: FakeWorld;
  let gm: CurrentUser;
  let campaign: string;
  const registry = createAppRegistry();
  const image = new Blob(['a sketch'], { type: 'image/jpeg' });
  const placed = (names: { name: string; players_name: string }) => {
    world.tables.places.push({ id: 'p-vault', campaign_id: campaign, description: '', pack_id: null, pack_entry_id: null, map_asset_id: null, version: 1, undone: false, ...names });
  };
  const nameOf = (id: string) => world.tables.assets.find((a) => a.id === id)?.name;

  beforeEach(() => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@lantern.example', 'Priya');
    campaign = world.addCampaign('The Reed Marches', gmId);
    world.signInAs(gmId);
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
  });

  // Purpose: the stored rows, which players may read once shown, carry the players' name as it stands at that moment,
  // though the screen holds the place from before the GM gave it one.
  it("the map's and the picture's stored names are the players' name as it is now", async () => {
    placed({ name: vault.name, players_name: vault.playersName });
    const held = { id: 'p-vault', name: vault.name, version: 1 } as Place;
    const map = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: held, title: '', image });
    const picture = await runCommand(registry, world.db, gm, addPlacePicture, { campaignId: campaign, place: held, image });
    if (!map.ok || !picture.ok) throw new Error('not added');
    expect(nameOf(map.value)).toBe('An old cellar');
    expect(nameOf(picture.value)).toBe('An old cellar');
  });

  // Purpose (#2016's second review): a map its pack gives no title comes with its id for one, whoever adds it. Its copy is
  // called after the one place it is the map of, wherever it was opened, and plainly when it is the map of several.
  it.each([
    ['the one place it is the map of, though it is added at another', ['vault'], 'An old cellar'],
    ['nothing, when it is the map of several', ['vault', 'well'], 'A map'],
  ])('a map with no title is called after %s', async (_what, locationIds, expected) => {
    const place = { campaign_id: campaign, description: '', pack_id: 'pack-marsh', map_asset_id: null, version: 1, undone: false };
    world.tables.places.push(
      { ...place, id: 'p-vault', pack_entry_id: 'vault', name: vault.name, players_name: vault.playersName },
      { ...place, id: 'p-well', pack_entry_id: 'well', name: 'The well', players_name: '' },
    );
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: gm.id, campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.tables.library_entries.push({ id: 'e-plan', pack_id: 'pack-marsh', kind: 'map', pack_entry_id: 'plan-b', name: 'plan-b', data: { file: 'b.png', title: 'plan-b', alt: 'A plan', locationIds } });
    const added = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: { id: 'p-well' } as Place, title: 'plan-b', image });
    expect(added.ok && nameOf(added.value)).toBe(expected);
  });

  // Purpose (#2016's last review): the title of a pack's map is read against the pack's own places too. One the campaign
  // has no row for yet goes by the pack's name for players; one it has a row for by the names on that row, the row in
  // use before one taken back, also where the GM renamed it since.
  it.each([
    ['has no row yet', [], 'Ways to A ruin'],
    ['has a row with another name for players', [{ name: 'The Sunken Mill', players_name: 'Old stones' }], 'Ways to Old stones'],
    ['was renamed by the GM', [{ name: 'Fen house', players_name: '' }], 'Ways to Fen house'],
    ['was renamed by the GM before an Update gave it a new id', [{ name: 'Fen house', players_name: '', pack_entry_id: 'old-mill' }], 'Ways to Fen house'],
    ['was made by hand', [{ name: 'The Sunken Mill', players_name: 'Old stones', pack_id: null, pack_entry_id: null }], 'Ways to A ruin'],
    ['was taken back and made again', [{ name: 'The Sunken Mill', players_name: 'Taken back', undone: true }, { name: 'The Sunken Mill', players_name: 'Old stones' }], 'Ways to Old stones'],
  ])("a pack map's title naming a place that %s", async (_what, rows, expected) => {
    const place = { campaign_id: campaign, description: '', pack_id: 'pack-marsh', map_asset_id: null, version: 1, undone: false };
    world.tables.places.push({ ...place, id: 'p-well', pack_entry_id: 'well', name: 'The well', players_name: '' });
    rows.forEach((row, i) => world.tables.places.push({ ...place, id: `p-mill-${i}`, pack_entry_id: 'mill', ...row }));
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: gm.id, campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.tables.library_entries.push(
      { id: 'e-map', pack_id: 'pack-marsh', kind: 'map', pack_entry_id: 'ways', name: 'Ways to the Sunken Mill', data: { file: 'w.png', title: 'Ways to the Sunken Mill', alt: 'Ways', locationIds: ['well'] } },
      { id: 'e-mill', pack_id: 'pack-marsh', kind: 'location', pack_entry_id: 'mill', name: 'The Sunken Mill', data: { replaces: ['old-mill'], playerView: { name: 'A ruin' } } },
    );
    const added = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: { id: 'p-well' } as Place, title: 'Ways to the Sunken Mill', image });
    expect(added.ok && nameOf(added.value)).toBe(expected);
  });

  // Purpose (#2016's last review): a place of another pack of the campaign counts by its pack's name for it too, also when
  // the GM renamed it or it has no row yet; a pack the campaign doesn't use counts for nothing.
  it.each([
    ['the GM renamed', [{ name: 'Fen house', players_name: 'A ruin' }], true, 'Ways to A ruin'],
    ['has no row yet', [], true, 'Ways to A ruin'],
    ['is of a pack not in the campaign', [], false, 'Ways to the Sunken Mill'],
  ])("a pack map's title naming another pack's place that %s", async (_what, rows, used, expected) => {
    const place = { campaign_id: campaign, description: '', map_asset_id: null, version: 1, undone: false };
    world.tables.places.push({ ...place, id: 'p-well', pack_id: 'pack-marsh', pack_entry_id: 'well', name: 'The well', players_name: '' });
    rows.forEach((row, i) => world.tables.places.push({ ...place, id: `p-mill-${i}`, pack_id: 'pack-core', pack_entry_id: 'mill', ...row }));
    for (const id of ['pack-marsh', 'pack-core']) world.tables.packs.push({ id, owner_user_id: gm.id, campaign_id: null, name: id, version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    if (used) world.tables.campaign_packs.push({ id: 'link-core', campaign_id: campaign, pack_id: 'pack-core', pack_name: 'pack-core', option_choices: {}, overrides: {}, priority: 1 });
    world.tables.library_entries.push(
      { id: 'e-map', pack_id: 'pack-marsh', kind: 'map', pack_entry_id: 'ways', name: 'Ways to the Sunken Mill', data: { file: 'w.png', title: 'Ways to the Sunken Mill', alt: 'Ways', locationIds: ['well'] } },
      { id: 'e-mill', pack_id: 'pack-core', kind: 'location', pack_entry_id: 'mill', name: 'The Sunken Mill', data: { playerView: { name: 'A ruin' } } },
    );
    const added = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: { id: 'p-well' } as Place, title: 'Ways to the Sunken Mill', image });
    expect(added.ok && nameOf(added.value)).toBe(expected);
  });

  // Purpose (#2016's last review): a title that the pack keeps for the GM counts as no title, so players never read it.
  it('a title the pack keeps for the GM is not the name', async () => {
    world.tables.places.push({ id: 'p-well', campaign_id: campaign, description: '', pack_id: 'pack-marsh', pack_entry_id: 'well', map_asset_id: null, version: 1, undone: false, name: 'The well', players_name: '' });
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: gm.id, campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.tables.library_entries.push({ id: 'e-map', pack_id: 'pack-marsh', kind: 'map', pack_entry_id: 'crypt', name: 'The secret crypt', data: { gmOnly: ['title'], file: 'c.png', alt: 'A plan', locationIds: ['well'] } });
    const added = await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place: { id: 'p-well' } as Place, title: 'The secret crypt', image });
    expect(added.ok && nameOf(added.value)).toBe('The well');
  });

  // Purpose: a place with no name gives its picture the plain words.
  it('a picture of a place with no name is "A place"', async () => {
    placed({ name: '', players_name: '' });
    const picture = await runCommand(registry, world.db, gm, addPlacePicture, { campaignId: campaign, place: { id: 'p-vault', name: '' } as Place, image });
    expect(picture.ok && nameOf(picture.value)).toBe('A place');
  });

  // Purpose: when the place's names can't be read, nothing is stored under a name that wasn't checked.
  it('adds nothing when the names cannot be read', async () => {
    placed({ name: vault.name, players_name: vault.playersName });
    world.failTable('places', 'The connection dropped.');
    const place = { id: 'p-vault', name: vault.name } as Place;
    expect(await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place, title: '', image })).toMatchObject({ ok: false });
    expect(await runCommand(registry, world.db, gm, addPlacePicture, { campaignId: campaign, place, image })).toMatchObject({ ok: false });
    expect(world.tables.assets).toHaveLength(0);
  });

  // Purpose: someone the database shows no place to (only the GM reads places) is refused as not allowed, not told to
  // try again (supabase/tests/commands.test.ts asks this of the real database).
  it('a place that gives no row is a refusal', async () => {
    const place = { id: 'p-unseen', name: 'Vault' } as Place;
    expect(await runCommand(registry, world.db, gm, addPlaceMap, { campaignId: campaign, place, title: 'A chart', image })).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(await runCommand(registry, world.db, gm, addPlacePicture, { campaignId: campaign, place, image })).toMatchObject({ ok: false, reason: 'not-allowed' });
  });
});

describe('+ Map: a place changed since it was loaded', () => {
  // Purpose: the tie is written from the caller's copy, as place.edit is: when the database says the place changed
  // since (its version), the GM is told so in the usual words, and nothing is tied.
  it("says \"That's changed since. Here's the latest.\" when the place's version is old", async () => {
    let written: Record<string, unknown> | null = null;
    // A stand-in database whose places refuse the write as the version check does (code GR409).
    const db = {
      from: () => ({
        update: (patch: Record<string, unknown>) => {
          written = patch;
          return { eq: () => ({ select: async () => ({ data: null, error: { code: STALE_CODE, message: 'stale copy' } }) }) };
        },
      }),
    } as unknown as Db;
    const gm: CurrentUser = { id: 'user-gm', roles: { 'campaign-1': 'gm' } };
    const result = await setPlaceMap.run(db, gm, { campaignId: 'campaign-1', place: { id: 'p-harbour', version: 3 }, assetId: 'asset-chart' });
    expect(result).toEqual({ ok: false, reason: 'stale', message: STALE });
    expect(written).toEqual({ map_asset_id: 'asset-chart', version: 3 });
  });
});
