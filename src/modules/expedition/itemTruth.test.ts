// B15's eye on a magic item's piece, the GM's side: which lines it names. A name revealed is revealed to everyone
// (Francis, 2026-11-21, replacing b15f-6), so the eye names the item wherever it went, whoever holds it and whichever
// group they are in. The database's side: supabase/tests/p2p-b15-item-truth.test.ts (8 and 9).
import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import { foundAtOf, heldLinesOf } from './itemTruth.ts';

const event = (id: string, request: string, extra: Partial<LogEvent> = {}): LogEvent => ({
  id, seq: Number(id.replace(/\D/g, '')), type: 'find.give', level: 'simple', actorUserId: 'gm', targetTable: 'inventory_lines', targetId: `line-${id}`, before: null, after: {}, fiat: false,
  reason: null, revertsEventId: null, requestId: request, createdAt: '2026-11-20T10:00:00Z', ...extra,
});
const find = (to: string | null, placeId = 'wreck') => JSON.stringify({ find: { to, placeId, rows: ['2:thing'] } });

// Three sends of the hooded lantern (thing row 2) from the Wreck: to Wren (group 1), to Ash (group 2) and to the stash.
const events = [
  event('e1', 'r1', { reason: find('wren') }),
  event('e2', 'r2', { reason: find('ash') }),
  event('e3', 'r3', { reason: find(null) }),
];

describe("a magic item's eye names the item wherever it went", () => {
  // Purpose: the eye names every line the thing went to, a character's pack in either group and the party stash alike:
  // once revealed, the name is everyone's, the party split or not.
  it('names every line the thing went to, whoever holds it', () => {
    expect(heldLinesOf(events, 'wreck', 2)).toEqual(['line-e1', 'line-e2', 'line-e3']);
  });

  // Purpose: a send that was undone, a send from another place and another thing row name nothing.
  it('leaves out an undone send, another place and another thing', () => {
    const more = [
      ...events,
      event('e4', 'r4', { type: 'find.give', targetId: null, revertsEventId: 'e2', requestId: 'r5' }),
      event('e6', 'r6', { reason: find('wren', 'cove') }),
    ];
    expect(heldLinesOf(more, 'wreck', 2)).toEqual(['line-e1', 'line-e3']);
    expect(heldLinesOf(events, 'wreck', 1)).toEqual([]);
  });

  // Purpose (#1674): from the line someone carries back to the thing in the book, for its eyes on the item's sheet; a
  // send undone and a line no send made lead nowhere.
  it('leads from a line back to the thing it was', () => {
    const undone = [...events, event('e4', 'r4', { targetId: null, revertsEventId: 'e2', requestId: 'r5' })];
    expect(foundAtOf(undone, 'line-e1')).toEqual({ placeId: 'wreck', itemKey: '2:thing', name: '', entryId: null, packId: null, sentAt: '2026-11-20T10:00:00Z', sentSeq: 1, recorded: false });
    expect(foundAtOf(undone, 'line-e2')).toBeNull();
    expect(foundAtOf(undone, 'line-e9')).toBeNull();
  });

  // Purpose (review of #1674, finding 1): coin a person carries makes no line, though its key does not end in ":coin":
  // the things after it keep their own lines, and say what they were made as.
  it('steps over a person’s coin', () => {
    const rows = ['held:sedge:holds-1', 'held:sedge:lantern', 'held:sedge:holds-3'];
    const sent = [
      event('e1', 'r1', { after: { name: 'Lantern', source_entry_id: 'lantern', source_pack_id: 'reed-rules' } }),
      event('e2', 'r1', { after: { name: 'String of rings', source_entry_id: null } }),
      event('e3', 'r1', { createdAt: '2026-11-20T10:00:01Z', targetTable: 'places', targetId: 'wreck', reason: JSON.stringify({ find: { to: 'wren', placeId: 'wreck', rows } }), after: { rows, units: [{ key: rows[0], coin: 'heron', qty: 5, of: 5 }, { key: rows[1], qty: 1, of: 1 }, { key: rows[2], qty: 1, of: 1 }] } }),
    ];
    expect(foundAtOf(sent, 'line-e1')).toEqual({ placeId: 'wreck', itemKey: rows[1], name: 'Lantern', entryId: 'lantern', packId: 'reed-rules', sentAt: '2026-11-20T10:00:01Z', sentSeq: 3, recorded: false });
    expect(foundAtOf(sent, 'line-e2')).toEqual({ placeId: 'wreck', itemKey: rows[2], name: 'String of rings', entryId: null, packId: null, sentAt: '2026-11-20T10:00:01Z', sentSeq: 3, recorded: false });
    // A send that wrote down its magic items says so, also when it was sure of none (#2113).
    const recorded = sent.map((e) => (e.targetTable === 'places' ? { ...e, after: { ...e.after, items: [] } } : e));
    expect(foundAtOf(recorded, 'line-e1')?.recorded).toBe(true);
  });

  // Purpose: a send whose lines and things do not count the same says nothing of any of them: no guess.
  it('says nothing where the lines and the things do not match', () => {
    const rows = ['0:thing', '1:thing'];
    const sent = [event('e1', 'r1', { reason: JSON.stringify({ find: { to: 'wren', placeId: 'wreck', rows } }) })];
    expect(foundAtOf(sent, 'line-e1')).toBeNull();
    expect(heldLinesOf(sent, 'wreck', 0)).toEqual([]);
  });
});
