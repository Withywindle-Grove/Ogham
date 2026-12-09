// The exploration method changed during a trip (EB7, ticket #804; spec encounter-loop-b, "A crossing" and "By hand";
// elb-2 C, elb-12 A, elb-13 A; the count's ruling, Francis at sitting B, 8 Dec 2026). Pure rules only; invented modes,
// Areas and places. The tests, purpose first:
//   - A move into another Area played another way changes the method; a move inside the same Area never does, so a
//     method picked by hand holds until the next crossing; an Area played the expedition's way, an Area with no `mode`
//     and no Area change nothing.
//   - The step's "Changes" line names the method and the Area, and only a method the campaign offers.
//   - After a change of method the band's step count starts again at 1: 7 dungeon turns, two wilderness steps, back to
//     the dungeon reads "turn 1"; with no change it counts from the expedition's start, as before.
import { describe, expect, it } from 'vitest';
import { chainAreaOf, crossingOf, type ChainPlace } from './areas.ts';
import { timeUnits } from './clock.ts';
import { methodsOf, POINT_TO_POINT_ID, readMode, type Mode } from './modes.ts';
import { changesWords, methodChangeOf, type MethodNow } from './moveOnRows.ts';
import { expeditionLine, stepsFromOf, toExpedition } from './play.ts';

const mode = (data: Record<string, unknown>): Mode => readMode(data)!;
const DELVE = mode({ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, forArea: 'dungeon' });
const TREK = mode({ id: 'trek', name: 'Trekking', step: { value: 4, unit: 'hour' }, forArea: 'pointToPoint' });
const MODES = [DELVE, TREK];

/** A place chain as the GM's device reads it: the place, then the places it sits in. */
const place = (entryId: string, name: string, parentId?: string): ChainPlace => ({ entryId, name, data: { id: entryId, name, type: 'location', ...(parentId ? { parentId } : {}) } });
const area = (entryId: string, name: string, areaMode?: string): ChainPlace => ({ entryId, name, data: { id: entryId, name, type: 'area', ...(areaMode ? { mode: areaMode } : {}) } });
const MILL = area('mill', 'The Sunken Mill', 'dungeon');
const BEACH = area('beach', 'The Shingle Beach', 'pointToPoint');
const STAIR = [place('stair', 'The Reed Stair', 'mill'), MILL];
const SLUICE = [place('sluice', 'The Sluice Gate', 'mill'), MILL];
const ARRIVAL = [place('arrival', 'Arrival', 'beach'), BEACH];

describe('crossingOf: a move into an Area played another way (EB7)', () => {
  it('reads the nearest Area of a chain, with its id and name', () => {
    expect(chainAreaOf(STAIR)).toMatchObject({ entryId: 'mill', name: 'The Sunken Mill', mode: 'dungeon' });
    expect(chainAreaOf([place('ford', 'The Ford')])).toBeNull();
  });

  it('out of a dungeon Area into a point-to-point one changes the method to the one that Area is played by', () => {
    expect(crossingOf(STAIR, ARRIVAL, MODES, 'delve')).toEqual({ method: 'trek', area: 'The Shingle Beach' });
  });

  it('back into the dungeon changes it again', () => {
    expect(crossingOf(ARRIVAL, SLUICE, MODES, 'trek')).toEqual({ method: 'delve', area: 'The Sunken Mill' });
  });

  it('inside the same Area never changes it, so a pick by hand holds until the next crossing', () => {
    // The GM picked Trekking by hand at the Reed Stair; a move to the Sluice Gate, in the same mill, keeps it.
    expect(crossingOf(STAIR, SLUICE, MODES, 'trek')).toBeNull();
    // The next crossing compares with the method in force (the hand-picked one), not with the last Area's.
    expect(crossingOf(SLUICE, ARRIVAL, MODES, 'trek')).toBeNull();
    expect(crossingOf(ARRIVAL, STAIR, MODES, 'trek')).toEqual({ method: 'delve', area: 'The Sunken Mill' });
  });

  it('into an Area played the expedition’s way changes nothing (no line, nothing logged)', () => {
    const cellars = [place('vault', 'The Vault', 'cellars'), area('cellars', 'The Cellars', 'dungeon')];
    expect(crossingOf(STAIR, cellars, MODES, 'delve')).toBeNull();
  });

  it('reads the expedition’s old ids as the modes they stand for', () => {
    // An expedition started as "dungeon" before the setting had its own ways plays the first turn mode.
    expect(crossingOf(ARRIVAL, STAIR, MODES, 'dungeon')).toBeNull();
  });

  it('into an Area with no mode, or into no Area, changes nothing (as Depart: "none, or no Area: as built")', () => {
    expect(crossingOf(STAIR, [place('hut', 'The Hut', 'moor'), area('moor', 'The Moor')], MODES, 'delve')).toBeNull();
    expect(crossingOf(STAIR, [place('ford', 'The Ford')], MODES, 'delve')).toBeNull();
  });

  it('into a settlement Area changes to point to point, until the settlement sitting', () => {
    expect(crossingOf(STAIR, [place('quay', 'The Quay', 'port'), area('port', 'Port Saltwick', 'settlement')], MODES, 'delve')).toEqual({ method: POINT_TO_POINT_ID, area: 'Port Saltwick' });
  });
});

