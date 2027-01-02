// What happens when time moves on (docs/specs/scene-advance.md, SA2; #1640), with no screen: each kind of step asked of
// the module on the stand-in database (src/testing/stepAsk.ts, the worlds of stepWorlds.ts). A case names a step and
// checks what came back and what the database holds. The order rules are in stepAdvanceOrder.test.ts, the words alone in
// stepSaid.test.ts; the same steps through the whole Scene are the map of effects (src/app/sceneAdvance*.test.tsx).
// Invented names only (hard rule 2). In plain words:
//   1. Next turn: the clock on and no toast (pts-14), whatever it brings; one Undo puts the clock back.
//   2. Advance by: what fell due is given for the card, and the toast doesn't say "nothing due".
//   3. The next part of the day in a town: a morning turns the town's switches off, with a line for the card.
//   4. Move on: the place, the way and what follows; its own check for the card; the treasure counted at a settlement.
//   5. A Move on into another way of exploring, and 6. through a locked door, say so; one Undo puts back all of it.
//   7. A new day starts the travel day with the clock; 11. in a split party, one for each group.
//   8. The night check stops the step until it is asked or answered.
//   9. The Undo of the season saved for the step follows the clock's.
//  10. The compact strip counts what came due in its toast.
//  12. A refusal moves nothing, puts nothing on the card and counts nothing.
//  13. The morning after a camp gives back the spells of whoever slept well, in the same move; one Undo takes them again.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { stepAsker, type Stepped } from '../../testing/stepAsk.ts';
import { chalice, DAY, drownedMill, fenRules, fenTrekRules, firstDay, stepTable, TURN, underWay, type StepTable } from '../../testing/stepWorlds.ts';
import { campSleep, openCamp } from './campPlay.ts';
import { recordCheck } from './reminderPlay.ts';
import { advanceStep, type MoveOnStep, type StepAdvanced } from './stepAdvance.ts';

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});

/** An expedition under way in this way of exploring of the Fen Rules. */
async function fenTable(mode: string): Promise<StepTable> {
  const t = stepTable(world);
  fenRules(world, t);
  await underWay(world, t, mode);
  return t;
}

/** The party on the Fen trek (days), each group's first travel day started. */
async function trekTable(split = false): Promise<StepTable> {
  const t = stepTable(world, { split });
  fenTrekRules(world, t);
  await underWay(world, t, 'fen-trek');
  await firstDay(world, t, split ? [1, 2] : [1]);
  return t;
}

/** The party in the Mill Hall, Wren carrying the silver chalice. */
async function inTheHall(): Promise<StepTable> {
  const t = stepTable(world);
  fenRules(world, t);
  chalice(world, t);
  drownedMill(world, t, await underWay(world, t, 'creep'));
  return t;
}

const moveTo = (place: string, over: Partial<MoveOnStep> = {}): { moveOn: MoveOnStep } => ({
  moveOn: { group: 1, placeId: `place-${place}`, turns: 1, way: { by: 'walk', name: 'Walk' }, throughCheck: null, intoNone: false, hexTables: null, method: null, opens: null, ask: null, line: 'Walk, 1 turn. Then Lurkers, 1 in 6.', ...over },
});

type Moved = Extract<StepAdvanced, { result: 'moved' }>;
function movedBy({ got }: Stepped): Moved {
  if (got.result !== 'moved') throw new Error(`expected a move, got ${got.result}`);
  return got;
}
const names = (step: Stepped) => movedBy(step).lines.map((l) => l.name);
const treasureCounts = () => world.tables.party_xp_lines.filter((l) => !l.undone).map((l) => [l.what, l.amount]);
/** Lets the count, which no step waits for, come to its end. */
const settled = () => new Promise((done) => setTimeout(done, 50));

