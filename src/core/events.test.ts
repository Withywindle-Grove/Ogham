import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
    ['user-jo', 'Jo'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map([['company-reed', 'The Reed Cutters']]),
  fields: new Map([['field-might', 'Might']]),
  packs: new Map([['link-river', 'River Rules']]),
  items: new Map([['line-lantern', 'Hooded lantern'], ['line-sack', 'Sack']]),
  places: new Map([['place-stash', 'Party stash']]),
};

let seq = 0;
function event(type: string, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'actors',
    targetId: 'actor-wren',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-10-20T18:30:00Z',
    ...extra,
  };
}
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names);

describe('log lines in plain words', () => {
  // The setting rules, homebrew and call lines (an Update, attach, detach, optional rules, order, a preferred entry,
  // homebrew, a pack deleted, a call marked as seen) moved with the library module's cases (LW10, #1525):
  // src/modules/library/libraryLog.test.ts. Core still words their Undo.
  // The character lines (HP, forms, AC, magic, pins, approving and editing) moved with the characters module's cases
  // (LW9, #1524): src/modules/characters/characterLog.test.ts. Core still words their Undo.
  it('an undo says what was put back', () => {
    expect(say(event('event.undo', { actorUserId: 'user-sam', before: { hp_current: 10 }, after: { hp_current: 11 }, revertsEventId: 'event-x' }))).toBe(
      "You undid a change to Wren’s HP (back to 11).",
    );
    expect(say(event('event.undo', { before: { approval: 'approved' }, after: { approval: 'pending' }, revertsEventId: 'event-y' }))).toBe(
      "Priya undid a change to Wren’s approval.",
    );
    // pp-32: undoing a grant names the temporary HP, and undoing a blow it took names both figures.
    expect(say(event('event.undo', { before: { bonus_hp: 5, bonus_hp_source: { name: 'Lantern blessing' } }, after: { bonus_hp: 3, bonus_hp_source: { name: 'Reed luck' } }, revertsEventId: 'event-z' }))).toBe(
      "Priya undid a change to Wren’s temporary HP.",
    );
    expect(say(event('event.undo', { before: { hp_current: 7, bonus_hp: 1 }, after: { hp_current: 8, bonus_hp: 4 }, revertsEventId: 'event-w' }))).toBe(
      "Priya undid a change to Wren’s HP and temporary HP (back to 8).",
    );
    expect(say(event('event.undo', { targetTable: 'campaigns', before: { name: 'B' }, after: { name: 'A' }, revertsEventId: 'event-z' }))).toBe(
      'Priya undid a change to the campaign.',
    );
  });

  it('notes say who wrote one and what about; edits are plain', () => {
    expect(say(event('note.add', { actorUserId: 'user-sam', targetTable: 'notes', targetId: 'note-1', after: { text: 'Hi', about_actor_id: 'actor-ash' } }))).toBe(
      'You wrote a note about Ash.',
    );
    expect(say(event('note.add', { targetTable: 'notes', targetId: 'note-2', after: { text: 'Hi', about_actor_id: null } }))).toBe('Priya wrote a note.');
    expect(say(event('note.edit', { targetTable: 'notes', targetId: 'note-2', before: { text: 'Hi' }, after: { text: 'Hello' } }))).toBe('Priya edited a note.');
  });

  // A deleted character's kept name, and the party and field lines below, moved with the characters module's cases
  // (LW9, #1524): src/modules/characters/characterLog.test.ts.
  it("uses the name kept in a renamed thing's record", () => {
    expect(say(event('company.rename', { targetTable: 'companies', targetId: 'company-reed', before: { name: 'The Reeds' }, after: { name: 'The Reed Cutters' } }))).toBe(
      'Priya renamed the party The Reeds to The Reed Cutters.',
    );
  });

  it('the campaign', () => {
    expect(say(event('campaign.update', { targetTable: 'campaigns', before: { name: 'The Ash Barrows' }, after: { name: 'The Drowned Marches' } }))).toBe(
      'Priya renamed the campaign to The Drowned Marches.',
    );
    expect(say(event('campaign.retire', { targetTable: 'campaigns', before: { retired_at: null }, after: { retired_at: '2026-10-22T09:00:00Z' } }))).toBe(
      'Priya retired the campaign.',
    );
    expect(say(event('campaign.restore', { targetTable: 'campaigns', before: { retired_at: '2026-10-22T09:00:00Z' }, after: { retired_at: null } }))).toBe(
      'Priya brought the campaign back.',
    );
    expect(say(event('invite.redeem', { actorUserId: 'user-jo', targetTable: 'invites' }))).toBe('Jo joined the campaign.');
  });

  it("the GM's own pick is told as a choice of which pack's rule the campaign uses", () => {
    expect(
      say(event('campaign.update', { targetTable: 'campaigns', before: { settings: { ruleGroups: { 'item-load': 'pack-fen' } } }, after: { settings: { ruleGroups: { 'item-load': 'pack-zine' } } } })),
    ).toBe("Priya chose which pack's item load rule the campaign uses.");
  });

  // The caller (mc-76; S12): kept in the campaign's settings, so its change is a campaign.update that names the caller.
  it("a change of caller in the campaign's settings says who is the caller now, or that there is none", () => {
    expect(say(event('campaign.update', { targetTable: 'campaigns', before: { settings: {} }, after: { settings: { caller: 'actor-wren' } } }))).toBe('Priya made Wren the caller.');
    expect(say(event('campaign.update', { targetTable: 'campaigns', before: { settings: { caller: 'actor-wren' } }, after: { settings: { caller: null } } }))).toBe('Priya set no caller.');
  });

  it('setting rules: the Undo of optional rules changed, of the order, and of a homebrew entry, by name', () => {
    const link = { targetTable: 'campaign_packs', targetId: 'link-river' };
    expect(say(event('event.undo', { ...link, before: { option_choices: { x: 'y' } }, after: { option_choices: {} }, revertsEventId: 'event-r' }))).toBe(
      'Priya undid a change to the optional rules of River Rules.',
    );
    expect(say(event('event.undo', { ...link, before: { priority: 2 }, after: { priority: 1 }, revertsEventId: 'event-m' }))).toBe(
      'Priya undid a change to the order of the setting rules.',
    );
    const brew = { targetTable: 'library_entries', targetId: 'entry-1' };
    expect(say(event('event.undo', { ...brew, before: { data: { name: 'Rope' } }, after: { data: { name: 'Rope' } }, revertsEventId: 'event-h' }))).toBe(
      'Priya undid a change to Rope in the campaign’s homebrew.',
    );
  });

  it('a change made outside the app still gets a plain line, and the reader is told who', () => {
    expect(say(event('actors.update', { before: { notes: '' }, after: { notes: 'x' } }))).toBe('Priya changed Wren.');
    expect(say(event('actors.update', { actorUserId: null, before: { notes: '' }, after: { notes: 'x' } }))).toBe('Wren was changed.');
  });

  it('newest first, keeping each action together', () => {
    const lines = groupEntries([
      event('character.setHp', { before: { hp_current: 5 }, after: { hp_current: 4 } }),
      event('character.setHp', { before: { hp_current: 4 }, after: { hp_current: 3 } }),
    ]);
    expect(lines.map((line) => line.main.seq)).toEqual([...lines.map((line) => line.main.seq)].sort((a, b) => b - a));
  });
});

