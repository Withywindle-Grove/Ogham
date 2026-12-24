// The answers that the old Scene's trap card kept (DT5, #951), read now that the card is gone (scene-build SB18; #1693):
// their key, and their line in the log. Seam 1, pure. Invented hazards (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries } from '../../core/events.ts';
import { event, gmReads } from '../../testing/logRecordParts.ts';
import { registerExpedition } from './index.ts';
import { trapKey } from './traps.ts';

describe('the key of a kept answer', () => {
  // Purpose: the rows a campaign holds are found by this key: the visit, then the hazard.
  it('is “trap”, the visit and the hazard', () => {
    expect(trapKey('visit-1', 'hazard-0')).toBe('trap:visit-1:hazard-0');
  });
});

// Moved from src/core/events.dungeonTurn.test.ts with the sentence (cs-42; review of #973, nit 1): check.record's log
// line now comes from the expedition module's describe, read through the registry.
describe('a trap on entering in the log (DT5, #951)', () => {
  const registry = createRegistry();
  registerExpedition(registry);
  const say = (after: Record<string, unknown>) => describeEntry(groupEntries([event('check.record', 'check_results', 'result-1', null, after)])[0]!, gmReads, registry);

  // Purpose (story 45): the GM's answer on the trap card reads Sprung or Not sprung with the trap's name and key, while
  // any other recorded check keeps "a hit" or "a miss".
  it('says sprung or not sprung for a trap, a hit or a miss for any other check', () => {
    const trap = (outcome: string) => ({ check_key: trapKey('visit-1', 'hazard-0'), name: 'The sinking flagstone in 3', source: 'location', outcome });
    expect(say(trap('hit'))).toBe('You recorded The sinking flagstone in 3: sprung.');
    expect(say(trap('miss'))).toBe('You recorded The sinking flagstone in 3: not sprung.');
    expect(say({ check_key: 'gm:hark', name: 'Hark for bog lurkers', outcome: 'hit' })).toBe('You recorded Hark for bog lurkers: a hit.');
  });
});