describe('a step within a day', () => {
  // Purpose 1.
  it('Next turn: the clock one turn on and no toast; its Undo puts the clock back', async () => {
    const t = await fenTable('creep');
    const s = stepAsker(world, t);
    const step = await s.ask();
    expect(step.did).toEqual(['sending', 'send time.advance', 'saved time.advance']);
    expect(step.got).toMatchObject({ result: 'moved', at: TURN, lines: [], notes: '', townOff: false, rested: false, toasts: [], undo: { thenSeason: false } });
    expect(t.clock()).toBe(TURN);
    expect(world.tables.events.filter((e) => e.target_table === 'campaign_clocks').map((e) => e.type)).toEqual(['time.advance']);
    expect(await s.undo(movedBy(step).undo)).toMatchObject({ result: 'undone', stays: null });
    expect(t.clock()).toBe(0);
  });

  // Purpose 1 (the card): a check that falls due is given for the card, not said in a toast; it stays there next turn.
  it('Next turn that brings a check gives it for the card and says nothing', async () => {
    const s = stepAsker(world, await fenTable('creep'));
    await s.ask();
    const second = await s.ask();
    expect([names(second), movedBy(second).toasts]).toEqual([['Lurkers'], []]);
    const third = await s.ask();
    expect([names(third), movedBy(third).toasts, s.card()]).toEqual([[], [], ['Lurkers']]);
  });

  // Purpose 2 (the card): what already waits on the card keeps the toast from saying "nothing due".
  it('Advance by with a check still on the card does not say nothing due', async () => {
    const s = stepAsker(world, await fenTable('creep'));
    const tenMinutes = { step: 'advanceBy', by: { value: 10, unit: 'minute' }, title: '10 minutes' } as const;
    expect(movedBy(await s.ask(tenMinutes)).toasts).toEqual([{ text: 'Turn 2, nothing due.', undo: true }]);
    expect(names(await s.ask(tenMinutes))).toEqual(['Lurkers']);
    const third = await s.ask(tenMinutes);
    expect(names(third)).toEqual([]);
    expect(movedBy(third).toasts).toEqual([{ text: 'Turn 4.', undo: true }]);
  });

  // Purpose 2.
  it('Advance by: the check that fell due is for the card and the toast names the step reached', async () => {
    const t = await fenTable('creep');
    const step = await stepAsker(world, t).ask({ step: 'advanceBy', by: { value: 20, unit: 'minute' }, title: '20 minutes' });
    expect(step.did).toEqual(['sending', 'send time.advanceBy', 'saved time.advanceBy']);
    expect(names(step)).toEqual(['Lurkers']);
    expect(movedBy(step).toasts).toEqual([{ text: 'Turn 3.', undo: true }]);
    expect(t.clock()).toBe(2 * TURN);
  });

  // Purpose 3.
  it('the next part of the day in a town: the morning turns Out and about off, with a line for the card', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    Object.assign(world.tables.campaigns[0]!, { out_day: true });
    world.tables.campaign_clocks[0]!.seconds = DAY;
    await underWay(world, t, 'town');
    const s = stepAsker(world, t);
    const step = await s.ask({ step: 'partOfDay' });
    expect(step.did).toEqual(['sending', 'send time.partOfDay', 'saved time.partOfDay']);
    expect(names(step)).toEqual(['Out and about ended, morning']);
    expect(movedBy(step)).toMatchObject({ townOff: true, toasts: [{ text: 'Morning.', undo: true }] });
    expect(world.tables.campaigns[0]!.out_day).toBe(false);
    await s.undo(movedBy(step).undo);
    expect([t.clock(), world.tables.campaigns[0]!.out_day]).toEqual([DAY, true]);
  });

  // Purpose 10.
  it('the compact strip: its Next turn keeps a toast, which counts what came due', async () => {
    const t = await fenTable('creep');
    const s = stepAsker(world, t);
    const compact = { over: { compact: true, popUps: false } };
    const first = await s.ask(compact);
    expect(movedBy(first).toasts).toEqual([{ text: 'Next turn, nothing due', undo: true }]);
    const second = await s.ask(compact);
    expect(movedBy(second).toasts).toEqual([{ text: 'Next turn, 1 thing on the card', undo: true }]);
    await s.undo(movedBy(second).undo);
    expect(t.clock()).toBe(TURN);
  });
});

