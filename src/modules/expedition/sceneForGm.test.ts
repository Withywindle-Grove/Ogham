// The card, the checks and the encounter turned from the GM's Scene's one read (ST3b, #1202; docs/specs/speed-table.md,
// ST3). public.scene_for_gm sends their rows as parts; gmCardOf turns them as each part's own loader turned its rows.
// Purpose, in plain words:
//   1. Where the party stands is the first group's newest visit, as readPlaceRulesNow picks it; a place that is not a
//      pack's gives no pack entry, and no visit gives nothing.
//   2. The waiting rows give the hits' cards (each with its hit; one whose hit is missing is left out) and the cards
//      made at a place (named with the place's key), newest first, as the two loaders gave them.
//   3. The switches, the requests, the pins, the reveals and the undone dismissals are turned row by row; a part that is
//      missing or not a list gives an empty list.
// The place, the travel, the rest and the camp (ST3c, #1203), turned by gmPlaceOf:
//   4. Where the expedition under way started, the newest place rows and the region of the first group's place, as
//      loadStartPlace, loadRecentPlaceRows and loadRegionNow gave them; an answer with none gives none.
//   5. The parts both Scenes read are turned as the players' read turns them; the recharging lines keep only those
//      that recharge; the secret timers, the people who enter the weather and who went are turned row by row; a trap
//      reads as its row says, and as armed with none (#1796).
//   6. Move on starts from the slice's rows with no read of its own: the expedition's visits only, and the first
//      group's place; a place that is not a pack's gives nothing.
//   7. Each group's place comes with the GM's notes, its pieces and their eyes, and who meets (#2300); an answer without
//      them (an older one kept on the device) gives null, never a place with its eyes shut.
// Invented names only.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { gmCardOf, gmPlaceOf } from './sceneForGm.ts';
import { trapStateOf } from './trapState.ts';
import { moveOnStart } from './wayStates.ts';

const visit = (group: number, place: string | null, at: string) => ({ id: `visit-${group}-${at}`, campaign_id: 'c', expedition_id: 'trip', group_number: group, place_id: place, shown: true, created_at: at });
const place = (id: string, pack: string | null) => ({ id, campaign_id: 'c', name: id, pack_id: pack, pack_entry_id: pack ? `entry-${id}` : null, pack_key: '4' });
const waiting = (id: string, hit: string | null, placeId: string | null, at: string) => ({ id, campaign_id: 'c', expedition_id: 'trip', check_result_id: hit, place_id: placeId, watch: null, state: 'waiting', created_at: at, version: 1 });
const hit = (id: string) => ({ id, campaign_id: 'c', expedition_id: 'trip', check_key: 'mode:prowl', name: 'Prowlers', source: 'mode', outcome: 'hit', row_text: 'Bog lurkers', created_at: '2026-12-01T10:00:00Z', version: 1 });

