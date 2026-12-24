// @vitest-environment node
// How the player's Quest sorts its rumours (#2055; page 97, 97-P11), on what a player's device is sent: names alone.
// The whole sheet is questSheet.test.tsx's.
import { describe, expect, it } from 'vitest';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { SendPlace } from '../modules/expedition/playerMarks.ts';
import type { CallSend } from '../modules/library/callCards.ts';
import { questOf } from './playersQuest.ts';

const units: TimeUnits = { turn: 600, hour: 3600, day: 86400 };

/** The headings, each with its cards' last lines, for rumours heard at these places, the newest first. */
function sorted(...heard: ([area: string | null, place: string | null] | null)[]) {
  const sends = heard.map(
    (_, n): CallSend => ({ id: `r${n}`, campaignId: 'c', kind: 'rumour', actorId: null, actorName: null, playerUserId: null, body: `Rumour ${n}`, pays: '', createdAt: new Date(Date.UTC(2026, 0, 1, 0, 60 - n)).toISOString() }),
  );
  const places = new Map<string, SendPlace>();
  heard.forEach((at, n) => at && places.set(`r${n}`, { areaName: at[0], placeName: at[1], clockSeconds: 0 }));
  const quest = questOf({ calls: { sends, seen: new Map() }, playerId: 'sam', marks: null, places, sent: null, units, tapped: new Map() });
  return quest.places.map((group) => [group.name, group.cards.map((card) => card.told.origin.join('; '))]);
}

describe('the rumours’ headings (#2055)', () => {
  // Purpose: two places of one area share its heading, also with another area's rumour between them, and each card names its
  // own place.
  it('puts two places of one area under one heading', () => {
    expect(sorted(['Saltwick', 'The Tarred Door'], ['The Reed Fens', 'The chapel'], ['Saltwick', 'The jetty'])).toEqual([
      ['Saltwick', ['The Tarred Door, Day 1', 'The jetty, Day 1']],
      ['The Reed Fens', ['The chapel, Day 1']],
    ]);
  });

  // Purpose: the place's name does not sort where there is an area: one name in two areas is two places.
  it('keeps one place name in two areas apart', () => {
    expect(sorted(['Saltwick', 'The well'], ['The Reed Fens', 'The well'])).toEqual([
      ['Saltwick', ['The well, Day 1']],
      ['The Reed Fens', ['The well, Day 1']],
    ]);
  });

  // Purpose: an area and a place of one name are one heading, for a name is all a player is sent; each card still says no more
  // than its own read gave.
  it('puts an area and a place of one name under one heading', () => {
    expect(sorted(['Saltwick', 'The jetty'], [null, 'Saltwick'])).toEqual([['Saltwick', ['The jetty, Day 1', 'Day 1']]]);
  });

  // Purpose: a place with no area is the heading itself, an area with no place heads the day alone, and with neither, or for
  // an old rumour with no place kept, there is one heading with no name.
  it('draws an area with no place, a place with no area, and neither', () => {
    expect(sorted(['Saltwick', null], [null, 'The tide mill'], [null, null], null)).toEqual([
      ['Saltwick', ['Day 1']],
      ['The tide mill', ['Day 1']],
      [null, ['Day 1', '']],
    ]);
  });
});
