// The step plan (spec clock-step-plan CS1, ap5-1): one step of time worked out from an in-memory scene, with no
// database and no screen. Table tests, one per case of the spec's Testing Decisions, "The step plan". Invented names only.
import { describe, expect, it } from 'vitest';
import type { CampEntry } from './camp.ts';
import type { CardLine } from './card.ts';
import type { CampRow } from './campPlay.ts';
import { timeUnits } from './clock.ts';
import { FALLBACK_MODES, readExploration, type Mode } from './modes.ts';
import { advanceSeconds } from './procedure.ts';
import type { CheckResult } from './reminderPlay.ts';
import type { RestFlow } from './restFlow.ts';
import type { CharacterRest, Condition } from './statusPlay.ts';
import { readsNightResults, stepPlan, type AdvanceOutcome, type AdvanceStep, type NightStep, type StepScene } from './stepPlan.ts';

const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const HOUR = 3600;
const DAY = 24 * HOUR;
const dungeon = FALLBACK_MODES.find((m) => m.id === 'dungeon')!;
const wilderness = FALLBACK_MODES.find((m) => m.id === 'wilderness')!;
const town = readExploration([{ id: 'r', name: 'R', exploration: { modes: [{ id: 'quay', name: 'Market town', step: { value: 1, unit: 'partOfDay' }, procedure: [], checks: [] }] } }]).modes[0]!;
const trip = { id: 'trip', startedAt: 0 };
const NAMES: Record<string, string> = { ash: 'Ash', bram: 'Bram', cole: 'Cole' };

const weary: Condition = { id: 'weary', name: 'Weary', icon: null, stacks: true, levels: null, defaultRounds: null, note: null };

const flow = (group: number, members: string[], open: boolean): RestFlow => ({ group, members, from: 0, due: open, called: null, forced: false, open, stepsLeft: open ? 0 : 3, answer: null });

const restRow = (actorId: string, chosenAt: number | null): CharacterRest => ({
  id: `rest-${actorId}`,
  actorId,
  campaignId: 'c',
  chosenAt,
  restedAt: null,
  pushingAt: null,
  pushedOnAt: null,
  periodFrom: null,
  calledAt: null,
  calledBy: null,
  version: 1,
});

const camp = (id: string, group: number, day: number): { camp: CampRow; entries: [] } => ({
  camp: { id, campaignId: 'c', expeditionId: 'trip', group, day, quick: false, fireTypeId: null, fireName: null, fuelItem: null, appliedAt: null, createdBy: null, createdAt: '2026-12-11T10:00:00Z' },
  entries: [],
});

const line = (checkId: string, name: string): CardLine => ({
  key: `check:mode:${checkId}`,
  group: 'procedure',
  decision: 'check',
  name,
  icon: 'monster',
  count: 1,
  stepId: null,
  note: null,
  check: { checkId, source: 'mode', chance: null, always: false, ruledOut: false, modifiers: [], hit: { tables: [], tableFrom: null, pick: false, column: null, columns: [], regionTable: null, regionTables: false, swap: null, noteOnly: true, candidates: [], note: null }, encounter: true, secret: true, again: false },
  tableId: null,
  recharge: null,
  nextAt: null,
});

const scene = (over: Partial<StepScene> = {}): StepScene => ({
  units,
  mode: dungeon,
  morningMode: dungeon,
  rest: null,
  restCondition: null,
  flows: [],
  rests: [],
  names: (id) => NAMES[id] ?? 'someone',
  groups: [{ number: 1, ids: ['ash', 'bram'] }],
  openCamps: [],
  travelRows: [],
  camp: { eating: false, sleeping: false },
  nightChecks: new Set(),
  nightAsked: null,
  nightResults: [],
  switches: null,
  ...over,
});

const advance = (over: Partial<AdvanceStep> = {}): AdvanceStep => ({ kind: 'advance', expedition: trip, from: 0, to: 600, command: 'advance', title: 'Next turn', lines: [], method: null, ...over });

const planOf = (outcome: AdvanceOutcome) => {
  if (!('plan' in outcome)) throw new Error('expected a plan, got the night check first');
  return outcome.plan;
};

