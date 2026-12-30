// The GM's marks on a way, read through a pack update's rename (#1822). Pure; the reads that use it are walked on both
// sides in src/testing/scenarios/renamedWays.scenario.ts. Invented ids only.
import { describe, expect, it } from 'vitest';
import { marksNow, type PackRoutes, type WayMark } from './renamedWays.ts';

interface Mark extends WayMark {
  route_entry_id: string;
  shown: boolean;
}
const at = (id: string, shown: boolean, minute = 0): Mark => ({ route_entry_id: id, shown, updated_at: `2026-12-24T10:0${minute}:00+00:00` });
const route = (packEntryId: string, replaces?: unknown, removed = false): PackRoutes[number] => ({ packEntryId, removed, data: replaces === undefined ? {} : { replaces } });
const shown = (marks: Mark[], routes: PackRoutes, id = 'net') => marksNow(marks, routes, (a, b) => Number(a.shown) - Number(b.shown)).get(id)?.shown;

describe('a way’s mark after a rename (#1822)', () => {
  // Purpose: the mark under the id now is the GM's last word on this way, even when an older id's mark is newer.
  it('takes the mark under the id now before any old one', () => {
    expect(shown([at('net', false, 1), at('old', true, 5)], [route('net', ['old'])])).toBe(false);
  });

  // Purpose: a renamed way keeps its mark, and the mark still answers to the id it is stored under.
  it('reads a mark under the old id, and leaves it under that id too', () => {
    const marks = [at('old', true)];
    expect(shown(marks, [route('net', ['old'])])).toBe(true);
    expect(shown(marks, [route('net', ['old'])], 'old')).toBe(true);
  });

  // Purpose: an old id that a second route has, now or before, says nothing about either: "shown" would be a guess.
  it('reads no mark from an old id two routes claim', () => {
    const marks = [at('old', true)];
    expect(shown(marks, [route('net', ['old']), route('hatch', ['old'])])).toBeUndefined();
    expect(shown(marks, [route('net', ['old']), route('old')])).toBeUndefined();
  });

  // Purpose: a route the pack no longer has claims nothing, and takes no mark itself.
  it('passes over a removed route', () => {
    const marks = [at('old', true)];
    expect(shown(marks, [route('net', ['old']), route('old', undefined, true)])).toBe(true);
    expect(shown(marks, [route('net', ['old'], true)])).toBeUndefined();
  });

  // Purpose: a way made of two is shown only when both were: the players never knew the other.
  it('reads no mark for two ways joined when one had none', () => {
    const joined = [route('net', ['old', 'mid'])];
    expect(shown([at('old', true)], joined)).toBeUndefined();
    expect(shown([at('old', true), at('mid', true)], joined)).toBe(true);
  });

  // Purpose: of the marks under old ids the newest decides, whichever id the pack lists first; at one moment, hidden does.
  it('takes the newest of the old marks, and hidden when two are of the same moment', () => {
    const renamedTwice = [route('net', ['old', 'mid'])];
    expect(shown([at('old', false, 1), at('mid', true, 2)], renamedTwice)).toBe(true);
    expect(shown([at('old', false, 2), at('mid', true, 1)], renamedTwice)).toBe(false);
    expect(shown([at('old', true, 1), at('mid', false, 1)], renamedTwice)).toBe(false);
    expect(shown([at('old', false, 1), at('mid', true, 1)], renamedTwice)).toBe(false);
  });

  // Purpose: a pack file's untidy list (a blank, the same id twice, the way's own id, no list at all) is read for the ids in it.
  it('reads an untidy list of old ids', () => {
    expect(shown([at('old', true)], [route('net', [' old ', 'old', '', 'net', 7])])).toBe(true);
    expect(shown([at('old', true)], [route('net', 'old')])).toBeUndefined();
  });
});
