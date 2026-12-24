// The forced march's rest in camp (ruled 2026-11-03 by Francis, SC-4-3 A; docs/plans/m5b-4-camp.md, Departures):
//   A group that forced the march today and has an open camp for that evening has its rest flow open ("forced").
//   A group that didn't march, or whose camp is for another day or already applied, has none.
//   Undoing the march (the forced count back to 0) closes the flow again.
// With no camp that evening (ruled B 2026-11-03, camp follow-up ⚑): Next day applies the rest as unanswered.
// A rest that has its answer waits for no one (#1505, #1684): it still applies with the next move.
import { describe, expect, it } from 'vitest';
import { forcedRestGroups, forcedWithoutCamp, restAsksOf, restAwaitsAnswer, restFlows, restToApply, withForcedOpen } from './restFlow.ts';
import type { CharacterRest } from './statusPlay.ts';

const groups = [
  { number: 1, members: ['reed', 'moss'] },
  { number: 2, members: ['wren'] },
];
const flowsWith = (forcedGroups: ReadonlySet<number>) => restFlows({ groups, rests: [], startedAt: 0, now: 86400, every: 6 * 86400, step: 86400, forcedGroups });

describe("a forced march's rest in camp (SC-4-3 A)", () => {
  // Purpose: only a group that forced the march today and camps that same evening has its rest due.
  it('opens the flow of a force-marched group in camp tonight, and no other', () => {
    const rows = [
      { group: 1, day: 1, forced: 1 },
      { group: 2, day: 1, forced: 0 },
    ];
    const camps = [
      { group: 1, day: 1, appliedAt: null },
      { group: 2, day: 1, appliedAt: null },
    ];
    const forced = forcedRestGroups(rows, camps);
    expect([...forced]).toEqual([1]);
    const flows = flowsWith(forced);
    expect(flows.map((f) => [f.group, f.forced, f.open])).toEqual([
      [1, true, true],
      [2, false, false],
    ]);
  });

  // Purpose: no camp yet, a camp for another evening, or a camp Next day already applied asks for no rest.
  it('asks nothing before camp, for another evening, or once the camp is applied', () => {
    const rows = [{ group: 1, day: 1, forced: 1 }];
    expect(forcedRestGroups(rows, []).size).toBe(0);
    expect(forcedRestGroups(rows, [{ group: 1, day: 0, appliedAt: null }]).size).toBe(0);
    expect(forcedRestGroups(rows, [{ group: 1, day: 1, appliedAt: 86400 }]).size).toBe(0);
  });

  // Purpose: undoing the march brings the forced count back to 0, and the rest due goes with it.
  it('closes again when the march is undone', () => {
    const camps = [{ group: 1, day: 1, appliedAt: null }];
    expect(flowsWith(forcedRestGroups([{ group: 1, day: 1, forced: 0 }], camps))[0]).toMatchObject({ forced: false, open: false });
  });
});

describe('resting switched off where the party is (#1663; SB8)', () => {
  const at = (rests: CharacterRest[], restingOff: boolean) => restFlows({ groups, rests, startedAt: 0, now: 3600, every: 3600, step: 600, forcedGroups: new Set([2]), restingOff });
  const called: CharacterRest = { id: 'rest-reed', actorId: 'reed', campaignId: 'c', chosenAt: null, restedAt: null, pushingAt: null, pushedOnAt: null, periodFrom: null, calledAt: 3600, calledBy: 'gm', version: 1 };

  // Purpose: neither the clock nor a forced march brings a rest due while resting is off, nor does Next day apply one; a
  // rest a person calls from the menu still opens.
  it('brings no rest due, by the clock or a forced march; a called one still opens', () => {
    expect(at([], false).map((f) => [f.due, f.forced, f.open])).toEqual([[true, false, true], [true, true, true]]);
    const flows = at([], true);
    expect(flows.map((f) => [f.due, f.forced, f.open])).toEqual([[false, false, false], [false, false, false]]);
    expect(withForcedOpen(flows, new Set([1, 2]))).toEqual(flows);
    expect(at([called], true).map((f) => [f.group, f.due, f.open])).toEqual([[1, false, true], [2, false, false]]);
  });
});