// The inventory module's item lines (adds, uses, modes, counts, moves, a told fact, a look edit, a count's unit) and
// purse lines moved with their cases (LW8, #1523): src/modules/inventory/itemLog.test.ts and purseLog.test.ts. Core
// still words an Undo.
// The clock, lights, town switches, expeditions, marching order, party groups and statuses moved with their cases to
// the expedition module (LW6, #1521): src/modules/expedition/clockLog.test.ts. Core still words an Undo.
describe('statuses in an Undo’s line (M5 step 9)', () => {
  const withStatuses: LogNames = {
    ...names,
    statuses: new Map([
      ['status-wren', { who: 'Wren', name: 'Weary' }],
      ['status-ash', { who: 'Ash', name: 'Reeling' }],
    ]),
  };
  const on = (id: string) => ({ targetTable: 'character_statuses', targetId: id });

  // Purpose (pp-17, #631): its Undo, one request reverting both, names the ward put on, whichever change comes first.
  it("the Undo of a capped effect put on in place of another names the new one, in either order", () => {
    const undoNew = () => event('event.undo', { ...on('status-new'), requestId: 'request-undo-cap', before: { undone: false }, after: { undone: true, name: 'Lamp ward', actor_id: 'actor-ash' }, revertsEventId: 'event-a' });
    const undoEnd = () => event('event.undo', { ...on('status-wren'), requestId: 'request-undo-cap', before: { ended_at: 600, end_reason: 'removed', ended_for: 'status-new' }, after: { ended_at: null, end_reason: null, ended_for: null }, revertsEventId: 'event-b' });
    // The log reads every status of the campaign for its names, the undone one included.
    const named: LogNames = { ...withStatuses, statuses: new Map([...withStatuses.statuses!, ['status-new', { who: 'Ash', name: 'Lamp ward' }]]) };
    const say2 = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, named);
    expect(say2(undoNew(), undoEnd())).toBe('Priya undid putting on Lamp ward on Ash.');
    expect(say2(undoEnd(), undoNew())).toBe('Priya undid putting on Lamp ward on Ash.');
  });
});

