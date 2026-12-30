// The patron's standing as data (MP-1, #989): the stored row read, the command's rule and its log sentence.
import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { LogEntry, LogNames, LogWords } from '../../core/events.ts';
import { NO_STANDING, readStanding, setPatronStanding } from './patronStanding.ts';

const gm: CurrentUser = { id: 'user-gm', roles: { reedmouth: 'gm' } };
const player: CurrentUser = { id: 'user-wren', roles: { reedmouth: 'player' } };
const wren = { id: 'wren', campaignId: 'reedmouth' };

describe('readStanding', () => {
  // Purpose: no row is a character favoured with nothing set.
  it('reads no row as favoured with nothing', () => {
    expect(readStanding(null)).toEqual(NO_STANDING);
  });

  // Purpose: a stored row reads as its standing, and a spells-a-day entry out of shape is passed over.
  it('reads a stored disfavour', () => {
    const row = { favoured: false, since: 3600, rolls: 1, spells_a_day: [{ level: 2, count: 0 }, { level: 'x', count: 1 }], other: null, why: 'Left the lantern unlit', atone: ' ' };
    expect(readStanding(row)).toEqual({ favoured: false, since: 3600, rolls: 1, spellsADay: [{ level: 2, count: 0 }], other: null, why: 'Left the lantern unlit', atone: null });
  });
});

describe('character.setPatronStanding', () => {
  // Purpose: only the GM may set a standing (hard rule 5; the database refuses the same).
  it('is the GM’s only', () => {
    expect(setPatronStanding.allowed(gm, wren)).toBe(true);
    expect(setPatronStanding.allowed(player, wren)).toBe(false);
  });

  const wordsWith = (more: Partial<LogNames> = {}) => {
    const names = { characters: new Map([['wren', 'Wren']]), ...more } as unknown as LogNames;
    return { names, who: 'Sam', by: (s: string) => `Sam ${s}.`, gm: 'Your GM', named: (map: Map<string, string>, id: unknown, fallback: string) => (typeof id === 'string' ? map.get(id) : undefined) ?? fallback } as unknown as LogWords;
  };

  // Purpose (#2190): the line names the patron by its pack's word, for that character alone.
  it("says the patron by its pack's word", () => {
    const entry = { main: { targetId: 'wren', after: { favoured: false } }, events: [] } as unknown as LogEntry;
    expect(setPatronStanding.describe!(entry, wordsWith({ patronWords: new Map([['wren', 'circle']]) }))).toBe('Sam marked Wren disfavoured by their circle.');
    expect(setPatronStanding.describe!(entry, wordsWith({ patronWords: new Map([['ash', 'circle']]) }))).toBe('Sam marked Wren disfavoured by their patron.');
  });

  // Purpose: its log line says what changed: the switch, or the disfavour's words.
  it('words its log line', () => {
    const words = wordsWith();
    const entry = (after: Record<string, unknown>) => ({ main: { targetId: 'wren', after }, events: [] }) as unknown as LogEntry;
    expect(setPatronStanding.describe!(entry({ favoured: false }), words)).toBe('Sam marked Wren disfavoured by their patron.');
    expect(setPatronStanding.describe!(entry({ favoured: true }), words)).toBe('Sam marked Wren favoured by their patron.');
    expect(setPatronStanding.describe!(entry({ why: 'Broke the vigil' }), words)).toBe("Sam changed Wren's disfavour.");
  });
});