describe('the step plan: an advance', () => {
  // Purpose: a step that brings nothing moves the clock and nothing else: no rest, no camps, no travel days, no reset.
  it('a step that brings nothing moves only the clock', () => {
    const plan = planOf(stepPlan(scene(), advance()));
    expect(plan).toMatchObject({ from: 0, to: 600, seconds: 600, rest: null, camps: [], readsTravelDays: false, town: null, rested: [], pushedOn: [] });
    expect(plan.lines).toEqual({ due: [], rest: [], camps: [] });
  });

  // Purpose: a rest falling due is applied with the move, names who rested and who pushed on, and says when the next falls due.
  it('a rest falling due is applied, with the rested and pushed-on names and the next rest due', () => {
    const plan = planOf(
      stepPlan(scene({ rest: { every: HOUR }, restCondition: weary, flows: [flow(1, ['ash', 'bram'], true)], rests: [restRow('ash', 3000)] }), advance({ from: 3000, to: 3600 })),
    );
    expect(plan.rest?.actors).toEqual(['ash', 'bram']);
    expect(plan.rest?.condition?.name).toBe('Weary');
    // SC-g6-3: the countdown restarts where the move starts, a rest period on (3000 + 3600), counted in turns.
    expect(plan.rest?.nextDue).toEqual({ at: 6600, unit: 'turn', number: 12 });
    expect(plan.rested).toEqual(['Ash']);
    expect(plan.pushedOn).toEqual(['Bram']);
    expect(plan.lines.rest.map((l) => l.name)).toEqual(['Rest, rested: Ash, pushed on: Bram']);
    expect(plan.lines.rest[0]?.key).toBe('rested:3000');
  });

  // Purpose (SB11; #1684): one answer for the group is one line for it: "the party" while there is one group, each
  // group by its name after a split.
  it('names the group, not each character, where all of it did the same', () => {
    const rests = [restRow('ash', 3000), restRow('bram', 3000)];
    const step = advance({ from: 3000, to: 3600 });
    const words = (over: Partial<StepScene>) => planOf(stepPlan(scene({ rest: { every: HOUR }, restCondition: weary, rests, ...over }), step)).lines.rest.map((l) => l.name);
    expect(words({ flows: [flow(1, ['ash', 'bram'], true)] })).toEqual(['Rest, the party rested']);
    expect(words({ flows: [flow(1, ['ash', 'bram'], true), flow(2, ['cole'], true)] })).toEqual(['Rest, Group 1 rested, Group 2 pushed on']);
  });

  // Purpose: a group that forced the march today and has no camp tonight has its rest applied by Next day, unanswered.
  it('a forced march with no camp applies that group rest at the new day, as pushed on', () => {
    const plan = planOf(
      stepPlan(
        scene({ mode: wilderness, morningMode: wilderness, rest: { every: DAY }, restCondition: weary, flows: [flow(1, ['ash'], false)], groups: [{ number: 1, ids: ['ash'] }], travelRows: [{ group: 1, day: 0, forced: 1 }] }),
        advance({ from: 0, to: DAY, title: 'Next day' }),
      ),
    );
    expect(plan.rest?.actors).toEqual(['ash']);
    expect(plan.pushedOn).toEqual(['Ash']);
    expect(plan.readsTravelDays).toBe(true);
  });

  // Purpose (#1663; SB8): with resting switched off where the party is, the same step applies no rest, not even a forced
  // march's; one a person called is still applied.
  it('applies no rest while resting is off, except one that was called', () => {
    const forcedDay = (group: RestFlow) =>
      planOf(
        stepPlan(
          scene({ mode: wilderness, morningMode: wilderness, rest: { every: DAY }, restCondition: weary, flows: [group], groups: [{ number: 1, ids: ['ash'] }], travelRows: [{ group: 1, day: 0, forced: 1 }] }),
          advance({ from: 0, to: DAY, title: 'Next day' }),
        ),
      );
    const off: RestFlow = { ...flow(1, ['ash'], false), restingOff: true };
    expect(forcedDay(off).rest).toBeNull();
    expect(forcedDay({ ...off, called: { at: 0, by: null }, open: true }).rest?.actors).toEqual(['ash']);
  });

  // Purpose: a move into a new day closes the evening's camps (D20) and puts the morning's camp line on the card.
  it('a camp closes at a new day, with its morning line', () => {
    const one = planOf(stepPlan(scene({ mode: wilderness, openCamps: [camp('camp-1', 1, 0)] }), advance({ from: 0, to: DAY, title: 'Next day' })));
    expect(one.camps).toEqual(['camp-1']);
    expect(one.lines.camps.map((l) => [l.key, l.name, l.note])).toEqual([['camp:camp-1', 'Camp, the night passed', null]]);
    // Split into groups, each camp names its group.
    const two = planOf(
      stepPlan(
        scene({ mode: wilderness, openCamps: [camp('camp-1', 1, 0), camp('camp-2', 2, 0)], groups: [{ number: 1, ids: ['ash'] }, { number: 2, ids: ['bram'] }] }),
        advance({ from: 0, to: DAY, title: 'Next day' }),
      ),
    );
    expect(two.lines.camps.map((l) => l.name)).toEqual(['Camp, Group 1, the night passed', 'Camp, Group 2, the night passed']);
    // A step that stays in the same day closes none.
    expect(planOf(stepPlan(scene({ mode: wilderness, openCamps: [camp('camp-1', 1, 0)] }), advance({ from: 0, to: HOUR }))).camps).toEqual([]);
  });

  // Purpose: a camp left open from an evening before closes too, and its group gets one morning: two would name each
  // character twice, which the database refuses after the clock has moved (#2777).
  it('two open camps of one group both close, and the newest gives the morning', () => {
    const older = camp('camp-1', 1, 0);
    const newer = { ...camp('camp-2', 1, 1), entries: [{ kind: 'meal', actorId: 'ash' } as CampEntry] };
    const plan = planOf(stepPlan(scene({ mode: wilderness, openCamps: [newer, older], groups: [{ number: 1, ids: ['ash'] }] }), advance({ from: DAY, to: 2 * DAY, title: 'Next day' })));
    expect(plan.camps).toEqual(['camp-2', 'camp-1']);
    expect(plan.campNights).toEqual([{ members: ['ash'], entries: newer.entries, broken: false }]);
  });

  // Purpose (csw-1; #2793): the GM may move the clock for the night's encounter; the camp's night is broken all the same,
  // and a check of another expedition never breaks it.
  it('an encounter of the night breaks it also when the clock moved after it', () => {
    const night = scene({ mode: wilderness, openCamps: [camp('camp-1', 1, 0)], nightChecks: new Set(['bog-prowl']), camp: { eating: false, sleeping: true } });
    const hit = { expeditionId: 'trip', atSeconds: 0, checkKey: 'check:mode:bog-prowl', outcome: 'hit', createdAt: '2026-12-11T11:00:00Z' } as CheckResult;
    const broken = (result: CheckResult) => planOf(stepPlan({ ...night, nightResults: [result] }, advance({ from: 600, to: DAY, title: 'Next day' }))).campNights.map((n) => n.broken);
    expect(broken(hit)).toEqual([true]);
    expect(broken({ ...hit, expeditionId: 'other' })).toEqual([false]);
  });

  // Purpose (csw-7; Francis, 2027-01-01, "Everyone"): a quick camp has no Sleep step to mark anyone in, so after an
  // encounter its night counts as quiet and everyone gets the night's gains. The same for any camp whose pack has no Sleep
  // step in play: the GM's card offers no mark there either (campBroken.tsx).
  it('an encounter in a camp with no Sleep step leaves its night quiet, a quick camp too', () => {
    const made = camp('camp-1', 1, 0);
    const hit = { expeditionId: 'trip', atSeconds: 0, checkKey: 'check:mode:bog-prowl', outcome: 'hit', createdAt: '2026-12-11T11:00:00Z' } as CheckResult;
    const night = (quick: boolean, sleeping: boolean) => scene({ mode: wilderness, openCamps: [{ ...made, camp: { ...made.camp, quick } }], nightChecks: new Set(['bog-prowl']), nightResults: [hit], camp: { eating: false, sleeping } });
    const nights = (quick: boolean, sleeping: boolean) => planOf(stepPlan(night(quick, sleeping), advance({ from: 0, to: DAY, title: 'Next day' }))).campNights.map((n) => [n.broken, n.quick ?? false]);
    expect(nights(true, true)).toEqual([[false, true]]);
    expect(nights(false, true)).toEqual([[true, false]]);
    expect(nights(false, false)).toEqual([[false, false]]);
  });

  // Purpose: the night check stops a move that would close a camp (SC-5-1); the step after it goes ahead without it.
  it('the night check stops the move first, and the next step goes ahead without it', () => {
    const lines = [line('bog-prowl', 'Prowlers'), line('bog-astray', 'Going astray')];
    const night = scene({ mode: wilderness, openCamps: [camp('camp-1', 1, 0)], nightChecks: new Set(['bog-prowl']) });
    const step = advance({ from: 0, to: DAY, title: 'Next day', lines });
    expect(readsNightResults(night, step)).toBe(true);
    const first = stepPlan(night, step);
    expect('stop' in first && first.stop.map((l) => l.name)).toEqual(['Prowlers']);
    expect('stop' in first && first.asked).toEqual({ from: 0, camps: ['camp-1'] });
    expect('stop' in first && first.toast).toBe('The night check first, then Next day again');
    // Advance time names itself, not its title.
    const by = stepPlan(night, { ...step, command: 'advanceBy', title: '2 days' });
    expect('stop' in by && by.toast).toBe('The night check first, then Advance time again');
    // The step after: asked on this device.
    const after = planOf(stepPlan({ ...night, nightAsked: { from: 0, camps: ['camp-1'] } }, step));
    expect(after.camps).toEqual(['camp-1']);
    expect(after.lines.due.map((l) => l.name)).toEqual(['Going astray']);
    // Or answered on another device: recorded at this time on this expedition.
    const recorded = { expeditionId: 'trip', atSeconds: 0, checkKey: 'check:mode:bog-prowl' } as CheckResult;
    expect('plan' in stepPlan({ ...night, nightResults: [recorded] }, step)).toBe(true);
    // One from another expedition does not answer it.
    expect('stop' in stepPlan({ ...night, nightResults: [{ ...recorded, expeditionId: 'other' }] }, step)).toBe(true);
    // Without a camp closing, no results are read.
    expect(readsNightResults(night, advance({ from: 0, to: HOUR, lines }))).toBe(false);
  });

  // Purpose: a crossing (EB7) counts the next rest in the new method's step, from where the party arrives.
  it('a crossing counts the next rest due in its own step', () => {
    const base = scene({ rest: { every: HOUR }, restCondition: weary, flows: [flow(1, ['ash'], true)] });
    const plain = planOf(stepPlan(base, advance({ from: 3000, to: 3600, command: 'moveOn', title: 'Moved to 7' })));
    expect(plain.rest?.nextDue).toEqual({ at: 6600, unit: 'turn', number: 12 });
    const crossed = planOf(stepPlan(base, advance({ from: 3000, to: 3600, command: 'moveOn', title: 'Moved to 7', method: wilderness })));
    expect(crossed.rest?.nextDue).toEqual({ at: 6600, unit: 'day', number: 2 });
  });

  // Purpose: Move on applies no camps and starts no travel days (dec-4), even across a new day.
  it('Move on closes no camps and reads no travel days', () => {
    const plan = planOf(stepPlan(scene({ mode: wilderness, openCamps: [camp('camp-1', 1, 0)] }), advance({ from: 0, to: DAY, command: 'moveOn', title: 'Moved to 7' })));
    expect(plan.camps).toEqual([]);
    expect(plan.readsTravelDays).toBe(false);
  });

  // Purpose: in a mode whose step is a part of the day (6a), the switches turn off at the morning part, not at midnight,
  // and Next part of day starts no travel days.
  it('a part-of-day mode resets the town switches at the morning, not at midnight', () => {
    const on = scene({ mode: town, morningMode: town, switches: { outDay: true, activeNight: false } });
    const pastMidnight = planOf(stepPlan(on, advance({ from: 20 * HOUR, to: 28 * HOUR, command: 'partOfDay', title: 'Next part of day' })));
    expect(pastMidnight.town).toBeNull();
    const morning = planOf(stepPlan(on, advance({ from: 22 * HOUR, to: 30 * HOUR, command: 'partOfDay', title: 'Next part of day' })));
    expect(morning.town?.name).toBe('Out and about ended, morning');
    expect(morning.readsTravelDays).toBe(false);
  });
});