describe("the GM's card from his Scene's one read (ST3b, #1202)", () => {
  // Purpose 1.
  it("finds where the first group stands, as readPlaceRulesNow did", () => {
    const parts = {
      group_places: [visit(2, 'place-reeds', '2026-12-01T12:00:00Z'), visit(1, 'place-old', '2026-12-01T09:00:00Z'), visit(1, 'place-jetty', '2026-12-01T11:00:00Z')],
      places_here: [place('place-jetty', 'pack-reed'), place('place-reeds', 'pack-reed'), place('place-old', 'pack-reed')],
    };
    expect(gmCardOf(parts).placeHere).toEqual({ expeditionId: 'trip', entry: { packId: 'pack-reed', entryId: 'entry-place-jetty' } });
    expect(gmCardOf({ ...parts, places_here: [place('place-jetty', null)] }).placeHere).toEqual({ expeditionId: 'trip', entry: null });
    expect(gmCardOf({ group_places: [visit(1, null, '2026-12-01T09:00:00Z')] }).placeHere).toEqual({ expeditionId: 'trip', entry: null });
    expect(gmCardOf({}).placeHere).toBeNull();
  });

  // Purpose 2.
  it("gives the hits' cards and the cards made at a place, newest first", () => {
    const card = gmCardOf({
      waiting_encounters: [waiting('w-new', 'hit-1', null, '2026-12-01T12:00:00Z'), waiting('w-met', null, 'place-jetty', '2026-12-01T11:00:00Z'), waiting('w-lost', 'hit-gone', null, '2026-12-01T10:00:00Z')],
      encounter_hits: [hit('hit-1')],
      met_places: [{ id: 'place-jetty', name: 'The Jetty', pack_key: '4' }],
    });
    expect(card.waiting.map((c) => [c.encounter.id, c.hit.id])).toEqual([['w-new', 'hit-1']]);
    expect(card.met.map((c) => [c.encounter.id, c.placeName])).toEqual([['w-met', '4. The Jetty']]);
  });

  // Purpose 3.
  it('turns the switches, requests, pins, reveals and undone dismissals, and empties a missing part', () => {
    const card = gmCardOf({
      rule_switches: [{ pack_id: 'pack-reed', entry_id: 'entry-a', rule_id: 'rule-1', which: 'inForce', value: false }],
      requests: [{ id: 'r1', campaign_id: 'c', expedition_id: 'trip', kind: 'escapeRoll', status: 'waiting', created_at: '2026-12-01T10:00:00Z', version: 1 }],
      table_pins: [{ id: 'pin-1', campaign_id: 'c', table_id: 'harbour', pinned_at: '2026-12-01T10:00:00Z', version: 2 }],
      check_reveals: [{ id: 'rev-1', campaign_id: 'c', check_result_id: 'hit-1', words: 'Mist rises', taken_back: false, shown_at: '2026-12-01T10:00:00Z', version: 1 }],
      undone_dismissals: ['dis-1'],
    });
    expect(card.ruleSwitches).toEqual([{ packId: 'pack-reed', entryId: 'entry-a', ruleId: 'rule-1', which: 'inForce', value: false }]);
    expect(card.requests.map((r) => [r.id, r.kind, r.expeditionId])).toEqual([['r1', 'escapeRoll', 'trip']]);
    expect(card.tablePins.map((p) => [p.id, p.tableId, p.version])).toEqual([['pin-1', 'harbour', 2]]);
    expect(card.checkReveals.map((r) => [r.id, r.checkResultId])).toEqual([['rev-1', 'hit-1']]);
    expect(card.undoneDismissals).toEqual(['dis-1']);
    // What a player asks a shop for (#2261) is a notice of its own, and no request of the kinds from before.
    const asked = { campaign_id: 'c', kind: 'shopAsk', actor_id: 'wren', prompt: { name: 'Gutting knife', count: 2, shop: 'The Reed Smithy' } };
    // So is one in their own words (#2262).
    const inWords = { ...asked, kind: 'shopAskWords', text: 'A key', prompt: { count: 1, shop: 'The Reed Smithy' }, id: 'ask-3', status: 'waiting' };
    const shop = gmCardOf({ requests: [inWords, { ...asked, id: 'ask-2', status: 'answered' }, { ...asked, id: 'ask-1', status: 'waiting' }] });
    const at = { actorId: 'wren', shop: 'The Reed Smithy', make: '' };
    expect([shop.requests, shop.shopAsks]).toEqual([[], [{ ...at, id: 'ask-1', name: 'Gutting knife', words: null, count: 2 }, { ...at, id: 'ask-3', name: '', words: 'A key', count: 1 }]]);
    // And so is a thing that a player offers to a shop (#2263), apart from what players want of one.
    const selling = gmCardOf({ requests: [inWords, { ...asked, kind: 'shopSell', id: 'sale-1', status: 'waiting' }] });
    expect([selling.requests, selling.shopAsks.map((a) => a.id), selling.saleAsks]).toEqual([[], ['ask-3'], [{ id: 'sale-1', actorId: 'wren', name: 'Gutting knife', count: 2, shop: 'The Reed Smithy' }]]);
    const empty = gmCardOf({ requests: 'not a list' });
    // And a service that a player asks for (#2680), by its name or in their own words.
    const serving = gmCardOf({ requests: [{ ...asked, kind: 'serviceAsk', id: 'service-2', status: 'waiting', prompt: { count: 1 }, text: 'A song' }, { ...asked, kind: 'serviceAsk', id: 'service-1', status: 'waiting', text: '' }] });
    expect([serving.requests, serving.shopAsks, serving.saleAsks, serving.serviceAsks]).toEqual([[], [], [], [{ id: 'service-1', actorId: 'wren', name: 'Gutting knife', words: null }, { id: 'service-2', actorId: 'wren', name: '', words: 'A song' }]]);
    expect([empty.shopAsks, empty.saleAsks, empty.serviceAsks]).toEqual([[], [], []]);
    expect([empty.ruleSwitches, empty.requests,empty.tablePins, empty.checkReveals, empty.undoneDismissals, empty.waiting, empty.met]).toEqual([[], [], [], [], [], [], []]);
  });
});

