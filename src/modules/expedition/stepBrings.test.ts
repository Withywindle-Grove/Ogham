// What a step of time brings with it (docs/specs/scene-advance.md, SA5's test part; #1641), with no screen: the GM's own
// reminders, a rule that can't be checked, the rest applied and the camp closed with the step. Asked of the module on the
// stand-in database, as in stepAdvance.test.ts, which holds the kinds of step. Invented names only (hard rule 2). In
// plain words:
//   1. A GM's check every 2 turns falls due on turns 2, 4 and 6 of an expedition, and on no other turn.
//   2. The turn its line says it is next due is the turn it falls due on.
//   3. A setting's rule that can't be checked is named on the card, once.
//   4. A step with a rest due applies the answers: who rested, who pushed on, and the next rest counted from there; one
//      Undo puts the clock and the rest back.
//   5. A step into a new day closes the evening's camp and starts the day in the clock's own request; one Undo reopens it.
import { beforeEach, describe, expect, it } from 'vitest';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { encodeEventTag } from '../../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { stepAsker, type Stepped } from '../../testing/stepAsk.ts';
import { DAY, fenRules, fenTrekRules, firstDay, stepTable, TURN, underWay, type StepTable } from '../../testing/stepWorlds.ts';
import { openCamp } from './campPlay.ts';
import { dueStep } from './clock.ts';
import { recordCheck } from './reminderPlay.ts';
import type { StepAdvanced } from './stepAdvance.ts';

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});

type Moved = Extract<StepAdvanced, { result: 'moved' }>;
function movedBy({ got }: Stepped): Moved {
  if (got.result !== 'moved') throw new Error(`expected a move, got ${got.result}`);
  return got;
}

/** The party Creeping, by the Fen Rules with this change to that way of exploring. */
async function creeping(change: Record<string, unknown>): Promise<StepTable> {
  const t = stepTable(world);
  fenRules(world, t);
  const rules = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-rules')!;
  const data = rules.data as { exploration: { modes: { id: string }[] } };
  rules.data = { ...data, exploration: { modes: data.exploration.modes.map((m) => (m.id === 'creep' ? { ...m, ...change } : m)) } };
  await underWay(world, t, 'creep');
  return t;
}

describe('what falls due with a step', () => {
  /**
   * Creeping with no check of its own (one that ran would stand in for the GM's encounter check), and the GM's Marsh
   * bells, an encounter check every 2 turns.
   */
  async function withBells(): Promise<StepTable> {
    const t = await creeping({ procedure: [], checks: [] });
    const { error } = await world.db
      .rpc('add_reminder', { campaign: t.campaign, label: 'Marsh bells', kind: 'check', encounter_check: true, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } })
      .setHeader('x-grimoire-command', encodeEventTag({ type: 'reminder.add', level: 'simple', requestId: crypto.randomUUID() }));
    if (error) throw new Error(error.message);
    return t;
  }
  const bells = (step: Stepped) => movedBy(step).lines.find((l) => l.name === 'Marsh bells');

  // Purpose 1.
  it('a GM’s check every 2 turns is for the card on turns 2, 4 and 6, and on no other turn', async () => {
    const s = stepAsker(world, await withBells());
    const prompted: number[] = [];
    for (let turn = 1; turn <= 6; turn += 1) {
      const line = bells(await s.ask());
      if (!line) continue;
      prompted.push(turn);
      expect(line).toMatchObject({ decision: 'check', count: 1, check: { source: 'gm', chance: { die: 'd6', on: [1] }, secret: true } });
    }
    expect(prompted).toEqual([2, 4, 6]);
  });

  // Purpose 2 (a fault of 2026-11-03: the turn named was one lower than the turn the band reads).
  it('a check that names turn 5 as its next falls due when the band reads turn 5, not before', async () => {
    const s = stepAsker(world, await withBells());
    /** The turn the band reads after a step: turn 1 stands at 0. */
    const bandTurn = (step: Stepped) => dueStep(movedBy(step).at, 0, TURN);
    await s.ask();
    const due = await s.ask();
    expect(bandTurn(due)).toBe(3);
    expect(dueStep(bells(due)!.nextAt!, 0, TURN)).toBe(5);
    const fourth = await s.ask();
    expect([bandTurn(fourth), bells(fourth)]).toEqual([4, undefined]);
    const fifth = await s.ask();
    expect(bandTurn(fifth)).toBe(5);
    expect(bells(fifth)).toBeTruthy();
  });

  // Purpose 3.
  it('a setting’s rule that can’t be checked is a line on the card, and it is not "nothing due"', async () => {
    const t = await creeping({});
    const step = await stepAsker(world, t).ask({ step: 'advanceBy', by: { value: 1, unit: 'turn' }, title: '1 turn', over: { skippedHooks: ['damp-boots'] } });
    expect(movedBy(step).lines.map((l) => [l.name, l.decision])).toEqual([["A rule couldn't be checked: damp-boots", 'info']]);
    expect(movedBy(step).toasts.map((toast) => toast.text)).toEqual(['Turn 2.']);
  });
});

