// A trap armed, sprung and disarmed (M12 of the Scene build, #1796): what a device sends, how it reads the state and an
// alert, and the lines of the log. What the calls do is the shared scenarios'
// (src/testing/scenarios/trapState.scenario.ts). Invented names.
import { describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import type { CurrentUser } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { disarmTrap, loadTrapAlerts, rearmTrap, springTrap, toTrapChange, trapStateOf, trapStatesOf, type SpringTrap } from './trapState.ts';

const registry = createAppRegistry();
const trap = { campaignId: 'c', placeId: 'p', rowId: 'low-beam' };
const row = { id: 't', place_id: 'p', row_id: 'low-beam', state: 'sprung', trap_name: 'The low beam', caught: [{ actor: 'wren', name: 'Wren', damage: 4, words: ['Duck'] }] };

/** What a call sends and answers, with the database's answer given. */
async function call<T>(run: (db: Db) => Promise<T>, data: unknown = row) {
  const rpc = vi.fn(async () => ({ data, error: null }));
  const done = await run({ rpc } as unknown as Db);
  return { done, sent: (rpc.mock.calls as unknown[][])[0] };
}
const user = {} as CurrentUser;

describe('what is sent and read', () => {
  // Purpose: only who, how much, which conditions and the typed words leave the device: no word of the trap's own.
  it('sends a spring, with nobody caught too', async () => {
    const people: SpringTrap['people'] = [
      { characterId: 'wren', damage: 4, conditions: [{ id: 'soaked', timer: { seconds: 600, unit: 'turn' }, hidden: true }, { id: 'singed', timer: null }], words: ['Duck'] },
      { characterId: 'moss', damage: 0 },
    ];
    const at = { campaign: 'c', place: 'p', book_row: 'low-beam' };
    const { done, sent } = await call((db) => springTrap.run(db, user, { ...trap, people }));
    expect(sent).toEqual(['spring_trap', { ...at, people: [
      { actor: 'wren', damage: 4, conditions: [{ id: 'soaked', seconds: 600, unit: 'turn', hidden: true }, { id: 'singed' }], words: ['Duck'] },
      { actor: 'moss', damage: 0, conditions: [], words: [] },
    ] }]);
    expect(done).toEqual({ ok: true, value: toTrapChange(row) });
    expect((await call((db) => springTrap.run(db, user, { ...trap, people: [] }))).sent).toEqual(['spring_trap', { ...at, people: [] }]);
    expect((await call((db) => disarmTrap.run(db, user, trap))).sent).toEqual(['change_trap', { ...at, to_state: 'disarmed' }]);
    expect((await call((db) => rearmTrap.run(db, user, trap))).sent).toEqual(['change_trap', { ...at, to_state: 'armed' }]);
  });

  // Purpose: a change's row becomes the change; one that caught nobody, or is no spring, names nobody.
  it('reads a change', () => {
    expect(toTrapChange(row)).toEqual({ id: 't', placeId: 'p', rowId: 'low-beam', state: 'sprung', trapName: 'The low beam', people: [{ characterId: 'wren', name: 'Wren', damage: 4, words: ['Duck'] }] });
    expect(toTrapChange({ ...row, state: 'disarmed', caught: null }).people).toEqual([]);
  });

  // Purpose: a trap is known by its place and its row together, and is armed where nothing says otherwise.
  it('reads a state, armed with no row', () => {
    const states = trapStatesOf([{ place_id: 'p', row_id: 'low-beam', state: 'disarmed' }]);
    expect([trapStateOf(states, 'p', 'low-beam'), trapStateOf(states, 'q', 'low-beam'), trapStateOf(states, 'p', 'net')]).toEqual(['disarmed', 'armed', 'armed']);
  });

  // Purpose: an alert's effects are statuses, with a time only where one is told, and the typed words; a read that fails is null.
  it("reads a player's alerts, their own or the GM's view of them", async () => {
    const effects = [{ name: 'Singed', stacks: 2 }, { name: 'Soaked', seconds: 600, unit: 'turn' }, { words: 'Duck' }];
    const answer = [{ alert_id: 'a', character_id: 'wren', damage: 4, effects }];
    const { done, sent } = await call((db) => loadTrapAlerts(db, 'c', 'user-sam'), answer);
    expect(done).toEqual([{ id: 'a', characterId: 'wren', damage: 4, effects: [{ name: 'Singed', stacks: 2, time: null }, { name: 'Soaked', stacks: 1, time: { seconds: 600, unit: 'turn' } }, { words: 'Duck' }] }]);
    expect(sent).toEqual(['trap_alerts_for_me', { campaign: 'c', as_player: 'user-sam' }]);
    expect((await call((db) => loadTrapAlerts(db, 'c'), answer)).sent).toEqual(['trap_alerts_for_me', { campaign: 'c' }]);
    expect(await loadTrapAlerts({ rpc: async () => ({ data: null, error: { message: 'offline' } }) } as unknown as Db, 'c')).toBeNull();
  });
});

describe('what the log says of an Undo', () => {
  const names = { me: 'user-gm', people: new Map(), characters: new Map([['wren', 'Wren']]), locations: new Map(), statuses: new Map(), eventTypes: new Map([['harm-1', 'character.harmed']]) } as unknown as LogNames;
  let seq = 0;
  const undo = (table: string, id: string, of: string, after: Record<string, unknown>): LogEvent => {
    seq += 1;
    return { id: `event-${seq}`, seq, type: 'event.undo', level: 'simple', actorUserId: 'user-gm', targetTable: table, targetId: id, before: {}, after, requestId: 'request-1', createdAt: '2026-12-24T20:00:00Z', revertsEventId: of } as unknown as LogEvent;
  };
  const say = (events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);

  // Purpose: the Undo of a spring says whose harm it took back; of a disarming, only that a state was; each Undo's Undo says
  // the other way; and with the harm's lines alone, as a player reads them, no trap is named.
  it('names a trap only where its line is read', () => {
    const harm = undo('actors', 'wren', 'harm-1', { hp_current: 6 });
    const spring = (undone: boolean) => [undo('trap_changes', 't', 'spring-1', { undone }), undo('trap_spring_lines', 'l', 'spring-2', { undone })];
    expect(say([...spring(true), harm])).toBe('You undid what a trap did to Wren.');
    expect(say(spring(true))).toBe('You undid the springing of a trap.');
    expect(say(spring(false))).toBe('You put back what a trap did.');
    expect(say([undo('trap_changes', 't', 'disarm-1', { undone: true })])).toBe("You undid a change of a trap's state.");
    expect(say([undo('trap_changes', 't', 'disarm-1', { undone: false })])).toBe("You put a trap's state back.");
    expect(say([harm])).toBe('You undid the harm to Wren.');
  });
});
