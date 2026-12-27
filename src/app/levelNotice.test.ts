// The level notice's words (the level-up loop, LU9, #831; Seam 1; lu-13 to lu-15, lu-29; page 75, frames 75-C1, C2,
// C3 and G4). Invented names and packs only (hard rule 2). In plain words:
//   1. Ready with no gate: "Ready for level 4 · Level up", its pop-up one line and Level up.
//   2. Held by a gate: "Level 4 waits · Training", its pop-up a row a need, ticked or not, and no button; in downtime
//      with the training still to plan, Plan training.
//   3. A level the GM gave: "Level 4 · From the GM", the reason, the XP line, and Level up.
import { describe, expect, it } from 'vitest';
import { readGate, type LevelGate } from '../modules/library/levelUpRules.ts';
import { levelGateOf, type LevelGateInput } from '../modules/characters/levelGate.ts';
import { levelNoticeOf, waitingLevelOf } from './levelNotice.ts';

const time = readGate({ kind: 'time', note: 'Wardens rise only between journeys.', source: 'p. 40' }) as LevelGate;
const training = readGate({ kind: 'requirement', id: 'training', name: 'Training', note: 'No warden rises a level untrained.', source: 'p. 44', weeks: { set: 3 }, alone: { weeksTimes: 2, costTimes: 1 } }) as LevelGate;
const base: LevelGateInput = {
  level: 3,
  xp: 6457,
  xpLevels: [{ level: 3, xp: 4000 }, { level: 4, xp: 6400 }],
  gates: [],
  choices: {},
  phase: 'adventure',
  trainings: [],
  given: [],
};
const notice = (input: Partial<LevelGateInput>) => levelNoticeOf(levelGateOf({ ...base, ...input })!, 'Wren');

describe('the level notice (LU9)', () => {
  // Purpose (story 35; 75-C2): with no gate the notice's one tap is Level up, and its pop-up says nothing else is needed.
  it('says "Ready for level 4 · Level up" with no gate', () => {
    const n = notice({});
    expect([n.title, n.action]).toEqual(['Ready for level 4', 'Level up']);
    expect(n.popTitle).toBe('Ready for level 4');
    expect(n.lead).toBe('Wren has the XP for level 4: 6,457 of 6,400. Nothing else is needed in this campaign.');
    expect(n.accent).toBe('level-up');
    expect(n.needs).toEqual([]);
  });

  // Purpose (stories 36, 37; 75-C1): held by downtime and training, the notice names the training and its pop-up lists
  // each need, ticked or not, with the training rule's own words; nothing to do yet, so no button.
  it('says "Level 4 waits · Training" and lists each need in an adventure', () => {
    const n = notice({ gates: [time, training] });
    expect([n.title, n.action]).toEqual(['Level 4 waits', 'Training']);
    expect(n.lead).toBe('Wren has the XP for level 4. In this campaign a level also needs downtime and training.');
    expect(n.needs.map((r) => [r.words, r.sub, r.met, r.rules !== null])).toEqual([
      ['6,400 XP', 'Wren has 6,457', true, false],
      ['Downtime', 'Now: an adventure. The GM starts downtime', false, true],
      ['Training, alone or with a mentor', '3 weeks', false, true],
    ]);
    expect(n.rule).toEqual({ note: 'No warden rises a level untrained.', source: 'p. 44' });
    expect(n.accent).toBe('none');
  });

  // Purpose (story 38; 75-C3): in downtime, downtime is ticked and the accent is Plan training.
  it('ticks downtime and offers Plan training in downtime', () => {
    const n = notice({ gates: [time, training], phase: 'downtime' });
    expect(n.needs[1]).toMatchObject({ words: 'Downtime', sub: 'Now: downtime', met: true });
    expect(n.accent).toBe('plan-training');
  });

  // Purpose (lu-15): a training already asked or running says so, and there is nothing to plan.
  it('says where a training stands, with no button while one is asked or running', () => {
    const asked = notice({ gates: [training], phase: 'downtime', trainings: [{ level: 4, state: 'asked', weeks: 3, startedClock: null, undone: false }] });
    expect(asked.needs[1]!.sub).toBe('Asked of the GM');
    expect(asked.accent).toBe('none');
    // Running, the notice is LU10's "Training · Week 2 of 3" (75-D5), below.
    const running = notice({ gates: [training], trainings: [{ level: 4, state: 'allowed', weeks: 3, startedClock: 0, undone: false }], now: 7, weekSeconds: 7 });
    expect([running.title, running.action, running.accent]).toEqual(['Training', 'Week 2 of 3', 'none']);
  });

  // Purpose (LU10, #832; 75-D5, stories 53, 54): while a training runs the notice says the week; its pop-up names the
  // mentor and where, the weeks as segments, that no XP comes meanwhile where the pack says so, and the pack's words.
  it('says "Training · Week 1 of 3" while a training runs, and that no XP comes', () => {
    const lost = { ...training, xpWhile: 'lost' as const };
    const read = levelGateOf({ level: 3, xp: 6457, xpLevels: base.xpLevels, gates: [lost], choices: {}, phase: 'downtime', trainings: [{ level: 4, state: 'allowed', weeks: 3, startedClock: 0, undone: false }], given: [], now: 0, weekSeconds: 7 })!;
    const n = levelNoticeOf(read, 'Wren', { mentorName: 'Dame Orrin', place: 'The Fenwatch keep' });
    expect([n.title, n.action, n.popTitle]).toEqual(['Training', 'Week 1 of 3', 'Training for level 4']);
    expect(n.lead).toBe('With Dame Orrin, at the Fenwatch keep. Week 1 of 3.');
    expect(n.progress).toEqual({ week: 1, of: 3 });
    expect(n.after).toBe('No XP while training. Level 4 opens when the weeks end.');
    expect(n.rule?.note).toBe(training.note);
    expect(n.needs).toEqual([]);
    // Alone, and where the pack keeps XP while training.
    const alone = levelNoticeOf(levelGateOf({ level: 3, xp: 6457, xpLevels: base.xpLevels, gates: [training], choices: {}, phase: 'downtime', trainings: [{ level: 4, state: 'allowed', weeks: 3, startedClock: 0, undone: false }], given: [], now: 0, weekSeconds: 7 })!, 'Wren');
    expect([alone.lead, alone.after]).toEqual(['Alone. Week 1 of 3.', 'Level 4 opens when the weeks end.']);
  });

  // Purpose (lu-14): a time gate alone names Downtime on the notice.
  it('names Downtime on the notice when only downtime waits', () => {
    expect(notice({ gates: [time] }).action).toBe('Downtime');
  });

  // Purpose (75-C2's words where gates were all met): every need met reads as ready.
  it('reads as ready once every gate is met', () => {
    const n = notice({ gates: [time], phase: 'downtime' });
    expect([n.title, n.action, n.accent]).toEqual(['Ready for level 4', 'Level up', 'level-up']);
    expect(n.lead).toBe('Wren has the XP for level 4: 6,457 of 6,400. Everything else this campaign asks is done.');
  });

  // Purpose (stories 77, 78; 75-G4): a level the GM gave: its reason, the XP line, Level up at once.
  it('says "Level 4 · From the GM" with the reason', () => {
    const n = notice({ xp: 6400, gates: [time, training], given: [{ level: 4, reason: 'At the keep’s door', undone: false }] });
    expect([n.title, n.action, n.popTitle]).toEqual(['Level 4', 'From the GM', 'Level 4, from the GM']);
    expect(n.quote).toBe('At the keep’s door.');
    expect(n.lead).toBe('Your XP rises to 6,400, the start of level 4. No training needed for this one.');
    expect(n.accent).toBe('level-up');
    // Past the start already: no line about the XP rising.
    expect(notice({ xp: 7000, given: [{ level: 4, reason: 'A milestone.', undone: false }] }).lead).toBe('No training needed for this one.');
  });
});

