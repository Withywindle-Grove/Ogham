// The group "Encounters and checks" of docs/specs/speed-table.md, ST4 (#1204; spd-3): the GM's taps on an encounter
// card show at once on the GM's Scene's slice (`scene_for_gm`, its `card` part, ST3b #1202), which his Scene's
// "Waiting for you" cards read. A refused tap goes back with page 71's states (src/core/commandQueue.ts).
//
//   - `check.showWords` ("Show players"): the reveal stands at once, so the card's "Reveal…" is the pressed
//     "Revealed". Its id is the database's: the reveal shows under a stand-in id until the read that follows.
//   - `check.takeBackWords` (a tap on "Revealed"): the reveal goes at once, so "Reveal…" is back.
//   - `encounter.start` (Done) and `encounter.dismiss`: the card leaves "Waiting for you" at once.
//   - `encounter.watch` (Which watch?): the card names the watch at once.
//   - `check.setRoll` ("Change…", or the row tapped after a hit): the hit's card reads the new row at once.
//   - `check.reveal` (Reveal on a secret hit): the hit's card's result is marked revealed at once.
//
// The Undo of each tap that has one today (a toast's Undo by its row, the same as the log's) shows at once too: what
// the tap set comes back from the slice's value before the tap. `check.showWords` and `check.takeBackWords` have no
// Undo of their own: each one's toast Undo is the other command, itself shown at once.
//
// Left as before, with their reasons in the ticket's status (pr-text.md): the commands that make a row the slice does
// not hold, or whose result the GM's Scene keeps in its own state (check.record, check.again, check.now, check.dismiss,
// encounter.queue, encounter.meet, the four encounter steps, reminder.add, reminder.edit, place.showItemTruth).
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { EncounterCard, MetCard } from '../../modules/expedition/encounterPlay.ts';
import type { EncounterChange, HitRevealChange, HitRollChange, ShowWordsChange, TakeBackChange } from '../../modules/expedition/encounterTaps.ts';
import type { CheckResult } from '../../modules/expedition/reminderPlay.ts';
import type { GmCard, GmScene } from '../../modules/expedition/sceneForGm.ts';
import { GM_SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

/** The GM's Scene with its card part changed; unchanged where it has none yet. */
function onCard(change: (card: GmCard) => GmCard): StorePrediction {
  return (value) => {
    const scene = value as GmScene;
    if (!scene?.card) return scene;
    const card = change(scene.card);
    return card === scene.card ? scene : { ...scene, card };
  };
}

const sliceOnly = (apply: StorePrediction): SlicePrediction[] => [{ screen: GM_SCENE_SLICE, apply }];
const wasCard = (was: ReadonlyMap<string, unknown>): GmCard | undefined => (was.get(GM_SCENE_SLICE) as GmScene | undefined)?.card;

/** Each hit's card whose hit is `resultId`, with `change` made on its hit. Pure. */
export function onHit(card: GmCard, resultId: string, change: (hit: CheckResult) => CheckResult): GmCard {
  if (!card.waiting.some((c) => c.hit.id === resultId)) return card;
  return { ...card, waiting: card.waiting.map((c) => (c.hit.id === resultId ? { ...c, hit: change(c.hit) } : c)) };
}

/** `list` without the card of `encounterId`. Pure. */
const without = <C extends EncounterCard | MetCard>(list: readonly C[], encounterId: string): C[] => list.filter((c) => c.encounter.id !== encounterId);

/** `now` with the card of `encounterId` put back where `before` held it (none there, or still in `now`: as it is). Pure. */
export function putBack<C extends EncounterCard | MetCard>(now: readonly C[], before: readonly C[] | undefined, encounterId: string): C[] {
  const at = before?.findIndex((c) => c.encounter.id === encounterId) ?? -1;
  if (at < 0 || now.some((c) => c.encounter.id === encounterId)) return [...now];
  const list = [...now];
  list.splice(Math.min(at, list.length), 0, before![at]!);
  return list;
}

/** The stand-in id of a reveal shown at once, until the read gives the database's. Each tap has its own. */
export const shownRevealId = (resultId: string, tap: number): string => `shown:words:${resultId}:${tap}`;
/** Whether a reveal's id is that stand-in: the database knows no such reveal, so nothing can take it back yet. */
export const isShownRevealId = (id: string): boolean => id.startsWith('shown:words:');
let shownTaps = 0;

/** "Show players": the reveal of `change` stands, newest first, at the device's time. */
export function wordsShown(change: StoreChange): StorePrediction {
  const { resultId, words } = change.payload as ShowWordsChange;
  shownTaps += 1;
  const id = shownRevealId(resultId, shownTaps);
  const shownAt = new Date().toISOString();
  return onCard((card) => ({ ...card, checkReveals: [{ id, campaignId: change.campaignId, checkResultId: resultId, words, shownAt, takenBack: false }, ...card.checkReveals] }));
}

/** A reveal taken back: it no longer stands. */
export function wordsTakenBack(change: StoreChange): StorePrediction {
  const { revealId } = change.payload as TakeBackChange;
  return onCard((card) => (card.checkReveals.some((r) => r.id === revealId) ? { ...card, checkReveals: card.checkReveals.filter((r) => r.id !== revealId) } : card));
}

/** Done or dismiss: the card leaves "Waiting for you". */
export function cardGone(change: StoreChange): StorePrediction {
  const { encounterId } = change.payload as EncounterChange;
  return onCard((card) =>
    card.waiting.some((c) => c.encounter.id === encounterId) || card.met.some((c) => c.encounter.id === encounterId)
      ? { ...card, waiting: without(card.waiting, encounterId), met: without(card.met, encounterId) }
      : card,
  );
}

/** Done's Undo: the card back where it was before the tap. */
function cardBack(change: StoreChange, was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const { encounterId } = change.payload as EncounterChange;
  const before = wasCard(was);
  if (!before) return [];
  return sliceOnly(onCard((card) => ({ ...card, waiting: putBack(card.waiting, before.waiting, encounterId), met: putBack(card.met, before.met, encounterId) })));
}

/** The card of `encounterId` with its watch set to `watch` (null: none). */
function watchOn(encounterId: string, watch: string | null): StorePrediction {
  return onCard((card) =>
    card.waiting.some((c) => c.encounter.id === encounterId)
      ? { ...card, waiting: card.waiting.map((c) => (c.encounter.id === encounterId ? { ...c, encounter: { ...c.encounter, watch } } : c)) }
      : card,
  );
}

/** The hit's values before the tap, from the slice's value then; undefined when it held no card of the hit. */
function hitBefore(was: ReadonlyMap<string, unknown>, resultId: string): CheckResult | undefined {
  return wasCard(was)?.waiting.find((c) => c.hit.id === resultId)?.hit;
}

const resultRow = (resultId: string) => ({ table: 'check_results', id: resultId });

export const group: PredictionGroup = {
  'check.showWords': { slices: (change) => sliceOnly(wordsShown(change)), row: () => null },
  'check.takeBackWords': { slices: (change) => sliceOnly(wordsTakenBack(change)), row: () => null },
  'encounter.start': {
    slices: (change) => sliceOnly(cardGone(change)),
    undo: cardBack,
    row: (change) => ({ table: 'waiting_encounters', id: (change.payload as EncounterChange).encounterId }),
  },
  // No Undo from this device: nothing on the GM's Scene sends it today (its log line's Undo waits for the database).
  'encounter.dismiss': { slices: (change) => sliceOnly(cardGone(change)), row: () => null },
  'encounter.watch': {
    slices: (change) => {
      const { encounterId, watch } = change.payload as EncounterChange;
      return sliceOnly(watchOn(encounterId, watch ?? null));
    },
    undo: (change, was) => {
      const { encounterId } = change.payload as EncounterChange;
      const before = wasCard(was)?.waiting.find((c) => c.encounter.id === encounterId);
      return before ? sliceOnly(watchOn(encounterId, before.encounter.watch)) : [];
    },
    row: (change) => ({ table: 'waiting_encounters', id: (change.payload as EncounterChange).encounterId }),
  },
  'check.setRoll': {
    slices: (change) => {
      const { resultId, tableId, roll, rowText } = change.payload as HitRollChange;
      return sliceOnly(onCard((card) => onHit(card, resultId, (hit) => ({ ...hit, tableId, roll, rowText }))));
    },
    undo: (change, was) => {
      const { resultId } = change.payload as HitRollChange;
      const before = hitBefore(was, resultId);
      return before ? sliceOnly(onCard((card) => onHit(card, resultId, (hit) => ({ ...hit, tableId: before.tableId, roll: before.roll, rowText: before.rowText })))) : [];
    },
    row: (change) => resultRow((change.payload as HitRollChange).resultId),
  },
  'check.reveal': {
    slices: (change) => {
      const { resultId } = change.payload as { resultId: string };
      return sliceOnly(onCard((card) => onHit(card, resultId, (hit) => ({ ...hit, revealed: true }))));
    },
    undo: (change, was) => {
      const { resultId } = change.payload as { resultId: string };
      const before = hitBefore(was, resultId);
      return before ? sliceOnly(onCard((card) => onHit(card, resultId, (hit) => ({ ...hit, revealed: before.revealed })))) : [];
    },
    row: (change) => resultRow((change.payload as HitRevealChange).resultId),
  },
};