describe('Move on', () => {
  const state = (t: StepTable) => ({
    clock: t.clock(),
    here: t.here(),
    mode: world.tables.expeditions[0]!.mode,
    open: world.tables.way_states.filter((w) => w.state === 'open' && !w.undone).map((w) => w.route_entry_id),
  });
  const BEFORE = { clock: 0, here: 'place-hall', mode: 'creep', open: [] };

  // Purpose 4.
  it('into a settlement: the move and its check, the toast with the way under it, and the treasure counted once', async () => {
    const t = await inTheHall();
    const s = stepAsker(world, t);
    const step = await s.ask({ step: moveTo('market'), by: { value: 1, unit: 'turn' }, title: 'Moved to The Eel Market' });
    expect(step.did).toEqual(['sending', 'send place.moveOn', 'saved place.moveOn']);
    expect(names(step)).toEqual(['Lurkers, now']);
    expect(movedBy(step).toasts).toEqual([{ text: 'Moved to The Eel Market.', detail: 'Walk, 1 turn. Then Lurkers, 1 in 6.', undo: true }]);
    expect(state(t)).toEqual({ ...BEFORE, clock: TURN, here: 'place-market' });
    await settled();
    expect(treasureCounts()).toEqual([['Silver chalice', 50]]);
    await s.undo(movedBy(step).undo);
    expect(state(t)).toEqual(BEFORE);
    expect(treasureCounts()).toEqual([['Silver chalice', 50]]);
  });

  // Purpose 4 (its check): into a place whose "none" is in force the move asks for no check; a crossing that passes a
  // place with its own check still asks, by the move's own name and with that place's chance.
  it('asks for no check into a "none" place, but still for the check of the place it passes', async () => {
    const t = await inTheHall();
    const quiet = await stepAsker(world, t).ask({ step: moveTo('vault', { intoNone: true }), by: { value: 1, unit: 'turn' }, title: 'Moved to The Vault' });
    expect(names(quiet)).toEqual([]);
    const lurkers = (await stepAsker(world, t).asking()).advance.scene.mode!.checks[0]!;
    const passing = { ...lurkers, name: 'Weir watch', chance: { ...lurkers.chance!, on: [1, 2, 3] } };
    const past = await stepAsker(world, t).ask({ step: moveTo('hall', { intoNone: true, throughCheck: passing }), by: { value: 1, unit: 'turn' }, title: 'Moved to The Mill Hall' });
    const [, now] = movedBy(past).lines;
    expect([now?.name, now?.check?.chance]).toEqual(['Lurkers, now', passing.chance]);
  });

  // Purpose 5.
  it('into another way of exploring: the toast names it, both checks are for the card, one Undo puts all back', async () => {
    const t = await inTheHall();
    const s = stepAsker(world, t);
    const step = await s.ask({ step: moveTo('landing', { turns: 2, method: { id: 'shore', name: 'Shore walk', area: 'The Shingle Beach' } }), by: { value: 2, unit: 'turn' }, title: 'Moved to The Landing' });
    expect(movedBy(step).toasts.map((toast) => toast.text)).toEqual(['Moved to The Landing. Now exploring by Shore walk.']);
    expect(names(step)).toEqual(['Lurkers', 'Lurkers, now']);
    expect(state(t)).toEqual({ ...BEFORE, clock: 2 * TURN, here: 'place-landing', mode: 'shore' });
    await s.undo(movedBy(step).undo);
    expect(state(t)).toEqual(BEFORE);
  });

  // Purpose 6.
  it('through a locked door: the toast says the door is open; one Undo locks it again', async () => {
    const t = await inTheHall();
    const s = stepAsker(world, t);
    const step = await s.ask({ step: moveTo('vault', { opens: { route: 'hall-vault', label: 'the vault door', words: 'The vault door is open.' } }), by: { value: 1, unit: 'turn' }, title: 'Moved to The Vault' });
    expect(movedBy(step).toasts.map((toast) => toast.text)).toEqual(['Moved to The Vault. The vault door is open.']);
    expect(state(t)).toEqual({ ...BEFORE, clock: TURN, here: 'place-vault', open: ['hall-vault'] });
    await s.undo(movedBy(step).undo);
    expect(state(t)).toEqual(BEFORE);
  });
});

