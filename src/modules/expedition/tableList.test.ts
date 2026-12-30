// The Which table? list and the candidates a hit offers (M5b step g3; docs/05 "Encounter tables, full screen", M5 gate
// B2; "Which table a hit rolls", D12). Invented tables only.
//   The list order is pins, then D12's order with the suggestion first, then the rest; each table once.
//   A pin that is also a candidate keeps its pin's place and says both.
//   A table the setting rules don't have is left out of the list and named apart.
//   A hit's candidates follow D12: the place's default, the terrain's (wanderChance checks only), the region's, a
//   special season's swap, then the check's own; a lost check offers only its own.
//   The tag and Explore's row read as the mockup does.
//   A table's description and a row's stat block are read from the pack.
import { describe, expect, it } from 'vitest';
import { checkPrompt, withAlsoRegions, type TableCandidate } from './checks.ts';
import { readCheck, readExploration, type Terrain } from './modes.ts';
import { tableTag, whichTables } from './tableList.ts';
import * as tableListModule from './tableList.ts';
import { placeCheckOf } from './placeRules.ts';
import { readTable } from './tables.ts';

const known = (id: string) => !id.startsWith('lost-');
const cand = (tableId: string, why: TableCandidate['why'], season: string | null = null): TableCandidate => ({ tableId, why, season });

describe('Which table? (B2)', () => {
  it('lists pins, then the candidates with the likely one first, then the rest, each table once', () => {
    const { rows, missing } = whichTables({
      pins: ['lower-abbey'],
      candidates: [cand('abbey', 'place'), cand('marsh', 'terrain'), cand('level-two', 'check')],
      rest: ['marsh', 'wild-day', 'road'],
      known,
    });
    expect(rows.map((r) => [r.tableId, r.pinned, r.likely, r.why])).toEqual([
      ['lower-abbey', true, false, null],
      ['abbey', false, true, 'this place'],
      ['marsh', false, false, 'this terrain'],
      ['level-two', false, false, 'this check'],
      ['wild-day', false, false, null],
      ['road', false, false, null],
    ]);
    expect(missing).toEqual([]);
  });

  it('a pinned candidate stays with the pins and says both; the likely one is the first the setting has', () => {
    const { rows, missing } = whichTables({ pins: ['marsh'], candidates: [cand('lost-abbey', 'place'), cand('marsh', 'terrain')], known });
    expect(rows).toEqual([{ tableId: 'marsh', pinned: true, likely: true, why: 'this terrain' }]);
    expect(tableTag(rows[0]!, 'd8')).toBe('pinned, likely, this terrain, d8');
    expect(missing).toEqual(['lost-abbey']);
  });

  // Purpose (#2434): where a region's table would lead and the place lies in two regions, no table is the likely one; a
  // table that leads before the regions' stays the likely one; and with one of the two not in the setting rules, the
  // one that is there is likely and the other is named apart.
  it('picks none of two regions’ tables for the GM', () => {
    const two = [cand('marsh', 'region'), cand('hills', 'region'), cand('beasts', 'check')];
    const tied = whichTables({ pins: [], candidates: two, known });
    expect(tied.tie).toBe(true);
    expect(tied.rows.map((r) => [r.tableId, r.likely, r.why])).toEqual([['marsh', false, 'this region'], ['hills', false, 'this region'], ['beasts', false, 'this check']]);

    const led = whichTables({ pins: [], candidates: [cand('reeds', 'terrain'), ...two], known });
    expect([led.tie, led.rows.filter((r) => r.likely).map((r) => r.tableId)]).toEqual([false, ['reeds']]);

    const lost = whichTables({ pins: [], candidates: [cand('marsh', 'region'), cand('lost-hills', 'region'), cand('beasts', 'check')], known });
    expect([lost.tie, lost.rows.filter((r) => r.likely).map((r) => r.tableId), lost.missing]).toEqual([false, ['marsh'], ['lost-hills']]);

    const unread = (first: TableCandidate) => whichTables({ pins: [], candidates: [first, cand('beasts', 'check')], known, unread: true }).rows.some((r) => r.likely);
    expect([unread(cand('marsh', 'region')), unread(cand('reeds', 'terrain'))]).toEqual([false, true]);
  });

  it("a special season's swap is named by the season", () => {
    const { rows } = whichTables({ pins: [], candidates: [cand('mist-things', 'season', 'mistwane')], known, seasonName: (id) => (id === 'mistwane' ? 'Mistwane' : id) });
    expect(tableTag(rows[0]!, 'd6')).toBe('likely, Mistwane, d6');
  });
});

