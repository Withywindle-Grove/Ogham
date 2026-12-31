// Why a pack did not save (#2059), each cause in its approved words (Francis, 23 Dec 2026). The database's own three
// sentences are held to these by supabase/tests/hardening-limits-in-play.test.ts. Invented content only.
import { expect, it } from 'vitest';
import type { PackEntry } from './packFile.ts';
import { saveFailed } from './saveFailed.ts';

const entry = (kind: PackEntry['kind'], name: string, notes: string): PackEntry => ({ kind, packEntryId: name.toLowerCase(), name, data: { notes } });
const ENTRIES = [entry('item', 'Reed', 'short'), entry('rulesSet', 'Fen rules', 'x'.repeat(900)), entry('table', 'Tides', 'é'.repeat(60)), entry('spell', 'Mist', 'x'.repeat(100))];
const USUAL = "Couldn't save the setting rules. Nothing was saved; try again.";
const words = (code: string, message = 'whatever the database said', status = 400, details: string | null = null) => {
  const result = saveFailed({ code, message, details }, status, ENTRIES, USUAL);
  return result.ok ? 'saved' : result.message;
};

// Purpose: the entry named is the one the database refused, not the longest text: it measures its own form of the data.
it('names the entry the database refused', () => {
  expect(words('GR413', 'One entry of a pack can be at most 256 KB.', 400, 'table/tides')).toBe('"Tides" is too large to save. One entry can be at most 256 KB. Nothing was saved.');
});

// Purpose: at the write limit, waiting helps, so the save says to wait and not only to try again (#1606).
it('says to wait when the person has written too often', () => {
  expect(words('GR429', 'Too many tries. Wait a minute, then try again.', 429)).toBe('Too many tries. Wait a minute, then try again.');
});

// Purpose: the pack's own two limits each say which one it is.
it('says that the pack is too large, or has too many entries', () => {
  expect(words('GR413', 'A pack can be at most 25 MB.')).toBe('This pack is too large to save. A pack can be at most 25 MB. Nothing was saved.');
  expect(words('GR413', 'A pack can hold at most 20,000 entries.')).toBe('This pack has too many entries to save. A pack can have at most 20,000. Nothing was saved.');
});

// Purpose: a save the database stopped, and one with no answer, are told apart; with no answer nothing is claimed about what was saved.
it('says that saving took too long, or that there is no connection', () => {
  expect(words('57014', 'canceling statement due to statement timeout', 500)).toBe('Saving took too long. Nothing was saved. Wait a minute, then try again.');
  expect(words('', 'TypeError: Failed to fetch', 0)).toBe("Couldn't save the setting rules. Check your connection and try again.");
});

// Purpose: only the save's own refusal proves that no earlier copy was saved; the write limit, the time limit, a sign-in
// that ran out and a gateway prove nothing (#2758).
it('tells a refusal of the save from an answer that says nothing of it', () => {
  const says = (code: string, status = 400) => (saveFailed({ code, message: '' }, status, ENTRIES, USUAL) as { noAnswer?: boolean }).noAnswer;
  expect(['GR413', '42501', 'GR409'].map((code) => says(code))).toEqual([false, false, false]);
  expect([says('GR429', 429), says('57014', 500), says('PGRST301', 401), says('', 502)]).toEqual([undefined, undefined, undefined, undefined]);
  expect(says('', 0)).toBe(true);
});

// Purpose: every other cause keeps its save's own words, a limit this app does not know too, and a refusal is a refusal.
it('keeps the usual words for any other cause', () => {
  expect(words('23505')).toBe(USUAL);
  expect(words('', 'Bad gateway', 502)).toBe(USUAL);
  expect(words('GR413', 'A pack can hold at most nine maps.')).toBe(USUAL);
  expect(words('GR413', 'One entry of a pack can be at most 256 KB.')).toBe(USUAL);
  expect(words('GR413', 'One entry of a pack can be at most 256 KB.', 400, 'item/tides')).toBe(USUAL);
  expect(saveFailed({ code: '42501', message: 'denied' }, 403, ENTRIES, USUAL)).toMatchObject({ ok: false, reason: 'not-allowed' });
});
