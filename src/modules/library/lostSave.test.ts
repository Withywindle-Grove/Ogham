// A pack tried again after a save with no answer is the same request (lostSave.ts; #2758). That the database then saves
// it once: supabase/tests/db-2206-update-sent-again.test.ts, purpose 8. Invented content only.
import { expect, it } from 'vitest';
import { failed, ok, type CommandResult } from '../../core/commands.ts';
import { lostSave, noteSave, sameContents, type BeforeUpdate } from './lostSave.ts';
import type { ReadPack } from './packFile.ts';

const pack = (): ReadPack => ({ meta: { name: 'The Reed Weir', version: '2', kind: 'setting', formatVersion: 2, source: '', notes: '', extra: {} }, entries: [], counts: {}, warnings: [], problems: [] });
const noAnswer: CommandResult<string> = { ok: false, reason: 'failed', message: 'no line', noAnswer: true, requestId: 'first' };
const refused: CommandResult<string> = { ok: false, reason: 'failed', message: 'too large', noAnswer: false, requestId: 'first' };

// Purpose: only the very pack whose save got no answer, saved to the same place, is the same request; the file read again
// is another pack, and the version read before the first try is kept for the Undo.
it('holds the request of a save with no answer, for that pack and place only', () => {
  const [sent, readAgain] = [pack(), pack()];
  const before: BeforeUpdate = { pack: pack(), kept: [] };
  expect(noteSave(sent, 'pack-weir', noAnswer, before)).toEqual(noAnswer);
  expect(lostSave(sent, 'pack-weir')).toMatchObject({ requestId: 'first', before });
  expect(lostSave(sent, 'new')).toBeUndefined();
  expect(lostSave(readAgain, 'pack-weir')).toBeUndefined();
});

// Purpose: once the database saved it or refused it, the next try is a new request.
it.each([
  ['saved', ok('pack-weir')],
  ['refused', refused],
])('a try that the server answered (%s) ends it', (_what, answer) => {
  const sent = pack();
  noteSave(sent, 'new', noAnswer);
  expect(noteSave(sent, 'new', answer)).toEqual(answer);
  expect(lostSave(sent, 'new')).toBeUndefined();
});

// Purpose: a refusal at the first try, or a try that never left the app, holds nothing.
it('holds nothing after a refusal, or a save that was never sent', () => {
  const sent = pack();
  noteSave(sent, 'new', refused);
  noteSave(sent, 'new', failed('unread'));
  expect(lostSave(sent, 'new')).toBeUndefined();
});

// Purpose: a second try that fails before it is sent knows no more about the first: it is said so, and the request is kept.
it('a second try that was never sent still says that no answer came', () => {
  const sent = pack();
  noteSave(sent, 'new', noAnswer);
  expect(noteSave(sent, 'new', failed('Nothing was changed; try again.'))).toMatchObject({ ok: false, noAnswer: true, message: "Couldn't save the setting rules. Check your connection and try again." });
  expect(lostSave(sent, 'new')?.requestId).toBe('first');
});

// Purpose: the Undo goes back to the version that the saved try replaced: a second try that got no answer and found
// another version than the first did may be that try; one that found this file's own contents came after it.
it('keeps the version that the last try could have replaced', () => {
  const version = (v: string): BeforeUpdate => ({ pack: { ...pack(), meta: { ...pack().meta, version: v } }, kept: [] });
  const sent = pack();
  const [one, edited, own] = [version('1'), version('1b'), version('2')];
  noteSave(sent, 'pack-weir', noAnswer, one);
  noteSave(sent, 'pack-weir', noAnswer, edited);
  expect(lostSave(sent, 'pack-weir')).toMatchObject({ requestId: 'first', before: edited });
  noteSave(sent, 'pack-weir', noAnswer, own);
  noteSave(sent, 'pack-weir', failed('never sent'));
  expect(lostSave(sent, 'pack-weir')?.before).toBe(edited);
});

// Purpose: a stored pack is the one sent whatever the order of its entries and their keys, and is not after any change.
it('knows a stored pack as the one sent, and a changed one as not', () => {
  const entry = (name: string, data: Record<string, unknown>) => ({ kind: 'item' as const, packEntryId: name.toLowerCase(), name, data });
  const sent = { ...pack(), entries: [entry('Rope', { slots: 1, notes: { a: 1, b: [2, 3] } }), entry('Reed', {})] };
  const stored = { ...pack(), entries: [entry('Reed', {}), entry('Rope', { notes: { b: [2, 3], a: 1 }, slots: 1 })] };
  expect(sameContents(stored, sent)).toBe(true);
  expect(sameContents({ ...stored, entries: [entry('Reed', {}), entry('Rope', { notes: { b: [3, 2], a: 1 }, slots: 1 })] }, sent)).toBe(false);
  expect(sameContents({ ...stored, entries: stored.entries.slice(1) }, sent)).toBe(false);
  expect(sameContents({ ...stored, meta: { ...stored.meta, version: '3' } }, sent)).toBe(false);
});
