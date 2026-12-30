// The groups "Camp and rest", "Status" and "Other" of docs/specs/device-copy.md, The taps (DC8, #894): each tap shown
// at once on the players' Scene's slice (`scene_for_players`), the only slice that shows these values. The GM's Scene is
// not on the store (⚑ 17 of the performance loop): there each tap runs as before, through the queue.
//
//   - camp (`camp.eat`, `camp.fuel`, `camp.sleep`, `camp.watches`): the entry the tap makes, on its camp in the time
//     part (`time.camps`), at the clock's now. Its id is the database's: the entry shows under a stand-in id until the
//     read that follows. What the database works out from the line (the food's name and kind, the firewood's name) and
//     what the line has left show with that read.
//   - status (`status.remove`, `status.step`): the status in the time part (`time.statuses`). Remove ends it; a step
//     moves its level, and a step down from its first level ends it. A step up past its last level is the database's
//     refusal: nothing shows at once.
//   - rest (`rest.choose`, `rest.answer`, `rest.answerGroup`): the characters' rest rows in the time part
//     (`time.rests`), as public.choose_rest, public.answer_rest and public.answer_group_rest write them, at the clock's
//     now. The group's one answer (SB11) is on every row of the group.
//   - marching order (`marching.set`): the group's order's rows in the shared part (`shared.marchingOrders`).
//   - read (`message.read`): the messages' read time in the shared part (`shared.messages`), the device's time.
//
// Left as before, named in the ticket's status: `status.add` (the GM's only, and the GM's Scene is not on the store).
//
// Each Undo puts back, from the slice's value before the tap, what the tap set: a camp entry the tap made is taken off
// again (any entry of that camp, kind and character the slice did not hold before), a status's level comes back or the
// status is put back, a rest's two times and an order's rows come back. `message.read` has no Undo.
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { CampEntry } from '../../modules/expedition/camp.ts';
import { campEntryKey, type CampEntryChange } from '../../modules/expedition/campPlay.ts';
import type { MarchingChange } from '../../modules/expedition/marchingPlay.ts';
import type { PlayersScene, PlayersShared, PlayersTime } from '../../modules/expedition/sceneForPlayers.ts';
import type { CharacterRest, CharacterStatus, RestChange, StatusStepChange } from '../../modules/expedition/statusPlay.ts';
import type { ReadChange } from '../../modules/messages/messages.ts';
import { SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

/** The Scene with its time part changed; unchanged where it has none (the GM's view as a player). */
function onTime(change: (time: PlayersTime) => PlayersTime): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    if (!scene.time) return scene;
    const time = change(scene.time);
    return time === scene.time ? scene : { ...scene, time };
  };
}

/** The Scene with its shared part changed; unchanged where it has none. */
function onShared(change: (shared: PlayersShared) => PlayersShared): StorePrediction {
  return (value) => {
    const scene = value as PlayersScene;
    if (!scene.shared) return scene;
    const shared = change(scene.shared);
    return shared === scene.shared ? scene : { ...scene, shared };
  };
}

const sceneOnly = (apply: StorePrediction): SlicePrediction[] => [{ screen: SCENE_SLICE, apply }];
const wasScene = (was: ReadonlyMap<string, unknown>) => was.get(SCENE_SLICE) as PlayersScene | undefined;
const clockNow = (time: PlayersTime) => time.scene.clock?.seconds ?? 0;

// Camp.

/**
 * The stand-in id of an entry shown at once, until the read gives the database's. Each tap has its own (`tap`): two taps
 * of one camp, kind and character before a read are two entries, each its own Undo's (review B6).
 */
export const shownEntryId = (change: CampEntryChange, tap: number) => `shown:${campEntryKey(change.campId, change.kind, change.kind === 'watches' ? null : change.actorId)}:${tap}`;
let shownTaps = 0;

/** The camp's entries with the tap's entry added, at the clock's now. */
export function campEntryOnScene(change: CampEntryChange): StorePrediction {
  shownTaps += 1;
  const tap = shownTaps;
  return onTime((time) => {
    if (!time.camps.some((c) => c.camp.id === change.campId)) return time;
    const entry: CampEntry = {
      id: shownEntryId(change, tap),
      campId: change.campId,
      kind: change.kind,
      actorId: change.actorId,
      qty: change.qty,
      seconds: change.seconds,
      at: clockNow(time),
      lineId: change.lineId,
      foodName: null,
      foodKind: change.fromPot ? 'cooked' : null,
      fromPot: change.fromPot,
      outcome: change.outcome,
      detail: change.detail,
      ...(change.watches ? { watches: change.watches } : {}),
      createdBy: null,
      createdAt: '',
    };
    const camps = time.camps.map((c) => (c.camp.id === change.campId ? { ...c, entries: [...c.entries, entry] } : c));
    return { ...time, camps };
  });
}

