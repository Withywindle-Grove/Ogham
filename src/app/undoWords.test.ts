// The words a toast's Undo takes from the Undo module's answer (src/app/undoWords.ts): one copy for every screen, the
// same words as each screen wrote out before (arch1-2). Every name and number is invented.
import { describe, expect, it } from 'vitest';
import type { UndoLatest } from '../core/undo.ts';
import { undoRunResult, whyNotUndone } from './undoWords.ts';

const done: UndoLatest = { kind: 'undone', result: { ok: true, value: null } };
const someCameBack: UndoLatest = { kind: 'undone', result: { ok: true, value: { left: 3, of: 5, name: 'Coil of rope', by: 'Wren' } } };
const refused: UndoLatest = { kind: 'undone', result: { ok: false, reason: 'failed', message: 'That changed since, so it can’t be undone.' } };
const nothing: UndoLatest = { kind: 'nothing' };
const couldNotCheck: UndoLatest = { kind: 'couldNotCheck', message: 'Failed to fetch' };

describe('whyNotUndone: the error toast of a toast’s Undo', () => {
  // Purpose: an undo that ran and worked has nothing to say.
  it('undone: no words', () => {
    expect(whyNotUndone(done)).toBeNull();
    expect(whyNotUndone(someCameBack)).toBeNull();
  });

  // Purpose: a refused undo says the command's own words, unchanged.
  it('refused: the command’s own words', () => {
    expect(whyNotUndone(refused)).toBe('That changed since, so it can’t be undone.');
  });

  // Purpose: no change found, and a read that failed, both say "Nothing to undo." as every screen did (arch1-2).
  it('nothing to undo, and could not check: "Nothing to undo."', () => {
    expect(whyNotUndone(nothing)).toBe('Nothing to undo.');
    expect(whyNotUndone(couldNotCheck)).toBe('Nothing to undo.');
  });
});

describe('undoRunResult: what an item’s shared undo runner is handed', () => {
  // Purpose: an undo that ran hands on the command's own result, what came back from a partly used give included.
  it('undone or refused: the command’s own result', () => {
    expect(undoRunResult(someCameBack)).toEqual({ ok: true, value: { left: 3, of: 5, name: 'Coil of rope', by: 'Wren' } });
    expect(undoRunResult(refused)).toEqual({ ok: false, reason: 'failed', message: 'That changed since, so it can’t be undone.' });
  });

  // Purpose: no change found, and a read that failed, hand on a failure saying "There was nothing to undo.".
  it('nothing to undo, and could not check: "There was nothing to undo."', () => {
    expect(undoRunResult(nothing)).toEqual({ ok: false, message: 'There was nothing to undo.' });
    expect(undoRunResult(couldNotCheck)).toEqual({ ok: false, message: 'There was nothing to undo.' });
  });
});
