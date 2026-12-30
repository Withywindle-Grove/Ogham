// The group "Encounters and checks" (ST4, #1204; docs/specs/speed-table.md, ST4; spd-3): each GM tap on an encounter
// card is made on the GM's Scene's slice (its card part), and each Undo it has puts back what it set. Invented names only.
import { describe, expect, it } from 'vitest';
import type { CheckResult } from '../../modules/expedition/reminderPlay.ts';
import { revealCheck, setCheckRoll, showCheckWords, takeBackCheckWords } from '../../modules/expedition/reminderPlay.ts';
import { dismissEncounter, setEncounterWatch, startEncounter, type EncounterCard, type MetCard, type WaitingEncounter } from '../../modules/expedition/encounterPlay.ts';
import type { GmCard, GmScene } from '../../modules/expedition/sceneForGm.ts';
import { GM_SCENE_SLICE } from '../storeSlices.ts';
import { predictedTaps, storeMapping } from '../storePredictions.ts';
import { putBack } from './encounters.ts';

const hit = (id: string, over: Partial<CheckResult> = {}): CheckResult => ({
  id, campaignId: 'camp-fen', expeditionId: 'trip', checkKey: `place:harbour:${id}`, name: 'Encounter check', source: 'location', outcome: 'hit', atSeconds: 0, modifiers: [],
  note: null, tableId: 'harbour', roll: '1–10', rowText: 'Encounters in the harbour: Bog lurkers', revealed: false, secret: true, version: 1, ...over,
});
const waiting = (id: string, resultId: string | null, over: Partial<WaitingEncounter> = {}): WaitingEncounter => ({
  id, campaignId: 'camp-fen', expeditionId: 'trip', checkResultId: resultId, watch: null, state: 'waiting', createdAt: '2026-12-12T10:00:00Z', version: 1, ...over,
});
const hitCard = (id: string, resultId: string): EncounterCard => ({ encounter: waiting(id, resultId), hit: hit(resultId) });
const metCard = (id: string): MetCard => ({ encounter: waiting(id, null, { placeId: 'shed' }), hit: null, placeName: '4. The Customs Shed' });

const card = (over: Partial<GmCard> = {}): GmCard => ({
  undoneDismissals: [], placeHere: null, ruleSwitches: [], requests: [], shopAsks: [], saleAsks: [], serviceAsks: [], tablePins: [],
  waiting: [hitCard('w-1', 'r-1'), hitCard('w-2', 'r-2')], met: [metCard('m-1')], checkReveals: [], ...over,
});
const scene = (c: GmCard): GmScene => ({ card: c } as unknown as GmScene);
const was = (c: GmCard) => new Map([[GM_SCENE_SLICE, scene(c)]]);

/** The GM's Scene's card after the tap's changes made on `before`. */
function after(change: Parameters<typeof storeMapping.slices>[0], before: GmCard): GmCard {
  const slices = storeMapping.slices(change);
  expect(slices.map((s) => s.screen)).toEqual([GM_SCENE_SLICE]);
  return (slices[0]!.apply(scene(before)) as GmScene).card;
}
/** The card after the tap's Undo, made on `now`, from the slice before the tap. */
function undone(change: Parameters<typeof storeMapping.slices>[0], before: GmCard, now: GmCard): GmCard {
  const slices = storeMapping.undo!(change, was(before))!;
  return (slices[0]!.apply(scene(now)) as GmScene).card;
}