describe("a hit's candidates (D12)", () => {
  const rules = readExploration([
    {
      id: 'fen',
      name: 'Fen',
      exploration: { modes: [{ id: 'wade', name: 'Wading', step: { value: 1, unit: 'day' }, procedure: [], checks: [] }] },
      wildEncounters: { regionalTables: { Saltmarsh: 'salt-things' } },
    },
  ]);
  const terrain: Terrain = { id: 'reeds', name: 'Reeds', cost: null, searchCost: null, lostChance: [1], wanderChance: [1, 2], mounts: null, vehicles: null, classId: null, encounterTableId: 'reed-things', encounterColumn: 'Wild', note: null };
  const seasons = [{ id: 'mistwane', name: 'Mistwane', weatherTableId: null, weatherFrom: null, encounterSwap: { chance: { die: 'd6', on: [1] }, tableId: 'mist-things' }, effects: null }];

  it("follow D12's order: place, terrain, region, season's swap, then the check's own", () => {
    const check = readCheck({ id: 'wander', name: 'Wandering beasts', byTerrain: true, terrainChance: 'wanderChance', onHit: { tableChoices: ['beasts-near', 'beasts-far'], regionTables: true } })!;
    const plan = checkPrompt(check, 'encounter', rules, { terrain, region: 'Saltmarsh', specialSeasons: seasons, placeTableId: 'abbey' }).hit;
    expect(plan.candidates.map((c) => `${c.tableId}:${c.why}`)).toEqual(['abbey:place', 'reed-things:terrain', 'salt-things:region', 'mist-things:season', 'beasts-near:check', 'beasts-far:check']);
    expect(plan.column).toBe('Wild');
  });

  // Purpose (#2434): the other regions' tables follow the region's, each once, only on a check that rolls the region's
  // table and only where the region has one.
  it('hold the other regions’ tables beside the region’s', () => {
    const offered = (onHit: Record<string, unknown>, region: string | null) =>
      checkPrompt(readCheck({ id: 'wander', name: 'Wandering beasts', chance: { die: 'd6', on: [1] }, onHit })!, 'encounter', rules, { region, alsoRegionTables: ['hill-things', 'salt-things'] }).hit.candidates.map((c) => `${c.tableId}:${c.why}`);
    expect(offered({ tableId: 'beasts', regionTables: true }, 'Saltmarsh')).toEqual(['salt-things:region', 'hill-things:region', 'beasts:check']);
    expect(offered({ tableId: 'beasts' }, 'Saltmarsh')).toEqual(['beasts:check']);
    expect(offered({ tableId: 'beasts', regionTables: true }, null)).toEqual(['beasts:check']);
  });

  // Purpose (#2434): a hit planned before the pack's place was read says so, only where it offers the region's table; the
  // others put in later stand where they would have, each table once.
  it('get the other regions’ tables later, when the place was not read yet', () => {
    const planned = (region: string | null) => checkPrompt(readCheck({ id: 'wander', name: 'Wandering beasts', chance: { die: 'd6', on: [1] }, onHit: { tableId: 'beasts', regionTables: true } })!, 'encounter', rules, { region, alsoRegionTables: null }).hit;
    const hit = planned('Saltmarsh');
    expect(hit.regionsUnread).toBe(true);
    expect(hit.candidates.map((c) => c.tableId)).toEqual(['salt-things', 'beasts']);
    expect(withAlsoRegions(hit.candidates, hit.regionTable, ['hill-things', 'beasts', 'salt-things']).map((c) => `${c.tableId}:${c.why}`)).toEqual(['salt-things:region', 'hill-things:region', 'beasts:region']);
    expect(planned(null).regionsUnread).toBeUndefined();
    expect(withAlsoRegions(hit.candidates, null, ['hill-things'])).toEqual(hit.candidates);
  });

  it("a lost check offers only its own table; a lostChance check never the terrain's", () => {
    const lost = readCheck({ id: 'astray', name: 'Astray', byTerrain: true, terrainChance: 'lostChance', onHit: { tableId: 'astray-result' } })!;
    const plan = checkPrompt(lost, 'lost', rules, { terrain, placeTableId: 'abbey' }).hit;
    expect(plan.candidates).toEqual([{ tableId: 'astray-result', why: 'check', season: null }]);
  });
});

