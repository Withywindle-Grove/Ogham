// KG-4 (#970; spec docs/specs/keep-pack-gaps.md, "Secret conditions: the screens (page 83)": the log's lines for the
// new show and hide commands): a log line for showing or hiding a part of a status from a secret condition says which
// part, in the toast's words (P-6), and names the status as the reader may see it. The database writes the change to
// the status row players read (#968: show_status_part, hide_status_part); a line players read holds only what that
// row held. Invented: "Fen lure", which players see as "Restless". Purposes:
//   Showing the name says what it is; the GM's and the players' lines read the same, as both names are on the row.
//   Showing the effect, the length or a level says which, naming the status as each reader sees it now.
//   Hiding a part says it was hidden again.
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';

// The app's registry, as the log screen reads with it: these lines are the expedition module's words (LW6, #1521).
const registry = createAppRegistry();

const names = (statusName: string, truth?: string): LogNames => ({
  me: 'user-sam',
  people: new Map([['user-priya', 'Priya']]),
  characters: new Map([['actor-wren', 'Wren']]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
  statuses: new Map([['status-fen', { who: 'Wren', name: statusName }]]),
  ...(truth ? { statusTruths: new Map([['status-fen', truth]]) } : {}),
});

let seq = 0;
/** One request's events on the status row (and, for the GM, on its truth), as the log reads them. */
const line = (type: 'status.show' | 'status.hide', changes: { before: Record<string, unknown>; after: Record<string, unknown>; table?: string }[], readerNames: LogNames) =>
  describeEntry(
    groupEntries(
      changes.map((c) => ({
        id: `event-${++seq}`,
        seq,
        type,
        level: 'simple',
        actorUserId: 'user-priya',
        targetTable: c.table ?? 'character_statuses',
        targetId: 'status-fen',
        before: c.before,
        after: c.after,
        fiat: false,
        reason: null,
        revertsEventId: null,
        requestId: `request-${type}`,
        createdAt: '2026-12-11T18:30:00Z',
      })) as LogEvent[],
    )[0]!,
    readerNames,
    registry,
  );

describe('the log of showing and hiding a part of a secret status (KG-4)', () => {
  // Purpose: showing the name says what the status is, for players and the GM alike.
  it('showing the name', () => {
    const name = [{ before: { name: 'Restless' }, after: { name: 'Fen lure' } }];
    expect(line('status.show', name, names('Fen lure'))).toBe("Priya showed the party: Wren’s Restless is Fen lure.");
    expect(line('status.show', name, names('Fen lure', 'Fen lure'))).toBe("Priya showed the party: Wren’s Restless is Fen lure.");
  });

  // Purpose: showing the effect, the length or a level says which, naming the status as players see it on their line
  // and by its truth on the GM's.
  it('showing the effect, the length or a level', () => {
    expect(line('status.show', [{ before: { note: null }, after: { note: 'Must follow the marsh lights at night.' } }], names('Restless'))).toBe("Priya showed the party what Wren’s Restless does.");
    expect(line('status.show', [{ before: { note: null }, after: { note: 'Must follow the marsh lights at night.' } }], names('Restless', 'Fen lure'))).toBe("Priya showed the party what Wren’s Fen lure does.");
    expect(line('status.show', [{ before: { secret: true, ends_at: null }, after: { secret: false, ends_at: 1800 } }], names('Restless'))).toBe("Priya showed the party how long Wren’s Restless lasts.");
    expect(line('status.show', [{ before: { levels: [{}, {}] }, after: { levels: [{ id: 'a', name: 'Uneasy' }, {}] } }], names('Restless'))).toBe("Priya showed the party a level of Wren’s Restless.");
  });

  // Purpose: the last part shown also puts the condition's id back on the row (a second change in the same request):
  // the line still names the part.
  it('the last part shown, with the condition back on the row', () => {
    const changes = [
      { before: { note: null }, after: { note: 'Must follow the marsh lights at night.' } },
      { before: { condition_id: null }, after: { condition_id: 'fen-lure' } },
    ];
    expect(line('status.show', changes, names('Restless'))).toBe("Priya showed the party what Wren’s Restless does.");
  });

  // Purpose: showing or hiding a length with no timer ("Until rest") changes nothing on the status row, only the GM's
  // own record of which parts are shown; the GM's line still says it was the length, from that record.
  it('a length with no timer, on the GM’s line', () => {
    const shown = [{ table: 'status_hidden_parts', before: { shown: [] }, after: { shown: ['duration'] } }];
    expect(line('status.show', shown, names('Restless', 'Fen lure'))).toBe("Priya showed the party how long Wren’s Fen lure lasts.");
    const hidden = [{ table: 'status_hidden_parts', before: { shown: ['notes', 'duration'] }, after: { shown: ['notes'] } }];
    expect(line('status.hide', hidden, names('Restless', 'Fen lure'))).toBe("Priya hid from the party how long Wren’s Fen lure lasts.");
  });

  // Purpose: hiding a part says it is hidden from the party again.
  it('hiding a part', () => {
    expect(line('status.hide', [{ before: { name: 'Fen lure' }, after: { name: 'Restless' } }], names('Restless', 'Fen lure'))).toBe("Priya hid from the party that Wren’s Restless is Fen lure.");
    expect(line('status.hide', [{ before: { note: 'Must follow the marsh lights at night.' }, after: { note: null } }], names('Restless'))).toBe("Priya hid from the party what Wren’s Restless does.");
    expect(line('status.hide', [{ before: { secret: false }, after: { secret: true, ends_at: null } }], names('Restless'))).toBe("Priya hid from the party how long Wren’s Restless lasts.");
  });
});