describe('the step plan: the town step', () => {
  // Purpose: the town's step into the morning with a switch on turns it off, with the card's line; with both off, nothing.
  it('steps into the morning and resets a switch that is on', () => {
    const on = stepPlan(scene({ mode: null, morningMode: town, switches: { outDay: true, activeNight: false } }), { kind: 'town', from: 22 * HOUR, mode: town });
    expect(on).toMatchObject({ command: 'partOfDay', from: 22 * HOUR, to: 30 * HOUR, seconds: 8 * HOUR, words: 'Morning' });
    expect(on?.town).toMatchObject({ key: `town:${30 * HOUR}`, group: 'gm', decision: 'info', name: 'Out and about ended, morning' });
    const off = stepPlan(scene({ mode: null, morningMode: town, switches: { outDay: false, activeNight: false } }), { kind: 'town', from: 22 * HOUR, mode: town });
    expect(off?.town).toBeNull();
    expect(off?.words).toBe('Morning');
  });

  // Purpose: a town mode whose step is not a part of the day moves by its step and names the time reached.
  it('a town mode stepping by turns says the time reached', () => {
    const plan = stepPlan(scene({ mode: null, morningMode: dungeon }), { kind: 'town', from: 0, mode: dungeon });
    expect(plan?.command).toBe('advance');
    expect(plan?.seconds).toBe(600);
  });
});