describe("a group whose night is open (SB26, #1805)", () => {
  // Purpose: while one group sleeps and the clock moves, no rest falls due for it, by the clock, a forced march or a call
  // from before; the next turn applies nothing to it, a march with no camp included. The other group's rest is as ever.
  it('has no rest due and none applied, while the other group has its own', () => {
    const called: CharacterRest = { id: 'rest-reed', actorId: 'reed', campaignId: 'c', chosenAt: null, restedAt: null, pushingAt: null, pushedOnAt: null, periodFrom: null, calledAt: 3600, calledBy: 'gm', version: 1 };
    const flows = restFlows({ groups, rests: [called], startedAt: 0, now: 7200, every: 3600, step: 600, forcedGroups: new Set([1]), asleep: new Set([1]) });
    expect(flows.map((f) => [f.group, f.due, f.forced, f.open])).toEqual([[1, false, false, false], [2, true, false, true]]);
    expect(restToApply(flows, null)?.actors).toEqual(['wren']);
    expect(restToApply(withForcedOpen(flows, new Set([1])), null)?.actors).toEqual(['wren']);
    expect(restAsksOf(flows, null, ['reed'])).toEqual([]);
  });

  // Purpose (#2106): a night outdoors leaves the count to the rest day where it was. A party that then goes into a
  // dungeon has slept, so the count by turns starts from that morning; by days it goes on.
  it('counts a rest by turns from the last morning, and the rest day through it', () => {
    const slept: CharacterRest = { id: 'rest-wren', actorId: 'wren', campaignId: 'c', chosenAt: null, restedAt: 86400, pushingAt: null, pushedOnAt: null, periodFrom: null, calledAt: null, calledBy: null, version: 1 };
    const count = (over: { every: number; step: number; byDays?: boolean }) => restFlows({ groups: [groups[1]!], rests: [slept], startedAt: 0, now: 86400 + 600, ...over })[0];
    expect(count({ every: 3600, step: 600 })).toMatchObject({ from: 86400, due: false, stepsLeft: 5 });
    expect(count({ every: 86400, step: 86400, byDays: true })).toMatchObject({ from: 0, due: true });
  });

  // Purpose (#2106): a rest called and answered outdoors stands through the night. In a dungeon next morning it is still
  // open with its answer, so the screen shows what the next turn applies.
  it('shows a call and an answer from before the night, also by turns', () => {
    const answered: CharacterRest = { id: 'rest-wren', actorId: 'wren', campaignId: 'c', chosenAt: 50000, restedAt: 86400, pushingAt: null, pushedOnAt: null, periodFrom: null, calledAt: 50000, calledBy: 'gm', version: 1 };
    expect(restFlows({ groups: [groups[1]!], rests: [answered], startedAt: 0, now: 86400, every: 3600, step: 600 })[0]).toMatchObject({ due: false, called: { at: 50000 }, open: true, answer: 'rest' });
  });
});

describe('a forced march with no camp that evening (ruled B 2026-11-03)', () => {
  const rows = [
    { group: 1, day: 1, forced: 1 },
    { group: 2, day: 1, forced: 0 },
  ];

  // Purpose: Next day picks the group that forced the march today and has no camp tonight, and no other.
  it('picks a force-marched group with no camp at Next day; not one that camps, nor one that did not march', () => {
    expect([...forcedWithoutCamp(rows, [], 1, 2)]).toEqual([1]);
    expect(forcedWithoutCamp(rows, [{ group: 1, day: 1 }], 1, 2).size).toBe(0);
    // A camp for another evening doesn't count as tonight's.
    expect([...forcedWithoutCamp(rows, [{ group: 1, day: 0 }], 1, 2)]).toEqual([1]);
  });

  // Purpose: only a move that reaches a new day applies it, and a row from a day already past never applies again.
  it('waits for the move into a new day, and never applies a past day again', () => {
    expect(forcedWithoutCamp(rows, [], 1, 1).size).toBe(0);
    expect(forcedWithoutCamp(rows, [], 2, 3).size).toBe(0);
    expect(forcedWithoutCamp(rows, [], -1, -1).size).toBe(0);
  });

  // Purpose: Next day sends the group's members in the rest it applies, unanswered, with the pack's condition.
  it("sends the group's members, unanswered, with the condition", () => {
    const flows = withForcedOpen(flowsWith(new Set()), forcedWithoutCamp(rows, [], 1, 2));
    expect(flows.map((f) => [f.group, f.open])).toEqual([
      [1, true],
      [2, false],
    ]);
    const weary = { id: 'weary', name: 'Weary', icon: null, stacks: true, levels: null, defaultRounds: null, note: null };
    expect(restToApply(flows, weary)).toMatchObject({ actors: ['reed', 'moss'], condition: { name: 'Weary', stacks: true } });
    // No forced march and no due rest: nothing to apply.
    expect(restToApply(withForcedOpen(flowsWith(new Set()), new Set()), weary)).toBeNull();
  });
});