describe('a step into a new day', () => {
  // Purpose 7.
  it('starts the travel day with the clock, with no toast; one Undo takes back both', async () => {
    const t = await trekTable();
    const s = stepAsker(world, t);
    const step = await s.ask();
    expect(step.did).toEqual(['sending', 'send time.advance', 'saved time.advance']);
    expect(names(step)).toEqual(['Weather', 'Going astray', 'Prowlers']);
    expect(movedBy(step).toasts).toEqual([]);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
    await s.undo(movedBy(step).undo);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });

  // Purpose 7 (nothing to work the day out from yet): the clock moves, no day starts with it, and nothing is said of it.
  it('moves the clock alone while the travel morning can’t be worked out yet', async () => {
    const t = await trekTable();
    const s = stepAsker(world, t);
    const { advance } = await s.asking();
    const step = await s.ask({ over: { handedIn: { ...advance.handedIn, travelMorning: null } } });
    expect(movedBy(step).toasts).toEqual([]);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 0']]);
  });

  // Purpose 7 (the days in words, where a step still has its toast): Advance by into the new day says the day's points.
  it('Advance by into a new day says the day it started', async () => {
    const step = await stepAsker(world, await trekTable()).ask({ step: 'advanceBy', by: { value: 1, unit: 'day' }, title: '1 day' });
    expect(movedBy(step).toasts).toEqual([{ text: 'Day 2, Leagues 12, 12 unused points lost', undo: true }]);
  });

  // Purpose 11.
  it('in a split party: a check and a day for each group; one Undo takes back both days', async () => {
    const t = await trekTable(true);
    const s = stepAsker(world, t);
    const step = await s.ask();
    expect(names(step)).toEqual(['Weather', 'Going astray, Group 1', 'Going astray, Group 2', 'Prowlers, Group 1', 'Prowlers, Group 2']);
    expect(t.travelDays()).toEqual(['1: 1', '2: 1']);
    await s.undo(movedBy(step).undo);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0', '2: 0']]);
  });

  // Purpose 11 (a toast each, where a step still has its toast): the Undo on the last alone.
  it('Advance by in a split party says a day for each group, the Undo on the last', async () => {
    const step = await stepAsker(world, await trekTable(true)).ask({ step: 'advanceBy', by: { value: 1, unit: 'day' }, title: '1 day' });
    const day = 'Day 2, Leagues 12, 12 unused points lost';
    expect(movedBy(step).toasts).toEqual([{ text: day, undo: false }, { text: day, undo: true }]);
  });

  // Purpose 9.
  it('with the season just saved: Next day says nothing, and the season’s Undo follows the clock’s', async () => {
    const t = await fenTable('wade');
    const step = await stepAsker(world, t).ask({ season: { id: 'summer', words: 'Today is 1 Highsun (summer)' } });
    expect(movedBy(step)).toMatchObject({ toasts: [], undo: { thenSeason: true } });
    expect(t.clock()).toBe(DAY);
  });
});

describe('the night check', () => {
  const registry = createAppRegistry();
  /** The party on the Fen trek, the evening's camp made. */
  async function inCamp(): Promise<StepTable> {
    const t = await trekTable();
    world.signInAs(t.gm);
    const made = await runCommand(registry, world.db, t.user, openCamp, { target: { campaignId: t.campaign, group: 1, mine: false }, day: 0 });
    if (!made.ok) throw new Error(made.message);
    return t;
  }

  // Purpose 8.
  it('stops the step with its line, nothing sent; the same step again goes on, without the check twice', async () => {
    const t = await inCamp();
    const s = stepAsker(world, t);
    const stop = await s.ask();
    expect(stop.did).toEqual([]);
    expect(stop.got).toMatchObject({ result: 'stopped', toast: 'The night check first, then Next day again', lines: [{ name: 'Prowlers' }] });
    expect(t.clock()).toBe(0);
    const again = await s.ask();
    expect(names(again)).toEqual(['Weather', 'Going astray', "Camp, didn't eat: Ash, Wren"]);
    expect(s.card()).toEqual(['Prowlers', 'Weather', 'Going astray', "Camp, didn't eat: Ash, Wren"]);
    expect(t.clock()).toBe(DAY);
  });

  // Purpose 8 (another device): a check recorded since the camp was made counts, though this device asked nothing.
  it('already answered on another device: the step goes on at once', async () => {
    const t = await inCamp();
    const answered = await runCommand(registry, world.db, t.user, recordCheck, { campaignId: t.campaign, record: { checkKey: 'check:mode:fen-prowl', name: 'Prowlers', source: 'mode', outcome: 'miss', modifiers: [] } });
    expect(answered.ok).toBe(true);
    const step = await stepAsker(world, t).ask();
    expect(step.got.result).toBe('moved');
    expect(t.clock()).toBe(DAY);
  });

  /** Both have one spell ready, cast today; the night check is answered, so the next step goes on. */
  async function castInCamp(outcome: 'hit' | 'miss', slept: Record<string, 'good' | 'bad'> = {}): Promise<StepTable> {
    const t = await inCamp();
    for (const who of [t.wren, t.ash]) {
      world.tables.character_play.push({ actor_id: who, campaign_id: t.campaign, pins: [], prepared: [{ spell: 'mire-lamp', level: 1 }], chosen: null, uses_spent: {}, spells_cast: { '1:mire-lamp': 1 }, ac_override: null, form_id: null, rested_once: true });
    }
    const camp = world.tables.camps[0]!.id as string;
    for (const [id, how] of Object.entries(slept)) {
      const said = await runCommand(registry, world.db, t.user, campSleep, { campId: camp, actor: { campaignId: t.campaign, id: id === 'wren' ? t.wren : t.ash, ownerUserId: null }, outcome: how });
      expect(said.ok).toBe(true);
    }
    await runCommand(registry, world.db, t.user, recordCheck, { campaignId: t.campaign, record: { checkKey: 'check:mode:fen-prowl', name: 'Prowlers', source: 'mode', outcome, modifiers: [] } });
    return t;
  }
  const spent = (t: StepTable) => [t.wren, t.ash].map((who) => Object.keys(world.tables.character_play.find((p) => p.actor_id === who)!.spells_cast as object).length);

  // Purpose 13: a quiet night in camp gives spells back to everyone but those marked Slept badly; an encounter in the
  // night leaves them to those marked Slept well (nrs-2).
  it.each([
    ['a quiet night, nobody marked', 'miss', {}, [0, 0]],
    ['a quiet night, Ash marked Slept badly', 'miss', { ash: 'bad' }, [0, 1]],
    ['an encounter, nobody marked', 'hit', {}, [1, 1]],
    ['an encounter, Ash marked Slept well', 'hit', { ash: 'good' }, [1, 0]],
  ] as const)('the morning after a camp gives the spells back: %s', async (_what, outcome, slept, left) => {
    const t = await castInCamp(outcome, slept);
    const s = stepAsker(world, t);
    const step = await s.ask();
    expect([t.clock(), spent(t)]).toEqual([DAY, left]);
    await s.undo(movedBy(step).undo);
    expect([t.clock(), spent(t)]).toEqual([0, [1, 1]]);
  });

  // Purpose 13: an encounter in the night that can't be read must not pass for a quiet night.
  it('the night’s checks not read: refused before anything is sent, and the clock stays', async () => {
    const t = await castInCamp('hit');
    const s = stepAsker(world, t);
    const from = world.db.from.bind(world.db);
    const failing = { select: () => failing, eq: () => failing, order: () => failing, limit: () => Promise.resolve({ data: null, error: { message: 'offline' } }) };
    const { advance } = await s.asking();
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'check_results' ? failing : from(table as 'check_results'))) as typeof from);
    expect(await advanceStep(advance)).toEqual({ result: 'refused', words: 'The camp is not read yet.' });
    expect([t.clock(), spent(t)]).toEqual([0, [1, 1]]);
  });

  // Purpose 13: unread, the day would pass and the spells be lost unsaid.
  it('the party not read for the morning: refused, and the clock stays', async () => {
    const t = await castInCamp('miss');
    const s = stepAsker(world, t);
    const { advance } = await s.asking();
    const step = await s.ask({ over: { handedIn: { ...advance.handedIn, campMorning: () => Promise.resolve(null) } } });
    expect(step.did).toEqual(['sending', 'send time.advance', 'refused time.advance: The camp is not read yet.']);
    expect([t.clock(), spent(t)]).toEqual([0, [1, 1]]);
  });
});

