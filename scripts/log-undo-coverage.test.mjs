// Tests for scripts/log-undo-coverage.mjs (retro of the magic loop, #670, change 1). Purposes, as sentences:
// - A command's export names are read from the source: `export const x = defineCommand({ name: 'a.b'` and a factory
//   given the name first (`export const showPiece = pieceShowing('place.showPiece', true)`).
// - A test file covers a command when it calls the log's Undo (undoChange, undo_request, undo_request_said,
//   undoActivity, undo_activity) and names the command, by its quoted name or one of its export names.
// - The toast's Undo alone does not count: a file that runs the command and undoes it with undo_find only, or
//   that never undoes, leaves it uncovered; so does a file that undoes from the log but never names the command.
// - A name is matched whole: 'place.show' is not covered by a file naming 'place.showPiece', nor `undoChanges` by
//   `undoChange`.
// - The waiting list: an uncovered command not on it is a problem; one on it whose test now exists is a stale entry,
//   also a problem; each problem names the command and what to do.
import { describe, expect, it } from 'vitest';
import { commandIdentifiers, uncoveredCommands, waitingListProblems } from './log-undo-coverage.mjs';

describe('commandIdentifiers', () => {
  it('reads defineCommand exports and named factories', () => {
    const sources = [
      { text: "export const lightLantern = defineCommand({\n  name: 'lantern.light',\n  log: 'simple',\n});" },
      { text: "export const showPiece = pieceShowing('place.showPiece', true);\nexport const hidePiece = pieceShowing('place.hidePiece', false);" },
      { text: "const helper = defineCommand({ name: 'not.exported' });" },
    ];
    const ids = commandIdentifiers(sources);
    expect([...ids.get('lantern.light')]).toEqual(['lightLantern']);
    expect([...ids.get('place.showPiece')]).toEqual(['showPiece']);
    expect([...ids.get('place.hidePiece')]).toEqual(['hidePiece']);
    expect(ids.has('not.exported')).toBe(false);
  });
});

describe('uncoveredCommands', () => {
  const identifiers = new Map([
    ['lantern.light', new Set(['lightLantern'])],
    ['bog.cross', new Set(['crossBog'])],
    ['place.show', new Set(['showPlace'])],
  ]);

  it('a file that undoes from the log and names the command covers it, by quoted name or export name', () => {
    const testFiles = [
      { path: 'a.test.ts', text: "await as(gm, lightLantern, {});\nawait as(gm, undoChange, { eventId });" },
      { path: 'b.test.ts', text: "const line = await latest('bog.cross');\nawait gm.db.rpc('undo_request_said', { event_id: line });" },
    ];
    expect(uncoveredCommands({ names: ['lantern.light', 'bog.cross'], identifiers, testFiles })).toEqual([]);
  });

  it("the toast's Undo alone, or no Undo, leaves a command uncovered", () => {
    const testFiles = [
      { path: 'a.test.ts', text: "await as(gm, lightLantern, {});\nawait gm.db.rpc('undo_find', { event_id });" },
      { path: 'b.test.ts', text: "await as(gm, crossBog, {});" },
      { path: 'c.test.ts', text: "await as(gm, undoChange, { eventId }); // undoes something else" },
    ];
    expect(uncoveredCommands({ names: ['lantern.light', 'bog.cross'], identifiers, testFiles })).toEqual(['bog.cross', 'lantern.light']);
  });

  it.fails('a plain word used as a field or property, not as the command, does not cover it (the #1200 case)', () => {
    const ids = new Map([['inventory.recharge', new Set(['recharge'])]]);
    const testFiles = [
      { path: 'a.test.ts', text: "await as(gm, undoChange, {});\nconst item = { recharge: { every: 1 } };\nexpect(line.item_data.recharge).toBeDefined();" },
    ];
    expect(uncoveredCommands({ names: ['inventory.recharge'], identifiers: ids, testFiles })).toEqual(['inventory.recharge']);
  });

  it('names and the Undo are matched whole', () => {
    const testFiles = [
      { path: 'a.test.ts', text: "await as(gm, showPlaceLater, {}); expect(type).toBe('place.show.later');\nawait as(gm, undoChange, {});" },
      { path: 'b.test.ts', text: "await as(gm, lightLantern, {});\nawait as(gm, undoChanges, {});" },
    ];
    expect(uncoveredCommands({ names: ['place.show', 'lantern.light'], identifiers, testFiles })).toEqual(['lantern.light', 'place.show']);
  });

  it('a command written by the database (no export) is covered by its quoted name only', () => {
    const testFiles = [{ path: 'a.test.ts', text: "const out = await newest('light.burnOut');\nawait as(gm, undoActivity, {});" }];
    expect(uncoveredCommands({ names: ['light.burnOut'], identifiers, testFiles })).toEqual([]);
  });
});

describe('waitingListProblems', () => {
  it('passes when the waiting list holds exactly the uncovered commands', () => {
    expect(waitingListProblems(['bog.cross'], { 'bog.cross': 'no log-Undo test yet (found 6 Dec)' })).toEqual([]);
  });

  it('names an uncovered command missing from the list, and a stale entry', () => {
    const problems = waitingListProblems(['bog.cross'], { 'lantern.light': 'no log-Undo test yet (found 6 Dec)' });
    expect(problems).toEqual([
      'bog.cross: no database test undoes it from the log (undoChange or undo_request). Write one, or put it on the waiting list with its reason.',
      'lantern.light: on the waiting list, but a database test now undoes it from the log. Take it off the list.',
    ]);
  });
});
