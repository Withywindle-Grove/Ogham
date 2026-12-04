// What an Update changes, grouped by kind (spec update-at-scale, D1; ticket #380): one line per kind, in a fixed order,
// with its counts and lists. Invented entries only (hard rule 2).
import { describe, expect, it, vi } from 'vitest';
import { changesByKind, nameOrder } from './changesByKind.ts';
import { KIND_WORDS } from './kindWords.ts';
import { comparePacks, type PackEntry } from './packFile.ts';

const entry = (kind: PackEntry['kind'], id: string, data: Record<string, unknown> = {}): PackEntry => ({
  kind,
  packEntryId: id,
  name: String(data.name ?? id),
  data: { id, ...data },
});
type Diff = ReturnType<typeof comparePacks>;
const none: Diff = { added: [], renamed: [], changed: [], removed: [], unchanged: 0 };
const item = (n: number) => ({ kind: 'item' as const, packEntryId: `reed-basket-${n}`, name: `Reed basket ${n}` });

describe('changesByKind', () => {
  // Purpose: a large Update reads as a handful of lines: 812 reworded items and 3 renamed classes give two kinds, in
  // the fixed order, each with its counts and its lists.
  it('gives 812 reworded items and 3 renamed classes as two kinds, in the fixed order, with counts and lists', () => {
    const reworded = Array.from({ length: 812 }, (_, n) => item(n));
    const renamed = ['reedblade', 'fen-warden', 'lantern-keeper'].map((id) => ({
      from: { kind: 'class' as const, packEntryId: id, name: id },
      to: { kind: 'class' as const, packEntryId: `${id}-new`, name: `${id} new` },
    }));
    const kinds = changesByKind({ ...none, changed: reworded, renamed });
    expect(kinds.map((k) => k.kind)).toEqual(['class', 'item']);
    expect(kinds[0]).toEqual({
      kind: 'class',
      words: KIND_WORDS.class,
      counts: { renamed: 3, removed: 0, new: 0, reworded: 0 },
      renamed,
      removed: [],
      new: [],
      reworded: [],
    });
    expect(kinds[1]?.counts).toEqual({ renamed: 0, removed: 0, new: 0, reworded: 812 });
    expect(kinds[1]?.reworded).toEqual(reworded);
  });

  // Purpose: each of the four changes is counted under its own kind, read straight from comparePacks' comparison.
  it('counts renamed, removed, new and reworded, from comparePacks', () => {
    const before = [entry('race', 'ash-kin', { name: 'Ash-kin' }), entry('item', 'lantern'), entry('item', 'rope', { slots: 1 }), entry('item', 'bog-lamp')];
    const after = [entry('race', 'ash-born', { name: 'Ash-born', replaces: ['ash-kin'] }), entry('item', 'lantern'), entry('item', 'rope', { slots: 2 }), entry('item', 'eel-net')];
    const kinds = changesByKind(comparePacks(before, after));
    expect(kinds.map((k) => [k.kind, k.counts])).toEqual([
      ['race', { renamed: 1, removed: 0, new: 0, reworded: 0 }],
      ['item', { renamed: 0, removed: 1, new: 1, reworded: 1 }],
    ]);
    expect(kinds[1]).toMatchObject({ removed: [{ packEntryId: 'bog-lamp' }], new: [{ packEntryId: 'eel-net' }], reworded: [{ packEntryId: 'rope' }] });
  });

  // Purpose: a kind with nothing changed is left out, so no line ever reads a count of 0; nothing changed gives no lines.
  it('leaves out every kind with nothing changed', () => {
    expect(changesByKind(none)).toEqual([]);
    expect(changesByKind({ ...none, unchanged: 40 })).toEqual([]);
    const kinds = changesByKind({ ...none, removed: [{ kind: 'spell', packEntryId: 'mist-ward', name: 'Mist ward' }] });
    expect(kinds.map((k) => k.kind)).toEqual(['spell']);
    for (const k of kinds) expect(Object.values(k.counts).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  // Purpose: the order is fixed (KIND_WORDS' order), never the order the comparison happened to list them in.
  it('keeps the fixed order whatever order the changes come in', () => {
    const kinds = changesByKind({
      ...none,
      added: [
        { kind: 'shop', packEntryId: 'eel-stall', name: 'Eel stall' },
        { kind: 'condition', packEntryId: 'soaked', name: 'Soaked' },
        { kind: 'class', packEntryId: 'reedblade', name: 'Reedblade' },
      ],
    });
    const order = Object.keys(KIND_WORDS);
    expect(kinds.map((k) => k.kind)).toEqual(['class', 'condition', 'shop']);
    expect(kinds.map((k) => order.indexOf(k.kind))).toEqual([...kinds.map((k) => order.indexOf(k.kind))].sort((a, b) => a - b));
  });

  // Purpose: a huge kind is a count, never a cut list: 9,999 reworded items are all kept and counted.
  it('counts 9,999 reworded items and keeps every one in its list', () => {
    const kinds = changesByKind({ ...none, changed: Array.from({ length: 9999 }, (_, n) => item(n)) });
    expect(kinds).toHaveLength(1);
    expect(kinds[0]?.counts.reworded).toBe(9999);
    expect(kinds[0]?.reworded).toHaveLength(9999);
  });

  // Purpose: each kind's words are KIND_WORDS' own, one and many, never a second list.
  it('takes each kind’s words from KIND_WORDS', () => {
    const kinds = changesByKind({ ...none, added: [{ kind: 'npc', packEntryId: 'wren', name: 'Wren' }] });
    expect(kinds[0]?.words).toBe(KIND_WORDS.npc);
  });
});

describe('nameOrder', () => {
  // Purpose: a kind's list reads A to Z with numbers as numbers, so "Room 2" comes before "Room 10".
  it('sorts names A to Z, numbers as numbers', () => {
    expect(['Room 10', 'reed basket', 'Room 2', 'Bog lurker'].sort(nameOrder)).toEqual(['Bog lurker', 'reed basket', 'Room 2', 'Room 10']);
  });

  // Purpose: sorting a kind of 9,999 names never calls localeCompare, which with options builds a new collator for
  // every pair in Safari and kept the pop-up busy past the layout check's 2 s (#476's WebKit run).
  it('sorts 9,999 names without one localeCompare call', () => {
    const localeCompare = vi.spyOn(String.prototype, 'localeCompare');
    try {
      const names = Array.from({ length: 9999 }, (_, n) => `Reed token ${9999 - n}`);
      const sorted = [...names].sort(nameOrder);
      expect(sorted.slice(0, 3)).toEqual(['Reed token 1', 'Reed token 2', 'Reed token 3']);
      expect(sorted[9998]).toBe('Reed token 9999');
      expect(localeCompare).not.toHaveBeenCalled();
    } finally {
      localeCompare.mockRestore();
    }
  });
});