describe('a refusal', () => {
  // Purpose 12: the clock, the expedition or the mode's step not read: the reason, and nothing sent.
  it.each([
    ['the clock is not read', { clock: null }],
    ['no expedition is read', { expedition: null }],
    ['the step can’t be read', { summary: null }],
  ])('%s: refused with the reason handed in, and nothing is sent', async (_what, over) => {
    const t = await fenTable('creep');
    const step = await stepAsker(world, t).ask({ over });
    expect(step).toEqual({ got: { result: 'refused', words: 'The step is not read yet.' }, did: [] });
    expect(t.clock()).toBe(0);
  });

  // Purpose 12: another device moved the clock since; the caller's own run says why, so no words come back.
  it('from an old clock: refused, with the clock as the other device left it', async () => {
    const t = await fenTable('creep');
    const { advance } = await stepAsker(world, t).asking();
    Object.assign(world.tables.campaign_clocks[0]!, { seconds: 2 * TURN, version: 9 });
    const step = await stepAsker(world, t).ask({ over: { clock: advance.clock } });
    expect(step.got).toEqual({ result: 'refused', words: null });
    expect(step.did.at(-1)).toBe("refused time.advance: That's changed since. Here's the latest.");
    expect(t.clock()).toBe(2 * TURN);
  });

  // Purpose 12: a refused Move on into a settlement counts no treasure.
  it('a refused Move on leaves the party where it was and counts no treasure', async () => {
    const t = await inTheHall();
    const { advance } = await stepAsker(world, t).asking();
    Object.assign(world.tables.campaign_clocks[0]!, { seconds: 2 * TURN, version: 9 });
    const step = await stepAsker(world, t).ask({ step: moveTo('market'), by: { value: 1, unit: 'turn' }, title: 'Moved to The Eel Market', over: { clock: advance.clock } });
    expect(step.got).toEqual({ result: 'refused', words: null });
    await settled();
    expect([t.here(), treasureCounts()]).toEqual(['place-hall', []]);
  });
});
