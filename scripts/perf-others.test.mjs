// Tests for the request counter's change by another player (scripts/perf-others.mjs; #2328): its tally, its gate and its
// report lines. No browser and no database: the records are written here as the runner records them; the change itself
// is tried only by a real run (docs/testing.md, The request counter). Invented names.
import { describe, expect, it } from 'vitest';
import { othersFails, othersLines, othersResult } from './perf-others.mjs';

const rec = (device, name, start) => ({ device, url: `http://127.0.0.1:54321/rest/v1/rpc/${name}`, method: 'POST', start, end: start + 10, bytes: 100 });
const DEVICES = [
  { id: 'scene-1', screen: 'players-scene' },
  { id: 'player-1', screen: 'player-tab' },
  { id: 'pack-1', screen: 'pack-tab' },
];
const resultOf = (records, others = { at: 100, endAt: 200 }) => ({ devices: DEVICES, others: othersResult((end) => records.filter((r) => r.start < end), others, DEVICES.map((d) => d.id)) });
/** Each of the two tabs' own small read, which shows that the device heard the change. */
const HEARD = [rec('player-1', 'player_tab_for_players', 120), rec('pack-1', 'pack_for_players', 120)];

describe("another player's change in the request counter (#2328)", () => {
  // Purpose: the open Scene reads the Scene (its small first read, #2318, or the whole one) and the two tabs only their
  // own reads: it passes; what comes before the change, or after its end (the one read that waited), counts in nothing.
  it('passes when the Player and Pack tabs do not read the Scene for it', () => {
    const result = resultOf([rec('player-1', 'scene_for_players', 50), rec('scene-1', 'scene_now_for_players', 110), rec('scene-1', 'scene_for_players', 150), ...HEARD, rec('pack-1', 'scene_for_players', 300)]);
    expect(othersFails(result)).toEqual([]);
    expect(othersLines(result)).toContain('- player-1 (player-tab): 1 requests: rpc player_tab_for_players ×1');
    expect(othersLines(result).at(-1)).toBe('Passes.');
  });

  // Purpose: a Player or Pack tab that reads the Scene for it, whole or its small first read (#2318), fails the run, by
  // name.
  it('fails for each of those tabs that reads the Scene, whole or small', () => {
    const result = resultOf([...HEARD, rec('player-1', 'scene_for_players', 120), rec('pack-1', 'scene_now_for_players', 130), rec('pack-1', 'scene_for_players', 140)]);
    expect(othersFails(result)).toEqual([
      "player-1 (player-tab): 1 reads of the Scene on another player's hit points, target 0",
      "pack-1 (pack-tab): 2 reads of the Scene on another player's hit points, target 0",
    ]);
  });

  // Purpose: a tab that sent no read of its own did not hear the change, so its zero proves nothing: it fails too.
  it('fails for each of those tabs that did not hear the change', () => {
    expect(othersFails(resultOf([rec('scene-1', 'scene_for_players', 110), HEARD[0]]))).toEqual(["pack-1 (pack-tab): did not hear another player's hit points (no rpc pack_for_players)"]);
  });

  // Purpose: a change that could not be made fails; a run that made none says nothing.
  it('says when the change could not be made, or was not tried', () => {
    expect(othersFails(resultOf([], { error: 'no character' }))).toEqual(["another player's hit points: not measured (no character)"]);
    expect(othersFails(resultOf([], null))).toEqual([]);
    expect(othersLines(resultOf([], null))).toEqual([]);
  });
});
