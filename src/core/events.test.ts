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
  // Purpose (#382): with the places an Update refreshed in the same request, the line still reads as the Update's own.
  it("an Update's line names the pack and its versions, not a place it refreshed", () => {
    const one = { requestId: 'req-update' };
    expect(
      say(
        event('places.update', { ...one, level: 'verbose', targetTable: 'places', targetId: 'place-mill', before: { name: 'The Sunken Mill' }, after: { name: 'The Drowned Mill' } }),
        event('library.update', { ...one, targetTable: 'campaign_packs', targetId: 'link-river', after: { pack_name: 'River Rules', from_version: '1', to_version: '2', added: [], changed: ['The Drowned Mill'], removed: [] } }),
      ),
    ).toBe('Setting rules updated: River Rules 1 → 2 (1 changed, 0 removed).');
  });

  // The character lines (HP, forms, AC, magic, pins, approving and editing) moved with the characters module's cases
  // (LW9, #1524): src/modules/characters/characterLog.test.ts. Core still words their Undo.
  it('an undo says what was put back', () => {
    expect(say(event('event.undo', { actorUserId: 'user-sam', before: { hp_current: 10 }, after: { hp_current: 11 }, revertsEventId: 'event-x' }))).toBe(
      "You undid a change to Wren’s HP (back to 11).",
    );
    expect(say(event('event.undo', { before: { approval: 'approved' }, after: { approval: 'pending' }, revertsEventId: 'event-y' }))).toBe(
      "Priya undid a change to Wren’s approval.",
    );
    // pp-32: undoing a grant names the bonus HP, and undoing a blow it took names both figures.
    expect(say(event('event.undo', { before: { bonus_hp: 5, bonus_hp_source: { name: 'Lantern blessing' } }, after: { bonus_hp: 3, bonus_hp_source: { name: 'Reed luck' } }, revertsEventId: 'event-z' }))).toBe(
      "Priya undid a change to Wren’s bonus HP.",
    );
    expect(say(event('event.undo', { before: { hp_current: 7, bonus_hp: 1 }, after: { hp_current: 8, bonus_hp: 4 }, revertsEventId: 'event-w' }))).toBe(
      "Priya undid a change to Wren’s HP and bonus HP (back to 8).",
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

  // The ruleKey group words (07). An attach or detach that also pins or clears a pick writes two events with one
  // requestId: the campaign_packs link and the campaigns settings row.
  const link = { targetTable: 'campaign_packs', targetId: 'link-river' };
  const settingsWrite = (type: string, before: Record<string, string>, after: Record<string, string>, requestId: string) =>
    event(type, { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: { ruleGroups: before } }, after: { settings: { ruleGroups: after } }, requestId });

  // KNOWN BUG (reported, not fixed here): 'campaigns' is in MAIN_TABLES and 'campaign_packs' is not, so the campaigns
  // event leads the line and the pack's name (on the link event) is lost: "added the setting rules setting rules".
  it('an attach that pins a pick says the pack by name and that a new choice waits', () => {
    expect(
      say(event('rules.attach', { ...link, after: { pack_id: 'pack-river', pack_name: 'River Rules' }, requestId: 'req-a' }), settingsWrite('rules.attach', {}, { 'item-load': 'pack-fen' }, 'req-a')),
    ).toBe('Priya added the setting rules River Rules; a new choice for item load waits for you.');
  });

  it('a detach that clears a pick says the pack by name and that the choice falls back', () => {
    expect(
      say(
        event('rules.detach', { ...link, before: { pack_id: 'pack-river', pack_name: 'River Rules' }, after: null, requestId: 'req-b' }),
        settingsWrite('rules.detach', { 'item-load': 'pack-river' }, {}, 'req-b'),
      ),
    ).toBe('Priya removed the setting rules River Rules from the campaign; the choice for item load falls back to the next pack.');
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

  // Purpose: one optional-rules change that moves two packs (an add-on switched off with its parent, A1) and the load
  // method (A3) is one line naming both packs and the new method.
  it('an optional-rules change over two packs and the load method says both', () => {
    const links = [
      event('rules.setOptions', { targetTable: 'campaign_packs', targetId: 'link-river', before: { pack_name: 'River Rules', option_choices: {} }, after: { pack_name: 'River Rules', option_choices: { a: 'b' } }, requestId: 'req-o' }),
      event('rules.setOptions', { targetTable: 'campaign_packs', targetId: 'link-reed', before: { pack_name: 'Reed Zine', option_choices: {} }, after: { pack_name: 'Reed Zine', option_choices: { c: 'off' } }, requestId: 'req-o' }),
      event('rules.setOptions', { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: { encumbrance: { mode: 'none' } } }, after: { settings: { encumbrance: { mode: 'slot' } } }, requestId: 'req-o' }),
    ];
    expect(say(...links)).toBe('Priya changed the optional rules of River Rules and Reed Zine; the load method is now Slots.');
  });

  it('setting rules: added, optional rules changed (and undone), removed, and deleted from the library, by name', () => {
    const link = { targetTable: 'campaign_packs', targetId: 'link-river' };
    expect(say(event('rules.attach', { ...link, after: { pack_id: 'pack-river', pack_name: 'River Rules' } }))).toBe('Priya added the setting rules River Rules.');
    expect(say(event('rules.setOptions', { ...link, before: { option_choices: {} }, after: { option_choices: { x: 'y' } } }))).toBe(
      'Priya changed the optional rules of River Rules.',
    );
    expect(say(event('event.undo', { ...link, before: { option_choices: { x: 'y' } }, after: { option_choices: {} }, revertsEventId: 'event-r' }))).toBe(
      'Priya undid a change to the optional rules of River Rules.',
    );
    expect(say(event('rules.reorder', { ...link, before: { priority: 1 }, after: { priority: 2 } }))).toBe('Priya moved the setting rules River Rules up.');
    expect(say(event('rules.reorder', { ...link, before: { priority: 2 }, after: { priority: 1 } }))).toBe('Priya moved the setting rules River Rules down.');
    expect(say(event('event.undo', { ...link, before: { priority: 2 }, after: { priority: 1 }, revertsEventId: 'event-m' }))).toBe(
      'Priya undid a change to the order of the setting rules.',
    );
    expect(say(event('rules.prefer', { ...link, before: { overrides: {} }, after: { overrides: { 'class:warden': 'Lantern Warden' } } }))).toBe(
      'Priya chose River Rules for Lantern Warden, whatever the order.',
    );
    expect(say(event('rules.prefer', { ...link, before: { overrides: { 'class:warden': 'Lantern Warden' } }, after: { overrides: {} } }))).toBe(
      'Priya let the order of the setting rules decide Lantern Warden again.',
    );
    const brew = { targetTable: 'library_entries', targetId: 'entry-1' };
    expect(say(event('homebrew.save', { ...brew, before: null, after: { name: 'Bog lurker', data: { name: 'Bog lurker' } } }))).toBe(
      'Priya added Bog lurker to the campaign’s homebrew.',
    );
    expect(say(event('homebrew.save', { ...brew, before: { data: { name: 'Rope', weightCoin: 50 } }, after: { data: { name: 'Rope', weightCoin: 40 } } }))).toBe(
      'Priya changed Rope in the campaign’s homebrew.',
    );
    expect(say(event('event.undo', { ...brew, before: { data: { name: 'Rope' } }, after: { data: { name: 'Rope' } }, revertsEventId: 'event-h' }))).toBe(
      'Priya undid a change to Rope in the campaign’s homebrew.',
    );
    expect(say(event('homebrew.delete', { ...brew, before: { name: 'Rope' }, after: null }))).toBe('Priya removed Rope from the campaign’s homebrew.');
    expect(say(event('rules.homebrew', { ...link, after: { pack_id: 'pack-home', pack_name: 'The Delve homebrew' } }))).toBe('Priya started the campaign’s homebrew.');
    expect(say(event('rules.detach', { ...link, before: { pack_id: 'pack-river', pack_name: 'River Rules' }, after: null }))).toBe(
      'Priya removed the setting rules River Rules from the campaign.',
    );
    // Once deleted, the pack's name comes only from the record of the link.
    expect(say(event('library.delete', { targetTable: 'campaign_packs', targetId: 'link-gone', before: { pack_id: 'pack-gone', pack_name: 'Marsh Rules' }, after: null }))).toBe(
      'Priya deleted the setting rules Marsh Rules from their library, so they’re no longer in this campaign.',
    );
    expect(say(event('library.delete', { actorUserId: 'user-sam', targetTable: 'campaign_packs', targetId: 'link-gone', before: { pack_name: 'Marsh Rules' }, after: null }))).toBe(
      'You deleted the setting rules Marsh Rules from your library, so they’re no longer in this campaign.',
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

// #77 ⚑ 1 (Francis, 24 Nov): a deleted player's kept lines read "A former player …". Only "Got it" is told apart: the
// database writes it only for a signed-in player, so an empty author there means the account is gone.
describe('a deleted player’s Got it line', () => {
  const seen = (extra: Partial<LogEvent>) => event('hook.seen', { level: 'verbose', targetTable: 'calls_seen', targetId: null, after: { send_id: 'send-1' }, ...extra });

  // Purpose: once a player's account is deleted (the line's author emptied), their Got it line reads "A former player marked a call as seen."
  it('reads “A former player” once the account is gone', () => {
    expect(say(seen({ actorUserId: null }))).toBe('A former player marked a call as seen.');
  });

  // Purpose: a Got it line whose author is still there but whose name the log hasn't loaded reads as today, "Someone marked a call as seen."
  it('a name not loaded still reads “Someone”', () => {
    expect(say(seen({ actorUserId: 'user-not-loaded' }))).toBe('Someone marked a call as seen.');
  });
});