describe('the rest applied with a step', () => {
  // Purpose 4: Wren rests, Ash doesn't answer; the rest falls due three turns in.
  it('says who rested and who pushed on, and counts the next rest from there; one Undo puts it back', async () => {
    const t = await creeping({ rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary' } });
    world.tables.library_entries.push({ id: 'entry-condition-weary', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary' } });
    const s = stepAsker(world, t);
    for (let turn = 1; turn <= 3; turn += 1) expect(movedBy(await s.ask()).rested).toBe(false);
    const { error } = await world.db.rpc('answer_rest', { actors: [t.wren], answer: 'rest' });
    expect(error).toBeNull();
    const restOf = (id: string) => world.tables.character_rests.find((r) => r.actor_id === id);
    const weary = () => world.tables.character_statuses.filter((c) => c.condition_id === 'weary' && !c.undone).map((c) => c.actor_id);

    const step = await s.ask();
    expect(movedBy(step).rested).toBe(true);
    expect(movedBy(step).lines.filter((l) => l.group === 'rest').map((l) => l.name)).toEqual(['Rest, rested: Wren, pushed on: Ash']);
    expect(restOf(t.wren)).toMatchObject({ rested_at: 3 * TURN, period_from: 3 * TURN });
    expect(restOf(t.ash)).toMatchObject({ pushed_on_at: 3 * TURN, period_from: 3 * TURN });
    expect(weary()).toEqual([t.ash]);
    const next = await s.ask();
    expect(movedBy(next).rested).toBe(false);

    await s.undo(movedBy(next).undo);
    await s.undo(movedBy(step).undo);
    expect(t.clock()).toBe(3 * TURN);
    expect([restOf(t.wren)?.rested_at ?? null, weary()]).toEqual([null, []]);
  });
});

describe('the camp closed with a step', () => {
  // Purpose 5: the night check was answered, so the step isn't stopped (the stop is in stepAdvance.test.ts).
  it('a step into a new day closes the evening’s camp and starts the day, in one request; one Undo reopens it', async () => {
    const t = stepTable(world);
    fenTrekRules(world, t);
    await underWay(world, t, 'fen-trek');
    await firstDay(world, t, [1]);
    const registry = createAppRegistry();
    const made = await runCommand(registry, world.db, t.user, openCamp, { target: { campaignId: t.campaign, group: 1, mine: false }, day: 0 });
    const answered = await runCommand(registry, world.db, t.user, recordCheck, { campaignId: t.campaign, record: { checkKey: 'check:mode:fen-prowl', name: 'Prowlers', source: 'mode', outcome: 'miss', modifiers: [] } });
    expect([made.ok, answered.ok]).toEqual([true, true]);
    const applied = () => world.tables.camps.filter((c) => !c.undone).map((c) => c.applied_at !== null);
    expect(applied()).toEqual([false]);

    const s = stepAsker(world, t);
    const step = await s.ask();
    expect(step.did).toEqual(['sending','send time.advance', 'saved time.advance']);
    expect([t.clock(), t.travelDays(), applied()]).toEqual([DAY, ['1: 1'], [true]]);
    await s.undo(movedBy(step).undo);
    expect([t.clock(), t.travelDays(), applied()]).toEqual([0, ['1: 0'], [false]]);
  });
});
