// The library module's log lines (LW10, #1525; spec log-words-rest, "LW6 to LW11"): one check for each sentence of
// the setting rules, homebrew and call cases that no test read before the move, written as each read at the ticket's
// base (core's describeEntry), so the move is proved word for word; and the checks of these lines that core's tests
// held, moved here unchanged. Read through the module's registration, as the app reads them. Invented names only
// (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerLibrary } from './index.ts';

const registry = createRegistry();
registerLibrary(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map(),
  companies: new Map(),
  fields: new Map(),
  packs: new Map([
    ['link-river', 'River Rules'],
    ['link-reed', 'Reed Zine'],
  ]),
  items: new Map(),
  places: new Map(),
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
    targetTable: 'campaign_packs',
    targetId: 'link-river',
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
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);

describe('setting rules updated', () => {
  // Purpose: an Update that names no version says the pack and the counts alone.
  it('with no versions, names the pack and the counts', () => {
    expect(say(event('library.update', { after: { pack_name: 'River Rules', added: [], changed: [], removed: [] } }))).toBe(
      'Setting rules updated: River Rules (0 changed, 0 removed).',
    );
  });

  // Purpose: a version not known reads "?", and entries added are counted first.
  it('a missing version reads “?”, and the entries added are counted', () => {
    expect(say(event('library.update', { after: { pack_name: 'River Rules', to_version: '2', added: ['Bog lurker', 'Reed boat'], changed: [], removed: ['Old ford'] } }))).toBe(
      'Setting rules updated: River Rules ? → 2 (2 added, 0 changed, 1 removed).',
    );
  });

  // Purpose: an Update the GM reads in two parts (the players' and the GM's own) counts the entries of both.
  it('counts the entries of every part of the Update this person reads', () => {
    expect(
      say(
        event('library.update', { after: { pack_name: 'River Rules', from_version: '1', to_version: '2', added: [], changed: ['Reed boat'], removed: [] }, requestId: 'req-u' }),
        event('library.update', { level: 'verbose', after: { changed: ['Bog lurker · lair', 'Old ford'], removed: ['Sunken bell'] }, requestId: 'req-u' }),
      ),
    ).toBe('Setting rules updated: River Rules 1 → 2 (3 changed, 1 removed).');
  });
});

describe('optional rules changed', () => {
  // Purpose: one pack's choices and a new load method read as one line naming both.
  it('one pack and the load method', () => {
    expect(
      say(
        event('rules.setOptions', { before: { pack_name: 'River Rules', option_choices: {} }, after: { pack_name: 'River Rules', option_choices: { a: 'b' } }, requestId: 'req-1' }),
        event('rules.setOptions', { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: { encumbrance: { mode: 'none' } } }, after: { settings: { encumbrance: { mode: 'slot' } } }, requestId: 'req-1' }),
      ),
    ).toBe('Priya changed the optional rules of River Rules; the load method is now Slots.');
  });

  // Purpose: three packs are named "a, b and c", a link with no name of its own reads the names' map, and a settings
  // write that leaves the load method as it was says nothing of it.
  it('three packs, one named from the names, and the load method unchanged', () => {
    expect(
      say(
        event('rules.setOptions', { before: { option_choices: {} }, after: { option_choices: { a: 'b' } }, requestId: 'req-2' }),
        event('rules.setOptions', { targetId: 'link-reed', before: { pack_name: 'Reed Zine', option_choices: {} }, after: { pack_name: 'Reed Zine', option_choices: { c: 'd' } }, requestId: 'req-2' }),
        event('rules.setOptions', { targetId: 'link-fen', before: { pack_name: 'Fenland Ways', option_choices: {} }, after: { pack_name: 'Fenland Ways', option_choices: { e: 'f' } }, requestId: 'req-2' }),
        event('rules.setOptions', { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: { encumbrance: { mode: 'slot' } } }, after: { settings: { encumbrance: { mode: 'slot' } } }, requestId: 'req-2' }),
      ),
    ).toBe('Priya changed the optional rules of River Rules, Reed Zine and Fenland Ways.');
  });
});

// Moved from src/core/events.test.ts with the library module's cases (LW10, #1525), unchanged in what they check.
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

  // Purpose (#2100): an attach whose way of counting load the GM said yes to names the new load method, also when an
  // earlier write of the settings in the same request moved something else.
  it('an attach that moves the load method says so', () => {
    const wrote = (before: Record<string, unknown>, after: Record<string, unknown>) =>
      event('rules.attach', { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: before }, after: { settings: after }, requestId: 'req-l' });
    const coin = { encumbrance: { mode: 'coin' } };
    const pinned = { ...coin, ruleGroups: { 'ac-style': 'pack-fen' } };
    expect(
      say(event('rules.attach', { ...link, after: { pack_id: 'pack-river', pack_name: 'River Rules' }, requestId: 'req-l' }), wrote(coin, pinned), wrote(pinned, { ...pinned, encumbrance: { mode: 'slot' } })),
    ).toBe('Priya added the setting rules River Rules; a new choice for ac style waits for you; the load method is now Slots.');
  });

  it('a detach that clears a pick says the pack by name and that the choice falls back', () => {
    expect(
      say(
        event('rules.detach', { ...link, before: { pack_id: 'pack-river', pack_name: 'River Rules' }, after: null, requestId: 'req-b' }),
        settingsWrite('rules.detach', { 'item-load': 'pack-river' }, {}, 'req-b'),
      ),
    ).toBe('Priya removed the setting rules River Rules from the campaign; the choice for item load falls back to the next pack.');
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

  // The Undo of these lines is core's: its checks stay in src/core/events.test.ts.
  it('setting rules: added, optional rules changed, removed, and deleted from the library, by name', () => {
    const link = { targetTable: 'campaign_packs', targetId: 'link-river' };
    expect(say(event('rules.attach', { ...link, after: { pack_id: 'pack-river', pack_name: 'River Rules' } }))).toBe('Priya added the setting rules River Rules.');
    expect(say(event('rules.setOptions', { ...link, before: { option_choices: {} }, after: { option_choices: { x: 'y' } } }))).toBe(
      'Priya changed the optional rules of River Rules.',
    );
    expect(say(event('rules.reorder', { ...link, before: { priority: 1 }, after: { priority: 2 } }))).toBe('Priya moved the setting rules River Rules up.');
    expect(say(event('rules.reorder', { ...link, before: { priority: 2 }, after: { priority: 1 } }))).toBe('Priya moved the setting rules River Rules down.');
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

describe('an entry preferred', () => {
  // Purpose: a change of the GM's exceptions that neither adds nor removes one names "an entry".
  it('with no exception added or removed, names “an entry”', () => {
    expect(say(event('rules.prefer', { before: { overrides: { 'class:warden': 'Lantern Warden' } }, after: { overrides: { 'class:warden': 'Lantern Warden' } } }))).toBe(
      'Priya let the order of the setting rules decide an entry again.',
    );
  });
});
