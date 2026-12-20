// The party stash's screen in words (K11; mockup pack/08 PK1, PK4, PK9b). Invented names: Tam, Ash, a silver ewer,
// torches.
import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../core/events.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { StashMove } from '../modules/inventory/stashHistory.ts';
import { factWords, putInWords, recentWhen, recentWords, stashSends, stashToastWords, thingCount, thingWords } from './stashWords.ts';

const move = (over: Partial<StashMove> = {}): StashMove => ({
  lineId: 'line-ewer',
  direction: 'in',
  who: { gm: false, characterId: 'actor-tam' },
  when: { day: 2, date: '2026-11-14T10:00:00.000Z', today: false },
  qty: null,
  name: null,
  leftPlay: false,
  type: 'inventory.move',
  requestId: null,
  undoable: true,
  seq: 1,
  eventId: 'event-1',
  userId: 'user-tam',
  ...over,
});
const today = { day: 3, date: '2026-11-14T10:00:00.000Z', today: true };
const line = (over: Partial<InventoryLine> = {}) => ({ name: 'Silver ewer', details: {}, qty: 1, stack: 1, ...over }) as InventoryLine;

describe('the stash in words (K11)', () => {
  // Purpose: the Pack's row and the first fact count what is in the stash as things, one or many.
  it('counts things: "1 thing", "7 things"', () => {
    expect(thingCount(1)).toBe('1 thing');
    expect(thingCount(7)).toBe('7 things');
    expect(thingCount(0)).toBe('0 things');
  });

  // Purpose: a fact names the thing and how many as PK4 draws it ("Torches ×2"), then who and when; without a name for
  // who, the when alone, with a capital.
  it('a fact reads "Silver ewer. Tam, today." and "Torches ×2. Day 2." without who', () => {
    expect(factWords(thingWords(line(), 1), 'Tam', move({ when: today }))).toBe('Silver ewer. Tam, today.');
    expect(factWords(thingWords(line({ name: 'Torches' }), 2), null, move())).toBe('Torches ×2. Day 2.');
  });

  // Purpose: a row's line says it or them by the stack's count, "Your GM" for the GM, and the when alone without who.
  it('a row reads "Tam put it in, today.", "Ash put them in, day 2.", "Put in day 2."', () => {
    expect(putInWords(line(), 'Tam', move({ when: today }))).toBe('Tam put it in, today.');
    expect(putInWords(line({ name: 'Bundle of reeds', qty: 8, stack: 10 }), 'Ash', move())).toBe('Ash put them in, day 2.');
    expect(putInWords(line(), 'Your GM', move())).toBe('Your GM put it in, day 2.');
    expect(putInWords(line(), null, move())).toBe('Put in day 2.');
  });

  // Purpose: a recent line says put in or took; a thing that left play has none (the log says how it went); "Someone"
  // where the log can't say who; when, with a capital, under it.
  it('a recent line reads "Tam put in Silver ewer." or "Ash took Torches ×2."; none for a thing that left play', () => {
    expect(recentWords(move(), 'Tam', 'Silver ewer')).toBe('Tam put in Silver ewer.');
    expect(recentWords(move({ direction: 'out' }), 'Ash', 'Torches ×2')).toBe('Ash took Torches ×2.');
    expect(recentWords(move({ direction: 'out', leftPlay: true }), 'Ash', 'Torches ×2')).toBeNull();
    expect(recentWords(move(), null, 'Silver ewer')).toBe('Someone put in Silver ewer.');
    expect(recentWhen(move({ when: today }))).toBe('Today');
    expect(recentWhen(move())).toBe('Day 2');
  });

  // Purpose (#1437): a thing moved by a division reads as the division by who divided, never as a take by who got it.
  it('a division reads "Sam divided the stash.", not a take', () => {
    expect(recentWords(move({ direction: 'out', type: 'stash.divide' }), 'Sam', 'Silver ewer')).toBe('Sam divided the stash.');
    expect(recentWords(move({ direction: 'out', type: 'stash.divide' }), null, 'Silver ewer')).toBe('Someone divided the stash.');
  });

  // Messy data: a very long name is kept whole, and 999 of a thing reads as such.
  it('keeps a long name whole and reads 999', () => {
    const long = 'A very long name for a sack that was once a sail and is now mostly patches';
    expect(thingWords(line({ name: long }), 999)).toBe(`${long} ×999`);
  });
});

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
