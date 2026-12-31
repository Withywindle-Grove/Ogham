// "Who slipped?" (M14 of the Scene build, #1911): what a device sends, how it reads the record, and the line each reader
// gets in the log. What the call does is the shared scenarios' (src/testing/scenarios/ruleHits.scenario.ts). Invented names.
import { describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import type { CurrentUser } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { HARMED } from './harmLog.ts';
import { hitByRule, toRuleHit, type HitByRule } from './ruleHits.ts';

const registry = createAppRegistry();
const names = {
  me: 'user-gm', people: new Map([['user-gm', 'Priya']]), characters: new Map([['wren', 'Wren'], ['moss', 'Moss']]), locations: new Map(),
  statuses: new Map([['status-1', { who: 'Moss', name: 'Flushed' }]]), eventTypes: new Map([['harm-1', HARMED], ['harm-2', HARMED], ['hit-1', 'rule.hit']]),
} as unknown as LogNames;
let seq = 0;
const event = (type: string, table: string, id: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, more: Partial<LogEvent> = {}): LogEvent => {
  seq += 1;
  return {
    id: `event-${seq}`, seq, type, level: 'simple', actorUserId: 'user-gm', targetTable: table, targetId: id, before, after,
    requestId: 'request-1', createdAt: '2026-12-23T20:00:00Z', revertsEventId: null, ...more,
  } as unknown as LogEvent;
};
const say = (events: LogEvent[], more: Partial<LogNames> = {}) => describeEntry(groupEntries(events)[0]!, { ...names, ...more }, registry);
const harm = (table: string, id: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null) => event(HARMED, table, id, before, after);

describe("a place's rule catches somebody: what is sent and read", () => {
  const input: HitByRule = { campaignId: 'c', group: 2, placeId: 'p', entryId: 'cellar', ruleId: 'slick-ledge', people: [{ characterId: 'wren', damage: 4 }] };
  const row = { id: 'h', group_number: 2, place_id: 'p', pack_id: 'pack', entry_id: 'cellar', rule_id: 'slick-ledge', rule_name: 'The slick ledge', place_name: 'The Bell Cellar', hits: [{ actor: 'wren', name: 'Wren', damage: 4 }], condition: null };
  const sent = async (more: Partial<HitByRule>) => {
    const rpc = vi.fn(async () => ({ data: row, error: null }));
    const done = await hitByRule.run({ rpc } as unknown as Db, {} as CurrentUser, { ...input, ...more });
    return { done, args: (rpc.mock.calls as unknown[][])[0]![1] };
  };

  // Purpose: no word for the log and no mark on who may read it leaves the device: only who, how much, and which condition.
  it('sends who, how much and which condition, and nothing else', async () => {
    const plain = { campaign: 'c', party_group: 2, place: 'p', entry_id: 'cellar', rule_id: 'slick-ledge', people: [{ actor: 'wren', damage: 4 }] };
    expect((await sent({})).args).toEqual(plain);
    expect((await sent({ condition: null })).args).toEqual(plain);
    expect((await sent({ condition: { id: 'soaked', timer: null, hidden: false } })).args).toEqual({ ...plain, condition: { id: 'soaked' } });
    expect((await sent({ condition: { id: 'soaked', timer: { seconds: 600, unit: 'turn' }, hidden: true } })).args).toEqual({ ...plain, condition: { id: 'soaked', seconds: 600, unit: 'turn', hidden: true } });
    expect((await sent({ condition: { id: 'soaked', timer: null, untilRest: true } })).args).toEqual({ ...plain, condition: { id: 'soaked', untilRest: true } });
  });

  // Purpose: the record's row becomes the record, a condition by its true name with it.
  it('reads the record', async () => {
    expect((await sent({})).done).toEqual({ ok: true, value: toRuleHit(row) });
    expect(toRuleHit({ ...row, condition: { id: 'soaked', name: 'Soaked', seconds: 600 } })).toEqual({
      id: 'h', group: 2, placeId: 'p', packId: 'pack', entryId: 'cellar', ruleId: 'slick-ledge', ruleName: 'The slick ledge', placeName: 'The Bell Cellar',
      people: [{ characterId: 'wren', name: 'Wren', damage: 4 }], condition: { id: 'soaked', name: 'Soaked', untilRest: false },
    });
    expect(toRuleHit({ ...row, condition: { id: 'soaked', name: 'Soaked', untilRest: true } }).condition).toEqual({ id: 'soaked', name: 'Soaked', untilRest: true });
  });
});

describe('what the log says of it', () => {
  const caught = event('rule.hit', 'rule_hits', 'hit', null, { rule_name: 'The slick ledge', place_name: '', hits: [{ actor: 'wren', name: 'Wren', damage: 0 }, { actor: 'gone', name: 'Old Ash', damage: 0 }], condition: null });

  // Purpose: a hit that does nothing still says whom it caught, by the names kept in the record, so somebody who left the
  // campaign since keeps theirs.
  it('names who was caught, by the names the record keeps', () => {
    expect(say([caught])).toBe('The slick ledge caught Old Ash and Wren.');
  });

  // Purpose: each number a player reads is worked out from the line's own values: temporary hit points alone, both, below 0,
  // and hit points that had no current number (they read as full).
  it.each([
    [{ hp_current: 6 }, { hp_current: -3 }, 'Wren lost 9 HP.'],
    [{ bonus_hp: 5 }, { bonus_hp: 2 }, 'Wren lost 3 temporary HP.'],
    [{ bonus_hp: 5, hp_current: 6 }, { bonus_hp: null, hp_current: 3 }, 'Wren lost 8 HP (5 of it temporary HP).'],
    [{ hp_current: null }, { hp_current: 4 }, 'Wren has 4 HP left (was full).'],
    [{ hp_current: null, bonus_hp: 5 }, { hp_current: 4, bonus_hp: null }, 'Wren lost 5 temporary HP and has 4 HP left (was full).'],
  ])('says what somebody lost: %o to %o', (before, after, words) => {
    expect(say([harm('actors', 'wren', before, after)])).toBe(words);
  });

  // Purpose: the GM reads a secret status by its true name, a player by the one they may read, and a level by its name.
  it('names a condition as its reader may', () => {
    const up = harm('character_statuses', 'status-1', { stacks: 1 }, { stacks: 2 });
    expect(say([up])).toBe('Moss has Flushed again (×2).');
    expect(say([up], { statusTruths: new Map([['status-1', 'Heron fever']]) })).toBe('Moss has Heron fever again (×2).');
    const levels = [{ name: 'Cool' }, { name: 'Frozen' }];
    expect(say([harm('character_statuses', 'status-9', null, { actor_id: 'wren', name: 'Chilled', levels, level: 0 })])).toBe('Wren has Cool.');
  });

  // Purpose: an Undo of the harm read on its own (a player's device) says whose, and never that a rule did it; the GM's
  // says it, and so does the Undo of that Undo.
  it('says an Undo, and only to the GM that a rule did it', () => {
    const undo = (table: string, id: string, of: string, after: Record<string, unknown>) => event('event.undo', table, id, { undone: !after.undone }, after, { revertsEventId: of });
    const people = [undo('actors', 'wren', 'harm-1', { hp_current: 6 }), undo('character_statuses', 'status-1', 'harm-2', { undone: true })];
    expect(say(people)).toBe('You undid the harm to Moss and Wren.');
    expect(say([undo('rule_hits', 'hit', 'hit-1', { undone: true }), ...people])).toBe("You undid what a place's rule did to Moss and Wren.");
    expect(say([undo('rule_hits', 'hit', 'hit-1', { undone: true })])).toBe("You undid what a place's rule did.");
    expect(say([undo('rule_hits', 'hit', 'hit-1', { undone: false })])).toBe("You put back what a place's rule did.");
  });
});
