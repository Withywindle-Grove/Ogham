// Tests for the request counter's dungeon taps (scripts/perf-dungeon.mjs; review of PR 972, nit 2): their tallies and
// their report lines. No browser and no database: the records are written here as the runner records them; making the
// dungeon and the taps themselves are tried only by a real run (docs/testing.md, The request counter). Invented names.
import { describe, expect, it } from 'vitest';
import { dungeonLines, dungeonResult } from './perf-dungeon.mjs';

const BASE = 'http://127.0.0.1:54321';
const rec = (device, path, start, end) => ({ device, url: `${BASE}/rest/v1/${path}`, method: 'POST', start, end, bytes: 100 });
const DEVICES = [
  { id: 'gm', screen: 'gm-scene' },
  { id: 'scene-1', screen: 'players-scene' },
];
const ids = DEVICES.map((d) => d.id);

describe('the dungeon taps (nit 2)', () => {
  // Purpose: the tick is counted from its start to the change of squares, the change from its start to the end of the
  // taps; a request before the tick (the dungeon being made, the Scenes opened again) counts in neither.
  it('counts the tick and the change of squares apart, and nothing before them', () => {
    const records = [rec('scene-1', 'rpc/levels_for_players', 50, 60), rec('scene-1', 'rpc/levels_for_players', 110, 120), rec('scene-1', 'rpc/level_for_players', 130, 140), rec('gm', 'rpc/level_for_players', 210, 220)];
    const before = (end) => records.filter((r) => r.start < end);
    const result = dungeonResult(before, { tickAt: 100, squaresAt: 200, endAt: 300 }, ids);
    expect([result.tick.devices['scene-1'].count, result.tick.total]).toEqual([2, 2]);
    expect([result.squares.devices.gm.count, result.squares.total]).toEqual([1, 1]);
    expect(dungeonResult(before, { error: 'no level' }, ids)).toEqual({ error: 'no level' });
    expect(dungeonResult(before, null, ids)).toBeNull();
  });

  // Purpose: the report gives each device's two counts and the players' Scenes' reads; a run that could not make the
  // taps says why; one that made none says nothing of them.
  it('reports each device, the reads of the players’ Scenes, or why they were not measured', () => {
    const records = [rec('scene-1', 'rpc/levels_for_players', 110, 120), rec('scene-1', 'rpc/level_for_players', 130, 140), rec('scene-1', 'rpc/level_for_players', 150, 160)];
    const before = (end) => records.filter((r) => r.start < end);
    const dungeon = dungeonResult(before, { tickAt: 100, squaresAt: 200, endAt: 300 }, ids);
    const lines = dungeonLines({ devices: DEVICES, dungeon });
    expect(lines).toContain('A dungeon tap, the players knowing one level (review of PR 972, nit 2; reported, not gated):');
    expect(lines).toContain('| scene-1 | players-scene | 3 | 0 |');
    expect(lines).toContain('| In all | | 3 | 0 |');
    expect(lines).toContain('- scene-1: rpc level_for_players ×2, rpc levels_for_players ×1; none');
    expect(dungeonLines({ devices: DEVICES, dungeon: { error: 'no level' } }).at(-1)).toBe('not measured (no level).');
    expect(dungeonLines({ devices: DEVICES, dungeon: null })).toEqual([]);
  });
});