describe('The step’s “Changes” line (EB7; 69-18 A)', () => {
  const method: MethodNow = { current: 'delve', modes: MODES, methods: methodsOf(MODES) };
  const read = { hereChain: STAIR, farChains: new Map([['arrival', ARRIVAL], ['sluice', SLUICE]]) };

  it('names the method and the Area: “to Trekking, as The Shingle Beach is played.”', () => {
    const change = methodChangeOf(read, 'arrival', method);
    expect(change).toEqual({ id: 'trek', name: 'Trekking', area: 'The Shingle Beach' });
    expect(changesWords(change)).toBe('to Trekking, as The Shingle Beach is played.');
  });

  it('says nothing for a move inside the Area, or without the strip’s method', () => {
    expect(changesWords(methodChangeOf(read, 'sluice', method))).toBeNull();
    expect(methodChangeOf(read, 'arrival', null)).toBeNull();
  });

  it('changes only to a method the campaign offers', () => {
    expect(methodChangeOf(read, 'arrival', { ...method, methods: [DELVE] })).toBeNull();
  });
});

describe('The step count after a change of method (EB7; Francis, sitting B)', () => {
  const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
  const TURN = 600;
  const WATCH = 4 * 3600;

  it('7 dungeon turns, two wilderness steps, back to the dungeon reads turn 1', () => {
    // Started at 0 in the dungeon: 7 turns later the band reads turn 8 (the count is the turn it is on).
    let expedition = toExpedition({ id: 'x', campaign_id: 'c', mode: 'delve', started_at: 0, steps_from: null });
    expect(expeditionLine(DELVE, expedition, 7 * TURN, units)).toBe('Delving, turn 8');
    // Out onto the beach: the count starts again where the method changed, "watch 1" (here, 4-hour steps).
    const out = 7 * TURN;
    expedition = toExpedition({ id: 'x', campaign_id: 'c', mode: 'trek', started_at: 0, steps_from: out });
    expect(expeditionLine(TREK, expedition, out, units)).toBe('Trekking, hour 1');
    expect(expeditionLine(TREK, expedition, out + 2 * WATCH - 1, units)).toBe('Trekking, hour 2');
    // Back into the dungeon after two of those steps: turn 1, never "turn 56".
    const back = out + 2 * WATCH;
    expedition = toExpedition({ id: 'x', campaign_id: 'c', mode: 'delve', started_at: 0, steps_from: back });
    expect(expeditionLine(DELVE, expedition, back, units)).toBe('Delving, turn 1');
    expect(expeditionLine(DELVE, expedition, back + TURN, units)).toBe('Delving, turn 2');
  });

  it('with no change of method the count reads from the expedition’s start, as before', () => {
    const expedition = toExpedition({ id: 'x', campaign_id: 'c', mode: 'delve', started_at: 1200 });
    expect(expedition.stepsFrom).toBeUndefined();
    expect(stepsFromOf(expedition)).toBe(1200);
    expect(expeditionLine(DELVE, expedition, 1200 + 3 * TURN, units)).toBe('Delving, turn 4');
  });

  it('Undo of the change brings back the earlier count (the row’s steps_from as it was)', () => {
    const changed = toExpedition({ id: 'x', campaign_id: 'c', mode: 'delve', started_at: 0, steps_from: 9 * TURN });
    const undone = toExpedition({ id: 'x', campaign_id: 'c', mode: 'delve', started_at: 0, steps_from: null });
    expect(expeditionLine(DELVE, changed, 9 * TURN, units)).toBe('Delving, turn 1');
    expect(expeditionLine(DELVE, undone, 9 * TURN, units)).toBe('Delving, turn 10');
  });
});
