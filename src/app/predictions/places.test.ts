// The group "Moves" (#2302): the GM's Where now? and Move on made on his Scene's slice at the tap. Invented names only.
// The page with the answer held back: ../gmMoveAtTap.test.tsx.
import { describe, expect, it } from 'vitest';
import type { StoreChange } from '../../core/commandQueue.ts';
import type { MoveOnInput } from '../../modules/expedition/placeMove.ts';
import { moveOn } from '../../modules/expedition/placeMove.ts';
import { setPlace, type GroupPlace, type Place } from '../../modules/expedition/placePlay.ts';
import { isComing, placeByLink } from '../../modules/expedition/placeTaps.ts';
import type { Clock, GmClock } from '../../modules/expedition/play.ts';
import type { GmScene } from '../../modules/expedition/sceneForGm.ts';
import { predictedTaps, storeMapping } from '../storePredictions.ts';
import { GM_CLOCK_SLICE, GM_SCENE_SLICE } from '../storeSlices.ts';

const CAMP = 'camp-fen';
const place = (id: string, name: string, parentId = 'mill', over: Partial<Place> = {}): Place => ({ ...placeByLink(CAMP, id, { name, packId: 'pack-mere', entryId: `e-${id}` }), pack: { packId: 'pack-mere', entryId: `e-${id}`, type: 'area', parentId, key: '' }, ...over });
const HALL = place('hall', 'Mill hall');
const VAULT = place('vault', 'The vault', 'mill', { regionId: 'fens', playersName: 'A dark room' });
const HEATH = place('heath', 'The heath', '', { regionId: 'moors' });
const visit = (group: number, at: Place): GroupPlace => ({
  id: `visit-${group}`, campaignId: CAMP, expeditionId: 'trip', group, placeId: at.id, shown: true, place: at,
  pieces: [{ id: 'p-1', kind: 'treasure', text: 'A tin box', shown: true, shownAt: '', gm: { value: '', trigger: '', statLine: '' }, version: 1 }], picture: { id: 'p-2', assetId: 'a-1', shown: true, shownAt: '' },
});

/** Both groups in the hall, exploring it as a dungeon by the GM's own choice; the vault and the heath were visited before. */
const scene = (trip: string | null = 'trip'): GmScene =>
  ({
    card: { placeHere: { expeditionId: 'trip', entry: { packId: 'pack-mere', entryId: 'e-hall' } } },
    place: {
      trip, groupPlaces: new Map([[1, visit(1, HALL)], [2, visit(2, HALL)]]), meeting: new Map([[1, 1], [2, 1]]), recentRows: [HALL, VAULT, HEATH], regionNow: null,
      time: { exploring: new Map([[1, 'dungeon'], [2, 'dungeon']]) },
    },
  }) as unknown as GmScene;

const goes = (group: number, to: Place) => setPlace.change!({ campaignId: CAMP, group, name: '', placeId: to.id, place: to })!;
const on = (change: StoreChange, screen: string, value: unknown) => storeMapping.slices(change).filter((s) => s.screen === screen).reduce((v, s) => s.apply(v), value);
const after = (change: StoreChange, before = scene()) => on(change, GM_SCENE_SLICE, before) as GmScene;

describe('the moves group, on slice values', () => {
  it('is in the registry, on the GM’s slices alone', () => {
    // Purpose: both moves are predicted, and no players' slice is ever changed by the GM's tap.
    for (const name of ['place.set', 'place.moveOn']) expect(predictedTaps.has(name)).toBe(true);
    expect(storeMapping.slices(goes(1, VAULT)).map((s) => s.screen)).toEqual([GM_SCENE_SLICE]);
    expect(storeMapping.slices(moveOn.change!(asked)!).map((s) => s.screen)).toEqual([GM_SCENE_SLICE, GM_CLOCK_SLICE]);
  });

  it('puts the group at the new place with nothing of the old visit, and leaves the other group where it is', () => {
    // Purpose: the old place's treasure, picture and eyes never stand under the new name; no eye has a visit to write to.
    const now = after(goes(1, VAULT)).place;
    const row = now.groupPlaces!.get(1)!;
    expect(row).toMatchObject({ placeId: 'vault', place: { name: 'The vault', playersName: 'A dark room' }, pieces: [], picture: null, shown: false });
    expect(isComing(row)).toBe(true);
    expect(now.groupPlaces!.get(2)).toEqual(visit(2, HALL));
    expect([...now.groupPlaces!.keys()]).toEqual([1, 2]);
    // They have parted, so Join up is not offered.
    expect(now.meeting).toEqual(new Map([[2, 1]]));
  });

  it('moves the region and the rules’ place with the first group only', () => {
    // Purpose: the band's checks read the new place's region and rules, and a second group's move does not change them.
    const first = after(goes(1, HEATH));
    expect([first.place.regionNow, first.card.placeHere]).toEqual(['moors', { expeditionId: 'trip', entry: { packId: 'pack-mere', entryId: 'e-heath' } }]);
    const second = after(goes(2, HEATH));
    expect([second.place.regionNow, second.card]).toEqual([null, scene().card]);
  });

  it('keeps the way of exploring between rooms of one place, and forgets it elsewhere', () => {
    // Purpose: no flash of the outdoors between two rooms, and no dungeon's tiles out on the heath.
    expect(after(goes(1, VAULT)).place.time!.exploring).toEqual(new Map([[1, 'dungeon'], [2, 'dungeon']]));
    expect(after(goes(1, HEATH)).place.time!.exploring).toEqual(new Map([[1, null], [2, 'dungeon']]));
  });

  it('does not guess whether the new place is outdoors', () => {
    // Purpose (#2438): of two rooms of one place one may stand open, so the database's word for the old one is not kept.
    const before = scene();
    Object.assign(before.place.time!, { skies: new Map([[1, 'wilderness'], [2, 'dungeon']]) });
    expect(after(goes(1, VAULT), before).place.time!.skies).toEqual(new Map([[1, null], [2, 'dungeon']]));
  });

  it('takes the slice’s own copy of the place over what the tap knows', () => {
    // Purpose: a place the GM renamed shows by its new name, though the way to it still has the book's.
    const byLink = placeByLink(CAMP, 'not-read-yet', { name: 'Old words', packId: 'pack-mere', entryId: 'e-vault' });
    expect(after(goes(1, byLink)).place.groupPlaces!.get(1)).toMatchObject({ placeId: 'vault', place: { name: 'The vault' } });
  });

  it('shows the time a Move on reaches, but not where it changes the way of exploring', () => {
    // Purpose: the band never counts the new time in the old way's steps.
    const clock = { clock: { seconds: 600 } } as GmClock;
    expect(on(moveOn.change!(asked)!, GM_CLOCK_SLICE, clock)).toMatchObject({ clock: { seconds: 1800 } });
    expect(on(moveOn.change!({ ...asked, method: 'shore' })!, GM_CLOCK_SLICE, clock)).toBe(clock);
  });

  it('predicts nothing for a typed name, no name, or between expeditions', () => {
    // Purpose: what the device cannot know waits for the database.
    expect(setPlace.change!({ campaignId: CAMP, group: 1, name: 'The salt stair' })).toBeNull();
    expect(setPlace.change!({ campaignId: CAMP, group: 1, name: '' })).toBeNull();
    const between = scene(null);
    expect(after(goes(1, VAULT), between)).toBe(between);
  });
});

const asked: MoveOnInput = { campaignId: CAMP, placeId: 'vault', place: VAULT, turns: 2, seconds: 1200, clock: { seconds: 600, version: 3 } as Clock };
