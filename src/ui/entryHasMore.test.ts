// cef-9 (creation-entry-format, sitting A, 2026-12-06), seam 1: the one function the entry pop-up and the row's ⓘ both
// read. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { entryHasMore } from './entryHasMore.ts';

describe('entryHasMore (cef-9)', () => {
  it('is false exactly for the empty entry: no heading, list, lead or description', () => {
    // Purpose: the row drops its ⓘ in the one case the pop-up would say "Your setting says nothing more about …".
    expect(entryHasMore({ headings: [] })).toBe(false);
    expect(entryHasMore({ headings: [], list: [], lead: '', description: [] })).toBe(false);
  });

  it('is true for a heading, a list, a lead or a description, each alone', () => {
    // Purpose: any one thing more to read keeps the row's ⓘ.
    expect(entryHasMore({ headings: [{ label: 'Rules', text: 'Mends any net by dusk.' }] })).toBe(true);
    expect(entryHasMore({ headings: [], list: [{ key: 'ember', name: 'Ember' }] })).toBe(true);
    expect(entryHasMore({ headings: [], lead: 'Knots, and the gossip that goes with them.' })).toBe(true);
    expect(entryHasMore({ headings: [], description: ['They mend by lantern light.'] })).toBe(true);
  });

  it('counts a part on a heading (chips, a ladder, a table) as more, since it rides on its heading', () => {
    // Purpose: a kindred's open classes as chips, or a patron's ladder, keep the ⓘ.
    expect(entryHasMore({ headings: [{ label: 'Open classes', chips: [{ id: 'warden', name: 'Lantern Warden' }] }] })).toBe(true);
    expect(entryHasMore({ headings: [{ label: 'Garb', lines: true, bullets: [{ name: 'First', effect: 'A grey hood' }] }] })).toBe(true);
  });

  it('counts a part after the headings (a level table, an item’s lines) as more, and nothing drawn as none', () => {
    // Purpose: a class with only its level table, or an item with only its cost, keeps the ⓘ; an empty part does not.
    expect(entryHasMore({ headings: [], part: true })).toBe(true);
    expect(entryHasMore({ headings: [], part: { table: 'by level' } })).toBe(true);
    for (const part of [undefined, null, false, '']) expect(entryHasMore({ headings: [], part })).toBe(false);
  });
});