/** A camp tap's Undo: the entries of its camp, kind and character (watches: anyone's) the slice did not hold before. */
function campEntryBack(change: CampEntryChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = wasScene(was)?.time?.camps.find((c) => c.camp.id === change.campId);
  if (!before) return [];
  const held = new Set(before.entries.map((e) => e.id));
  const made = (e: CampEntry) => !held.has(e.id) && e.kind === change.kind && (change.kind === 'watches' || e.actorId === change.actorId);
  return sceneOnly(
    onTime((time) => {
      const camp = time.camps.find((c) => c.camp.id === change.campId);
      if (!camp || !camp.entries.some(made)) return time;
      return { ...time, camps: time.camps.map((c) => (c === camp ? { ...c, entries: c.entries.filter((e) => !made(e)) } : c)) };
    }),
  );
}

// Status.

/** The statuses with the Remove or Step made on the one it names. */
export function statusOnScene(change: StatusStepChange): StorePrediction {
  return onTime((time) => {
    const status = time.statuses.find((s) => s.id === change.statusId);
    if (!status) return time;
    const ends = () => ({ ...time, statuses: time.statuses.filter((s) => s !== status) });
    if (change.step === null) return ends();
    if (!status.levels) return time;
    const level = status.level ?? 0;
    if (change.step === -1 && level <= 0) return ends();
    // Past the last level the database refuses: nothing shows at once.
    if (change.step === 1 && level >= status.levels.length - 1) return time;
    return { ...time, statuses: time.statuses.map((s) => (s === status ? { ...s, level: level + change.step! } : s)) };
  });
}

/** A status tap's Undo: the status as the slice held it before, its level back, or itself back in its place. */
function statusBack(change: StatusStepChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const list = wasScene(was)?.time?.statuses;
  const before = list?.find((s) => s.id === change.statusId);
  if (!list || !before) return [];
  return sceneOnly(
    onTime((time) => {
      if (time.statuses.some((s) => s.id === before.id)) return { ...time, statuses: time.statuses.map((s) => (s.id === before.id ? { ...s, level: before.level } : s)) };
      const statuses: CharacterStatus[] = [...time.statuses];
      statuses.splice(Math.min(list.indexOf(before), statuses.length), 0, before);
      return { ...time, statuses };
    }),
  );
}

/** The version of a status in the Scene's slice (undefined: not there). */
export const statusVersionOnScene =
  (statusId: string) =>
  (value: unknown): number | undefined =>
    (value as PlayersScene).time?.statuses.find((s) => s.id === statusId)?.version;

// Rest.

/** A rest row after the answer or choice, as the database writes it (unchanged where it changes nothing). */
function restAfter(row: CharacterRest, answer: RestChange['answer'], now: number): CharacterRest {
  switch (answer) {
    case 'rest':
      return row.chosenAt === null ? { ...row, chosenAt: now, pushingAt: null } : row;
    case 'push':
      return row.pushingAt === null ? { ...row, pushingAt: now, chosenAt: null } : row;
    case 'wait':
      return row.chosenAt !== null || row.pushingAt !== null ? { ...row, chosenAt: null, pushingAt: null } : row;
    case 'chosen':
      return row.chosenAt === null ? { ...row, chosenAt: now } : row;
    case 'not':
      return row.chosenAt !== null ? { ...row, chosenAt: null } : row;
  }
}

/** The characters' rest rows with the answer or choice made, at the clock's now. */
export function restOnScene(change: RestChange): StorePrediction {
  return onTime((time) => {
    const now = clockNow(time);
    const rests = time.rests.map((row) => (change.actorIds.includes(row.actorId) ? restAfter(row, change.answer, now) : row));
    return rests.every((row, i) => row === time.rests[i]) ? time : { ...time, rests };
  });
}

