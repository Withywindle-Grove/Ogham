// The card, the checks and the encounter turned from the GM's Scene's one read (ST3b, #1202; docs/specs/speed-table.md,
// ST3). public.scene_for_gm sends their rows as parts; gmCardOf turns them as each part's own loader turned its rows.
// Purpose, in plain words:
//   1. Where the party stands is the first group's newest visit, as readPlaceRulesNow picks it; a place that is not a
//      pack's gives no pack entry, and no visit gives nothing.
//   2. The waiting rows give the hits' cards (each with its hit; one whose hit is missing is left out) and the cards
//      made at a place (named with the place's key), newest first, as the two loaders gave them.
//   3. The switches, the requests, the pins, the reveals and the undone dismissals are turned row by row; a part that is
//      missing or not a list gives an empty list.
// Invented names only.
import { describe, expect, it } from 'vitest';
import { gmCardOf } from './sceneForGm.ts';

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
    const empty = gmCardOf({ requests: 'not a list' });
    expect([empty.ruleSwitches, empty.requests, empty.tablePins, empty.checkReveals, empty.undoneDismissals, empty.waiting, empty.met]).toEqual([[], [], [], [], [], [], []]);
  });
});
