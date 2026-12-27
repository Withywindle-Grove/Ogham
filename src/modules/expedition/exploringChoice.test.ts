// The four choices of a row of ways of exploring, and the one in force (#2296). Invented modes. What it checks, in plain
// words: the order; a method counts as point to point by the app's own or the setting's marked one; while the party is
// together the method says Point to point, and a split party's group always reads its place's way.
import { describe, expect, it } from 'vitest';
import { choiceNow, EXPLORING_CHOICES, playsPointToPoint, WAY_CHOICES } from './exploringChoice.ts';
import { POINT_TO_POINT_ID, type Mode } from './modes.ts';

const mode = (id: string, unit: string, extra: Partial<Mode> = {}) => ({ id, name: id, step: { value: 1, unit }, pace: unit === 'turn' ? 'turn' : 'day', ...extra }) as Mode;
const PLAIN = [mode('crawl', 'turn'), mode('road', 'day')];
const MARKED = [...PLAIN, mode('links', 'hour', { forArea: 'pointToPoint' })];

describe('the choices', () => {
  // Purpose (Francis, 2026-12-27): the approved order, and the three that a split party's groups have.
  it('are Dungeon, Point to point, Wilderness, Waterborne, and the three that are a place’s way', () => {
    expect(EXPLORING_CHOICES.map((c) => c.label)).toEqual(['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']);
    expect(WAY_CHOICES.map((c) => c.value)).toEqual(['dungeon', 'wilderness', 'waterborne']);
  });
});

describe('the choice in force', () => {
  // Purpose: an Area's crossing stores the setting's marked mode where there is one, else the app's own; both read as Point to point.
  it('knows point to point by the app’s own method and by the setting’s marked one', () => {
    expect(playsPointToPoint(POINT_TO_POINT_ID, PLAIN)).toBe(true);
    expect(playsPointToPoint(POINT_TO_POINT_ID, MARKED)).toBe(true);
    expect(playsPointToPoint('links', MARKED)).toBe(true);
    for (const other of ['crawl', 'road', 'dungeon', 'wilderness', 'gone']) expect(playsPointToPoint(other, MARKED), other).toBe(false);
  });

  // Purpose: the method comes before the place's way for a party that is together, and never for one of a split party's groups.
  it('is the method’s for the party together, else the place’s way', () => {
    const p2p = { current: POINT_TO_POINT_ID, modes: PLAIN };
    expect(choiceNow('dungeon', null, p2p)).toBe('pointToPoint');
    expect(choiceNow('dungeon', 'Group 2', p2p)).toBe('dungeon');
    expect(choiceNow('waterborne', null, { current: 'road', modes: PLAIN })).toBe('waterborne');
    expect(choiceNow('waterborne', null, null)).toBe('waterborne');
  });
});
