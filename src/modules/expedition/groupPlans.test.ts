// A group's plan on a dungeon map (M10 of the Scene build, #1790; groupPlans.ts): what is sent and read, and what the log
// makes of it. The rules are the shared scenarios' (src/testing/scenarios/groupPlans.scenario.ts). Invented names.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, shownInLog } from '../../core/events.ts';
import { event, gmReads } from '../../testing/logRecordParts.ts';
import { readGroupPlans, turnPartsSent } from './groupPlans.ts';

const registry = createAppRegistry();

describe("a group's plan, sent and read", () => {
  // Purpose: each plan is read under its group's number, its way null where it has none.
  it('reads the rows by group', () => {
    const rows = [
      { group_number: 1, grid_id: 'grid-cellar', path: [[2, 1], [3, 1]], way: null },
      { group_number: 3, grid_id: 'grid-vault', path: [], way: 'moth-stair' },
    ];
    expect([...readGroupPlans(rows)]).toEqual([
      [1, { group: 1, gridId: 'grid-cellar', path: [[2, 1], [3, 1]], way: null }],
      [3, { group: 3, gridId: 'grid-vault', path: [], way: 'moth-stair' }],
    ]);
  });

  // Purpose: the database refuses a key it does not know, so a part is sent under the names it reads, and a thing left
  // out is not sent at all.
  it('sends a part under the names the database reads', () => {
    const sent = JSON.parse(
      JSON.stringify(turnPartsSent([
        { group: 1, walked: [[2, 1]], explored: [[2, 2]], placeId: 'place-vault', way: 'moth-stair', arrives: { gridId: 'grid-vault', at: [3, 3], explored: [[3, 4]] } },
        { group: 2, walked: [[4, 4]] },
      ])),
    );
    expect(sent).toEqual([
      { group: 1, walked: [[2, 1]], explored: [[2, 2]], place: 'place-vault', way: 'moth-stair', arrives: { grid: 'grid-vault', at: [3, 3], explored: [[3, 4]] } },
      { group: 2, walked: [[4, 4]] },
    ]);
  });
});

describe("the log, and a group's plan", () => {
  const row = { group_number: 1, grid_id: 'grid-cellar', path: [[2, 1]], way: null, undone: false };
  const read = (...events: ReturnType<typeof event>[]) => groupEntries(events)[0]!;

  // Purpose: a plan drawn or cleared is no line of the log, whoever reads it; any other change on the map still is.
  it('shows no line of a plan drawn or cleared', () => {
    for (const type of ['plan.set', 'plan.clear']) expect(shownInLog(read(event(type, 'group_plans', 'plan-1', null, row)), new Map()), type).toBe(false);
    expect(shownInLog(read(event('party.place', 'grid_moves', 'move-1', null, { group_number: 1 })), new Map())).toBe(true);
  });

  // Purpose: a turn that carried plans out reads as the turn it is, and its Undo as that turn's: the squares, the place
  // and what is left of a plan never lead the line.
  it("leads a turn's line, and its Undo's, with the clock", () => {
    const turn = (type: string) => [
      event(type, 'grid_moves', 'move-1', null, { group_number: 1, kind: 'step', path: [[2, 1]], feet: 5 }),
      event(type, 'group_plans', 'plan-2', null, row),
      event(type, 'campaign_clocks', 'clock-1', { seconds: 0 }, { seconds: 600 }),
    ];
    const alone = event('time.advance', 'campaign_clocks', 'clock-1', { seconds: 0 }, { seconds: 600 });
    expect(describeEntry(read(...turn('time.advance')), gmReads, registry)).toBe(describeEntry(read(alone), gmReads, registry));
    const back = [
      event('event.undo', 'group_plans', 'plan-2', { undone: false }, { undone: true }),
      event('event.undo', 'grid_moves', 'move-1', { undone: false }, { undone: true }),
      event('event.undo', 'campaign_clocks', 'clock-1', { seconds: 600 }, { seconds: 0 }),
    ];
    expect(describeEntry(read(...back), gmReads, registry)).toBe(describeEntry(read(back[2]!), gmReads, registry));
  });
});