// The places' lines (M5 step 11 on) moved to the expedition module with their cases
// (src/modules/expedition/placeLog.test.ts; LW7, #1522), and the Send line's to the messages module's (LW3).

// The sheet changes' lines moved with the characters module's cases (LW9, #1524):
// src/modules/characters/characterLog.test.ts.

// The tells and the look edit moved with the inventory module's cases (LW8, #1523): src/modules/inventory/itemLog.test.ts.
// Core still words their Undo.
describe('a told fact’s Undo (K22b; K22h picture 6)', () => {
  // The GM is Priya. Wren holds the Bronze ring (line-ring).
  const gm: LogNames = {
    ...names,
    me: 'user-priya',
    gms: new Set(['user-priya']),
    items: new Map([...names.items, ['line-ring', 'Bronze ring']]),
    itemPlaces: new Map([['line-ring', { actor_id: 'actor-wren', location_id: null, container_line_id: null }]]),
  };
  const ring = { targetTable: 'inventory_lines', targetId: 'line-ring' };
  const FACE = { slot: 'worn' };
  const read = (who: LogNames, e: LogEvent) => describeEntry(groupEntries([e])[0]!, who);

  // Purpose: the GM's Undo line (the players never read it, k22-10): "You undid a reveal: … is hidden again."
  it('the GM’s Undo of a tell', () => {
    const undo = event('event.undo', { ...ring, revertsEventId: 'event-told', before: { revealed_fields: ['magic', 'cursed'], item_data: { ...FACE, cursed: true } }, after: { revealed_fields: [], item_data: FACE } });
    expect(read(gm, undo)).toBe('You undid a reveal: that the Bronze ring is cursed is hidden again.');
  });

  // Purpose (review of #40, finding 7): the Undo of that Undo tells the curse again, and its line (the GM's) says so.
  it('the GM’s Undo of the Undo: told again', () => {
    const redo = event('event.undo', { ...ring, revertsEventId: 'event-undo', before: { revealed_fields: [], item_data: FACE }, after: { revealed_fields: ['magic', 'cursed'], item_data: { ...FACE, cursed: true } } });
    expect(read(gm, redo)).toBe('You undid an Undo: that the Bronze ring is cursed is told again.');
  });
});