/** A rest tap's Undo: each character's two times as the slice held them before. */
function restBack(change: RestChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = wasScene(was)?.time?.rests.filter((row) => change.actorIds.includes(row.actorId));
  if (!before || before.length === 0) return [];
  return sceneOnly(
    onTime((time) => ({
      ...time,
      rests: time.rests.map((row) => {
        const held = before.find((b) => b.actorId === row.actorId);
        return held ? { ...row, chosenAt: held.chosenAt, pushingAt: held.pushingAt } : row;
      }),
    })),
  );
}

// Marching order.

const isOrderOf = (change: MarchingChange) => (order: { id: string; group: number }) => (change.orderId !== null ? order.id === change.orderId : order.group === change.group);

/** The group's order with its new rows (moved by hand: no saved order named). */
export function marchingOnScene(change: MarchingChange): StorePrediction {
  return onShared((shared) => {
    const order = shared.marchingOrders.find(isOrderOf(change));
    if (!order) return shared;
    return { ...shared, marchingOrders: shared.marchingOrders.map((o) => (o === order ? { ...o, rows: change.rows, lastPreset: null } : o)) };
  });
}

/** A move's Undo: the order's rows and its saved order's name as the slice held them before. */
function marchingBack(change: MarchingChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before = wasScene(was)?.shared?.marchingOrders.find(isOrderOf(change));
  if (!before) return [];
  return sceneOnly(
    onShared((shared) => ({
      ...shared,
      marchingOrders: shared.marchingOrders.map((o) => (o.id === before.id ? { ...o, rows: before.rows, lastPreset: before.lastPreset } : o)),
    })),
  );
}

/** The version of an order in the Scene's slice (undefined: not there). */
export const orderVersionOnScene =
  (orderId: string) =>
  (value: unknown): number | undefined =>
    (value as PlayersScene).shared?.marchingOrders.find((o) => o.id === orderId)?.version;

// Read.

/** The messages read now, each not read before. */
export function readOnScene(change: ReadChange): StorePrediction {
  return onShared((shared) => {
    const ids = new Set(change.messageIds);
    if (!shared.messages.some((m) => ids.has(m.id) && m.readAt === null)) return shared;
    return { ...shared, messages: shared.messages.map((m) => (ids.has(m.id) && m.readAt === null ? { ...m, readAt: change.at } : m)) };
  });
}

const camp = (change: StoreChange) => change.payload as CampEntryChange;
const status = (change: StoreChange) => change.payload as StatusStepChange;
const rest = (change: StoreChange) => change.payload as RestChange;
const marching = (change: StoreChange) => change.payload as MarchingChange;

/** A camp tap: its entry; its row is the database's, so its toast's Undo finds it by its key (CampCard). */
const campTap = {
  slices: (change: StoreChange) => sceneOnly(campEntryOnScene(camp(change))),
  undo: (change: StoreChange, was: ReadonlyMap<string, unknown>) => campEntryBack(camp(change), was),
  row: () => null,
};

const statusTap = {
  slices: (change: StoreChange) => sceneOnly(statusOnScene(status(change))),
  version: (change: StoreChange) => (change.versioned === undefined ? null : { screen: SCENE_SLICE, read: statusVersionOnScene(change.versioned) }),
  undo: (change: StoreChange, was: ReadonlyMap<string, unknown>) => statusBack(status(change), was),
  row: (change: StoreChange) => ({ table: 'character_statuses', id: status(change).statusId }),
};

/** A rest tap: several characters' rows, so no one row to name. */
const restTap = {
  slices: (change: StoreChange) => sceneOnly(restOnScene(rest(change))),
  undo: (change: StoreChange, was: ReadonlyMap<string, unknown>) => restBack(rest(change), was),
  row: () => null,
};

export const group: PredictionGroup = {
  'camp.eat': campTap,
  'camp.fuel': campTap,
  'camp.sleep': campTap,
  'camp.watches': campTap,
  'status.remove': statusTap,
  'status.step': statusTap,
  'rest.choose': restTap,
  'rest.answer': restTap,
  'rest.answerGroup': restTap,
  'marching.set': {
    slices: (change) => sceneOnly(marchingOnScene(marching(change))),
    version: (change) => (change.versioned === undefined ? null : { screen: SCENE_SLICE, read: orderVersionOnScene(change.versioned) }),
    undo: (change, was) => marchingBack(marching(change), was),
    row: (change) => (marching(change).orderId === null ? null : { table: 'marching_orders', id: marching(change).orderId! }),
  },
  'message.read': {
    slices: (change) => sceneOnly(readOnScene(change.payload as ReadChange)),
  },
};