describe('the one answer for the group (SB11; #1684)', () => {
  const rest = (actorId: string, answer: 'rest' | 'push' | null): CharacterRest => ({
    id: `rest-${actorId}`,
    actorId,
    campaignId: 'c',
    chosenAt: answer === 'rest' ? 10 : null,
    restedAt: null,
    pushingAt: answer === 'push' ? 10 : null,
    pushedOnAt: null,
    periodFrom: null,
    calledAt: null,
    calledBy: null,
    version: 1,
  });
  // Six days in a rule of six: group 1's rest (Reed and Moss) and group 2's (Wren) are due.
  const due = (rests: CharacterRest[]) => restFlows({ groups, rests, startedAt: 0, now: 6 * 86400, every: 6 * 86400, step: 86400 });

  // Purpose (#1505): a due rest waits until its group has one answer, Rest or Push on; then it waits for no one, though
  // it stays open for the next move to apply. Rows that differ (someone joined after the answer) are no answer.
  it('waits until the group has its answer, Rest or Push on, and stays open', () => {
    expect(due([]).map(restAwaitsAnswer)).toEqual([true, true]);
    expect(due([rest('reed', 'rest')]).map((f) => f.answer)).toEqual([null, null]);
    expect(due([rest('reed', 'rest'), rest('moss', 'push')]).map(restAwaitsAnswer)).toEqual([true, true]);
    const all = due([rest('reed', 'push'), rest('moss', 'push'), rest('wren', 'rest')]);
    expect(all.map((f) => f.answer)).toEqual(['push', 'rest']);
    expect(all.map(restAwaitsAnswer)).toEqual([false, false]);
    expect(all.map((f) => f.open)).toEqual([true, true]);
  });

  // Purpose (review nit 2 of #1505): an answer given before the countdown started (an earlier expedition's, never
  // applied) counts as none, so the rest still waits for it.
  it('counts no answer from before the countdown started', () => {
    const from = 2 * 86400;
    const old = (r: CharacterRest): CharacterRest => ({ ...r, periodFrom: from, chosenAt: r.chosenAt === null ? null : from - 1, pushingAt: r.pushingAt === null ? null : from - 1 });
    const flows = restFlows({ groups, rests: [old(rest('reed', 'rest')), old(rest('moss', 'rest')), rest('wren', 'rest')], startedAt: 0, now: 8 * 86400, every: 6 * 86400, step: 86400 });
    // Reed and Moss answered before their countdown restarted; Wren's answer is from this countdown.
    expect(flows.map((f) => f.answer)).toEqual([null, 'rest']);
    expect(flows.map(restAwaitsAnswer)).toEqual([true, false]);
  });

  // Purpose: a rest not yet due waits for nothing, even with no answers.
  it('waits for nothing before the rest is due', () => {
    expect(flowsWith(new Set()).map(restAwaitsAnswer)).toEqual([false, false]);
  });

  // Purpose (SB11): the caller's player alone is asked for the answer; in a group without the caller every player is
  // told to elect one; nobody is asked once the answer is in, and a player with characters in both hears each once.
  it("asks the caller's player, tells a group without a caller to elect one, and asks nobody once answered", () => {
    const open = due([]);
    expect(restAsksOf(open, 'reed', ['reed'])).toEqual(['due']);
    expect(restAsksOf(open, 'reed', ['moss'])).toEqual([]);
    expect(restAsksOf(open, 'reed', ['wren'])).toEqual(['elect']);
    expect(restAsksOf(open, 'reed', ['wren', 'reed'])).toEqual(['due', 'elect']);
    expect(restAsksOf(open, null, ['reed', 'wren'])).toEqual(['elect']);
    expect(restAsksOf(due([rest('reed', 'rest'), rest('moss', 'rest'), rest('wren', 'push')]), null, ['reed', 'wren'])).toEqual([]);
    expect(restAsksOf(flowsWith(new Set()), 'reed', ['reed'])).toEqual([]);
  });
});
