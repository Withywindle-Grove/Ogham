import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../core/events.ts';
import { stashSends, stashToastWords } from './stashWords.ts';

// The stash toast (K18e of docs/specs/scene-pack.md, piece F; page 45's FD2 and FD2b, approved 2026-11-26): "Your GM
// put <things> in the party stash.", the things as the log's line lists them, with no place. Invented names: Lamp oil,
// a bronze ring, a bog lurker.
let seq = 0;
function event(extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type: 'find.give',
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'inventory_lines',
    targetId: `line-${seq}`,
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: 'request-1',
    createdAt: '2026-11-28T18:30:00Z',
    ...extra,
  };
}
const toStash = (extra: Record<string, unknown> = {}) => JSON.stringify({ find: { to: null, ...extra } });
const sent = (name: string, qty: number, request = 'request-1', item_data: Record<string, unknown> = {}) =>
  event({ after: { name, qty, actor_id: null, location_id: 'place-stash', item_data }, reason: toStash(), requestId: request });
const herons = (key: string, n: number) => `${n} ${key === 'heron' ? 'herons' : key}`;
const toasts = (events: LogEvent[]) => stashSends(events).map((send) => stashToastWords(send, herons));

describe('the stash toast’s words (K18e)', () => {
  // Purpose: one thing reads as FD2 draws it.
  it('says "Your GM put Lamp oil ×8 in the party stash."', () => {
    expect(toasts([sent('Lamp oil', 8)])).toEqual(['Your GM put Lamp oil ×8 in the party stash.']);
  });

  // Purpose: a long name and ×999 are said whole, never cut (FD2b B).
  it('says a long name and ×999 whole', () => {
    const long = 'The Old Lantern of the Drowned and of the Nine Tides';
    expect(toasts([sent(long, 999)])).toEqual([`Your GM put ${long} ×999 in the party stash.`]);
  });

  // Purpose: two things of one send are one toast, listed as the log's line lists them.
  it('lists two things of one send in one toast', () => {
    expect(toasts([sent('Lamp oil', 8), sent('Bronze ring', 1)])).toEqual(['Your GM put Lamp oil ×8, Bronze ring in the party stash.']);
  });

  // Purpose: coin says its amount as the log's line says it, after the things.
  it('says coin as the log says it', () => {
    const coin = event({ targetTable: 'purses', targetId: 'purse-stash', before: { coins: { heron: 2 } }, after: { coins: { heron: 22 } }, reason: toStash({ coin: true }) });
    expect(toasts([sent('Lamp oil', 8), coin])).toEqual(['Your GM put Lamp oil ×8, 20 herons in the party stash.']);
  });

  // Purpose: an unidentified thing is named as it appears, never what it really is.
  it('names an unidentified thing as it appears', () => {
    const said = toasts([sent('Dull grey ring', 1, 'request-1', { trueName: 'Ring of the Bog Lurker' })]);
    expect(said).toEqual(['Your GM put Dull grey ring in the party stash.']);
    expect(said[0]).not.toContain('Bog Lurker');
  });

  // Purpose: the toast names no place and no hoard, even where the reader's lines carry them.
  it('names no place and no hoard', () => {
    const where = event({ targetTable: 'places', targetId: 'place-weirs', after: { learned: [] }, reason: toStash({ placeId: 'place-weirs', hoardId: 'hoard-chest' }) });
    expect(toasts([sent('Lamp oil', 8), where])).toEqual(['Your GM put Lamp oil ×8 in the party stash.']);
  });

  // Purpose: only the GM's sends to the stash count, each whole and oldest first: not a send to a character, not a
  // player's "Put in", not a send undone, not an Undo's own lines.
  it('counts only the GM’s sends to the stash, each whole, oldest first', () => {
    const toWren = event({ after: { name: 'Eel spear', qty: 1, actor_id: 'actor-wren', location_id: null }, reason: JSON.stringify({ find: { to: 'actor-wren' } }), requestId: 'request-wren' });
    const putIn = event({ type: 'inventory.move', actorUserId: 'user-sam', requestId: 'request-put', before: { location_id: null }, after: { name: 'Reed rope', location_id: 'place-stash' } });
    const first = sent('Lamp oil', 8, 'request-first');
    const undone = sent('Silver key', 1, 'request-undone');
    const undo = event({ type: 'find.undo', targetId: undone.targetId, before: undone.after, after: null, revertsEventId: undone.id, requestId: 'request-undo' });
    const later = sent('Bronze ring', 1, 'request-later');
    const newestFirst = [first, toWren, putIn, undone, undo, later].reverse();
    expect(toasts(newestFirst)).toEqual(['Your GM put Lamp oil ×8 in the party stash.', 'Your GM put Bronze ring in the party stash.']);
  });
});
