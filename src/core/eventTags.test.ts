// The tag every request of a command carries (eventTags.ts): its part numbers. A stand-in connection keeps the header
// each request was given.
import { describe, expect, it } from 'vitest';
import { EVENT_HEADER, taggedDb } from './eventTags.ts';
import type { Db } from './supabase.ts';

/** A connection whose `from` gives a request that keeps its headers, and the tags they carried, decoded. */
function standIn() {
  const sent: Headers[] = [];
  const db = {
    from: () => {
      const headers = new Headers();
      sent.push(headers);
      return { headers };
    },
  } as unknown as Db;
  const parts = () => sent.map((h) => (JSON.parse(atob(h.get(EVENT_HEADER)!)) as { part: number; type: string }));
  return { db, parts };
}

describe('taggedDb part numbers', () => {
  // Purpose: a command's requests are numbered 0, 1, 2… in order, so a repeat of the command matches each with its own.
  it('numbers the requests from 0', () => {
    const { db, parts } = standIn();
    const tagged = taggedDb(db, { type: 'time.advance', level: 'verbose', requestId: crypto.randomUUID() });
    tagged.from('campaign_clocks');
    tagged.from('camps');
    expect(parts().map((p) => p.part)).toEqual([0, 1]);
  });

  // Purpose: a second tag inside the same request (the morning's reset in a step, CS2) counts on from the part it is
  // given, so its requests never take a number the step's own requests use.
  it('counts on from a given first part', () => {
    const { db, parts } = standIn();
    const tagged = taggedDb(db, { type: 'town.reset', level: 'simple', requestId: crypto.randomUUID(), part: 100 });
    tagged.from('campaigns');
    tagged.from('campaigns');
    expect(parts()).toMatchObject([
      { type: 'town.reset', part: 100 },
      { type: 'town.reset', part: 101 },
    ]);
  });
});