describe("the step plan: a group's night (SB26)", () => {
  const night = (over: Partial<NightStep> = {}): NightStep => ({ kind: 'night', expedition: trip, from: 21 * HOUR, to: 30 * HOUR, schedules: [], info: new Map(), groups: [1], asleep: new Set([1]), summary: null, ...over });
  const tithe = { id: 'tithe', name: 'Lantern tithe', kind: 'reminder' as const, anchor: 0, interval: DAY };
  const prowl = { id: 'prowl', name: 'Prowlers', kind: 'check' as const, anchor: 0, interval: HOUR, encounterCheck: true };
  /** Nine hours of a fen with a check in every two turns. */
  const fen = readExploration([{ id: 'r', name: 'R', exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [{ id: 'wander', name: 'Bog lurkers', icon: 'encounter', kind: 'check', checkId: 'lurk' }], checks: [{ id: 'lurk', name: 'Bog lurkers', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } }] }] } }]);
  const passed = (mode: Mode) => advanceSeconds({ rules: { ...fen, modes: [mode] }, mode, units, startedAt: 0, now: 21 * HOUR, reminders: [tithe, prowl] }, 9 * HOUR);

  // Purpose: the night is one move to its end, and the next rest is counted from the morning, not from the evening.
  it('moves to its end, and counts the next rest from the morning', () => {
    expect(stepPlan(scene({ rest: { every: HOUR } }), night())).toEqual({ to: 30 * HOUR, seconds: 9 * HOUR, nextDue: { at: 31 * HOUR, unit: 'turn', number: 187 }, readsTravelDays: false, town: null, lines: [] });
    // A way of exploring with no rest rule has no next rest.
    expect(stepPlan(scene(), night()).nextDue).toBeNull();
  });

  // Purpose: another group's turns may have moved the clock to the night's end already; the morning still counts the rest.
  it('moves no time where the clock is at its end already', () => {
    expect(stepPlan(scene({ rest: { every: HOUR } }), night({ from: 30 * HOUR }))).toMatchObject({ seconds: 0, nextDue: { at: 31 * HOUR }, town: null, lines: [] });
  });

  // Purpose (nrs-3): the night had its own check, so no encounter check falls due on the way; a reminder does.
  it('puts the reminders on the card, and no encounter check', () => {
    const dam = { ...prowl, id: 'dam', name: 'Look at the dam', interval: DAY, encounterCheck: false };
    const step = night({ schedules: [tithe, prowl, dam], summary: passed(fen.modes[0]!) });
    expect(stepPlan(scene(), step).lines.map((l) => l.name)).toEqual(['Lantern tithe', 'Look at the dam']);
    // Two groups, and both asleep: the GM's check of the dam is still the GM's.
    expect(stepPlan(scene(), { ...step, groups: [1, 2], asleep: new Set([1, 2]) }).lines.map((l) => l.name)).toEqual(['Lantern tithe', 'Look at the dam']);
  });

  // Purpose (SB26, "its own checks fall due"): the morning of one group passes hours for a group that is awake too, and
  // that group has the checks of them that Advance time finds: the setting's, or the GM's own where the setting has none.
  // The sleepers have none.
  it('gives a group that is awake its own checks of the hours that pass', () => {
    const checks = (mode: Mode) => stepPlan(scene({ mode }), night({ schedules: [tithe, prowl], groups: [1, 2], asleep: new Set([1]), summary: passed(mode) })).lines.map((l) => [l.name, l.count]);
    expect(checks(fen.modes[0]!)).toEqual([['Bog lurkers, Group 2', 27], ['Lantern tithe', 1]]);
    expect(checks(dungeon)).toEqual(expect.arrayContaining([['Lantern tithe', 1], ['Prowlers, Group 2', 9]]));
  });

  // Purpose (SB26): in a way of exploring that goes by days a night is not the rest day, so the morning names no new due
  // point for it.
  it('is not the rest day outdoors', () => {
    expect(stepPlan(scene({ mode: wilderness, morningMode: wilderness, rest: { every: 6 * DAY } }), night()).nextDue).toBeNull();
  });

  // Purpose: a morning reached by a night is a morning: the town switches turn off, and in a way of exploring that goes
  // by days the new day's travel starts.
  it('starts the new day as any move past the morning does', () => {
    const plan = stepPlan(scene({ mode: wilderness, morningMode: wilderness, switches: { outDay: true, activeNight: false } }), night());
    expect(plan.readsTravelDays).toBe(true);
    expect(plan.town?.name).toBe('Out and about ended, morning');
  });
});