describe("the GM's place, travel, rest and camp from his Scene's one read (ST3c, #1203)", () => {
  const time = { clock: { campaign_id: 'c', seconds: 600 }, session: null, expedition: { id: 'trip', campaign_id: 'c', mode: 'creep', started_at: 0 }, latest_session: null, last_expedition: null };

  // Purpose 4.
  it('gives where it started, the newest place rows and the region, as their loaders did', () => {
    const placed = gmPlaceOf(
      {
        scene_time: time,
        start_place: { name: 'Fenwick Hole', mode: 'creep' },
        recent_places: [{ ...place('place-jetty', 'pack-reed'), region_id: 'region-marsh', updated_at: '2026-12-01T10:00:00Z' }],
        group_places: [visit(1, 'place-jetty', '2026-12-01T11:00:00Z'), visit(2, 'place-reeds', '2026-12-01T12:00:00Z')],
        places_here: [{ ...place('place-jetty', 'pack-reed'), region_id: 'region-marsh' }, place('place-reeds', null)],
      },
      {},
    );
    expect(placed.trip).toBe('trip');
    expect(placed.startPlace).toEqual({ name: 'Fenwick Hole', mode: 'creep' });
    expect(placed.recentRows.map((p) => [p.id, p.name])).toEqual([['place-jetty', 'place-jetty']]);
    expect(placed.regionNow).toBe('region-marsh');
    const none = gmPlaceOf({}, {});
    expect([none.time, none.trip, none.startPlace, none.regionNow]).toEqual([null, null, null, null]);
    expect([none.recentRows, none.recharging, none.whoWent]).toEqual([[], [], []]);
  });

  // Purpose 5.
  it('turns the shared parts as the players’ read does, and the recharging lines, secret timers, people and who went', () => {
    const placed = gmPlaceOf(
      {
        scene_time: time,
        reminders: [{ id: 'rem-1', campaign_id: 'c', text: 'The tide turns', created_at: '2026-12-01T10:00:00Z', version: 1 }],
        party_group_members: [{ actor_id: 'wren', group_number: 2 }],
        recharging: [{ id: 'line-1', name: 'Glow lantern', item_data: { recharge: { every: 'day' } } }, { id: 'line-2', name: 'Rope', item_data: {} }],
        status_secrets: [{ id: 'status-1', campaign_id: 'c' }],
        weather_people: [{ user_id: 'u-gm', base_role: 'gm', display_name: ' Priya ' }, { user_id: 'u-sam', base_role: 'player', display_name: null }],
        who_went: [{ id: 'wren', name: 'Wren', campaign_id: 'c' }],
        way_states: [{ pack_id: 'pack-reed', route_entry_id: 'route-1', state: 'opened' }],
        trap_states: [{ place_id: 'place-jetty', row_id: 'plank', state: 'sprung' }],
      },
      {},
    );
    expect(placed.time?.reminders.map((r) => r.id)).toEqual(['rem-1']);
    expect(placed.time?.members.get('wren')).toBe(2);
    expect(placed.recharging.map((r) => [r.lineId, r.name])).toEqual([['line-1', 'Glow lantern']]);
    expect([...placed.statusSecrets.keys()]).toEqual(['status-1']);
    expect(Object.fromEntries(placed.weatherPeople)).toEqual({ 'u-gm': { name: 'Priya', gm: true }, 'u-sam': { name: 'Someone', gm: false } });
    expect(placed.whoWent.map((r) => r.id)).toEqual(['wren']);
    expect(placed.moveOnFrom.wayStates).toEqual([{ pack_id: 'pack-reed', route_entry_id: 'route-1', state: 'opened' }]);
    expect(['plank', 'net'].map((row) => trapStateOf(placed.trapStates, 'place-jetty', row))).toEqual(['sprung', 'armed']);
  });

  // Purpose 7.
  it("gives each group's place with its words and eyes, and none from an answer without them", () => {
    const parts = {
      scene_time: time,
      group_places: [visit(1, 'place-jetty', '2026-12-01T11:00:00Z'), visit(2, null, '2026-12-01T12:00:00Z')],
      places_here: [place('place-jetty', 'pack-reed')],
      groups_meeting: [{ group_number: 1, meets: 1 }, { group_number: 2, meets: 2 }],
      place_notes: [{ id: 'place-jetty', traps: 'A loose plank', puzzles: '', encounters: '', treasure: '', doors: '', version: 3 }],
      place_pieces: [{ id: 'piece-1', place_id: 'place-jetty', kind: 'clue', body: 'Nine notches', version: 1, asset_id: null }],
      piece_shows: [{ group_place_id: 'visit-1-2026-12-01T11:00:00Z', piece_id: 'piece-1', shown: true, shown_at: '2026-12-01T11:05:00Z' }],
    };
    const placed = gmPlaceOf(parts, {});
    expect(placed.groupPlaces!.get(1)).toMatchObject({ placeId: 'place-jetty', place: { notes: { traps: 'A loose plank' }, notesVersion: 3 }, pieces: [{ id: 'piece-1', text: 'Nine notches', shown: true }], picture: null });
    expect(placed.groupPlaces!.get(2)).toMatchObject({ placeId: null, place: null, pieces: [] });
    expect([...placed.meeting!]).toEqual([[1, 1], [2, 2]]);
    expect(gmPlaceOf({ ...parts, groups_meeting: undefined }, {}).meeting).toBeNull();
    // Without its notes, pieces or eyes a place is not whole: a shut eye must never be a guess.
    for (const part of ['place_notes', 'place_pieces', 'piece_shows'] as const) expect(gmPlaceOf({ ...parts, [part]: undefined }, {}).groupPlaces, part).toBeNull();
  });

  // Purpose 6.
  it("starts Move on from the slice's rows with no read: the expedition's visits and the first group's place", async () => {
    const db = new Proxy({}, { get: () => () => Promise.reject(new Error('no read expected')) }) as unknown as Db;
    const from = { visits: [visit(1, 'place-jetty', '2026-12-01T11:00:00Z'), { ...visit(1, 'place-old', '2026-12-01T12:00:00Z'), expedition_id: 'other' }], places: [place('place-jetty', 'pack-reed')], wayStates: [] };
    const start = await moveOnStart(db, 'c', 'trip', from);
    expect(start?.visits.data.map((v) => v.place_id)).toEqual(['place-jetty']);
    expect(start?.herePlace.data).toMatchObject({ id: 'place-jetty', pack_id: 'pack-reed', pack_entry_id: 'entry-place-jetty' });
    expect(await moveOnStart(db, 'c', 'trip', { ...from, places: [place('place-jetty', null)] })).toBeNull();
  });
});