describe('the level tile while a level waits (#1842; 99-P25, 99-P26)', () => {
  const read = (input: Partial<LevelGateInput>) => levelGateOf({ ...base, ...input });
  const tile = (input: Partial<LevelGateInput>) => waitingLevelOf(read(input)!);
  const trained = (state: 'asked' | 'allowed', now: number) => ({ trainings: [{ level: 4, state, weeks: 3, startedClock: state === 'allowed' ? 0 : null, undone: false }], now, weekSeconds: 7 });

  // Purpose: one point under the next level nothing waits; exactly enough and over it, the level does.
  it('waits from exactly enough experience, not one point under', () => {
    expect(read({ xp: 6399 })).toBeNull();
    expect(tile({ xp: 6400 })).toEqual({ look: 'ready', figure: 'Level up', line: null });
    expect(tile({ xp: 6457 })).toEqual({ look: 'ready', figure: 'Level up', line: null });
  });

  // Purpose: at the highest level nothing waits, whatever the experience.
  it('never waits at the highest level', () => {
    expect(read({ level: 4, xp: 999999 })).toBeNull();
  });

  // Purpose: blue names what is still needed, one thing or several, and only what is unmet.
  it('names one need, several needs, and none that is met', () => {
    expect(tile({ gates: [training] })).toEqual({ look: 'waits', figure: 'Level 4 waits', line: 'Still needed: training' });
    expect(tile({ gates: [time, training] }).line).toBe('Still needed: downtime and training');
    expect(tile({ gates: [time, training], phase: 'downtime' }).line).toBe('Still needed: training');
  });

  // Purpose: gold once every need is met, not only where the setting has none.
  it('is ready once every need is met', () => {
    expect(tile({ gates: [time], phase: 'downtime' }).look).toBe('ready');
  });

  // Purpose: a training under way is still blue and says its week; one the GM hasn't answered is still needed.
  it('says the week of a training under way', () => {
    expect(tile({ gates: [training], phase: 'downtime', ...trained('allowed', 0) })).toEqual({ look: 'waits', figure: 'Level 4 waits', line: 'Training, week 1 of 3' });
    expect(tile({ gates: [training], phase: 'downtime', ...trained('allowed', 14) }).line).toBe('Training, week 3 of 3');
    expect(tile({ gates: [training], phase: 'downtime', ...trained('asked', 0) }).line).toBe('Still needed: training');
  });

  // Purpose: a level the GM gave can be taken at once, so it is gold.
  it('is ready for a level the GM gave', () => {
    expect(tile({ xp: 6400, gates: [training], given: [{ level: 4, reason: 'At the keep’s door', undone: false }] }).look).toBe('ready');
  });
});