describe('the step plan: a downtime jump', () => {
  // Purpose: a jump past one morning, or past three, turns the switches off once (ap5-6, sw-3).
  it('a downtime jump past one or three mornings resets the switches once', () => {
    const on = scene({ mode: null, morningMode: null, switches: { outDay: true, activeNight: false } });
    const one = stepPlan(on, { kind: 'downtime', from: 12 * HOUR, seconds: DAY, words: '1 day', schedules: [], info: new Map() });
    expect(one?.town?.name).toBe('Out and about ended, morning');
    expect(one?.to).toBe(36 * HOUR);
    const three = stepPlan(on, { kind: 'downtime', from: 12 * HOUR, seconds: 3 * DAY, words: '3 days', schedules: [], info: new Map() });
    expect(three?.town?.key).toBe(`town:${84 * HOUR}`);
    // Within the same day, nothing resets.
    expect(stepPlan(on, { kind: 'downtime', from: 12 * HOUR, seconds: HOUR, words: '1 hour', schedules: [], info: new Map() })?.town).toBeNull();
  });

  // Purpose: the jump's toast and card title read as today, and the reminders that fell due in the gap go on the card.
  it('names the jump and puts the reminders that fell due on the card', () => {
    const jump = stepPlan(scene(), { kind: 'downtime', from: 0, seconds: 3 * DAY, words: '3 days', schedules: [{ id: 'tithe', name: 'Lantern tithe', kind: 'reminder', anchor: 0, interval: DAY }], info: new Map() });
    expect(jump?.toast).toBe('3 days passed');
    expect(jump?.title).toBe('3 days');
    expect(jump?.lines.map((l) => [l.name, l.count])).toEqual([['Lantern tithe', 3]]);
    const to = stepPlan(scene(), { kind: 'downtime', from: 0, seconds: DAY, words: 'to the first of Thaw', schedules: [], info: new Map() });
    expect(to?.toast).toBe('Moved on to the first of Thaw');
    expect(to?.title).toBe('To the first of Thaw');
    expect(to?.lines).toEqual([]);
    // A jump of nothing is no step.
    expect(stepPlan(scene(), { kind: 'downtime', from: 0, seconds: 0, words: '0 days', schedules: [], info: new Map() })).toBeNull();
  });
});
