// @vitest-environment jsdom
// The groups "Camp and rest", "Status" and "Other" of docs/specs/device-copy.md, The taps (DC8, #894): each tap's
// prediction on the players' Scene's slice and its Undo, and the taps through the queue on a stand-in database whose
// calls the test answers by hand (agreed, refused, no answer). Invented names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, type StoreAnswer } from '../../core/campaignStore.ts';
import { lastWentBack, NO_ANSWER, showUndo, TAP_LIMIT, waitingSince } from '../../core/commandQueue.ts';
import { createRegistry, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { CampEntry } from '../../modules/expedition/camp.ts';
import { campEntryKey, campSleep, eatAtCamp, setCampWatches, addCampFuel, type CampRow } from '../../modules/expedition/campPlay.ts';
import { marchingKey, setMarchingOrder, type MarchingOrder } from '../../modules/expedition/marchingPlay.ts';
import { answerGroupRest, answerRest } from '../../modules/expedition/restFlow.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { chooseRest, removeStatus, statusKey, stepStatus, type CharacterRest, type CharacterStatus } from '../../modules/expedition/statusPlay.ts';
import { readMessages, type Message } from '../../modules/messages/messages.ts';
import { predictedTaps, registerStorePredictions, SCENE_SLICE, storeMapping } from '../storePredictions.ts';
import { group } from './campRestStatus.ts';

const CAMPAIGN = 'camp-marsh';
const tam: CurrentUser = { id: 'tam', roles: { [CAMPAIGN]: 'player' } };
const wren = { id: 'wren', campaignId: CAMPAIGN, ownerUserId: 'tam' };
const finds = () => null;

const campRow = { id: 'camp-1', campaignId: CAMPAIGN, expeditionId: 'trip-1', group: 1, day: 2, quick: false, fireTypeId: null, fireName: null, fuelItem: 'reed-bundle', appliedAt: null, createdBy: null } as CampRow;

function status(id: string, more: Partial<CharacterStatus> = {}): CharacterStatus {
  return { id, campaignId: CAMPAIGN, actorId: 'wren', name: 'Soaked', conditionId: null, icon: null, stacks: 1, stacking: false, levels: null, level: null, source: 'typed', note: null, startedAt: 0, endsAt: null, totalSeconds: null, unit: null, secret: false, version: 3, ...more } as CharacterStatus;
}

function rest(actorId: string, more: Partial<CharacterRest> = {}): CharacterRest {
  return { id: `rest-${actorId}`, actorId, campaignId: CAMPAIGN, chosenAt: null, restedAt: null, pushingAt: null, pushedOnAt: null, periodFrom: null, calledAt: null, calledBy: null, version: 1, ...more };
}

const order = (rows: string[][], more: Partial<MarchingOrder> = {}): MarchingOrder => ({ id: 'order-1', campaignId: CAMPAIGN, group: 1, rows, presets: [], lastPreset: 'Reed line', locked: false, version: 4, ...more });
const message = (id: string, readAt: string | null = null) => ({ id, readAt }) as Message;

/** A players' Scene slice with a time part and a shared part, as the store would hold it. */
function scene(parts: { entries?: CampEntry[]; statuses?: CharacterStatus[]; rests?: CharacterRest[]; orders?: MarchingOrder[]; messages?: Message[]; now?: number } = {}): PlayersScene {
  return {
    time: {
      scene: { clock: { id: 'clock', campaignId: CAMPAIGN, seconds: parts.now ?? 3600, version: 1 }, session: null, expedition: null, seasonNotNow: false },
      camps: [{ camp: campRow, entries: parts.entries ?? [] }],
      statuses: parts.statuses ?? [],
      rests: parts.rests ?? [],
    },
    shared: { marchingOrders: parts.orders ?? [], messages: parts.messages ?? [], finds },
  } as unknown as PlayersScene;
}

/** Makes a command's declared change on a Scene value, as the queue would at the tap. */
function predict<I>(command: { change?: (input: I) => Parameters<typeof storeMapping.slices>[0] | null }, input: I, value: PlayersScene): PlayersScene {
  const change = command.change!(input)!;
  const slices = storeMapping.slices(change);
  expect(slices.map((s) => s.screen)).toEqual([SCENE_SLICE]);
  return slices[0]!.apply(value) as PlayersScene;
}

/** Makes a command's Undo on `now`, from the Scene before the tap (`was`). */
function undo<I>(command: { change?: (input: I) => Parameters<typeof storeMapping.slices>[0] | null }, input: I, was: PlayersScene, now: PlayersScene): PlayersScene {
  const slices = storeMapping.undo!(command.change!(input)!, new Map([[SCENE_SLICE, was]]))!;
  return slices.reduce((value, s) => s.apply(value) as PlayersScene, now as unknown) as PlayersScene;
}

const entriesOf = (value: PlayersScene) => value.time!.camps[0]!.entries;

describe('the camp, rest, status and other taps in the registry (DC8, #894)', () => {
  it("names each of the group's commands once, and leaves status.add as before", () => {
    // Purpose: the taps are gathered from their one file; status.add (the GM's only, off the store) is not.
    const names = ['camp.eat', 'camp.fuel', 'camp.sleep', 'camp.watches', 'status.remove', 'status.step', 'rest.choose', 'rest.answer', 'rest.answerGroup', 'marching.set', 'message.read'];
    expect(Object.keys(group).sort()).toEqual([...names].sort());
    for (const name of names) expect(predictedTaps.get(name)).toBe(group[name]);
    expect(predictedTaps.has('status.add')).toBe(false);
  });
});

describe('camp taps shown at once', () => {
  const actor = { campaignId: CAMPAIGN, id: 'wren', ownerUserId: 'tam' };

  it('adds the meal at the clock now, from the pot or from a line, with nothing the database works out from the line', () => {
    // Purpose: a meal shows at the tap; the food's name and kind from the line wait for the read.
    const fromPot = entriesOf(predict(eatAtCamp, { campId: 'camp-1', actor, fromPot: true }, scene()));
    expect(fromPot).toEqual([expect.objectContaining({ kind: 'meal', actorId: 'wren', qty: 1, at: 3600, fromPot: true, foodKind: 'cooked', lineId: null })]);
    const fromLine = entriesOf(predict(eatAtCamp, { campId: 'camp-1', actor, fromPot: false, lineId: 'line-eel' }, scene()));
    expect(fromLine).toEqual([expect.objectContaining({ kind: 'meal', lineId: 'line-eel', foodName: null, foodKind: null, fromPot: false })]);
    expect(eatAtCamp.change!({ campId: 'camp-1', actor, fromPot: true })!.values).toEqual([campEntryKey('camp-1', 'meal', 'wren')]);
  });

  it("adds firewood burning qty × each bundle's seconds, the watches, and a night's sleep", () => {
    // Purpose: each camp entry carries exactly what its tap says.
    expect(entriesOf(predict(addCampFuel, { campId: 'camp-1', actor, lineId: 'line-reeds', qty: 3, secondsEach: 1200 }, scene()))).toEqual([
      expect.objectContaining({ kind: 'fuel', qty: 3, seconds: 3600, lineId: 'line-reeds' }),
    ]);
    const watches = [['wren'], ['tam-two', 'osk']];
    expect(entriesOf(predict(setCampWatches, { campId: 'camp-1', actor, watches }, scene()))).toEqual([expect.objectContaining({ kind: 'watches', watches })]);
    expect(entriesOf(predict(campSleep, { campId: 'camp-1', actor, outcome: 'good', roll: ' 14 ' }, scene()))).toEqual([
      expect.objectContaining({ kind: 'sleep', outcome: 'good', detail: [{ name: '', qty: 0, difficulty: null, roll: '14' }] }),
    ]);
  });

  it('shows nothing on a camp the slice does not hold, or with no time part', () => {
    // Purpose: a tap on another group's camp, or on the GM's view as a player, leaves the slice as it is.
    const value = scene();
    expect(predict(eatAtCamp, { campId: 'camp-9', actor, fromPot: true }, value)).toBe(value);
    const none = { time: null, shared: null } as unknown as PlayersScene;
    expect(predict(eatAtCamp, { campId: 'camp-1', actor, fromPot: true }, none)).toBe(none);
  });

  it("takes the tap's entry off again at its Undo, under its stand-in id or the database's, and leaves the rest", () => {
    // Purpose: the Undo removes only entries of that camp, kind and character the slice did not hold before the tap.
    const old = { id: 'entry-old', campId: 'camp-1', kind: 'meal', actorId: 'osk' } as CampEntry;
    const was = scene({ entries: [old] });
    const input = { campId: 'camp-1', actor, fromPot: true };
    const shown = predict(eatAtCamp, input, was);
    expect(entriesOf(undo(eatAtCamp, input, was, shown))).toEqual([old]);
    const read = scene({ entries: [old, { id: 'entry-new', campId: 'camp-1', kind: 'meal', actorId: 'wren' } as CampEntry, { id: 'entry-fuel', campId: 'camp-1', kind: 'fuel', actorId: 'wren' } as CampEntry] });
    expect(entriesOf(undo(eatAtCamp, input, was, read)).map((e) => e.id)).toEqual(['entry-old', 'entry-fuel']);
  });

  it("gives each of two taps before a read its own stand-in id, and the second's Undo leaves the first's entry (review B6)", () => {
    // Purpose: two meals of one character at one camp show as two entries; the second's Undo takes only its own off.
    const input = { campId: 'camp-1', actor, fromPot: true };
    const first = predict(eatAtCamp, input, scene());
    const second = predict(eatAtCamp, input, first);
    const ids = entriesOf(second).map((e) => e.id);
    expect(new Set(ids).size).toBe(2);
    expect(entriesOf(undo(eatAtCamp, input, first, second)).map((e) => e.id)).toEqual([ids[0]]);
  });
});

describe('status taps shown at once', () => {
  const levels = [
    { id: 'l1', name: 'Chilled' },
    { id: 'l2', name: 'Numb' },
  ];

  it('ends a status at Remove, and reads its version from the Scene', () => {
    // Purpose: Remove takes the status off at once; a queued tap on it sends the version taken at send time.
    const value = scene({ statuses: [status('s-1'), status('s-2')] });
    const input = { character: wren, status: status('s-1') };
    expect(predict(removeStatus, input, value).time!.statuses.map((s) => s.id)).toEqual(['s-2']);
    const change = removeStatus.change!(input)!;
    expect(change).toMatchObject({ values: [statusKey('s-1')], versioned: 's-1' });
    expect(storeMapping.version(change)!.read(value)).toBe(3);
    expect(storeMapping.row!(change)).toEqual({ table: 'character_statuses', id: 's-1' });
  });

  it('steps a level up or down, ends it from its first level, and shows nothing past its last', () => {
    // Purpose: a step changes only the level the tap sets; the database's refusal at the top is not guessed at.
    const at = (level: number) => scene({ statuses: [status('s-1', { levels, level })] });
    const step = (level: number, by: 1 | -1) => predict(stepStatus, { character: wren, status: status('s-1', { levels, level }), step: by }, at(level));
    expect(step(0, 1).time!.statuses[0]!.level).toBe(1);
    expect(step(1, -1).time!.statuses[0]!.level).toBe(0);
    expect(step(0, -1).time!.statuses).toEqual([]);
    const top = at(1);
    expect(predict(stepStatus, { character: wren, status: status('s-1', { levels, level: 1 }), step: 1 }, top)).toBe(top);
  });

  it('puts the level back, or the ended status back in its place, at its Undo', () => {
    // Purpose: the Undo puts back what the tap set, as the slice held it before.
    const was = scene({ statuses: [status('s-1', { levels, level: 0 }), status('s-2')] });
    const up = { character: wren, status: status('s-1', { levels, level: 0 }), step: 1 as const };
    expect(undo(stepStatus, up, was, predict(stepStatus, up, was)).time!.statuses.map((s) => [s.id, s.level])).toEqual([
      ['s-1', 0],
      ['s-2', null],
    ]);
    const off = { character: wren, status: status('s-1', { levels, level: 0 }) };
    expect(undo(removeStatus, off, was, predict(removeStatus, off, was)).time!.statuses.map((s) => s.id)).toEqual(['s-1', 's-2']);
  });
});

describe('rest taps shown at once', () => {
  const characters = [wren, { ...wren, id: 'osk' }];

  it("puts the caller's one answer on every row of the group and no other's, and its Undo takes it off (SB11, #1684)", () => {
    // Purpose: one tap answers for the whole group at once, hirelings too; without the members it waits for the database.
    const was = scene({ rests: [rest('wren'), rest('osk', { pushingAt: 100 }), rest('fen')] });
    const target = { campaignId: CAMPAIGN, group: 1, caller: null, members: ['wren', 'osk'] };
    const input = { target, answer: 'rest' as const };
    const shown = predict(answerGroupRest, input, was);
    const times = (value: PlayersScene) => value.time!.rests.map((r) => [r.actorId, r.chosenAt, r.pushingAt]);
    expect(times(shown)).toEqual([
      ['wren', 3600, null],
      ['osk', 3600, null],
      ['fen', null, null],
    ]);
    expect(times(undo(answerGroupRest, input, was, shown))).toEqual(times(was));
    expect(answerGroupRest.change!({ target: { ...target, members: undefined }, answer: 'rest' })).toBeNull();
  });

  it('answers Rest, Push on and Wait as the database writes them, at the clock now', () => {
    // Purpose: each answer sets or clears the two times only where it changes something.
    const value = scene({ rests: [rest('wren'), rest('osk', { pushingAt: 100 }), rest('fen')] });
    const answer = (a: 'rest' | 'push' | 'wait') => predict(answerRest, { target: { campaignId: CAMPAIGN, characters }, answer: a }, value).time!.rests;
    expect(answer('rest').map((r) => [r.actorId, r.chosenAt, r.pushingAt])).toEqual([
      ['wren', 3600, null],
      ['osk', 3600, null],
      ['fen', null, null],
    ]);
    expect(answer('push').map((r) => [r.chosenAt, r.pushingAt])).toEqual([
      [null, 3600],
      [null, 100],
      [null, null],
    ]);
    expect(answer('wait').map((r) => [r.chosenAt, r.pushingAt])).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it('chooses Rest today, or takes it back, leaving Push on as it is; its Undo puts both times back', () => {
    // Purpose: rest.choose writes the chosen time only (public.choose_rest); the Undo restores the slice's times.
    const was = scene({ rests: [rest('wren', { pushingAt: 100 })] });
    const input = { target: { campaignId: CAMPAIGN, characters: [wren] }, resting: true };
    const chosen = predict(chooseRest, input, was);
    expect(chosen.time!.rests[0]).toMatchObject({ chosenAt: 3600, pushingAt: 100 });
    expect(undo(chooseRest, input, was, chosen).time!.rests[0]).toMatchObject({ chosenAt: null, pushingAt: 100 });
    expect(predict(chooseRest, { ...input, resting: false }, chosen).time!.rests[0]).toMatchObject({ chosenAt: null });
  });
});

describe('a marching move and a read shown at once', () => {
  const target = { campaignId: CAMPAIGN, group: 1, playersReorder: true };

  it("puts the group's order in its new rows, names no saved order, and puts both back at its Undo", () => {
    // Purpose: a move shows at once; the Undo puts back the rows and the saved order's name.
    const was = scene({ orders: [order([['wren'], ['osk']]), order([['fen']], { id: 'order-2', group: 2 })] });
    const input = { target, order: order([['wren'], ['osk']]), rows: [['osk'], ['wren']] };
    const moved = predict(setMarchingOrder, input, was);
    expect(moved.shared!.marchingOrders[0]).toMatchObject({ rows: [['osk'], ['wren']], lastPreset: null });
    expect(moved.shared!.marchingOrders[1]).toBe(was.shared!.marchingOrders[1]);
    expect(undo(setMarchingOrder, input, was, moved).shared!.marchingOrders[0]).toMatchObject({ rows: [['wren'], ['osk']], lastPreset: 'Reed line' });
    const change = setMarchingOrder.change!(input)!;
    expect(change).toMatchObject({ values: [marchingKey(1)], versioned: 'order-1' });
    expect(storeMapping.version(change)!.read(was)).toBe(4);
    expect(storeMapping.row!(change)).toEqual({ table: 'marching_orders', id: 'order-1' });
    // An order never seen: found by its group, with no version and no row.
    const unseen = setMarchingOrder.change!({ target, order: null, rows: [['osk']] })!;
    expect(unseen.versioned).toBeUndefined();
    expect(storeMapping.row!(unseen)).toBeNull();
    expect(storeMapping.slices(unseen)[0]!.apply(was)).toMatchObject({ shared: { marchingOrders: [{ rows: [['osk']] }, { rows: [['fen']] }] } });
  });

  it('marks the messages read that were not, and has no Undo', () => {
    // Purpose: a message already read keeps its time; message.read shows no Undo at once.
    const value = scene({ messages: [message('m-1'), message('m-2', '2026-12-01T10:00:00Z'), message('m-3')] });
    const input = { campaignId: CAMPAIGN, messageIds: ['m-1', 'm-2'], recipient: true };
    const read = predict(readMessages, input, value).shared!.messages;
    expect(read[0]!.readAt).not.toBeNull();
    expect(read[1]!.readAt).toBe('2026-12-01T10:00:00Z');
    expect(read[2]!.readAt).toBeNull();
    expect(storeMapping.undo!(readMessages.change!(input)!, new Map([[SCENE_SLICE, value]]))).toBeNull();
  });
});

type Answer = { data: unknown; error: { code?: string; message: string } | null };

/** A stand-in database whose rpc calls the test answers by hand, with a tick channel that never ticks. */
function standIn() {
  const calls: { name: string; args: Record<string, unknown>; answer: (answer: Answer) => void }[] = [];
  const db = {
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: async () => 'ok',
    rpc: (name: string, args: Record<string, unknown>) => {
      let resolve: (answer: Answer) => void = () => undefined;
      const answered = new Promise<Answer>((done) => (resolve = done));
      calls.push({ name, args, answer: resolve });
      const builder = {
        setHeader: () => builder,
        abortSignal: () => builder,
        then: <A, B>(onDone?: (value: Answer) => A, onFail?: (reason: unknown) => B) => answered.then(onDone, onFail),
      };
      return builder;
    },
  } as unknown as Db;
  return { db, calls };
}

const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('a status tap through the queue, on a stand-in database', () => {
  let device: ReturnType<typeof standIn>;
  let unregister: () => void = () => undefined;
  let stop: () => void = () => undefined;
  const registry = createRegistry();
  registry.register(removeStatus as never);
  registry.register(stepStatus as never);
  const levels = [
    { id: 'l1', name: 'Chilled' },
    { id: 'l2', name: 'Numb' },
    { id: 'l3', name: 'Frozen' },
  ];
  const held = () => campaignStore(device.db, tam.id, CAMPAIGN).snapshot<PlayersScene>(SCENE_SLICE).value?.time?.statuses ?? [];

  beforeEach(async () => {
    vi.useFakeTimers();
    device = standIn();
    unregister = registerStorePredictions();
    const reader = async (): Promise<StoreAnswer<PlayersScene>> => ({ value: scene({ statuses: [status('s-1', { levels, level: 0 })] }), tick: 1 });
    stop = campaignStore(device.db, tam.id, CAMPAIGN).subscribe(SCENE_SLICE, reader as never, () => undefined);
    await vi.waitFor(() => expect(held()).toHaveLength(1));
  });
  afterEach(() => {
    stop();
    unregister();
    clearCampaignStores(device.db, null);
    vi.useRealTimers();
  });

  it('shows the Remove at once, and puts the status back with the refusal when the database refuses', async () => {
    // Purpose: pst-1: a refused tap shows the value read before it again, with the refusal's own words.
    const done = runCommand(registry, device.db, tam, removeStatus, { character: wren, status: status('s-1', { levels, level: 0 }) });
    expect(held()).toEqual([]);
    expect(waitingSince(device.db, CAMPAIGN, statusKey('s-1'))).not.toBeNull();
    await flush();
    device.calls[0]!.answer({ data: null, error: { code: 'P0001', message: 'That status has already ended.' } });
    await expect(done).resolves.toMatchObject({ ok: false, message: 'That status has already ended.' });
    expect(held().map((s) => s.id)).toEqual(['s-1']);
    expect(lastWentBack(device.db, CAMPAIGN, statusKey('s-1'))).toMatchObject({ reason: 'refused', silent: false });
  });

  it('puts the level back with "Not saved" when the database does not answer', async () => {
    // Purpose: pst-9: a step with no answer within the limit goes back and says so.
    const done = runCommand(registry, device.db, tam, stepStatus, { character: wren, status: status('s-1', { levels, level: 0 }), step: 1 });
    expect(held()[0]!.level).toBe(1);
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    await expect(done).resolves.toEqual({ ok: false, reason: 'failed', message: NO_ANSWER });
    expect(held()[0]!.level).toBe(0);
    expect(lastWentBack(device.db, CAMPAIGN, statusKey('s-1'))).toMatchObject({ reason: 'no-answer', message: NO_ANSWER });
  });

  it('shows a second step at once while the first waits, and sends it with the version of the first answer', async () => {
    // Purpose: pst-2: a second tap shows at once; queued, it sends the status's newer version, not its stale copy.
    const first = runCommand(registry, device.db, tam, stepStatus, { character: wren, status: status('s-1', { levels, level: 0 }), step: 1 });
    const second = runCommand(registry, device.db, tam, stepStatus, { character: wren, status: status('s-1', { levels, level: 0 }), step: 1 });
    expect(held()[0]!.level).toBe(2);
    await flush();
    expect(device.calls).toHaveLength(1);
    device.calls[0]!.answer({ data: { id: 's-1', campaign_id: CAMPAIGN, actor_id: 'wren', levels, level: 1, version: 4 }, error: null });
    await expect(first).resolves.toMatchObject({ ok: true });
    await flush();
    expect(device.calls[1]!.args).toMatchObject({ status: 's-1', step: 1, seen_version: 4 });
    device.calls[1]!.answer({ data: { id: 's-1', campaign_id: CAMPAIGN, actor_id: 'wren', levels, level: 2, version: 5 }, error: null });
    await expect(second).resolves.toMatchObject({ ok: true });
  });

  it("shows a Remove's Undo at once, found by the status's row", async () => {
    // Purpose: the toast's Undo (DC1's mechanism) puts the status back before any request.
    const done = runCommand(registry, device.db, tam, removeStatus, { character: wren, status: status('s-1', { levels, level: 0 }) });
    await flush();
    device.calls[0]!.answer({ data: { id: 's-1', campaign_id: CAMPAIGN, actor_id: 'wren', version: 4 }, error: null });
    await expect(done).resolves.toMatchObject({ ok: true });
    expect(held()).toEqual([]);
    expect(showUndo(device.db, tam.id, CAMPAIGN, 'status.remove', { row: { table: 'character_statuses', id: 's-1' } })).not.toBeNull();
    expect(held().map((s) => s.id)).toEqual(['s-1']);
  });
});