describe('the encounters group, on slice values', () => {
  it('is in the registry with each GM tap it shows at once', () => {
    // Purpose: the seven taps of the group are predicted, by one group.
    for (const name of ['check.showWords', 'check.takeBackWords', 'encounter.start', 'encounter.dismiss', 'encounter.watch', 'check.setRoll', 'check.reveal']) expect(predictedTaps.has(name)).toBe(true);
  });

  it('Show players stands the reveal at once, and a take-back takes it away', () => {
    // Purpose: "Revealed" shows at the tap of Show players, "Reveal…" at the tap on Revealed.
    const shown = after(showCheckWords.change!({ campaignId: 'camp-fen', resultId: 'r-1', words: 'Grey shapes in the reeds' })!, card());
    expect(shown.checkReveals).toEqual([expect.objectContaining({ checkResultId: 'r-1', words: 'Grey shapes in the reeds', takenBack: false })]);
    const standing = card({ checkReveals: [{ id: 'reveal-1', campaignId: 'camp-fen', checkResultId: 'r-1', words: 'Grey shapes', shownAt: '', takenBack: false }] });
    expect(after(takeBackCheckWords.change!({ campaignId: 'camp-fen', revealId: 'reveal-1' })!, standing).checkReveals).toEqual([]);
  });

  it('Done and dismiss take the card away at once, a hit’s or a place’s; Done’s Undo puts it back where it was', () => {
    // Purpose: the card leaves at the tap; its Undo brings it back in its place, before the database answers.
    const before = card();
    const done = startEncounter.change!({ campaignId: 'camp-fen', encounter: waiting('w-1', 'r-1') })!;
    const gone = after(done, before);
    expect(gone.waiting.map((c) => c.encounter.id)).toEqual(['w-2']);
    expect(undone(done, before, gone).waiting.map((c) => c.encounter.id)).toEqual(['w-1', 'w-2']);
    expect(storeMapping.row!(done)).toEqual({ table: 'waiting_encounters', id: 'w-1' });
    const placeDone = after(dismissEncounter.change!({ campaignId: 'camp-fen', encounter: waiting('m-1', null) })!, before);
    expect(placeDone.met).toEqual([]);
  });

  it('Which watch? names the watch at once; its Undo clears it again', () => {
    // Purpose: the night hit's card names the watch at the tap, and its Undo shows it as it was.
    const before = card();
    const change = setEncounterWatch.change!({ campaignId: 'camp-fen', encounter: waiting('w-2', 'r-2'), watch: '2nd watch · Reed, Moss' })!;
    const set = after(change, before);
    expect(set.waiting.find((c) => c.encounter.id === 'w-2')!.encounter.watch).toBe('2nd watch · Reed, Moss');
    expect(undone(change, before, set).waiting.find((c) => c.encounter.id === 'w-2')!.encounter.watch).toBeNull();
  });

  it("Change… reads the new row on the hit's card at once; its Undo reads the old row", () => {
    // Purpose: the row the GM tapped shows at the tap; the toast's Undo shows the row before.
    const before = card();
    const change = setCheckRoll.change!({ campaignId: 'camp-fen', result: hit('r-1'), tableId: 'harbour', roll: '11–20', rowText: 'Encounters in the harbour: Eel herders' })!;
    const set = after(change, before);
    expect(set.waiting[0]!.hit).toMatchObject({ roll: '11–20', rowText: 'Encounters in the harbour: Eel herders' });
    expect(set.waiting[1]!.hit.roll).toBe('1–10');
    expect(undone(change, before, set).waiting[0]!.hit).toMatchObject({ roll: '1–10', rowText: 'Encounters in the harbour: Bog lurkers' });
    expect(storeMapping.row!(change)).toEqual({ table: 'check_results', id: 'r-1' });
  });

  it("Reveal marks the hit's result revealed at once; its Undo hides it again", () => {
    // Purpose: a secret hit shown to the players shows as revealed at the tap.
    const before = card();
    const change = revealCheck.change!({ campaignId: 'camp-fen', result: hit('r-2') })!;
    const set = after(change, before);
    expect(set.waiting[1]!.hit.revealed).toBe(true);
    expect(undone(change, before, set).waiting[1]!.hit.revealed).toBe(false);
  });

  it('leaves a slice with no card yet, and a card it does not hold, as they are', () => {
    // Purpose: a tap on a card the slice does not hold (or before its first read) changes nothing.
    const change = startEncounter.change!({ campaignId: 'camp-fen', encounter: waiting('w-9', 'r-9') })!;
    const empty = { parts: {} };
    expect(storeMapping.slices(change)[0]!.apply(empty)).toBe(empty);
    const before = card();
    expect(after(change, before)).toBe(before);
    expect(putBack(before.waiting, undefined, 'w-1')).toEqual(before.waiting);
  });
});