describe('what a table says about itself (07, G-44)', () => {
  it("keeps the table's description and a row's stat block", () => {
    const t = readTable('abbey', 'Abbey', { die: 'd6', description: 'The abbey above ground.', rows: [{ min: 1, max: 1, result: 'Drowned acolytes', count: '1d4', statBlockId: 'drowned-acolyte' }] })!;
    expect(t.description).toBe('The abbey above ground.');
    expect(t.rows[0]).toMatchObject({ statBlockId: 'drowned-acolyte', note: null, count: '1d4' });
  });
});

describe("a place's own table in Explore's row (the tables-row fault, scene-point-to-point 2026-11-18)", () => {
  // Purpose: at a place whose own check names a table, that table leads the candidates and is the suggestion, wherever it was gathered among the mode's own tables, so Explore's row names it and not the mode's.
  it("the place's table leads and is the likely one, though the mode's tables were gathered first", () => {
    const { rows, missing } = whichTables({
      pins: [],
      candidates: [cand('cellars-one', 'check'), cand('cellars-two', 'check'), cand('on-the-water', 'place')],
      known,
    });
    expect(rows.map((r) => [r.tableId, r.likely, r.why])).toEqual([
      ['on-the-water', true, 'this place'],
      ['cellars-one', false, 'this check'],
      ['cellars-two', false, 'this check'],
    ]);
    expect(missing).toEqual([]);
  });

  // Purpose: a pinned table of the mode's keeps its pin's place at the top, but the suggestion is still the place's own table, not the pinned one.
  it("a pinned table of the mode's stays first, and the place's table is still the likely one", () => {
    const { rows } = whichTables({ pins: ['cellars-one'], candidates: [cand('cellars-one', 'check'), cand('on-the-water', 'place')], known });
    expect(rows.map((r) => [r.tableId, r.pinned, r.likely, r.why])).toEqual([
      ['cellars-one', true, false, 'this check'],
      ['on-the-water', false, true, 'this place'],
    ]);
  });
});

