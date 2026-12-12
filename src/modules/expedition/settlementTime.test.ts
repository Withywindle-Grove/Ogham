// A character's time in a settlement, data and logic (STL9, #1146; docs/specs/town-settlement.md SM4; ts-12, ts-26,
// ts-40, ts-56). Invented names ("Wenna", "the Reed Market"); an invented day of four unequal parts.
import { describe, expect, it } from 'vitest';
import type { DayTime } from './betweenAdventures.ts';
import { actingBlock, blockAt, liveTimeRecords, notActed, readSpent, secondVisitOf, timeWords, type TimeRecord } from './settlementTime.ts';

const HOUR = 3600;
const units = { second: 1, minute: 60, hour: HOUR, day: 24 * HOUR };
// Dawn 04:00 to 08:00, day 08:00 to 16:00, dusk 16:00 to 20:00, night 20:00 to 04:00; a block is 4 hours.
const time: DayTime = {
  kind: 'pack',
  startsAt: 4,
  parts: [
    { id: 'dawn', name: 'dawn', hours: 4 },
    { id: 'day', name: 'day', hours: 8 },
    { id: 'dusk', name: 'dusk', hours: 4 },
    { id: 'night', name: 'night', hours: 8 },
  ],
  block: { hours: 4, visits: 1 },
};

const record = (actorId: string, blockStart: number, kind: TimeRecord['kind'] = 'visit'): TimeRecord => ({
  id: `time-${actorId}-${blockStart}`, actorId, stayId: 'settled-1', placeId: 'place-mossford', kind, blockStart, blockSeconds: 4 * HOUR,
  partId: 'day', partName: 'day', spot: 'reed-market', spotName: 'the Reed Market', words: null, requestId: null, setBy: 'user-ana',
});

describe('blockAt', () => {
  it("names the part and gives the block's start and length", () => {
    // Purpose: 13:00 is in the day's second block (12:00 to 16:00), named "day", so a line can say "day" (ts-26).
    expect(blockAt(13 * HOUR, time, units)).toEqual({ start: 12 * HOUR, seconds: 4 * HOUR, partId: 'day', partName: 'day', day: 0 });
  });

  it('puts a time after midnight in the night that began the day before', () => {
    // Purpose: 02:00 belongs to the night that began at 20:00, its second block (00:00 to 04:00).
    expect(blockAt(26 * HOUR, time, units)).toMatchObject({ start: 24 * HOUR, partId: 'night', day: 0 });
  });
});

describe('actingBlock', () => {
  const base = { records: [] as TimeRecord[], actorId: 'actor-wenna', clockSeconds: 21 * HOUR, arrivedSeconds: 8 * HOUR, time, units };

  it("with Asynchronous off takes the clock's own block", () => {
    // Purpose: one shared clock (ts-7): an action is in the clock's block, whatever is free before it.
    expect(actingBlock({ ...base, anyBlock: false }).start).toBe(20 * HOUR);
  });

  it("with Asynchronous on takes the character's first free block since it arrived", () => {
    // Purpose: ts-40: Wenna arrived at 08:00 and visited then; her next action fills 12:00, not the clock's 20:00.
    expect(actingBlock({ ...base, anyBlock: true, records: [record('actor-wenna', 8 * HOUR)] }).start).toBe(12 * HOUR);
  });

  it("ignores other characters' records", () => {
    // Purpose: each character fills its own time: another's visit at 08:00 leaves Wenna's 08:00 free.
    expect(actingBlock({ ...base, anyBlock: true, records: [record('actor-oswin', 8 * HOUR)] }).start).toBe(8 * HOUR);
  });

  it("with nothing free takes the clock's block, never a later one", () => {
    // Purpose: ts-40's limit: never after the clock's block; full days fall back on the clock's own.
    const full = [8, 12, 16].map((h) => record('actor-wenna', h * HOUR));
    expect(actingBlock({ ...base, anyBlock: true, records: full }).start).toBe(20 * HOUR);
  });
});

describe('notActed', () => {
  it('names the characters with nothing in the block', () => {
    // Purpose: ts-56: before the clock closes a block, the GM is told who has not acted in it.
    expect(notActed([record('actor-wenna', 20 * HOUR, 'pass')], ['actor-wenna', 'actor-oswin'], 20 * HOUR)).toEqual(['actor-oswin']);
  });
});

describe('timeWords', () => {
  it('says each kind of record in story words, never "block"', () => {
    // Purpose: ts-26: a player reads "Wenna spends dusk at the Reed Market", never the pack's word for the unit.
    const at = { partName: 'dusk', spotName: 'the Reed Market', words: null };
    const lines = [
      timeWords({ ...at, kind: 'visit' }, 'Wenna'),
      timeWords({ ...at, kind: 'custom', words: 'Mends the eel nets' }, 'Wenna'),
      timeWords({ ...at, kind: 'pass' }, 'Wenna'),
      timeWords({ ...at, kind: 'rest', spotName: null }, 'Wenna'),
    ];
    expect(lines).toEqual(['Wenna spends dusk at the Reed Market', 'Wenna spends dusk: “Mends the eel nets”', 'Wenna lets dusk pass', 'Wenna rests through dusk']);
    expect(lines.join(' ')).not.toMatch(/block/i);
  });
});

describe('reading the answers', () => {
  it('reads a recorded time row, and leaves out an undone or broken one', () => {
    // Purpose: the screens read only what stands (hard rule 4: an undone row stays, but is not shown).
    const row = { id: 'time-1', actor_id: 'actor-wenna', stay_id: 'settled-1', place_id: 'place-mossford', kind: 'pass', block_start: 0, block_seconds: 14_400, part_id: 'dusk', part_name: 'dusk', undone: false };
    expect(liveTimeRecords([row, { ...row, id: 'time-2', undone: true }, { ...row, id: 'time-3', kind: 'nap' }]).map((r) => r.id)).toEqual(['time-1']);
    expect(readSpent({ action: row })).toMatchObject({ kind: 'recorded', record: { id: 'time-1', kind: 'pass' } });
  });

  it("reads a second visit's request and its place and part", () => {
    // Purpose: ts-12: the request the GM gets carries "Second visit at dusk" with the place, for the card's mark.
    const spent = readSpent({ request: { id: 'request-1', campaign_id: 'campaign-1', kind: 'askGm', direction: 'playerAsks', text: 'Second visit at dusk: the Reed Market', prompt: { settlementVisit: { spotName: 'the Reed Market', partName: 'dusk' } }, status: 'waiting', version: 1 } });
    expect(spent?.kind).toBe('asked');
    expect(spent?.kind === 'asked' ? secondVisitOf(spent.request) : null).toEqual({ spotName: 'the Reed Market', partName: 'dusk' });
    expect(secondVisitOf({ kind: 'describe', prompt: {} })).toBeNull();
  });
});
