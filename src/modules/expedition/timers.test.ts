// The GM's timer and the log (M9 of the Scene build, #1666; timers.ts). The rules of the timer itself are the shared
// scenarios' (src/testing/scenarios/timers.scenario.ts).
import { describe, expect, it } from 'vitest';
import { groupEntries, shownInLog } from '../../core/events.ts';
import { event } from '../../testing/logRecordParts.ts';
import { TIMER_COMMANDS } from './timers.ts';

describe("the log, and the GM's timer", () => {
  // Purpose: what the GM does with a timer or a vote's clock is no line of the log; a vote called still is one.
  it('shows no line of a timer command', () => {
    const shown = (type: string, table: string) => shownInLog(groupEntries([event(type, table, 'row-1', { ends_at: null }, { ends_at: 'x' })])[0]!, new Map());
    expect(TIMER_COMMANDS.map((command) => [command.name, shown(command.name, 'campaign_timers')])).toEqual([
      ['timer.start', false],
      ['timer.pause', false],
      ['timer.goOn', false],
      ['timer.stop', false],
      ['timer.setVoteLength', false],
    ]);
    expect(shown('sceneVote.call', 'scene_votes')).toBe(true);
  });
});