describe("the scene's candidates at a place with its own check (the tables-row fault; the review of pull request 1001)", () => {
  // Purpose (d5-13, ruled 2026-11-20): a place's own check that stands in for the mode's has its table gathered as this
  // place's, after the mode's and the GM's own; the list leads with it as the suggestion, and the mode's tables stay
  // in the list with no tag ("this check" would be untrue there), while the GM's own check's table keeps "this check".
  it("a place's check that stands in has its table gathered as the place's, the mode's tables untagged", () => {
    // Reached by name: sceneCandidatesOf did not exist when this test was written (tests first, bq-6).
    const gather = (tableListModule as unknown as Record<string, (input: Record<string, unknown>) => TableCandidate[]>).sceneCandidatesOf!;
    const harbour = { packId: 'pack-reed', entryId: 'drowned-harbour', name: 'The Drowned Harbour', data: { encounterCheck: { name: 'Encounters on the water', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'on-the-water' } } } };
    const found = gather({ mode: [cand('cellars-one', 'check')], own: ['bell-buoy'], place: placeCheckOf([harbour], []), rules: null });
    expect(found.map((c) => c.tableId)).toEqual(['cellars-one', 'bell-buoy', 'on-the-water']);
    const { rows } = whichTables({ pins: [], candidates: found, known });
    expect(rows.map((r) => [r.tableId, r.likely, r.why])).toEqual([
      ['on-the-water', true, 'this place'],
      ['cellars-one', false, null],
      ['bell-buoy', false, 'this check'],
    ]);
    expect(rows.map((r) => tableTag(r, 'd6'))).toEqual(['likely, this place, d6', 'd6', 'this check, d6']);
  });

  // Purpose: a place's check that does not stand in (the GM switched it off, or it does not replace the scheduled check), or no place's check at all, leaves the gathered list exactly as it was.
  it("a place's check not in force, or none, leaves the list as it was", () => {
    // Reached by name: sceneCandidatesOf did not exist when this test was written (tests first, bq-6).
    const gather = (tableListModule as unknown as Record<string, (input: Record<string, unknown>) => TableCandidate[]>).sceneCandidatesOf!;
    const check = { name: 'Encounters on the water', when: 'eachMove', chance: { die: 'd6', on: [1] }, onHit: { tableId: 'on-the-water' } };
    const standsIn = { packId: 'pack-reed', entryId: 'drowned-harbour', name: 'The Drowned Harbour', data: { encounterCheck: { ...check, replacesScheduled: true } } };
    const beside = { packId: 'pack-reed', entryId: 'drowned-harbour', name: 'The Drowned Harbour', data: { encounterCheck: check } };
    const asItWas = [cand('cellars-one', 'check'), cand('bell-buoy', 'check')];
    const switchedOff = placeCheckOf([standsIn], [{ packId: 'pack-reed', entryId: 'drowned-harbour', ruleId: 'encounterCheck', which: 'inForce', value: false }]);
    expect(switchedOff?.inForce).toBe(false);
    expect(gather({ mode: [cand('cellars-one', 'check')], own: ['bell-buoy'], place: switchedOff, rules: null })).toEqual(asItWas);
    const notReplacing = placeCheckOf([beside], []);
    expect(notReplacing?.inForce).toBe(false);
    expect(gather({ mode: [cand('cellars-one', 'check')], own: ['bell-buoy'], place: notReplacing, rules: null })).toEqual(asItWas);
    expect(gather({ mode: [cand('cellars-one', 'check')], own: ['bell-buoy'], place: null, rules: null })).toEqual(asItWas);
  });

  // Purpose (G-27): a place's "none" in force adds no table of its own; the mode's tables stay in the list untagged,
  // as under any stand-in check, and the GM's own checks' keep theirs.
  it('a place’s "none" adds nothing, and the mode’s tables stay untagged', () => {
    const gather = tableListModule.sceneCandidatesOf;
    const quay = { packId: 'pack-reed', entryId: 'the-quay', name: '1. The Quay', data: { encounterCheck: { none: true } } };
    const found = gather({ mode: [cand('cellars-one', 'check')], own: ['bell-buoy'], place: placeCheckOf([quay], []), rules: null });
    expect(found).toEqual([cand('cellars-one', 'none'), cand('bell-buoy', 'check')]);
  });

  // Purpose (d5-13): when the place's check names a table the mode also names, it is one row, the place's, and it is
  // the suggestion; the mode's other table stays in the list with no tag.
  it("a table the mode names too is one row, the place's; the mode's other table untagged", () => {
    // Reached by name: sceneCandidatesOf did not exist when this test was written (tests first, bq-6).
    const gather = (tableListModule as unknown as Record<string, (input: Record<string, unknown>) => TableCandidate[]>).sceneCandidatesOf!;
    const harbour = { packId: 'pack-reed', entryId: 'drowned-harbour', name: 'The Drowned Harbour', data: { encounterCheck: { name: 'Encounters on the water', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'on-the-water' } } } };
    const found = gather({ mode: [cand('cellars-one', 'check'), cand('on-the-water', 'check')], own: [], place: placeCheckOf([harbour], []), rules: null });
    expect(found.map((c) => c.tableId)).toEqual(['cellars-one', 'on-the-water']);
    expect(whichTables({ pins: [], candidates: found, known }).rows.map((r) => [r.tableId, r.likely, r.why])).toEqual([
      ['on-the-water', true, 'this place'],
      ['cellars-one', false, null],
    ]);
  });

  // Purpose (d5-13): the mode's tables lose their tag whatever it was (a terrain's, a region's, a season's), and a
  // pinned one keeps its pin, at a place whose check stands in.
  it("every tag of the mode's goes at a place whose check stands in, and a pin stays", () => {
    const gather = (tableListModule as unknown as Record<string, (input: Record<string, unknown>) => TableCandidate[]>).sceneCandidatesOf!;
    const harbour = { packId: 'pack-reed', entryId: 'drowned-harbour', name: 'The Drowned Harbour', data: { encounterCheck: { name: 'Encounters on the water', when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'on-the-water' } } } };
    const found = gather({ mode: [cand('marsh', 'terrain'), cand('fen-lands', 'region'), cand('thaw', 'season', 'thaw')], own: [], place: placeCheckOf([harbour], []), rules: null });
    expect(whichTables({ pins: ['fen-lands'], candidates: found, known }).rows.map((r) => [r.tableId, r.pinned, r.likely, r.why])).toEqual([
      ['fen-lands', true, false, null],
      ['on-the-water', false, true, 'this place'],
      ['marsh', false, false, null],
      ['thaw', false, false, null],
    ]);
  });

  // Purpose: the check counts when a parent region owns it and the place the party stands at has none of its own; it
  // stands in there, so the mode's table stays with no tag (d5-13).
  it("a check owned by a parent region counts at a place inside it", () => {
    // Reached by name: sceneCandidatesOf did not exist when this test was written (tests first, bq-6).
    const gather = (tableListModule as unknown as Record<string, (input: Record<string, unknown>) => TableCandidate[]>).sceneCandidatesOf!;
    const jetty = { packId: 'pack-reed', entryId: 'the-jetty', name: 'The jetty', data: { type: 'area' } };
    const island = { packId: 'pack-reed', entryId: 'saltwick-island', name: 'Saltwick Island', data: { type: 'region', encounterCheck: { name: 'Island encounters', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'island-things' } } } };
    const place = placeCheckOf([jetty, island], []);
    expect(place?.owner.entryId).toBe('saltwick-island');
    expect(gather({ mode: [cand('cellars-one', 'check')], own: [], place, rules: null }).map((c) => [c.tableId, c.why])).toEqual([['cellars-one', 'none'], ['island-things', 'place']]);
  });

  // Purpose (d5-12, ruled 2026-11-20): the table of a check the Location inherits from the Region it sits in reads
  // "this place" in the list, as the Location's own would, and is the suggestion.
  it("a parent region's check's table reads \"this place\" at a Location inside it", () => {
    const gather = (tableListModule as unknown as Record<string, (input: Record<string, unknown>) => TableCandidate[]>).sceneCandidatesOf!;
    const jetty = { packId: 'pack-reed', entryId: 'the-jetty', name: 'The jetty', data: { type: 'area' } };
    const island = { packId: 'pack-reed', entryId: 'saltwick-island', name: 'Saltwick Island', data: { type: 'region', encounterCheck: { name: 'Island encounters', replacesScheduled: true, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'island-things' } } } };
    const found = gather({ mode: [], own: [], place: placeCheckOf([jetty, island], []), rules: null });
    expect(whichTables({ pins: [], candidates: found, known }).rows.map((r) => [r.tableId, r.likely, r.why])).toEqual([['island-things', true, 'this place']]);
  });
});
