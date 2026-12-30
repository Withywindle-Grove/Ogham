// A group's open night (M13 of the Scene build, #1804): what a device sends for each character, the line each change
// writes in the log, and that a morning counts as a move of the clock. What the calls do is the shared scenarios'
// (src/testing/scenarios/groupNights.scenario.ts). Every name is invented.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { NIGHT_REFUSALS, nightResultsSent, toGroupNight } from './groupNights.ts';
import { CLOCK_MOVES } from './play.ts';

// Node's own module, imported by a joined name: the app's type settings leave Node's types out.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

const registry = createAppRegistry();
const names = {
  me: 'user-gm', people: new Map([['user-gm', 'Priya']]), characters: new Map([['wren', 'Wren'], ['moss', 'Moss']]), locations: new Map(),
  statuses: new Map([['status-1', { who: 'Moss', name: 'Sore-boned' }]]),
} as unknown as LogNames;
let seq = 0;
const event = (type: string, table: string, id: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, more: Partial<LogEvent> = {}): LogEvent => {
  seq += 1;
  return {
    id: `event-${seq}`, seq, type, level: 'simple', actorUserId: 'user-gm', targetTable: table, targetId: id, before, after,
    requestId: 'request-1', createdAt: '2026-12-22T20:00:00Z', revertsEventId: null, ...more,
  } as unknown as LogEvent;
};
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);
const closed = event('night.end', 'group_nights', 'night-1', { closed: null }, { closed: 'morning' });

describe("a group's open night", () => {
  // Purpose: a row and a row of the read become the same night, and only a true `broken` breaks it.
  it('reads a night', () => {
    expect(toGroupNight({ id: 'n', group_number: 2, began_at: '600', ends_at: '33000', broken: null })).toEqual({ id: 'n', group: 2, beganAt: 600, endsAt: 33000, broken: false });
  });

  // Purpose: the database refuses a key it does not know and a value that says nothing, so an empty list, no healing and
  // no spells are left out, and a bad night sends its conditions.
  it('sends each character only what they got', () => {
    const lamp = { spell: 'mire-lamp', level: 1 };
    const sore = { name: 'Sore-boned', conditionId: null, icon: null, stacks: false, levels: null, note: null };
    expect(
      nightResultsSent([
        { characterId: 'wren', well: true, spells: { ready: [lamp] }, uses: ['Bird friend'], heal: 2 },
        { characterId: 'ash', well: true, uses: [], heal: 0, conditions: [] },
        { characterId: 'moss', well: false, spells: { ready: [], chosen: [lamp] }, conditions: [sore] },
      ]),
    ).toEqual([
      { actor: 'wren', well: true, spells: { ready: [lamp] }, uses: ['Bird friend'], heal: 2 },
      { actor: 'ash', well: true },
      { actor: 'moss', well: false, spells: { ready: [], chosen: [lamp] }, conditions: [sore] },
    ]);
  });

  // Purpose: Next turn, Roll back and the players' toast ask this list what moves the clock: a morning does.
  it('counts a morning as a move of the clock', () => {
    expect(CLOCK_MOVES).toContain('night.end');
  });
});

describe("the database's sentences about an open night", () => {
  // Purpose (#2424): the Scene puts its own words in place of these two, found by the whole sentence. When the newest
  // migration that makes the function says it otherwise, or a migration says "rests until morning" in a third way, the
  // Scene would show the database's words, so this fails.
  it('are the two the Scene knows', () => {
    const files = Object.keys(import.meta.glob('/supabase/migrations/*.sql')).sort();
    const written = files.map((path) => fs.readFileSync(`.${path}`, 'utf8').replaceAll("''", "'"));
    const newest = (name: string) => written.findLast((sql) => new RegExp(`create (or replace )?function public\\.${name}\\(`, 'i').test(sql)) ?? '';
    expect(newest('open_camp')).toContain(`raise exception '${NIGHT_REFUSALS.camp}'`);
    expect(newest('start_night')).toContain(`raise exception '${NIGHT_REFUSALS.again}'`);
    const said = written.flatMap((sql) => [...sql.matchAll(/raise exception '(The party rests until[^\n]*)';/g)].map((m) => m[1]));
    expect([...new Set(said)].sort()).toEqual([NIGHT_REFUSALS.again, NIGHT_REFUSALS.camp].sort());
  });
});

describe('what the log says of a night', () => {
  // Purpose: the GM reads each result by its character, in the order of their names and not of the lines; where the row
  // names another group the start says which.
  it('says what each character got, by name', () => {
    expect(say(event('night.start', 'group_nights', 'night-1', null, { group_number: 2, began_at: 0, ends_at: 9 }))).toBe("You started a night's rest for Group 2.");
    expect(
      say(
        event('night.end', 'campaign_clocks', 'clock-1', { seconds: 0 }, { seconds: 32400 }),
        event('night.slept', 'actors', 'wren', { hp_current: 3 }, { hp_current: 5 }),
        event('night.slept', 'character_statuses', 'status-9', null, { actor_id: 'moss', name: 'Cold feet', stacks: 1 }),
        closed,
      ),
    ).toBe('The party slept. Moss: Cold feet. Wren: 2 HP back.');
  });

  // Purpose: a morning whose clock did not move says the same line, led by the rests; never "moved the clock".
  it('says the same where no clock moved', () => {
    expect(say(event('night.rested', 'character_rests', 'rest-wren', { rested_at: null }, { rested_at: 32400 }), closed)).toBe('The party slept.');
  });

  // Purpose: an Undo is told by what it gave back: the start, the break and the putting away each say their own.
  it('says what an Undo gave back', () => {
    const undo = (type: string, before: Record<string, unknown>, after: Record<string, unknown>) => {
      const from = event(type, 'group_nights', 'night-1', after, before);
      return say(event('event.undo', 'group_nights', 'night-1', before, after, { revertsEventId: from.id, requestId: 'request-2' }));
    };
    expect(undo('night.start', { undone: false }, { undone: true })).toBe("You undid the start of the party's night.");
    expect(undo('night.break', { broken: true }, { broken: false })).toBe("You undid breaking the party's night.");
    expect(undo('night.putAway', { closed: 'putAway' }, { closed: null })).toBe("You undid putting away the party's night.");
  });
});
