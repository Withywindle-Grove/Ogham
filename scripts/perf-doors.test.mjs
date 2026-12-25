// Tests for the request counter's open with ten dungeon levels (scripts/perf-doors.mjs; #2105): its tally, its gate and
// its report lines. No browser and no database: the records are written here as the runner records them; the levels and
// the opens themselves are tried only by a real run (docs/testing.md, The request counter). Invented names.
import { describe, expect, it } from 'vitest';
import { doorsFails, doorsLines, doorsResult, SEND_TARGET } from './perf-doors.mjs';

const rec = (device, path, start) => ({ device, url: `http://127.0.0.1:54321/rest/v1/${path}`, method: 'POST', start, end: start + 1, bytes: 100 });
const opens = { first: { at: 100, end: 199 }, later: { at: 300, end: 399 } };
/** Two opens: the first with `more` requests over the second's `levels` read and its one look for the doors. */
const counted = (more, looks = 1) => {
  const later = [rec('gm', 'level_grids', 310), ...Array.from({ length: looks }, () => rec('gm', 'rpc/door_levels', 320))];
  const first = [...later.map((r) => ({ ...r, start: r.start - 200, end: r.end - 200 })), ...Array.from({ length: more }, () => rec('gm', 'rpc/send_doors_of_levels', 150))];
  // Not the GM's opens: the list between them, and a player's device.
  const others = [rec('gm', 'campaigns', 250), rec('scene-1', 'rpc/scene_for_players', 120)];
  const records = [...first, ...later, ...others];
  return doorsResult((end) => records.filter((r) => r.start < end), opens);
};

describe('the GM’s open with ten dungeon levels (#2105)', () => {
  // Purpose: each open is counted from its tap to its quiet, on the GM's device alone.
  it('counts each open alone', () => {
    const { first, later } = counted(3);
    expect([first.count, later.count]).toEqual([5, 2]);
  });

  // Purpose: one request a level, come back, must fail the run; so must a look at the doors that costs more than one.
  it('fails above either target, and passes at them', () => {
    expect(doorsFails(counted(SEND_TARGET))).toEqual([]);
    expect(doorsFails(counted(SEND_TARGET + 1))).toEqual([`gm: ${SEND_TARGET + 1} requests to send the doors of ten levels, target ${SEND_TARGET} or fewer`]);
    expect(doorsFails(counted(0, 2))).toEqual(['gm: 2 requests for the doors with none owed, target 1 or fewer']);
  });

  // Purpose: opens that could not be made would leave the counter blind, so they fail; a run that made none (the test
  // steps) does not.
  it('fails when the opens could not be counted, and says why', () => {
    const lost = doorsResult(() => [], { error: 'no pack' });
    expect(doorsFails(lost)).toEqual(['gm: the open with ten dungeon levels was not counted (no pack)']);
    expect(doorsLines(lost).at(-1)).toBe('not measured (no pack).');
    expect([doorsFails(undefined), doorsLines(undefined)]).toEqual([[], []]);
  });

  // Purpose: the report gives both counts and what each open read, so a failure can be read from the log.
  it('reports both opens', () => {
    expect(doorsLines(counted(3)).slice(-2)).toEqual([
      `- their doors owed: 5 requests, 3 more than with none owed (target ${SEND_TARGET} or fewer): rpc send_doors_of_levels ×3, level_grids ×1, rpc door_levels ×1`,
      '- none owed: 2 requests, 1 of them for the doors (target 1): level_grids ×1, rpc door_levels ×1',
    ]);
  });
});
